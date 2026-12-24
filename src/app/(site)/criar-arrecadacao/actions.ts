"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isValidCpf, onlyDigits } from "@/lib/documents";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { dbErrorMessage, str, validateUpload } from "@/server/action-utils";
import { getSessionUser, type SessionUser } from "@/server/auth";
import { logger } from "@/server/logger";
import { getFundraiserContext, type FundraiserOwner, type FundraiserPhoto } from "@/server/repositories/fundraiser";
import { mediaUrl } from "@/server/repositories/public-data";
import { rateLimit } from "@/server/security/rate-limit";
import { fieldErrors, fundraiserSchema, summaryFrom, type FieldErrors, type FundraiserForm } from "@/validation/fundraiser";

/**
 * Assistente "Criar arrecadação". As ações devolvem o erro para a tela (sem recarregar),
 * e tudo usa a sessão do usuário: o banco decide o que é permitido.
 */

export type Failure = { ok: false; error: string; errors?: FieldErrors; needLogin?: boolean; owners?: FundraiserOwner[] };

const fail = (error: string, extra: Partial<Failure> = {}): Failure => ({ ok: false, error, ...extra });
const isId = (v: unknown): v is string => z.string().uuid().safeParse(v).success;
const EXPIRED = "Sua sessão terminou. Entre de novo para continuar; nada foi perdido.";
const MAX_PHOTOS = 8;

async function session(): Promise<{ user: SessionUser; db: NonNullable<Awaited<ReturnType<typeof getServerClient>>> } | null> {
  const user = await getSessionUser();
  const db = await getServerClient();
  return user && db ? { user, db } : null;
}

function columns(f: z.output<typeof fundraiserSchema>) {
  return {
    category_id: f.categoryId,
    title: f.title,
    goal_amount_cents: f.goalReais * 100,
    city: f.city,
    state: f.state,
    story: f.story,
    summary: summaryFrom(f.story),
    objective: f.objective,
  };
}

/** Cria o rascunho. `owner`: id de um cadastro existente, "new" (pessoa física) ou vazio (decide sozinho). */
export async function createFundraiserAction(form: FundraiserForm, owner?: string): Promise<{ ok: true; id: string } | Failure> {
  const parsed = fundraiserSchema.safeParse(form);
  if (!parsed.success) return fail("Confira os campos destacados.", { errors: fieldErrors(fundraiserSchema, form) });
  const s = await session();
  if (!s) return fail("Entre ou crie sua conta para salvar.", { needLogin: true });
  if (!(await rateLimit("fundraiser", 20, 60 * 60 * 1000))) return fail("Muitas arrecadações em pouco tempo. Tente mais tarde.");

  const { owners } = await getFundraiserContext(s.db, s.user.id);
  let orgId = owners.find((o) => o.id === owner)?.id;
  if (!orgId && owner !== "new") {
    const personal = owners.filter((o) => o.type === "pessoa_fisica");
    if (owners.length > personal.length || personal.length > 1) return fail("Quem está pedindo ajuda?", { owners });
    orgId = personal[0]?.id;
  }
  if (!orgId) {
    const name = s.user.name && s.user.name.trim().length >= 2 ? s.user.name.trim().slice(0, 160) : "Responsável";
    const { data, error } = await s.db
      .from("organizations")
      .insert({
        slug: `${slugify(name).slice(0, 60) || "pessoa"}-${randomUUID().slice(0, 6)}`,
        public_name: name,
        type: "pessoa_fisica",
        city: parsed.data.city,
        state: parsed.data.state,
        created_by: s.user.id,
      })
      .select("id")
      .single();
    if (error || !data) return fail(dbErrorMessage(error));
    orgId = data.id as string;
  }

  const { data, error } = await s.db
    .from("campaigns")
    .insert({
      ...columns(parsed.data),
      organization_id: orgId,
      slug: `${slugify(parsed.data.title) || "arrecadacao"}-${randomUUID().slice(0, 6)}`,
      created_by: s.user.id,
    })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorMessage(error));
  await syncBudget(s.db, data.id as string, parsed.data.objective, parsed.data.goalReais * 100);
  revalidatePath("/painel");
  return { ok: true, id: data.id as string };
}

/**
 * O orçamento acompanha a meta enquanto tiver um item só.
 * Quem detalhou vários itens no painel mantém o detalhamento.
 */
