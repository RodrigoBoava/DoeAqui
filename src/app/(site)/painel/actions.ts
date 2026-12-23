"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isValidCnpj, isValidCpf, onlyDigits } from "@/lib/documents";
import { parseBRLToCents } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { BR_STATES, slugify, toDateInput } from "@/lib/utils";
import { back, dbErrorMessage, str, validateUpload } from "@/server/action-utils";
import { requireUser } from "@/server/auth";

/**
 * Ações do painel do beneficiário. Todas usam o cliente COM a sessão do usuário:
 * o banco (RLS + funções) decide o que é permitido. Aqui só validamos formato.
 */

async function db() {
  const client = await getServerClient();
  if (!client) throw new Error("Supabase não configurado");
  return client;
}

const uuid = z.string().uuid();

/** O RLS ignora em silêncio a linha que o usuário não pode alterar: sem conferir, a tela diria "salvo". */
const NOT_ALLOWED = "Nada foi salvo: seu usuário não pode alterar este cadastro.";

// ---------------------------------------------------------------------------
// Organização
// ---------------------------------------------------------------------------
const orgSchema = z.object({
  public_name: z.string().trim().min(2, "Informe o nome").max(160),
  type: z.enum(["pessoa_fisica", "canil", "ong", "protetor_independente", "outro"]),
  city: z.string().trim().min(2, "Informe a cidade").max(120),
  state: z.enum(BR_STATES, { error: "Selecione o estado" }),
  description: z.string().trim().max(5000).optional(),
  website: z.union([z.literal(""), z.string().url("Endereço inválido").max(300)]).optional(),
  instagram: z.string().trim().max(100).optional(),
});

