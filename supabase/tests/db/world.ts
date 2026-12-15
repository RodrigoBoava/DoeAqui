/**
 * Monta um "mundo" de teste usando os fluxos reais do sistema
 * (cadastro → documentos → análise → campanha → publicação).
 * Os dados existem apenas no banco temporário de teste.
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { createTestDb, type TestDb } from "./harness";

export interface World {
  db: TestDb;
  users: Record<
    "admin" | "reviewer" | "finance" | "finance2" | "ownerA" | "ownerB" | "donor1" | "donor2",
    string
  >;
  orgA: string;
  orgB: string;
  campaignA: string;
  campaignB: string;
  draftCampaignA: string;
  categoryId: string;
}

async function createOrganization(db: TestDb, owner: string, slug: string): Promise<string> {
  return db.as({ kind: "user", id: owner }, async (c) => {
    const { rows } = await c.query(
      `insert into public.organizations (slug, public_name, type, city, state, created_by)
       values ($1, $2, 'ong', 'Sorocaba', 'SP', $3) returning id`,
      [slug, `Organização ${slug}`, owner],
    );
    const id = rows[0].id as string;
    await c.query(
      `update public.organization_private_details
       set cnpj = '11222333000181', legal_name = 'Razão Social Teste', bank_account = '{"bank":"001"}'
       where organization_id = $1`,
      [id],
    );
    await c.query(
      `insert into public.organization_documents
         (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
       values ($1::uuid, 'cnpj_card', $1::text || '/' || gen_random_uuid() || '.pdf', 'cnpj.pdf', 'application/pdf', 1000, $2)`,
      [id, owner],
    );
    await c.query(`select public.submit_organization_for_review($1)`, [id]);
    return id;
  });
}

async function approveOrganization(db: TestDb, reviewer: string, orgId: string) {
  await db.as({ kind: "user", id: reviewer, mfa: true }, async (c) => {
    await c.query(`select public.review_organization($1, 'under_review')`, [orgId]);
    await c.query(`select public.review_organization($1, 'approved', null, 'Documentação conferida')`, [orgId]);
  });
}

export async function createCampaign(
  db: TestDb,
  owner: string,
  orgId: string,
  categoryId: string,
  slug: string,
): Promise<string> {
  return db.as({ kind: "user", id: owner }, async (c) => {
    const { rows } = await c.query(
      `insert into public.campaigns
        (slug, organization_id, category_id, title, summary, story, need_description, objective,
         goal_amount_cents, city, state, created_by)
       values ($1, $2, $3, 'Cirurgia para a cadela Mel', 'Mel precisa de uma cirurgia ortopédica urgente.',
         repeat('História detalhada da campanha. ', 5), 'Cirurgia ortopédica e pós-operatório.',
         'Custear cirurgia e medicamentos.', 500000, 'Sorocaba', 'SP', $4)
       returning id`,
      [slug, orgId, categoryId, owner],
    );
    const id = rows[0].id as string;
    await c.query(
      `insert into public.campaign_media (campaign_id, storage_path, alt_text, usage_authorized, is_cover)
       values ($1::uuid, $1::text || '/foto.jpg', 'Foto da Mel', true, true)`,
      [id],
    );
    await c.query(
      `insert into public.campaign_expense_budgets (campaign_id, category, description, planned_amount_cents)
       values ($1, 'cirurgias', 'Cirurgia ortopédica', 400000)`,
      [id],
    );
    return id;
  });
}

export async function publishCampaign(db: TestDb, owner: string, reviewer: string, campaignId: string) {
  await db.as({ kind: "user", id: owner }, (c) =>
    c.query(`select public.submit_campaign_for_review($1)`, [campaignId]),
  );
  await db.as({ kind: "user", id: reviewer, mfa: true }, async (c) => {
    await c.query(`select public.transition_campaign($1, 'under_review')`, [campaignId]);
    await c.query(`select public.transition_campaign($1, 'approved')`, [campaignId]);
    await c.query(`select public.transition_campaign($1, 'published')`, [campaignId]);
  });
}

/** Cria doação + transação como o servidor faria (service_role). */
export async function createDonation(
  db: TestDb,
  campaignId: string,
  opts: { donor?: string; amount?: number; anonymous?: boolean; name?: string } = {},
): Promise<{ donationId: string; txId: string; externalId: string }> {
  const amount = opts.amount ?? 10000;
  const externalId = `pay_${randomUUID().slice(0, 8)}`;
  return db.as({ kind: "service" }, async (c: pg.Client) => {
    const { rows } = await c.query(
      `insert into public.donations
        (campaign_id, donor_user_id, donor_name, donor_email, public_display_name,
         is_public_anonymous, amount_cents, method, idempotency_key)
       values ($1, $2, 'Doador Teste', 'doador@teste.local', $3, $4, $5, 'pix', $6)
       returning id`,
      [
        campaignId,
        opts.donor ?? null,
        opts.anonymous === false ? (opts.name ?? "Maria") : null,
        opts.anonymous !== false,
        amount,
        randomUUID(),
      ],
    );
    const donationId = rows[0].id as string;
    const tx = await c.query(
      `insert into public.payment_transactions
        (donation_id, provider, environment, external_id, method, amount_cents, status)
       values ($1, 'sandbox', 'sandbox', $2, 'pix', $3, 'created') returning id`,
      [donationId, externalId, amount],
    );
    return { donationId, txId: tx.rows[0].id as string, externalId };
  });
}

export async function buildWorld(): Promise<World> {
  const db = await createTestDb();
  const users = {
    admin: await db.createUser("admin@teste.local", ["admin"]),
    reviewer: await db.createUser("analista@teste.local", ["reviewer"]),
    finance: await db.createUser("financeiro@teste.local", ["finance"]),
    finance2: await db.createUser("financeiro2@teste.local", ["finance"]),
    ownerA: await db.createUser("ong-a@teste.local"),
    ownerB: await db.createUser("ong-b@teste.local"),
    donor1: await db.createUser("doador1@teste.local"),
    donor2: await db.createUser("doador2@teste.local"),
  };

  const { rows } = await db.admin.query(
    `select id from public.campaign_categories where slug = 'cirurgias'`,
  );
  const categoryId = rows[0].id as string;

  const orgA = await createOrganization(db, users.ownerA, "ong-a");
  const orgB = await createOrganization(db, users.ownerB, "ong-b");
  await approveOrganization(db, users.reviewer, orgA);
  await approveOrganization(db, users.reviewer, orgB);

  const campaignA = await createCampaign(db, users.ownerA, orgA, categoryId, "campanha-a");
  const campaignB = await createCampaign(db, users.ownerB, orgB, categoryId, "campanha-b");
  const draftCampaignA = await createCampaign(db, users.ownerA, orgA, categoryId, "rascunho-a");
  await publishCampaign(db, users.ownerA, users.reviewer, campaignA);
  await publishCampaign(db, users.ownerB, users.reviewer, campaignB);

  return { db, users, orgA, orgB, campaignA, campaignB, draftCampaignA, categoryId };
}