async function syncBudget(db: NonNullable<Awaited<ReturnType<typeof getServerClient>>>, id: string, objective: string, cents: number) {
  const { data: items } = await db.from("campaign_expense_budgets").select("id").eq("campaign_id", id);
  if ((items ?? []).length > 1) return;
  const row = { description: objective.slice(0, 500), planned_amount_cents: cents };
  const { error } = items?.[0]
    ? await db.from("campaign_expense_budgets").update(row).eq("id", items[0].id)
    : await db.from("campaign_expense_budgets").insert({ ...row, campaign_id: id, category: "outras" });
  if (error) logger.error("fundraiser.budget_failed", { campaignId: id, code: error.code });
}

export async function updateFundraiserAction(id: string, form: FundraiserForm): Promise<{ ok: true } | Failure> {
  const parsed = fundraiserSchema.safeParse(form);
  if (!parsed.success || !isId(id)) return fail("Confira os campos destacados.", { errors: fieldErrors(fundraiserSchema, form) });
  const s = await session();
  if (!s) return fail(EXPIRED, { needLogin: true });
  const { error, count } = await s.db.from("campaigns").update(columns(parsed.data), { count: "exact" }).eq("id", id);
  if (error) return fail(dbErrorMessage(error));
  if (count === 0) return fail("Esta arrecadação já foi enviada e não pode mais ser editada.");
  await syncBudget(s.db, id, parsed.data.objective, parsed.data.goalReais * 100);
  return { ok: true };
}

export async function addPhotoAction(formData: FormData): Promise<{ ok: true; photo: FundraiserPhoto } | Failure> {
  const id = str(formData, "campaign_id");
  if (!isId(id)) return fail("Arrecadação inválida.");
  const upload = await validateUpload(formData.get("file"), "images");
  if (!upload.ok) return fail(upload.error);
  const s = await session();
  if (!s) return fail(EXPIRED, { needLogin: true });

  const { data: existing } = await s.db.from("campaign_media").select("is_cover, sort_order").eq("campaign_id", id);
  const media = existing ?? [];
  if (media.length >= MAX_PHOTOS) return fail(`Você pode enviar até ${MAX_PHOTOS} fotos.`);
  const { data: campaign } = await s.db.from("campaigns").select("title").eq("id", id).maybeSingle();

  const path = `${id}/${randomUUID()}.${upload.ext}`;
  const { error: upErr } = await s.db.storage.from("campaign-media").upload(path, upload.file, { contentType: upload.file.type, upsert: false });
  if (upErr) return fail("Não conseguimos enviar a foto. Tente de novo.");
  const { data, error } = await s.db
    .from("campaign_media")
    .insert({
      campaign_id: id,
      storage_path: path,
      alt_text: `Foto da arrecadação: ${String(campaign?.title ?? "")}`.slice(0, 300),
      // A tela informa, junto do botão, que enviar a foto confirma a autorização de uso.
      usage_authorized: true,
      is_cover: !media.some((m) => m.is_cover),
      sort_order: Math.max(-1, ...media.map((m) => Number(m.sort_order))) + 1,
    })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorMessage(error));
  return { ok: true, photo: { id: data.id as string, url: mediaUrl(path) } };
}

export async function removePhotoAction(id: string, photoId: string): Promise<{ ok: true } | Failure> {
  if (!isId(id) || !isId(photoId)) return fail("Foto inválida.");
  const s = await session();
  if (!s) return fail(EXPIRED, { needLogin: true });
  // O RLS só apaga a foto de um rascunho do próprio usuário; o arquivo só sai depois dessa confirmação.
  const { data, error } = await s.db.from("campaign_media").delete().eq("id", photoId).eq("campaign_id", id).select("storage_path");
  if (error) return fail(dbErrorMessage(error));
  if (!data?.length) return fail("A foto não pode mais ser removida.");
  try {
    await getAdminClient().storage.from("campaign-media").remove(data.map((d) => d.storage_path as string));
  } catch {
    logger.warn("fundraiser.photo_file_kept", { photoId });
  }
  return { ok: true };
}

