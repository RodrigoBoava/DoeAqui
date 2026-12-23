"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseBRLToCents } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { back, dbErrorMessage, str, validateUpload } from "@/server/action-utils";
import { requireStaff } from "@/server/auth";
import { logger } from "@/server/logger";
import { getPaymentProvider } from "@/server/payments/provider-factory";
import { refundWasRefused, type PaymentProvider, type ProviderId } from "@/server/payments/types";

/**
 * Ações administrativas. requireStaff exige papel de equipe + MFA (aal2).
 * O banco valida novamente o papel específico (reviewer/finance) e a segregação
 * de funções (quem pede ≠ quem aprova). Ações financeiras críticas exigem
 * confirmação digitada ("CONFIRMO").
 */

const uuid = z.string().uuid();

async function staffDb(path: string) {
  await requireStaff(path);
  return (await getServerClient())!;
}

function requireConfirmation(formData: FormData, path: string) {
  if (str(formData, "confirm").toUpperCase() !== "CONFIRMO") {
    back(path, "erro", 'Digite "CONFIRMO" para executar esta ação financeira.');
  }
}

export async function reviewOrganizationAction(formData: FormData) {
  const id = uuid.parse(str(formData, "organization_id"));
  const path = `/admin/organizacoes/${id}`;
  const db = await staffDb(path);
  const to = z
    .enum(["under_review", "approved", "rejected", "suspended", "needs_revalidation", "expired"])
    .safeParse(str(formData, "to_status"));
  if (!to.success) back(path, "erro", "Decisão inválida.");
  const { error } = await db.rpc("review_organization", {
    p_organization_id: id,
    p_to_status: to.data,
    p_message_to_beneficiary: str(formData, "message") || null,
    p_internal_note: str(formData, "internal_note") || null,
  });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath("/admin/organizacoes");
  back(path, "ok", "Decisão registrada.");
}

export async function markDocumentAction(formData: FormData) {
  const orgId = uuid.parse(str(formData, "organization_id"));
  const docId = uuid.parse(str(formData, "document_id"));
  const path = `/admin/organizacoes/${orgId}`;
  const db = await staffDb(path);
  const status = z.enum(["accepted", "rejected"]).parse(str(formData, "review_status"));
  const { error, count } = await db.from("organization_documents").update({ review_status: status }, { count: "exact" }).eq("id", docId);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", "Nada foi alterado: só a equipe de análise confere documentos.");
  back(path, "ok", "Documento atualizado.");
}

