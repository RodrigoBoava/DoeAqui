import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { getPublicClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { DEFAULT_DONATION_SETTINGS, type DonationSettings } from "@/validation/donation";
import { categoryFilterIds } from "@/lib/categories";

/**
 * Leituras públicas. Usa o cliente anônimo (RLS de visitante): só retorna o que
 * qualquer pessoa pode ver. Totais vêm do livro financeiro via RPC.
 * Sem Supabase configurado, retorna listas vazias (nunca dados fictícios).
 */

export interface PublicStats {
  raisedCents: number;
  refundedCents: number;
  netRaisedCents: number;
  feesCents: number;
  expensesCents: number;
  payoutsCents: number;
  adjustmentsCents: number;
  balanceCents: number;
  donationCount: number;
}

export interface CampaignCard {
  id: string;
  slug: string;
  title: string;
  summary: string;
  status: "published" | "paused" | "completed";
  goalCents: number;
  city: string;
  state: string;
  publishedAt: string | null;
  endsAt: string | null;
  category: { slug: string; name: string } | null;
  organization: { slug: string; name: string; verified: boolean } | null;
  coverUrl: string | null;
  coverAlt: string;
  showDonorCount: boolean;
  /** Publicada, dentro do prazo e com o responsável verificado (mesmas regras do banco). */
  acceptingDonations: boolean;
  stats: PublicStats;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  parentId: string | null;
}

const EMPTY_STATS: PublicStats = {
  raisedCents: 0,
  refundedCents: 0,
  netRaisedCents: 0,
  feesCents: 0,
  expensesCents: 0,
  payoutsCents: 0,
  adjustmentsCents: 0,
  balanceCents: 0,
  donationCount: 0,
};

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path || !publicEnv.NEXT_PUBLIC_SUPABASE_URL) return null;
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/campaign-media/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

type Row = Record<string, unknown>;

async function fetchStats(ids: string[]): Promise<Map<string, PublicStats>> {
  const db = getPublicClient();
  const map = new Map<string, PublicStats>();
  if (!db || ids.length === 0) return map;
  const { data, error } = await db.rpc("get_campaign_public_stats", { p_campaign_ids: ids });
  if (error) throw new Error(`Falha ao carregar totais: ${error.message}`);
  for (const r of (data ?? []) as Row[]) {
    map.set(String(r.campaign_id), {
      raisedCents: Number(r.raised_cents),
      refundedCents: Number(r.refunded_cents),
      netRaisedCents: Number(r.net_raised_cents),
      feesCents: Number(r.fees_cents),
      expensesCents: Number(r.expenses_cents),
      payoutsCents: Number(r.payouts_cents),
      adjustmentsCents: Number(r.adjustments_cents),
      balanceCents: Number(r.balance_cents),
      donationCount: Number(r.donation_count),
    });
  }
  return map;
}

const CARD_SELECT = `
  id, slug, title, summary, status, goal_amount_cents, city, state, published_at, ends_at, show_donor_count,
  category:campaign_categories ( slug, name ),
  organization:organizations ( slug, public_name, verification_status ),
  media:campaign_media ( storage_path, alt_text, is_cover, sort_order )
`;

/** Só campanhas de responsáveis visíveis (verificados): sem o cadastro aprovado, o RLS esconde a organização. */
const OPEN_CARD_SELECT = CARD_SELECT.replace("organizations (", "organizations!inner (");