export async function createOrganizationAction(formData: FormData) {
  const user = await requireUser("/painel/organizacao/nova");
  const parsed = orgSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back("/painel/organizacao/nova", "erro", parsed.error.issues[0]!.message);

  const client = await db();
  const slug = `${slugify(parsed.data.public_name)}-${randomUUID().slice(0, 6)}`;
  const { data, error } = await client
    .from("organizations")
    .insert({
      slug,
      public_name: parsed.data.public_name,
      type: parsed.data.type,
      city: parsed.data.city,
      state: parsed.data.state,
      description: parsed.data.description || null,
      website: parsed.data.website || null,
      social_links: parsed.data.instagram ? { instagram: parsed.data.instagram } : {},
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error || !data) back("/painel/organizacao/nova", "erro", dbErrorMessage(error));
  back(`/painel/organizacao/${data.id}`, "ok", "Cadastro iniciado. Complete os dados e envie os documentos.");
}

export async function updateOrganizationAction(formData: FormData) {
  const id = uuid.parse(str(formData, "organization_id"));
  const path = `/painel/organizacao/${id}`;
  await requireUser(path);
  const parsed = orgSchema.omit({ type: true }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) back(path, "erro", parsed.error.issues[0]!.message);
  const { error, count } = await (await db())
    .from("organizations")
    .update({
      public_name: parsed.data.public_name,
      city: parsed.data.city,
      state: parsed.data.state,
      description: parsed.data.description || null,
      website: parsed.data.website || null,
      social_links: parsed.data.instagram ? { instagram: parsed.data.instagram } : {},
    }, { count: "exact" })
    .eq("id", id);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", NOT_ALLOWED);
  revalidatePath(path);
  back(path, "ok", "Dados públicos atualizados.");
}

export async function updatePrivateDetailsAction(formData: FormData) {
  const id = uuid.parse(str(formData, "organization_id"));
  const path = `/painel/organizacao/${id}`;
  await requireUser(path);

  const cnpj = onlyDigits(str(formData, "cnpj"));
  const cpf = onlyDigits(str(formData, "responsible_cpf"));
  if (cnpj && !isValidCnpj(cnpj)) back(path, "erro", "CNPJ inválido.");
  if (cpf && !isValidCpf(cpf)) back(path, "erro", "CPF inválido.");

  const parsed = z
    .object({
      legal_name: z.string().max(200),
      responsible_name: z.string().max(160),
      contact_email: z.union([z.literal(""), z.string().email("E-mail inválido")]),
      contact_phone: z.string().max(30),
      street: z.string().max(200),
      postal_code: z.string().max(12),
      bank_name: z.string().max(80),
      bank_agency: z.string().max(12),
      bank_account: z.string().max(20),
      pix_key: z.string().max(120),
      activity_references: z.string().max(4000),
    })
    .safeParse(Object.fromEntries(["legal_name", "responsible_name", "contact_email", "contact_phone", "street", "postal_code", "bank_name", "bank_agency", "bank_account", "pix_key", "activity_references"].map((k) => [k, str(formData, k)])));
  if (!parsed.success) back(path, "erro", parsed.error.issues[0]!.message);
  const p = parsed.data;

  const { error, count } = await (await db())
    .from("organization_private_details")
    .update({
      legal_name: p.legal_name || null,
      cnpj: cnpj || null,
      responsible_name: p.responsible_name || null,
      // O CPF não é reexibido no formulário: só sobrescreve quando um novo valor é digitado.
      ...(cpf ? { responsible_cpf: cpf } : {}),
      contact_email: p.contact_email || null,
      contact_phone: p.contact_phone || null,
      private_address: { street: p.street, postal_code: p.postal_code },
      bank_account: { bank: p.bank_name, agency: p.bank_agency, account: p.bank_account, pix_key: p.pix_key },
      activity_references: p.activity_references || null,
      independent_declaration_accepted_at: formData.get("independent_declaration") === "on" ? new Date().toISOString() : null,
    }, { count: "exact" })
    .eq("organization_id", id);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", NOT_ALLOWED);
  revalidatePath(path);
  back(path, "ok", "Dados privados salvos. Eles não são exibidos publicamente.");
}

export async function uploadOrganizationDocumentAction(formData: FormData) {
  const id = uuid.parse(str(formData, "organization_id"));
  const path = `/painel/organizacao/${id}`;
  const user = await requireUser(path);
  const docType = z
    .enum(["cnpj_card", "bylaws", "board_minutes", "responsible_id", "proof_of_address", "bank_proof", "activity_evidence", "veterinary_partnership", "other"])
    .safeParse(str(formData, "document_type"));
  if (!docType.success) back(path, "erro", "Selecione o tipo de documento.");
  const upload = await validateUpload(formData.get("file"), "documents");
  if (!upload.ok) back(path, "erro", upload.error);

  const client = await db();
  const storagePath = `${id}/${randomUUID()}.${upload.ext}`;
  // Bucket privado; a política de storage só aceita a pasta da própria organização.
  const { error: upErr } = await client.storage
    .from("organization-documents")
    .upload(storagePath, upload.file, { contentType: upload.file.type, upsert: false });
  if (upErr) back(path, "erro", "Falha no envio do arquivo.");

  const { error } = await client.from("organization_documents").insert({
    organization_id: id,
    document_type: docType.data,
    storage_path: storagePath,
    file_name: upload.file.name.slice(0, 200),
    mime_type: upload.file.type,
    size_bytes: upload.file.size,
    uploaded_by: user.id,
  });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Documento enviado.");
}

export async function submitOrganizationAction(formData: FormData) {
  const id = uuid.parse(str(formData, "organization_id"));
  const path = `/painel/organizacao/${id}`;
  await requireUser(path);
  const { error } = await (await db()).rpc("submit_organization_for_review", { p_organization_id: id });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Cadastro enviado para análise. Você será notificado da decisão.");
}

// ---------------------------------------------------------------------------
// Campanhas
// ---------------------------------------------------------------------------
const campaignSchema = z.object({
  title: z.string().trim().min(8, "Título muito curto").max(140),
  summary: z.string().trim().min(20, "Resumo muito curto (mín. 20)").max(300),
  story: z.string().trim().min(50, "Conte a história com pelo menos 50 caracteres").max(20000),
  need_description: z.string().trim().min(20, "Descreva a necessidade").max(5000),
  objective: z.string().trim().min(10, "Descreva o objetivo").max(2000),
  goal: z.string(),
  category_id: z.string().uuid("Selecione a categoria"),
  city: z.string().trim().min(2).max(120),
  state: z.enum(BR_STATES),
  ends_at: z.string().optional(),
  surplus_policy: z.string().trim().max(2000).optional(),
});

function campaignPayload(formData: FormData, path: string) {
  const parsed = campaignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back(path, "erro", parsed.error.issues[0]!.message);
  const goal = parseBRLToCents(parsed.data.goal);
  if (!goal || goal < 1000) back(path, "erro", "Meta inválida (mínimo R$ 10,00).");
  const endsAt = parsed.data.ends_at ? new Date(`${parsed.data.ends_at}T23:59:59-03:00`) : null;
  if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt < new Date())) back(path, "erro", "Data de encerramento inválida.");
  return {
    title: parsed.data.title,
    summary: parsed.data.summary,
    story: parsed.data.story,
    need_description: parsed.data.need_description,
    objective: parsed.data.objective,
    goal_amount_cents: goal,
    category_id: parsed.data.category_id,
    city: parsed.data.city,
    state: parsed.data.state,
    ends_at: endsAt?.toISOString() ?? null,
    ...(parsed.data.surplus_policy ? { surplus_policy: parsed.data.surplus_policy } : {}),
  };
}