export async function transitionCampaignAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/admin/campanhas/${id}`;
  const db = await staffDb(path);
  const to = z
    .enum(["under_review", "approved", "published", "paused", "completed", "rejected", "suspended", "cancelled", "draft"])
    .safeParse(str(formData, "to_status"));
  if (!to.success) back(path, "erro", "Decisão inválida.");
  const { error } = await db.rpc("transition_campaign", { p_campaign_id: id, p_to: to.data, p_reason: str(formData, "reason") || null });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath("/admin/campanhas");
  revalidatePath("/campanhas");
  back(path, "ok", "Status da campanha atualizado.");
}

export async function reviewExpenseAction(formData: FormData) {
  const path = "/admin/financeiro";
  const db = await staffDb(path);
  const id = uuid.parse(str(formData, "expense_id"));
  const decision = z.enum(["approved", "rejected"]).parse(str(formData, "decision"));
  const { error } = await db.rpc("review_expense", { p_expense_id: id, p_decision: decision, p_note: str(formData, "note") || null });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", decision === "approved" ? "Despesa aprovada e lançada no livro." : "Despesa reprovada.");
}

export async function reviewPayoutAction(formData: FormData) {
  const path = "/admin/financeiro";
  const db = await staffDb(path);
  const id = uuid.parse(str(formData, "payout_id"));
  const decision = z.enum(["approved", "rejected"]).parse(str(formData, "decision"));
  if (decision === "approved") requireConfirmation(formData, path);
  const { error } = await db.rpc("review_payout", { p_payout_id: id, p_decision: decision, p_note: str(formData, "note") || null });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", decision === "approved" ? "Repasse aprovado." : "Repasse reprovado.");
}

export async function markPayoutPaidAction(formData: FormData) {
  const path = "/admin/financeiro";
  const db = await staffDb(path);
  requireConfirmation(formData, path);
  const id = uuid.parse(str(formData, "payout_id"));
  const campaignId = uuid.parse(str(formData, "campaign_id"));
  const reference = str(formData, "external_reference");
  if (reference.length < 3) back(path, "erro", "Informe a referência da transferência (E2E/TED).");
  const upload = await validateUpload(formData.get("file"), "proofs");
  if (!upload.ok) back(path, "erro", `Comprovante: ${upload.error}`);

  const proofPath = `${campaignId}/${randomUUID()}.${upload.ext}`;
  const { error: upErr } = await db.storage.from("payout-proofs").upload(proofPath, upload.file, { contentType: upload.file.type });
  if (upErr) back(path, "erro", "Falha no envio do comprovante.");

  const { error } = await db.rpc("mark_payout_paid", { p_payout_id: id, p_external_reference: reference, p_proof_path: proofPath });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Pagamento do repasse registrado no livro.");
}

/**
 * Estorno: registra a solicitação no banco (valida papel e saldo) e pede ao gateway.
 * O lançamento no livro só acontece quando o gateway confirma (webhook/reconciliação).
 */
export async function requestRefundAction(formData: FormData) {
  const path = "/admin/financeiro";
  const db = await staffDb(path);
  requireConfirmation(formData, path);
  const donationId = uuid.safeParse(str(formData, "donation_id"));
  const amount = parseBRLToCents(str(formData, "amount"));
  const reason = str(formData, "reason");
  if (!donationId.success || !amount || reason.length < 3) back(path, "erro", "Informe doação, valor e motivo.");

  // Tudo o que pode falhar por configuração vem ANTES de reservar o valor no banco.
  const { data: tx } = await db
    .from("payment_transactions")
    .select("provider, external_id")
    .eq("donation_id", donationId.data)
    .in("status", ["paid", "partially_refunded"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!tx?.external_id) back(path, "erro", "Não há pagamento confirmado para esta doação.");
  let provider: PaymentProvider;
  try {
    provider = getPaymentProvider(tx.provider as ProviderId);
  } catch {
    back(path, "erro", "O meio de pagamento desta doação não está configurado. Nada foi solicitado.");
  }

  const { data: refundId, error } = await db.rpc("request_refund", {
    p_donation_id: donationId.data,
    p_amount_cents: amount,
    p_reason: reason,
  });
  if (error) back(path, "erro", dbErrorMessage(error));

  try {
    await provider.refundPayment(tx.external_id as string, amount, reason);
  } catch (error) {
    logger.error("refund.gateway_failed", { refundId: String(refundId) });
    // Rede, erro 5xx ou resposta ilegível são ambíguos (o estorno pode ter sido feito): o valor continua reservado.
    if (!refundWasRefused(error)) {
      back(path, "erro", "Sem confirmação do gateway. Confira no painel do gateway se o estorno foi feito antes de tentar de novo.");
    }
    await db.rpc("mark_refund_failed", { p_refund_id: refundId });
    back(path, "erro", "O gateway recusou o estorno. Nada foi estornado e o valor foi liberado para nova tentativa.");
  }
  revalidatePath(path);
  back(path, "ok", "Estorno solicitado ao gateway. Será lançado no livro após a confirmação.");
}

export async function updateComplaintAction(formData: FormData) {
  const path = "/admin/denuncias";
  const db = await staffDb(path);
  const user = await requireStaff(path);
  const id = uuid.parse(str(formData, "complaint_id"));
  const status = z.enum(["investigating", "resolved", "dismissed"]).parse(str(formData, "status"));
  const { error, count } = await db
    .from("complaints")
    .update({ status, handled_by: user.id, resolution_note: str(formData, "resolution_note") || null }, { count: "exact" })
    .eq("id", id);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", "Denúncia não encontrada.");
  revalidatePath(path);
  back(path, "ok", "Denúncia atualizada.");
}

/** Repasse aprovado cuja transferência não aconteceu: libera o valor reservado. */
export async function cancelPayoutAction(formData: FormData) {
  const path = "/admin/financeiro";
  const db = await staffDb(path);
  requireConfirmation(formData, path);
  const id = uuid.parse(str(formData, "payout_id"));
  const { error } = await db.rpc("cancel_payout", { p_payout_id: id, p_reason: str(formData, "reason") });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Repasse cancelado. O valor voltou a ficar disponível na campanha.");
}

export async function updatePrivacyRequestAction(formData: FormData) {
  const path = "/admin/privacidade";
  const db = await staffDb(path);
  const user = await requireStaff(path);
  const id = uuid.parse(str(formData, "request_id"));
  const status = z.enum(["in_progress", "completed", "rejected"]).parse(str(formData, "status"));
  const { error, count } = await db
    .from("privacy_requests")
    .update({ status, handled_by: user.id, response_note: str(formData, "response_note").slice(0, 2000) || null }, { count: "exact" })
    .eq("id", id);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", "Nada foi alterado: só administradores tratam pedidos de titulares.");
  revalidatePath(path);
  back(path, "ok", "Pedido atualizado.");
}