function toCard(r: Row, stats: Map<string, PublicStats>): CampaignCard {
  const media = ((r.media as Row[] | null) ?? []).sort(
    (a, b) => Number(b.is_cover) - Number(a.is_cover) || Number(a.sort_order) - Number(b.sort_order),
  );
  const org = r.organization as Row | null;
  const cat = r.category as Row | null;
  return {
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title),
    summary: String(r.summary),
    status: r.status as CampaignCard["status"],
    goalCents: Number(r.goal_amount_cents),
    city: String(r.city),
    state: String(r.state),
    publishedAt: (r.published_at as string | null) ?? null,
    endsAt: (r.ends_at as string | null) ?? null,
    category: cat ? { slug: String(cat.slug), name: String(cat.name) } : null,
    organization: org
      ? { slug: String(org.slug), name: String(org.public_name), verified: org.verification_status === "approved" }
      : null,
    coverUrl: mediaUrl(media[0]?.storage_path as string | undefined),
    coverAlt: String(media[0]?.alt_text ?? r.title),
    showDonorCount: Boolean(r.show_donor_count),
    acceptingDonations:
      r.status === "published" &&
      (!r.ends_at || new Date(r.ends_at as string) > new Date()) &&
      org?.verification_status === "approved",
    stats: stats.get(String(r.id)) ?? EMPTY_STATS,
  };
}

export interface CampaignFilters {
  q?: string;
  category?: string;
  state?: string;
  status?: "published" | "completed";
  sort?: "relevance" | "recent" | "ending";
  page?: number;
}

export const PAGE_SIZE = 12;