export async function createCampaignAction(formData: FormData) {
  const orgId = uuid.parse(str(formData, "organization_id"));
  const path = `/painel/campanhas/nova?org=${orgId}`;
  const user = await requireUser(path);
  const payload = campaignPayload(formData, path);
  const { data, error } = await (await db())
    .from("campaigns")
    .insert({
      ...payload,
      organization_id: orgId,
      slug: `${slugify(payload.title)}-${randomUUID().slice(0, 6)}`,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error || !data) back(path, "erro", dbErrorMessage(error));
  back(`/painel/campanhas/${data.id}`, "ok", "Rascunho criado. Adicione fotos e o orçamento.");
}

export async function updateCampaignAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  await requireUser(path);
  const payload = campaignPayload(formData, path);
  const { error, count } = await (await db()).from("campaigns").update(payload, { count: "exact" }).eq("id", id);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", "Somente rascunhos podem ser editados.");
  revalidatePath(path);
  back(path, "ok", "Rascunho salvo.");
}

export async function uploadCampaignMediaAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  await requireUser(path);
  if (formData.get("usage_authorized") !== "on") {
    back(path, "erro", "Confirme que a foto é real e que você tem autorização para usá-la.");
  }
  const alt = str(formData, "alt_text");
  if (alt.length < 3) back(path, "erro", "Descreva a imagem (texto alternativo) para acessibilidade.");
  const upload = await validateUpload(formData.get("file"), "images");
  if (!upload.ok) back(path, "erro", upload.error);

  const client = await db();
  const storagePath = `${id}/${randomUUID()}.${upload.ext}`;
  const { error: upErr } = await client.storage
    .from("campaign-media")
    .upload(storagePath, upload.file, { contentType: upload.file.type, upsert: false });
  if (upErr) back(path, "erro", "Falha no envio da imagem.");

  const { count } = await client.from("campaign_media").select("id", { count: "exact", head: true }).eq("campaign_id", id);
  const { error } = await client.from("campaign_media").insert({
    campaign_id: id,
    storage_path: storagePath,
    alt_text: alt.slice(0, 300),
    usage_authorized: true,
    is_cover: (count ?? 0) === 0,
    sort_order: count ?? 0,
  });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Foto adicionada.");
}

