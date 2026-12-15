/**
 * Isolamento e privacidade (RLS + GRANTs).
 * Cobre: proteção de documentos, isolamento entre beneficiários e entre doadores,
 * MFA obrigatório para equipe, dados privados nunca públicos.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectDbError } from "./harness";
import { buildWorld, createDonation, type World } from "./world";

let w: World;

beforeAll(async () => {
  w = await buildWorld();
}, 60_000);

afterAll(async () => {
  await w?.db.close();
});

describe("visitante anônimo", () => {
  it("vê campanhas publicadas, mas não rascunhos", async () => {
    const rows = await w.db.as({ kind: "anon" }, async (c) =>
      (await c.query(`select id, title from public.campaigns`)).rows,
    );
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(w.campaignA);
    expect(ids).not.toContain(w.draftCampaignA);
  });

  it("não lê colunas internas (created_by) de campanhas", async () => {
    await expectDbError(
      w.db.attempt({ kind: "anon" }, (c) => c.query(`select created_by from public.campaigns`)),
      "permission denied",
    );
  });

  it("não acessa dados privados, documentos, doações nem o livro financeiro", async () => {
    for (const table of [
      "organization_private_details",
      "organization_documents",
      "donations",
      "financial_ledger",
      "payment_transactions",
      "payment_webhook_events",
      "audit_logs",
      "profiles",
    ]) {
      await expectDbError(
        w.db.attempt({ kind: "anon" }, (c) => c.query(`select * from public.${table}`)),
        "permission denied",
      );
    }
  });

  it("não lê objetos do bucket de documentos", async () => {
    await w.db.admin.query(
      `insert into storage.objects (bucket_id, name) values ('organization-documents', $1)`,
      [`${w.orgA}/cnpj.pdf`],
    );
    await expectDbError(
      w.db.attempt({ kind: "anon" }, (c) => c.query(`select * from storage.objects`)),
      "permission denied",
    );
  });

  it("pode registrar denúncia, sem definir status ou responsável", async () => {
    await w.db.attempt({ kind: "anon" }, (c) =>
      c.query(
        `insert into public.complaints (campaign_id, reason, description) values ($1, 'fraude', 'Descrição da denúncia')`,
        [w.campaignA],
      ),
    );
    await expectDbError(
      w.db.attempt({ kind: "anon" }, (c) =>
        c.query(
          `insert into public.complaints (campaign_id, reason, description, status) values ($1, 'fraude', 'Descrição longa', 'resolved')`,
          [w.campaignA],
        ),
      ),
      "permission denied",
    );
  });
});

describe("isolamento entre beneficiários", () => {
  it("ONG B não vê dados privados da ONG A", async () => {
    const rows = await w.db.as({ kind: "user", id: w.users.ownerB }, async (c) =>
      (await c.query(`select organization_id, cnpj from public.organization_private_details`)).rows,
    );
    expect(rows.map((r) => r.organization_id)).toEqual([w.orgB]);
  });

  it("ONG B não vê documentos da ONG A (tabela e storage)", async () => {
    const docs = await w.db.as({ kind: "user", id: w.users.ownerB }, async (c) =>
      (await c.query(`select organization_id from public.organization_documents`)).rows,
    );
    expect(docs.every((d) => d.organization_id === w.orgB)).toBe(true);

    const objects = await w.db.as({ kind: "user", id: w.users.ownerB }, async (c) =>
      (await c.query(`select name from storage.objects where bucket_id = 'organization-documents'`)).rows,
    );
    expect(objects.find((o) => String(o.name).startsWith(w.orgA))).toBeUndefined();
  });

  it("ONG B não envia arquivo para a pasta da ONG A", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.ownerB }, (c) =>
        c.query(`insert into storage.objects (bucket_id, name) values ('organization-documents', $1)`, [
          `${w.orgA}/invasao.pdf`,
        ]),
      ),
      "row-level security",
    );
  });

  it("ONG B não vê rascunhos nem o livro financeiro da ONG A", async () => {
    const campaigns = await w.db.as({ kind: "user", id: w.users.ownerB }, async (c) =>
      (await c.query(`select id from public.campaigns where id = $1`, [w.draftCampaignA])).rows,
    );
    expect(campaigns).toHaveLength(0);

    const { txId } = await createDonation(w.db, w.campaignA);
    await w.db.as({ kind: "service" }, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    const ledger = await w.db.as({ kind: "user", id: w.users.ownerB }, async (c) =>
      (await c.query(`select id from public.financial_ledger where campaign_id = $1`, [w.campaignA])).rows,
    );
    expect(ledger).toHaveLength(0);
  });

  it("ONG B não edita campanha da ONG A", async () => {
    const result = await w.db.attempt({ kind: "user", id: w.users.ownerB }, (c) =>
      c.query(`update public.campaigns set title = 'Título sequestrado aqui' where id = $1`, [w.draftCampaignA]),
    );
    expect(result.rowCount).toBe(0);
  });

  it("ONG B não solicita repasse da campanha da ONG A", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.ownerB }, (c) =>
        c.query(`select public.request_payout($1, 100, 'Tentativa indevida de repasse')`, [w.campaignA]),
      ),
      "Sem permissão",
    );
  });

  it("beneficiário não altera o próprio status de verificação", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.ownerA }, (c) =>
        c.query(`update public.organizations set verification_status = 'approved' where id = $1`, [w.orgA]),
      ),
      "permission denied",
    );
  });

  it("beneficiário não publica a própria campanha", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.ownerA }, (c) =>
        c.query(`select public.transition_campaign($1, 'published')`, [w.draftCampaignA]),
      ),
      "Apenas a equipe de análise",
    );
  });

  it("nota interna da verificação não chega ao beneficiário", async () => {
    const rows = await w.db.as({ kind: "user", id: w.users.ownerA }, async (c) =>
      (await c.query(`select * from public.get_organization_verification_history($1)`, [w.orgA])).rows,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(Object.keys(rows[0])).not.toContain("internal_note");

    const direct = await w.db.as({ kind: "user", id: w.users.ownerA }, async (c) =>
      (await c.query(`select * from public.organization_verifications`)).rows,
    );
    expect(direct).toHaveLength(0);
  });
});

describe("isolamento entre doadores", () => {
  it("doador vê apenas as próprias doações, transações e recibos", async () => {
    const d1 = await createDonation(w.db, w.campaignA, { donor: w.users.donor1 });
    const d2 = await createDonation(w.db, w.campaignA, { donor: w.users.donor2 });
    await w.db.as({ kind: "service" }, async (c) => {
      await c.query(`select public.apply_payment_update($1, 'paid')`, [d1.txId]);
      await c.query(`select public.apply_payment_update($1, 'paid')`, [d2.txId]);
    });

    const seen = await w.db.as({ kind: "user", id: w.users.donor1 }, async (c) => ({
      donations: (await c.query(`select id from public.donations`)).rows.map((r) => r.id),
      txs: (await c.query(`select donation_id from public.payment_transactions`)).rows.map((r) => r.donation_id),
      receipts: (await c.query(`select donation_id from public.receipts`)).rows.map((r) => r.donation_id),
    }));

    expect(seen.donations).toEqual([d1.donationId]);
    expect(seen.txs).toEqual([d1.donationId]);
    expect(seen.receipts).toEqual([d1.donationId]);
  });

  it("doador não cria doação diretamente (somente o servidor)", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.donor1 }, (c) =>
        c.query(
          `insert into public.donations (campaign_id, donor_name, donor_email, amount_cents, method, idempotency_key)
           values ($1, 'X', 'x@x.com', 1000, 'pix', 'abcdefghijklmnop1234')`,
          [w.campaignA],
        ),
      ),
      "permission denied",
    );
  });

  it("lista pública de doadores respeita o anonimato", async () => {
    const named = await createDonation(w.db, w.campaignB, { anonymous: false, name: "Joana" });
    const anon = await createDonation(w.db, w.campaignB);
    await w.db.as({ kind: "service" }, async (c) => {
      await c.query(`select public.apply_payment_update($1, 'paid')`, [named.txId]);
      await c.query(`select public.apply_payment_update($1, 'paid')`, [anon.txId]);
    });
    const donors = await w.db.as({ kind: "anon" }, async (c) =>
      (await c.query(`select * from public.get_campaign_public_donors($1)`, [w.campaignB])).rows,
    );
    const names = donors.map((d) => d.display_name);
    expect(names).toContain("Joana");
    expect(names).toContain(null);
    expect(Object.keys(donors[0])).not.toContain("donor_email");
  });
});

describe("equipe e MFA", () => {
  it("analista sem MFA (aal1) não decide verificações", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.reviewer, mfa: false }, (c) =>
        c.query(`select public.review_organization($1, 'suspended', 'Motivo do teste')`, [w.orgA]),
      ),
      "com MFA",
    );
  });

  it("admin sem MFA não concede papéis", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.admin, mfa: false }, (c) =>
        c.query(
          `insert into public.user_roles (user_id, role_id, granted_by)
           select $1, id, $2 from public.roles where code = 'finance'`,
          [w.users.donor1, w.users.admin],
        ),
      ),
      "row-level security",
    );
  });

  it("usuário comum não se autoconcede papel", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.donor1, mfa: true }, (c) =>
        c.query(
          `insert into public.user_roles (user_id, role_id, granted_by)
           select $1, id, $1 from public.roles where code = 'admin'`,
          [w.users.donor1],
        ),
      ),
      "row-level security",
    );
  });

  it("concessão de papel por admin com MFA é auditada", async () => {
    await w.db.as({ kind: "user", id: w.users.admin, mfa: true }, (c) =>
      c.query(
        `insert into public.user_roles (user_id, role_id, granted_by)
         select $1, id, $2 from public.roles where code = 'reviewer'`,
        [w.users.donor2, w.users.admin],
      ),
    );
    const { rows } = await w.db.admin.query(
      `select action from public.audit_logs where entity_id = $1 and action = 'role.granted'`,
      [w.users.donor2],
    );
    expect(rows).toHaveLength(1);
  });

  it("logs de auditoria são imutáveis até para o superusuário", async () => {
    await expectDbError(w.db.admin.query(`delete from public.audit_logs`), "imutáveis");
  });
});
