/** Regressões da segunda auditoria (migration 0010). Cada teste falhava antes da correção. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildWorld, createDonation, type World } from "./world";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});
afterAll(() => w?.db.close());

const user = (id: string, mfa = false) => ({ kind: "user", id, mfa }) as const;
const orgStatus = async (id: string) =>
  (await w.db.admin.query(`select verification_status from public.organizations where id = $1`, [id])).rows[0].verification_status;

async function fund(campaign: string, amount = 100_000) {
  const d = await createDonation(w.db, campaign, { amount });
  await w.db.as({ kind: "service" }, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [d.txId]));
  return d;
}
const requestPayout = (campaign: string, owner: string, cents: number) =>
  w.db.as(user(owner), async (c) =>
    (await c.query(`select public.request_payout($1, $2, 'Pagamento da cirurgia') as id`, [campaign, cents])).rows[0].id as string);
const changePix = (org: string, owner: string, pix: string) =>
  w.db.as(user(owner), (c) =>
    c.query(`update public.organization_private_details set bank_account = jsonb_build_object('bank','001','pix_key',$2::text) where organization_id = $1`, [org, pix]));

describe("repasses", () => {
  it("repasse aprovado que não pôde ser transferido pode ser cancelado e libera o saldo", async () => {
    await fund(w.campaignB);
    const id = await requestPayout(w.campaignB, w.users.ownerB, 100_000);
    await w.db.as(user(w.users.finance, true), (c) => c.query(`select public.review_payout($1, 'approved')`, [id]));
    await expect(requestPayout(w.campaignB, w.users.ownerB, 1000)).rejects.toThrow(/acima do saldo/);
    await expect(
      w.db.attempt(user(w.users.ownerB), (c) => c.query(`select public.cancel_payout($1, 'Quero cancelar o repasse')`, [id])),
    ).rejects.toThrow(/financeira/);
    await w.db.as(user(w.users.finance, true), (c) => c.query(`select public.cancel_payout($1, 'Banco recusou a transferência')`, [id]));
    await expect(requestPayout(w.campaignB, w.users.ownerB, 1000)).resolves.toBeTruthy();
  });

  it("não aprova repasse se os dados bancários mudaram depois do pedido", async () => {
    await fund(w.campaignA);
    const id = await requestPayout(w.campaignA, w.users.ownerA, 5000);
    await changePix(w.orgA, w.users.ownerA, "chave-trocada");
    expect(await orgStatus(w.orgA)).toBe("needs_revalidation");
    await expect(
      w.db.attempt(user(w.users.finance, true), (c) => c.query(`select public.review_payout($1, 'approved')`, [id])),
    ).rejects.toThrow(/não está aprovada/);
  });
});

describe("campanha de beneficiário sem verificação válida", () => {
  it("não recebe novas doações, mas confirma as que já estavam em andamento", async () => {
    // orgA está em revalidação (teste anterior); campanha B serve para o caso em andamento.
    await expect(createDonation(w.db, w.campaignA)).rejects.toThrow(/verificação/);
    const inFlight = await createDonation(w.db, w.campaignB);
    await w.db.as(user(w.users.reviewer, true), (c) => c.query(`select public.review_organization($1, 'suspended', 'Denúncia em apuração')`, [w.orgB]));
    await expect(createDonation(w.db, w.campaignB)).rejects.toThrow(/verificação/);
    const { rows } = await w.db.as({ kind: "service" }, (c) => c.query(`select public.apply_payment_update($1, 'paid') as r`, [inFlight.txId]));
    expect(rows[0].r.applied).toBe(true);
  });
});

describe("identidade e comprovantes", () => {
  it("trocar o nome público de um cadastro aprovado exige nova análise e fica auditado", async () => {
    const x = await buildWorld();
    try {
      const own = user(x.users.ownerA);
      await x.db.as(own, (c) => c.query(`update public.organizations set description = 'Nova descrição' where id = $1`, [x.orgA]));
      const st = async () => (await x.db.admin.query(`select verification_status s from public.organizations where id = $1`, [x.orgA])).rows[0].s;
      expect(await st()).toBe("approved");
      await x.db.as(own, (c) => c.query(`update public.organizations set public_name = 'Hospital Famoso' where id = $1`, [x.orgA]));
      expect(await st()).toBe("needs_revalidation");
      const log = await x.db.admin.query(`select 1 from public.audit_logs where action = 'organization.public_name_changed' and entity_id = $1`, [x.orgA]);
      expect(log.rowCount).toBe(1);

      // Comprovante de outra campanha não pode ser anexado (a rota pública assina o caminho gravado).
      const expense = (path: string) =>
        x.db.attempt(user(x.users.ownerB), (c) =>
          c.query(
            `insert into public.expenses (campaign_id, description, category, amount_cents, expense_date, supplier_name, receipt_path, receipt_is_public, status, submitted_by)
             values ($1, 'Consulta', 'cirurgias', 100, current_date, 'Clínica', $2, true, 'submitted', $3)`,
            [x.campaignB, path, x.users.ownerB]));
      await expect(expense(`${x.campaignA}/${randomUUID()}.pdf`)).rejects.toThrow(/comprovante/i);
      await expect(expense(`${x.campaignB}/${randomUUID()}.pdf`)).resolves.toBeTruthy();
    } finally {
      await x.db.close();
    }
  });
});

describe("configurações e limite de tentativas", () => {
  it("mudança de configuração da plataforma fica auditada", async () => {
    await w.db.as(user(w.users.admin, true), (c) => c.query(`update public.platform_settings set value = 'true' where key = 'donations.guest_enabled'`));
    const { rows } = await w.db.admin.query(`select actor_user_id, metadata from public.audit_logs where action = 'settings.changed'`);
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_user_id).toBe(w.users.admin);
    expect(rows[0].metadata.key).toBe("donations.guest_enabled");
  });

  it("limite é compartilhado, atômico e só o servidor usa", async () => {
    const hit = () => w.db.as({ kind: "service" }, async (c) => (await c.query(`select public.consume_rate_limit('signin:teste', 3, 60) as ok`)).rows[0].ok as boolean);
    const results = await Promise.all(Array.from({ length: 6 }, hit));
    expect(results.filter(Boolean)).toHaveLength(3);
    for (const actor of [{ kind: "anon" } as const, user(w.users.donor1)]) {
      await expect(w.db.attempt(actor, (c) => c.query(`select public.consume_rate_limit('x', 1, 60)`))).rejects.toThrow(/permission denied/);
    }
  });
});
