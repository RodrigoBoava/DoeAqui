/**
 * Integridade financeira.
 * Cobre: confirmação de pagamento, webhook duplicado (idempotência), estorno
 * parcial/total, chargeback, transições inválidas, imutabilidade do livro,
 * despesas, repasses, reversões, segregação de funções e transparência.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectDbError } from "./harness";
import { buildWorld, createCampaign, createDonation, publishCampaign, type World } from "./world";

let w: World;

beforeAll(async () => {
  w = await buildWorld();
}, 60_000);

afterAll(async () => {
  await w?.db.close();
});

const svc = { kind: "service" } as const;

async function ledgerFor(campaignId: string) {
  const { rows } = await w.db.admin.query(
    `select entry_type, amount_cents::int as amount, status from public.financial_ledger
     where campaign_id = $1 order by created_at`,
    [campaignId],
  );
  return rows as { entry_type: string; amount: number; status: string }[];
}

async function stats(campaignId: string) {
  const { rows } = await w.db.admin.query(
    `select raised_cents::int as raised, refunded_cents::int as refunded, net_raised_cents::int as net,
            fees_cents::int as fees, expenses_cents::int as expenses, payouts_cents::int as payouts,
            balance_cents::int as balance, donation_count::int as count
     from public.get_campaign_public_stats(array[$1]::uuid[])`,
    [campaignId],
  );
  return rows[0];
}

async function freshCampaign(slug: string) {
  const id = await createCampaign(w.db, w.users.ownerA, w.orgA, w.categoryId, slug);
  await publishCampaign(w.db, w.users.ownerA, w.users.reviewer, id);
  return id;
}

describe("confirmação de pagamento e dupla contabilização", () => {
  it("pagamento confirmado gera doação + taxa no livro e recibo", async () => {
    const campaign = await freshCampaign("pagamento-basico");
    const { txId, donationId } = await createDonation(w.db, campaign, { amount: 10000 });

    const result = await w.db.as(svc, async (c) =>
      (await c.query(`select public.apply_payment_update($1, 'paid', 99, 9901, 'RECEIVED') as r`, [txId])).rows[0].r,
    );
    expect(result.applied).toBe(true);

    expect(await ledgerFor(campaign)).toEqual([
      { entry_type: "donation", amount: 10000, status: "confirmed" },
      { entry_type: "gateway_fee", amount: -99, status: "confirmed" },
    ]);

    const receipt = await w.db.admin.query(`select receipt_number, is_tax_deductible from public.receipts where donation_id = $1`, [donationId]);
    expect(receipt.rows[0].receipt_number).toMatch(/^REC-\d{4}-\d{8}$/);
    expect(receipt.rows[0].is_tax_deductible).toBe(false);

    const s = await stats(campaign);
    expect(s).toMatchObject({ raised: 10000, fees: 99, net: 10000, balance: 9901, count: 1 });
  });

  it("webhook duplicado não contabiliza duas vezes", async () => {
    const campaign = await freshCampaign("webhook-duplicado");
    const { txId } = await createDonation(w.db, campaign, { amount: 5000 });

    for (let i = 0; i < 3; i++) {
      await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid', 50)`, [txId]));
    }
    const ledger = await ledgerFor(campaign);
    expect(ledger.filter((e) => e.entry_type === "donation")).toHaveLength(1);
    expect(ledger.filter((e) => e.entry_type === "gateway_fee")).toHaveLength(1);
    expect((await stats(campaign)).raised).toBe(5000);
  });

  it("chamadas concorrentes (webhook + reconciliação) não duplicam", async () => {
    const campaign = await freshCampaign("concorrencia");
    const { txId } = await createDonation(w.db, campaign, { amount: 7000 });
    await Promise.all(
      Array.from({ length: 5 }, () =>
        w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid', 70)`, [txId])),
      ),
    );
    expect((await ledgerFor(campaign)).filter((e) => e.entry_type === "donation")).toHaveLength(1);
  });

  it("índice único impede segundo lançamento de doação mesmo inserido à mão", async () => {
    const campaign = await freshCampaign("indice-unico");
    const { txId, donationId } = await createDonation(w.db, campaign);
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    await expectDbError(
      w.db.admin.query(
        `insert into public.financial_ledger (campaign_id, entry_type, amount_cents, source, donation_id)
         values ($1, 'donation', 10000, 'manual', $2)`,
        [campaign, donationId],
      ),
      "ledger_one_donation_entry",
    );
  });

  it("transição inválida (pago → pendente) é recusada sem efeito", async () => {
    const campaign = await freshCampaign("transicao-invalida");
    const { txId } = await createDonation(w.db, campaign);
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    const r = await w.db.as(svc, async (c) =>
      (await c.query(`select public.apply_payment_update($1, 'pending') as r`, [txId])).rows[0].r,
    );
    expect(r).toMatchObject({ applied: false, reason: "transition_not_allowed" });
    const { rows } = await w.db.admin.query(`select status from public.payment_transactions where id = $1`, [txId]);
    expect(rows[0].status).toBe("paid");
  });

  it("falha/expiração não gera lançamento", async () => {
    const campaign = await freshCampaign("pagamento-expirado");
    const { txId } = await createDonation(w.db, campaign);
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'expired')`, [txId]));
    expect(await ledgerFor(campaign)).toEqual([]);
  });
});

describe("confirmação falsa de pagamento", () => {
  it("usuário autenticado não chama apply_payment_update", async () => {
    const { txId } = await createDonation(w.db, w.campaignA);
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.donor1 }, (c) =>
        c.query(`select public.apply_payment_update($1, 'paid')`, [txId]),
      ),
      "permission denied",
    );
  });

  it("nem o service_role altera status por UPDATE direto", async () => {
    const { txId, donationId } = await createDonation(w.db, w.campaignA);
    await expectDbError(
      w.db.attempt(svc, (c) => c.query(`update public.donations set status = 'paid' where id = $1`, [donationId])),
      "só muda pelo fluxo de pagamento",
    );
    await expectDbError(
      w.db.attempt(svc, (c) => c.query(`update public.payment_transactions set amount_cents = 1 where id = $1`, [txId])),
      "só mudam pelo fluxo de pagamento",
    );
  });

  it("doação em campanha não publicada é recusada", async () => {
    await expectDbError(createDonation(w.db, w.draftCampaignA), "não está recebendo doações");
  });
});

describe("estornos e chargebacks", () => {
  it("estorno parcial e depois total geram lançamentos corretos e idempotentes", async () => {
    const campaign = await freshCampaign("estorno");
    const { txId, donationId } = await createDonation(w.db, campaign, { amount: 10000 });
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));

    const refundId = await w.db.as({ kind: "user", id: w.users.finance, mfa: true }, async (c) =>
      (await c.query(`select public.request_refund($1, 3000, 'Pedido do doador') as id`, [donationId])).rows[0].id,
    );

    // Gateway confirma 3000 estornados (duas vezes: webhook duplicado)
    for (let i = 0; i < 2; i++) {
      await w.db.as(svc, (c) =>
        c.query(`select public.apply_payment_update($1, 'partially_refunded', null, null, null, 3000)`, [txId]),
      );
    }
    const { rows } = await w.db.admin.query(`select status from public.refunds where id = $1`, [refundId]);
    expect(rows[0].status).toBe("completed");

    await w.db.as(svc, (c) =>
      c.query(`select public.apply_payment_update($1, 'refunded', null, null, null, 10000)`, [txId]),
    );

    const refunds = (await ledgerFor(campaign)).filter((e) => e.entry_type === "refund");
    expect(refunds.map((r) => r.amount)).toEqual([-3000, -7000]);
    expect(await stats(campaign)).toMatchObject({ raised: 10000, refunded: 10000, net: 0, count: 0 });
  });

  it("estorno acima do disponível é recusado", async () => {
    const campaign = await freshCampaign("estorno-excesso");
    const { txId, donationId } = await createDonation(w.db, campaign, { amount: 2000 });
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.finance, mfa: true }, (c) =>
        c.query(`select public.request_refund($1, 2001, 'Teste de excesso')`, [donationId]),
      ),
      "acima do disponível",
    );
  });

  it("chargeback lança o valor restante uma única vez", async () => {
    const campaign = await freshCampaign("chargeback");
    const { txId } = await createDonation(w.db, campaign, { amount: 8000 });
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'charged_back')`, [txId]));
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'charged_back')`, [txId]));
    const cb = (await ledgerFor(campaign)).filter((e) => e.entry_type === "chargeback");
    expect(cb).toEqual([{ entry_type: "chargeback", amount: -8000, status: "confirmed" }]);
  });

  it("analista (reviewer) não solicita estorno — só financeiro", async () => {
    const { donationId } = await createDonation(w.db, w.campaignA);
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.reviewer, mfa: true }, (c) =>
        c.query(`select public.request_refund($1, 100, 'Teste de papel')`, [donationId]),
      ),
      "equipe financeira",
    );
  });
});

describe("imutabilidade do livro financeiro", () => {
  it("lançamento confirmado não pode ser alterado nem excluído (nem por superusuário)", async () => {
    const { rows } = await w.db.admin.query(
      `select id from public.financial_ledger where status = 'confirmed' limit 1`,
    );
    const id = rows[0].id;
    await expectDbError(
      w.db.admin.query(`update public.financial_ledger set amount_cents = 1 where id = $1`, [id]),
      "não podem ser alterados",
    );
    await expectDbError(w.db.admin.query(`delete from public.financial_ledger where id = $1`, [id]), "imutáveis");
    await expectDbError(w.db.admin.query(`truncate public.financial_ledger cascade`), "TRUNCATE bloqueado");
  });

  it("correção por reversão: valor oposto, uma única vez, auditada", async () => {
    const campaign = await freshCampaign("reversao");
    const { txId } = await createDonation(w.db, campaign, { amount: 4000 });
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    const { rows } = await w.db.admin.query(
      `select id from public.financial_ledger where campaign_id = $1 and entry_type = 'donation'`,
      [campaign],
    );
    const fin = { kind: "user", id: w.users.finance, mfa: true } as const;

    await w.db.as(fin, (c) =>
      c.query(`select public.reverse_ledger_entry($1, 'Doação registrada na campanha errada')`, [rows[0].id]),
    );
    expect((await stats(campaign)).balance).toBe(0);

    await expectDbError(
      w.db.attempt(fin, (c) =>
        c.query(`select public.reverse_ledger_entry($1, 'Tentativa de reverter de novo')`, [rows[0].id]),
      ),
      "ledger_one_reversal_per_entry",
    );
    await expectDbError(
      w.db.attempt(fin, (c) => c.query(`select public.reverse_ledger_entry($1, 'curta')`, [rows[0].id])),
      "Justificativa obrigatória",
    );
  });

  it("ninguém (nem financeiro) insere direto no livro pela API", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.finance, mfa: true }, (c) =>
        c.query(
          `insert into public.financial_ledger (campaign_id, entry_type, amount_cents, source)
           values ($1, 'adjustment', 999999, 'x')`,
          [w.campaignA],
        ),
      ),
      "permission denied",
    );
  });
});

describe("despesas", () => {
  async function campaignWithBalance(slug: string, amount: number) {
    const campaign = await freshCampaign(slug);
    const { txId } = await createDonation(w.db, campaign, { amount });
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    return campaign;
  }

  async function submitExpense(campaign: string, amount: number, by: string) {
    return w.db.as({ kind: "user", id: by, mfa: true }, async (c) =>
      (
        await c.query(
          `insert into public.expenses
             (campaign_id, description, category, amount_cents, expense_date, supplier_name,
              receipt_path, status, submitted_by)
           values ($1::uuid, 'Cirurgia ortopédica', 'cirurgias', $2, current_date, 'Clínica Veterinária',
              $1::text || '/nota.pdf', 'submitted', $3) returning id`,
          [campaign, amount, by],
        )
      ).rows[0].id as string,
    );
  }

  it("financeiro aprova despesa enviada pelo beneficiário e o livro registra a saída", async () => {
    const campaign = await campaignWithBalance("despesa-ok", 50000);
    const expense = await submitExpense(campaign, 30000, w.users.ownerA);
    await w.db.as({ kind: "user", id: w.users.finance, mfa: true }, (c) =>
      c.query(`select public.review_expense($1, 'approved')`, [expense]),
    );
    expect(await stats(campaign)).toMatchObject({ expenses: 30000, balance: 20000 });

    // Visível publicamente após aprovação
    const pub = await w.db.as({ kind: "anon" }, async (c) =>
      (await c.query(`select id from public.expenses where campaign_id = $1`, [campaign])).rows,
    );
    expect(pub).toHaveLength(1);
  });

  it("despesa acima do saldo é recusada", async () => {
    const campaign = await campaignWithBalance("despesa-excesso", 1000);
    const expense = await submitExpense(campaign, 5000, w.users.ownerA);
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.finance, mfa: true }, (c) =>
        c.query(`select public.review_expense($1, 'approved')`, [expense]),
      ),
      "Saldo contábil insuficiente",
    );
  });

  it("quem registrou a despesa não pode aprová-la", async () => {
    const campaign = await campaignWithBalance("despesa-autoaprovacao", 9000);
    const expense = await submitExpense(campaign, 1000, w.users.finance);
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.finance, mfa: true }, (c) =>
        c.query(`select public.review_expense($1, 'approved')`, [expense]),
      ),
      "não pode aprová-la",
    );
    await w.db.as({ kind: "user", id: w.users.finance2, mfa: true }, (c) =>
      c.query(`select public.review_expense($1, 'approved')`, [expense]),
    );
  });

  it("admin não aprova despesa (segregação: exige papel financeiro)", async () => {
    const campaign = await campaignWithBalance("despesa-admin", 9000);
    const expense = await submitExpense(campaign, 1000, w.users.ownerA);
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.admin, mfa: true }, (c) =>
        c.query(`select public.review_expense($1, 'approved')`, [expense]),
      ),
      "equipe financeira",
    );
  });

  it("beneficiário não marca despesa como aprovada", async () => {
    const campaign = await campaignWithBalance("despesa-burla", 9000);
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.ownerA }, (c) =>
        c.query(
          `insert into public.expenses (campaign_id, description, category, amount_cents, expense_date,
             supplier_name, status, submitted_by)
           values ($1, 'Ração', 'alimentacao', 100, current_date, 'Loja', 'approved', $2)`,
          [campaign, w.users.ownerA],
        ),
      ),
      "começam como rascunho",
    );
  });
});

describe("repasses", () => {
  async function fundedCampaign(slug: string, amount: number) {
    const campaign = await freshCampaign(slug);
    const { txId } = await createDonation(w.db, campaign, { amount });
    await w.db.as(svc, (c) => c.query(`select public.apply_payment_update($1, 'paid')`, [txId]));
    return campaign;
  }
  const owner = () => ({ kind: "user", id: w.users.ownerA }) as const;
  const fin = () => ({ kind: "user", id: w.users.finance, mfa: true }) as const;

  it("fluxo completo: solicitar → aprovar → registrar pagamento", async () => {
    const campaign = await fundedCampaign("repasse-ok", 20000);
    const payout = await w.db.as(owner(), async (c) =>
      (await c.query(`select public.request_payout($1, 15000, 'Pagamento da cirurgia da Mel') as id`, [campaign])).rows[0].id,
    );

    // Não pode pagar antes de aprovar
    await expectDbError(
      w.db.attempt(fin(), (c) => c.query(`select public.mark_payout_paid($1, 'TED-1', 'x/comprovante.pdf')`, [payout])),
      "precisa estar aprovado",
    );

    await w.db.as(fin(), (c) => c.query(`select public.review_payout($1, 'approved')`, [payout]));
    await w.db.as(fin(), (c) =>
      c.query(`select public.mark_payout_paid($1, 'E2E-123', $2)`, [payout, `${campaign}/comprovante.pdf`]),
    );
    expect(await stats(campaign)).toMatchObject({ payouts: 15000, balance: 5000 });
  });

  it("não permite solicitar além do saldo (considerando solicitações em aberto)", async () => {
    const campaign = await fundedCampaign("repasse-excesso", 10000);
    await w.db.as(owner(), (c) => c.query(`select public.request_payout($1, 8000, 'Primeira solicitação ok')`, [campaign]));
    await expectDbError(
      w.db.attempt(owner(), (c) => c.query(`select public.request_payout($1, 3000, 'Segunda passa do saldo')`, [campaign])),
      "acima do saldo",
    );
  });

  it("beneficiário não aprova o próprio repasse nem insere direto", async () => {
    const campaign = await fundedCampaign("repasse-burla", 10000);
    const payout = await w.db.as(owner(), async (c) =>
      (await c.query(`select public.request_payout($1, 1000, 'Solicitação legítima aqui') as id`, [campaign])).rows[0].id,
    );
    await expectDbError(
      w.db.attempt(owner(), (c) => c.query(`select public.review_payout($1, 'approved')`, [payout])),
      "equipe financeira",
    );
    await expectDbError(
      w.db.attempt(owner(), (c) =>
        c.query(`update public.beneficiary_payouts set status = 'approved' where id = $1`, [payout]),
      ),
      "permission denied",
    );
  });
});

describe("transparência", () => {
  it("estatísticas públicas não incluem campanhas em rascunho", async () => {
    const { rows } = await w.db.as({ kind: "anon" }, (c) =>
      c.query(`select * from public.get_campaign_public_stats(array[$1]::uuid[])`, [w.draftCampaignA]),
    );
    expect(rows).toHaveLength(0);
  });

  it("indicadores gerais vêm do livro real", async () => {
    const { rows } = await w.db.as({ kind: "anon" }, (c) => c.query(`select * from public.get_platform_impact()`));
    expect(Number(rows[0].net_raised_cents)).toBeGreaterThan(0);
    expect(Number(rows[0].approved_organizations)).toBe(2);
  });

  it("painel admin exige equipe com MFA", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.donor1 }, (c) => c.query(`select public.get_admin_dashboard()`)),
      "Sem permissão",
    );
    const r = await w.db.as({ kind: "user", id: w.users.admin, mfa: true }, async (c) =>
      (await c.query(`select public.get_admin_dashboard() as d`)).rows[0].d,
    );
    expect(r.active_campaigns).toBeGreaterThan(0);
  });

  it("conciliação aponta transação paga sem lançamento", async () => {
    // Simula divergência: superusuário força status sem passar pelo fluxo.
    const { txId } = await createDonation(w.db, w.campaignA);
    await w.db.admin.query(`select set_config('app.workflow', 'payment', false)`);
    await w.db.admin.query(`update public.payment_transactions set status = 'paid' where id = $1`, [txId]);
    await w.db.admin.query(`select set_config('app.workflow', '', false)`);
    const { rows } = await w.db.admin.query(
      `select issue from public.reconciliation_issues where payment_transaction_id = $1`,
      [txId],
    );
    expect(rows.map((r) => r.issue)).toContain("paid_without_ledger");
  });
});

describe("eventos de webhook", () => {
  it("o mesmo evento externo não é registrado duas vezes", async () => {
    const insert = () =>
      w.db.as(svc, (c) =>
        c.query(
          `insert into public.payment_webhook_events (provider, external_event_id, event_type, payload_redacted, signature_valid)
           values ('sandbox', 'evt_123', 'PAYMENT_RECEIVED', '{}', true)`,
        ),
      );
    await insert();
    await expectDbError(insert(), "payment_webhook_events_provider_external_event_id_key");
  });
});
