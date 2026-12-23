import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildWorld, createDonation, type World } from "./world";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});
afterAll(() => w?.db.close());

const setPix = (org: string, pix: string) =>
  w.db.as({ kind: "user", id: w.users.ownerA }, (c) =>
    c.query(
      `update public.organization_private_details
       set bank_account = jsonb_build_object('bank', '001', 'pix_key', $2::text) where organization_id = $1`,
      [org, pix],
    ),
  );
const status = async (org: string) =>
  (await w.db.admin.query(`select verification_status from public.organizations where id = $1`, [org])).rows[0].verification_status;

describe("dados bancários (migration 0009)", () => {
  it("mudar só o telefone não afeta a aprovação", async () => {
    await w.db.as({ kind: "user", id: w.users.ownerA }, (c) =>
      c.query(`update public.organization_private_details set contact_phone = '15999999999', bank_account = '{"bank":"001","pix_key":""}' where organization_id = $1`, [w.orgA]),
    );
    expect(await status(w.orgA)).toBe("approved");
  });

  it("trocar o PIX exige nova análise, bloqueia repasse e é auditado sem expor o valor", async () => {
    await setPix(w.orgA, "chave-do-golpista");
    expect(await status(w.orgA)).toBe("needs_revalidation");
    await expect(
      w.db.attempt({ kind: "user", id: w.users.ownerA }, (c) =>
        c.query(`select public.request_payout($1, 1, 'Finalidade do repasse')`, [w.campaignA]),
      ),
    ).rejects.toThrow(/não está aprovada/);
    const { rows } = await w.db.admin.query(`select metadata::text from public.audit_logs where action = 'organization.private_details_changed' and entity_id = $1 and metadata ->> 'status' = 'approved'`, [w.orgA]);
    expect(rows).toHaveLength(1);
    expect(rows[0].metadata).not.toContain("golpista");
  });

  it("durante a análise os dados ficam travados", async () => {
    await w.db.as({ kind: "user", id: w.users.ownerA }, (c) => c.query(`select public.submit_organization_for_review($1)`, [w.orgA]));
    await expect(setPix(w.orgA, "outra")).rejects.toThrow(/durante a análise/);
  });
});

describe("estorno recusado pelo gateway", () => {
  it("libera o valor para nova tentativa; só o financeiro pode marcar", async () => {
    const d = await createDonation(w.db, w.campaignB, { amount: 5000 });
    await w.db.as({ kind: "service" }, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [d.txId]));
    const fin = { kind: "user", id: w.users.finance, mfa: true } as const;
    const ask = () => w.db.as(fin, async (c) => (await c.query(`select public.request_refund($1, 5000, 'Pedido do doador') as id`, [d.donationId])).rows[0].id as string);
    const id = await ask();
    await expect(ask()).rejects.toThrow(/acima do disponível/);
    await expect(
      w.db.attempt({ kind: "user", id: w.users.ownerB }, (c) => c.query(`select public.mark_refund_failed($1)`, [id])),
    ).rejects.toThrow(/financeira/);
    await w.db.as(fin, (c) => c.query(`select public.mark_refund_failed($1)`, [id]));
    await expect(ask()).resolves.toBeTruthy();
  });
});

describe("busca pública", () => {
  it("visitante encontra por cidade e por palavra do resumo", async () => {
    const find = (q: string) =>
      w.db.as({ kind: "anon" }, async (c) => (await c.query(`select id from public.campaigns where search_vector @@ websearch_to_tsquery('portuguese', $1)`, [q])).rowCount);
    expect(await find("Sorocaba")).toBe(2);
    expect(await find("ortopédica urgente")).toBe(2);
    expect(await find("inexistente")).toBe(0);
  });
});