export async function listPublicCampaigns(filters: CampaignFilters = {}) {
  const db = getPublicClient();
  if (!db) return { configured: false as const, items: [] as CampaignCard[], total: 0 };

  const page = Math.max(1, filters.page ?? 1);
  const status = filters.status ?? "published";
  let query = db
    .from("campaigns")
    .select(status === "published" ? OPEN_CARD_SELECT : CARD_SELECT, { count: "exact" })
    .eq("status", status);
  if (status === "published") {
    // O prazo não muda o status sozinho: campanha vencida não deve aparecer como "recebendo doações".
    await connection();
    query = query.or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`);
  }

  if (filters.q) {
    // Título, resumo e cidade (coluna gerada com índice GIN em português, migration 0009).
    query = query.textSearch("search_vector", filters.q, { config: "portuguese", type: "websearch" });
  }
  if (filters.state) query = query.eq("state", filters.state);
  if (filters.category) {
    // Filtrar por uma causa (ex.: Animais) inclui as subcategorias (Cachorros, Gatos…).
    const ids = categoryFilterIds(await listCategories(), filters.category);
    if (ids.length === 0) return { configured: true as const, items: [], total: 0 };
    query = query.in("category_id", ids);
  }

  query =
    filters.sort === "ending"
      ? query.order("ends_at", { ascending: true, nullsFirst: false })
      : query.order("published_at", { ascending: false, nullsFirst: false });

  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(`Falha ao listar campanhas: ${error.message}`);

  const rows = (data ?? []) as unknown as Row[];
  const stats = await fetchStats(rows.map((r) => String(r.id)));
  let items = rows.map((r) => toCard(r, stats));

  // "Relevância": campanhas mais próximas de concluir a meta primeiro, dentro da página.
  if (!filters.sort || filters.sort === "relevance") {
    items = items.sort(
      (a, b) => b.stats.netRaisedCents / b.goalCents - a.stats.netRaisedCents / a.goalCents,
    );
  }
  return { configured: true as const, items, total: count ?? 0 };
}

export async function listCategories(): Promise<Category[]> {
  const db = getPublicClient();
  if (!db) return [];
  const { data, error } = await db
    .from("campaign_categories")
    .select("id, slug, name, description, icon, parent_id")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(`Falha ao listar categorias: ${error.message}`);
  return ((data ?? []) as Row[]).map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: (r.description as string | null) ?? null,
    icon: (r.icon as string | null) ?? null,
    parentId: (r.parent_id as string | null) ?? null,
  }));
}

export async function getPlatformImpact() {
  const db = getPublicClient();
  if (!db) return null;
  const { data, error } = await db.rpc("get_platform_impact");
  if (error) throw new Error(`Falha ao carregar impacto: ${error.message}`);
  const r = ((data ?? []) as Row[])[0];
  if (!r) return null;
  return {
    netRaisedCents: Number(r.net_raised_cents),
    paidDonations: Number(r.paid_donations),
    publishedCampaigns: Number(r.published_campaigns),
    completedCampaigns: Number(r.completed_campaigns),
    approvedOrganizations: Number(r.approved_organizations),
    expensesDocumentedCents: Number(r.expenses_documented_cents),
  };
}

export async function getDonationSettings(): Promise<DonationSettings> {
  const db = getPublicClient();
  if (!db) return DEFAULT_DONATION_SETTINGS;
  const { data } = await db.from("platform_settings").select("key, value").like("key", "donations.%");
  const s = new Map(((data ?? []) as Row[]).map((r) => [String(r.key), r.value]));
  const num = (k: string, d: number) => (typeof s.get(k) === "number" ? (s.get(k) as number) : d);
  const bool = (k: string, d: boolean) => (typeof s.get(k) === "boolean" ? (s.get(k) as boolean) : d);
  const amounts = s.get("donations.suggested_amounts_cents");
  return {
    suggestedAmountsCents: Array.isArray(amounts) ? amounts.map(Number) : DEFAULT_DONATION_SETTINGS.suggestedAmountsCents,
    minAmountCents: num("donations.min_amount_cents", DEFAULT_DONATION_SETTINGS.minAmountCents),
    maxAmountCents: num("donations.max_amount_cents", DEFAULT_DONATION_SETTINGS.maxAmountCents),
    guestEnabled: bool("donations.guest_enabled", false),
    pixEnabled: bool("donations.pix_enabled", true),
    cardEnabled: bool("donations.card_enabled", false),
    recurringEnabled: bool("donations.recurring_enabled", false),
  };
}

export interface CampaignDetail extends CampaignCard {
  story: string;
  needDescription: string | null;
  objective: string;
  surplusPolicy: string;
  startsAt: string | null;
  completedAt: string | null;
  categoryId: string;
  organizationDetail: {
    slug: string;
    name: string;
    type: string;
    city: string;
    state: string;
    description: string | null;
    verifiedAt: string | null;
    website: string | null;
  } | null;
  gallery: { url: string; alt: string }[];
  budget: { category: string; description: string; plannedCents: number }[];
  updates: { id: string; title: string; body: string; createdAt: string }[];
  expenses: {
    id: string;
    description: string;
    category: string;
    amountCents: number;
    date: string;
    supplier: string;
    hasPublicReceipt: boolean;
  }[];
  reports: { id: string; title: string; summary: string | null; publishedAt: string | null; periodEnd: string | null }[];
  donors: { name: string | null; message: string | null; paidAt: string }[];
}

/** Memorizado por requisição: metadados e página usam a mesma leitura. */
export const getPublicCampaign = cache(async (slug: string): Promise<CampaignDetail | null> => {
  const db = getPublicClient();
  if (!db) return null;

  const { data, error } = await db
    .from("campaigns")
    .select(
      `${CARD_SELECT}, story, need_description, objective, surplus_policy, starts_at, completed_at, category_id,
       org:organizations ( slug, public_name, type, city, state, description, verified_at, website, verification_status )`,
    )
    .eq("slug", slug)
    .in("status", ["published", "paused", "completed"])
    .maybeSingle();
  if (error) throw new Error(`Falha ao carregar campanha: ${error.message}`);
  if (!data) return null;

  const r = data as Row;
  const id = String(r.id);
  const [stats, budget, updates, expenses, reports, donors] = await Promise.all([
    fetchStats([id]),
    db.from("campaign_expense_budgets").select("category, description, planned_amount_cents").eq("campaign_id", id).order("sort_order"),
    db.from("campaign_updates").select("id, title, body, created_at").eq("campaign_id", id).eq("is_public", true).order("created_at", { ascending: false }),
    db
      .from("expenses")
      .select("id, description, category, amount_cents, expense_date, supplier_name, receipt_is_public")
      .eq("campaign_id", id)
      .eq("status", "approved")
      .order("expense_date", { ascending: false }),
    db
      .from("reports")
      .select("id, title, summary, published_at, period_end")
      .eq("campaign_id", id)
      .eq("is_public", true)
      .order("published_at", { ascending: false }),
    db.rpc("get_campaign_public_donors", { p_campaign_id: id, p_limit: 12 }),
  ]);

  const card = toCard(r, stats);
  const org = r.org as Row | null;
  const media = ((r.media as Row[] | null) ?? []).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));

  return {
    ...card,
    story: String(r.story),
    needDescription: (r.need_description as string | null) ?? null,
    objective: String(r.objective),
    surplusPolicy: String(r.surplus_policy),
    startsAt: (r.starts_at as string | null) ?? null,
    completedAt: (r.completed_at as string | null) ?? null,
    categoryId: String(r.category_id),
    organizationDetail: org
      ? {
          slug: String(org.slug),
          name: String(org.public_name),
          type: String(org.type),
          city: String(org.city),
          state: String(org.state),
          description: (org.description as string | null) ?? null,
          verifiedAt: (org.verified_at as string | null) ?? null,
          website: (org.website as string | null) ?? null,
        }
      : null,
    gallery: media
      .map((m) => ({ url: mediaUrl(m.storage_path as string), alt: String(m.alt_text) }))
      .filter((m): m is { url: string; alt: string } => Boolean(m.url)),
    budget: ((budget.data ?? []) as Row[]).map((b) => ({
      category: String(b.category),
      description: String(b.description),
      plannedCents: Number(b.planned_amount_cents),
    })),
    updates: ((updates.data ?? []) as Row[]).map((u) => ({
      id: String(u.id),
      title: String(u.title),
      body: String(u.body),
      createdAt: String(u.created_at),
    })),
    expenses: ((expenses.data ?? []) as Row[]).map((e) => ({
      id: String(e.id),
      description: String(e.description),
      category: String(e.category),
      amountCents: Number(e.amount_cents),
      date: String(e.expense_date),
      supplier: String(e.supplier_name),
      hasPublicReceipt: Boolean(e.receipt_is_public),
    })),
    reports: ((reports.data ?? []) as Row[]).map((p) => ({
      id: String(p.id),
      title: String(p.title),
      summary: (p.summary as string | null) ?? null,
      publishedAt: (p.published_at as string | null) ?? null,
      periodEnd: (p.period_end as string | null) ?? null,
    })),
    donors: ((donors.data ?? []) as Row[]).map((d) => ({
      name: (d.display_name as string | null) ?? null,
      message: (d.message as string | null) ?? null,
      paidAt: String(d.paid_at),
    })),
  };
});

export async function listRelatedCampaigns(categoryId: string, excludeId: string) {
  const db = getPublicClient();
  if (!db) return [];
  await connection();
  const { data } = await db
    .from("campaigns")
    .select(OPEN_CARD_SELECT)
    .eq("status", "published")
    .or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`)
    .eq("category_id", categoryId)
    .neq("id", excludeId)
    .order("published_at", { ascending: false })
    .limit(3);
  const rows = (data ?? []) as unknown as Row[];
  const stats = await fetchStats(rows.map((r) => String(r.id)));
  return rows.map((r) => toCard(r, stats));
}

export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  alimentacao: "Alimentação",
  medicamentos: "Medicamentos",
  consultas_veterinarias: "Consultas e exames (médicos ou veterinários)",
  cirurgias: "Cirurgias",
  transporte: "Transporte",
  abrigo: "Moradia e abrigo",
  equipamentos: "Equipamentos",
  materiais: "Materiais",
  castracao: "Castração",
  outras: "Outras despesas",
};

export const ORG_TYPE_LABELS: Record<string, string> = {
  canil: "Canil",
  ong: "ONG",
  protetor_independente: "Protetor(a) independente",
  pessoa_fisica: "Pessoa física",
  outro: "Organização",
};