export async function addBudgetItemAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  await requireUser(path);
  const amount = parseBRLToCents(str(formData, "amount"));
  const parsed = z
    .object({ category: z.string(), description: z.string().trim().min(3).max(500) })
    .safeParse({ category: str(formData, "category"), description: str(formData, "description") });
  if (!parsed.success || !amount) back(path, "erro", "Preencha categoria, descrição e valor do item.");
  const { error } = await (await db()).from("campaign_expense_budgets").insert({
    campaign_id: id,
    category: parsed.data.category,
    description: parsed.data.description,
    planned_amount_cents: amount,
  });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Item de orçamento adicionado.");
}

export async function removeBudgetItemAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const itemId = uuid.parse(str(formData, "item_id"));
  const path = `/painel/campanhas/${id}`;
  await requireUser(path);
  const { error, count } = await (await db()).from("campaign_expense_budgets").delete({ count: "exact" }).eq("id", itemId).eq("campaign_id", id);
  if (error) back(path, "erro", dbErrorMessage(error));
  if (count === 0) back(path, "erro", "O item não foi removido: o orçamento só muda em rascunho.");
  revalidatePath(path);
  back(path, "ok", "Item removido.");
}

export async function submitCampaignAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  await requireUser(path);
  const { error } = await (await db()).rpc("submit_campaign_for_review", { p_campaign_id: id });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Campanha enviada para análise.");
}

export async function postUpdateAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  const user = await requireUser(path);
  const parsed = z
    .object({ title: z.string().trim().min(3).max(160), body: z.string().trim().min(10).max(10000) })
    .safeParse({ title: str(formData, "title"), body: str(formData, "body") });
  if (!parsed.success) back(path, "erro", "Preencha título e texto da atualização.");
  const { error } = await (await db()).from("campaign_updates").insert({ campaign_id: id, author_id: user.id, ...parsed.data });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Atualização publicada.");
}

export async function createExpenseAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  const user = await requireUser(path);
  const amount = parseBRLToCents(str(formData, "amount"));
  const parsed = z
    .object({
      description: z.string().trim().min(3).max(500),
      category: z.string(),
      supplier_name: z.string().trim().min(2).max(200),
      expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .safeParse({
      description: str(formData, "description"),
      category: str(formData, "category"),
      supplier_name: str(formData, "supplier_name"),
      expense_date: str(formData, "expense_date"),
    });
  if (!parsed.success || !amount) back(path, "erro", "Preencha todos os campos da despesa.");
  if (parsed.data.expense_date > toDateInput(new Date().toISOString())) back(path, "erro", "A data da despesa não pode ser futura.");
  const upload = await validateUpload(formData.get("file"), "documents");
  if (!upload.ok) back(path, "erro", `Comprovante: ${upload.error}`);

  const client = await db();
  const receiptPath = `${id}/${randomUUID()}.${upload.ext}`;
  const { error: upErr } = await client.storage
    .from("expense-receipts")
    .upload(receiptPath, upload.file, { contentType: upload.file.type, upsert: false });
  if (upErr) back(path, "erro", "Falha no envio do comprovante.");

  const { error } = await client.from("expenses").insert({
    campaign_id: id,
    ...parsed.data,
    amount_cents: amount,
    receipt_path: receiptPath,
    receipt_is_public: formData.get("receipt_is_public") === "on",
    status: "submitted",
    submitted_by: user.id,
  });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Despesa enviada para conferência da equipe financeira.");
}

export async function requestPayoutAction(formData: FormData) {
  const id = uuid.parse(str(formData, "campaign_id"));
  const path = `/painel/campanhas/${id}`;
  await requireUser(path);
  const amount = parseBRLToCents(str(formData, "amount"));
  const purpose = str(formData, "purpose");
  if (!amount || purpose.length < 10) back(path, "erro", "Informe valor e finalidade (mín. 10 caracteres).");
  const { error } = await (await db()).rpc("request_payout", { p_campaign_id: id, p_amount_cents: amount, p_purpose: purpose });
  if (error) back(path, "erro", dbErrorMessage(error));
  revalidatePath(path);
  back(path, "ok", "Repasse solicitado. A equipe financeira vai analisar.");
}
