import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mediaUrl } from "@/server/repositories/public-data";
import type { FundraiserForm } from "@/validation/fundraiser";

/** Leituras do assistente, sempre com a sessão do usuário (o RLS decide o que ele vê). */

export interface FundraiserPhoto {
  id: string;
  url: string | null;
}

export interface FundraiserDraft {
  id: string;
  slug: string;
  status: string;
  form: FundraiserForm;
  photos: FundraiserPhoto[];
  /** Último pedido de ajuste da equipe, se houver. */
  reviewMessage: string | null;
  owner: {
    organizationId: string;
    name: string;
    type: string;
    status: string;
    message: string | null;
    /** Cadastro já aprovado ou em análise: não há nada a preencher. */
    ready: boolean;
    /** Pessoa física ou protetor (CPF). Instituições completam o cadastro no painel. */
    byCpf: boolean;
    responsibleName: string;
    hasCpf: boolean;
    pixKey: string;
    declared: boolean;
    documents: { id: string; type: string; name: string }[];
    complete: boolean;
  };
}

type Row = Record<string, unknown>;

export async function getFundraiserDraft(db: SupabaseClient, id: string): Promise<FundraiserDraft | null> {
  const { data: c } = await db
    .from("campaigns")
    .select("id, slug, status, title, goal_amount_cents, category_id, city, state, story, objective, organization_id, organization:organizations(public_name, type, verification_status)")
    .eq("id", id)
    .maybeSingle();
  if (!c) return null;
  const orgId = c.organization_id as string;

  // Campanha pública de outra pessoa também é legível: só quem é membro usa o assistente.
  const { data: priv } = await db
    .from("organization_private_details")
    .select("responsible_name, responsible_cpf, cnpj, bank_account, independent_declaration_accepted_at")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!priv) return null;

  const [{ data: media }, { data: docs }, { data: history }, { data: verification }] = await Promise.all([
    db.from("campaign_media").select("id, storage_path").eq("campaign_id", id).order("is_cover", { ascending: false }).order("sort_order"),
    db.from("organization_documents").select("id, document_type, file_name").eq("organization_id", orgId).order("created_at"),
    db.from("campaign_status_history").select("reason, to_status").eq("campaign_id", id).order("created_at", { ascending: false }).limit(1),
    db.rpc("get_organization_verification_history", { p_organization_id: orgId }),
  ]);

  const org = c.organization as unknown as { public_name: string; type: string; verification_status: string };
  const bank = (priv.bank_account ?? {}) as Record<string, string>;
  const byCpf = org.type === "pessoa_fisica" || org.type === "protetor_independente";
  const documents = ((docs ?? []) as Row[]).map((d) => ({ id: String(d.id), type: String(d.document_type), name: String(d.file_name) }));
  const ready = ["approved", "submitted", "under_review"].includes(org.verification_status);
  const declared = Boolean(priv.independent_declaration_accepted_at);
  const last = (history ?? [])[0];
  const lastVerification = ((verification ?? []) as { message_to_beneficiary: string | null }[])[0];

  return {
    id,
    slug: String(c.slug),
    status: String(c.status),
    form: {
      categoryId: String(c.category_id),
      title: String(c.title),
      goalReais: Math.round(Number(c.goal_amount_cents) / 100),
      city: String(c.city),
      state: String(c.state),
      story: String(c.story),
      objective: String(c.objective),
    },
    photos: ((media ?? []) as Row[]).map((m) => ({ id: String(m.id), url: mediaUrl(m.storage_path as string) })),
    reviewMessage: last?.to_status === "draft" ? ((last.reason as string | null) ?? null) : null,
    owner: {
      organizationId: orgId,
      name: org.public_name,
      type: org.type,
      status: org.verification_status,
      message: ready ? null : (lastVerification?.message_to_beneficiary ?? null),
      ready,
      byCpf,
      responsibleName: (priv.responsible_name as string | null) ?? "",
      hasCpf: Boolean(priv.responsible_cpf),
      pixKey: bank.pix_key ?? "",
      declared,
      documents,
      complete: ready || (documents.length > 0 && (byCpf ? Boolean(priv.responsible_cpf) && declared : Boolean(priv.cnpj))),
    },
  };
}

export interface FundraiserOwner {
  id: string;
  name: string;
  type: string;
}

/** Cadastros pelos quais o usuário pode arrecadar, e rascunhos em aberto. */
export async function getFundraiserContext(db: SupabaseClient, userId: string) {
  const { data } = await db
    .from("organization_members")
    .select("member_role, organization:organizations(id, public_name, type, verification_status, campaigns(id, title, status, updated_at))")
    .eq("user_id", userId);
  type Org = { id: string; public_name: string; type: string; verification_status: string; campaigns: { id: string; title: string; status: string; updated_at: string }[] };
  const orgs = (data ?? []).map((m) => m.organization as unknown as Org).filter(Boolean);
  const owners: FundraiserOwner[] = orgs
    .filter((o) => o.verification_status !== "suspended")
    .map((o) => ({ id: o.id, name: o.public_name, type: o.type }));
  const drafts = orgs
    .flatMap((o) => o.campaigns)
    .filter((c) => c.status === "draft")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((c) => ({ id: c.id, title: c.title }));
  return { owners, drafts };
}