/** "Seus dados": identificação, chave PIX, documento e declaração, tudo de uma vez. */
export async function saveIdentityAction(formData: FormData): Promise<{ ok: true } | Failure> {
  const id = str(formData, "campaign_id");
  if (!isId(id)) return fail("Arrecadação inválida.");
  const s = await session();
  if (!s) return fail(EXPIRED, { needLogin: true });

  const { data: campaign } = await s.db.from("campaigns").select("organization_id, city, state").eq("id", id).maybeSingle();
  if (!campaign) return fail("Arrecadação não encontrada.");
  const orgId = campaign.organization_id as string;
  const [{ data: priv }, { count: docCount }] = await Promise.all([
    s.db.from("organization_private_details").select("responsible_cpf, bank_account").eq("organization_id", orgId).maybeSingle(),
    s.db.from("organization_documents").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
  ]);
  if (!priv) return fail("Você não pode alterar este cadastro.");

  const name = str(formData, "name");
  const cpf = onlyDigits(str(formData, "cpf"));
  const pix = str(formData, "pix");
  const phone = str(formData, "phone").slice(0, 30);
  const document = formData.get("document");
  const proof = formData.get("proof");
  const hasFile = (f: unknown): f is File => f instanceof File && f.size > 0;

  const errors: FieldErrors = {};
  if (name.length < 5 || !name.includes(" ")) errors.name = "Informe seu nome completo";
  if (cpf ? !isValidCpf(cpf) : !priv.responsible_cpf) errors.cpf = cpf ? "Este CPF não é válido" : "Informe seu CPF";
  if (pix.length < 5 || pix.length > 120) errors.pix = "Informe a chave PIX";
  if (!hasFile(document) && !docCount) errors.document = "Envie a foto de um documento";
  if (formData.get("declaration") !== "on") errors.declaration = "Marque a declaração para continuar";
  const files: { type: string; file: File; ext: string }[] = [];
  for (const [field, value, type] of [["document", document, "responsible_id"], ["proof", proof, "activity_evidence"]] as const) {
    if (!hasFile(value)) continue;
    const upload = await validateUpload(value, "documents");
    if (upload.ok) files.push({ type, file: upload.file, ext: upload.ext });
    else errors[field] = upload.error;
  }
  if (Object.keys(errors).length > 0) return fail("Confira os campos destacados.", { errors });

  const { error: orgError } = await s.db.from("organizations").update({ public_name: name.slice(0, 160), city: campaign.city, state: campaign.state }).eq("id", orgId);
  if (orgError) return fail(dbErrorMessage(orgError));
  const { error, count } = await s.db
    .from("organization_private_details")
    .update(
      {
        responsible_name: name.slice(0, 160),
        ...(cpf ? { responsible_cpf: cpf } : {}),
        contact_email: s.user.email,
        ...(phone ? { contact_phone: phone } : {}),
        bank_account: { ...((priv.bank_account ?? {}) as Record<string, string>), pix_key: pix },
        independent_declaration_accepted_at: new Date().toISOString(),
      },
      { count: "exact" },
    )
    .eq("organization_id", orgId);
  if (error) return fail(dbErrorMessage(error));
  if (count === 0) return fail("Você não pode alterar este cadastro.");

  for (const f of files) {
    const path = `${orgId}/${randomUUID()}.${f.ext}`;
    const { error: upErr } = await s.db.storage.from("organization-documents").upload(path, f.file, { contentType: f.file.type, upsert: false });
    const { error: docErr } = upErr
      ? { error: upErr }
      : await s.db.from("organization_documents").insert({
          organization_id: orgId,
          document_type: f.type,
          storage_path: path,
          file_name: f.file.name.slice(0, 200) || `documento.${f.ext}`,
          mime_type: f.file.type,
          size_bytes: f.file.size,
          uploaded_by: s.user.id,
        });
    if (docErr) return fail("Seus dados foram salvos, mas o arquivo não foi enviado. Tente de novo.", { errors: { [f.type === "responsible_id" ? "document" : "proof"]: "Envie novamente" } });
  }
  return { ok: true };
}

export async function submitFundraiserAction(id: string): Promise<{ ok: true } | Failure> {
  if (!isId(id)) return fail("Arrecadação inválida.");
  const s = await session();
  if (!s) return fail(EXPIRED, { needLogin: true });
  const { error } = await s.db.rpc("submit_fundraiser", { p_campaign_id: id });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/painel");
  revalidatePath(`/criar-arrecadacao/${id}`);
  return { ok: true };
}
