import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell, StatusBadge } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Input } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { markPayoutPaidAction, requestRefundAction, reviewExpenseAction, reviewPayoutAction } from "../actions";
import { ADMIN_NAV } from "../nav";

export const metadata: Metadata = { title: "Financeiro", robots: { index: false } };

const ISSUE_LABELS: Record<string, string> = {
  paid_without_ledger: "Pago no gateway sem lançamento no livro",
  fee_mismatch: "Taxa divergente",
  refund_mismatch: "Estorno divergente",
  stale_pending: "Pagamento pendente há mais de 2 dias",
};

export default function FinancePage({ searchParams }: PageProps<"/admin/financeiro">) {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Financeiro</h1>
      <p className="mt-1 text-sm text-muted">Aprovações exigem o papel Financeiro. Quem registra ou solicita não pode aprovar.</p>
      <Suspense fallback={<Skeleton className="mt-6 h-96" />}>
        <div className="mt-6"><FlashMessage searchParams={searchParams} /></div>
        <Content />
      </Suspense>
    </DashboardShell>
  );
}

function ConfirmField({ id }: { id: string }) {
  return (
    <Field id={id} label='Digite "CONFIRMO"'>
      <Input id={id} name="confirm" required autoComplete="off" />
    </Field>
  );
}

async function Content() {
  const user = await requireStaff("/admin/financeiro");
  const isFinance = user.roles.includes("finance");
  const db = (await getServerClient())!;

  const [{ data: expenses }, { data: payouts }, { data: issues }, { data: recent }] = await Promise.all([
    db.from("expenses").select("id, campaign_id, description, amount_cents, expense_date, supplier_name, receipt_path, campaign:campaigns(title)").eq("status", "submitted").order("created_at"),
    db.from("beneficiary_payouts").select("id, campaign_id, amount_cents, status, purpose, requested_at, campaign:campaigns(title)").in("status", ["requested", "approved"]).order("requested_at"),
    db.from("reconciliation_issues").select("*").limit(100),
    db.from("payment_transactions").select("donation_id, provider, external_id, status, amount_cents, fee_cents, refunded_cents, updated_at").order("updated_at", { ascending: false }).limit(30),
  ]);

  const receiptLinks = await Promise.all(
    (expenses ?? []).map(async (e) =>
      e.receipt_path ? (await db.storage.from("expense-receipts").createSignedUrl(e.receipt_path as string, 300)).data?.signedUrl ?? null : null,
    ),
  );

  if (!isFinance) {
    return <Notice tone="info">Seu usuário não tem o papel Financeiro. Você pode visualizar os indicadores no dashboard.</Notice>;
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-bold">Despesas aguardando conferência ({(expenses ?? []).length})</h2>
        <div className="mt-3 space-y-3">
          {(expenses ?? []).map((e, i) => (
            <Card key={e.id as string} className="p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <p><strong>{e.description as string}</strong> · {e.supplier_name as string} · {formatDate(e.expense_date as string)}<br /><span className="text-muted">{(e.campaign as unknown as { title: string } | null)?.title}</span></p>
                <p className="text-lg font-extrabold">{formatBRL(Number(e.amount_cents))}</p>
              </div>
              {receiptLinks[i] && <a href={receiptLinks[i]!} target="_blank" rel="noopener noreferrer" className="text-hope underline">Abrir comprovante</a>}
              <form action={reviewExpenseAction} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="expense_id" value={e.id as string} />
                <Field id={`note-${e.id}`} label="Observação" className="min-w-full flex-1 sm:min-w-60"><Input id={`note-${e.id}`} name="note" /></Field>
                <Button type="submit" name="decision" value="approved" size="sm">Aprovar</Button>
                <Button type="submit" name="decision" value="rejected" size="sm" variant="outline">Reprovar</Button>
              </form>
            </Card>
          ))}
          {(expenses ?? []).length === 0 && <p className="text-sm text-muted">Nenhuma despesa pendente.</p>}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold">Repasses ({(payouts ?? []).length})</h2>
        <Notice tone="warning" className="mt-3">
          Transferências automáticas estão desabilitadas. Faça a transferência pela conta institucional e registre aqui com o comprovante.
        </Notice>
        <div className="mt-3 space-y-3">
          {(payouts ?? []).map((p) => (
            <Card key={p.id as string} className="p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <p><strong>{(p.campaign as unknown as { title: string } | null)?.title}</strong> · {formatDateTime(p.requested_at as string)}<br /><span className="text-muted">{p.purpose as string}</span></p>
                <p className="flex items-center gap-2 text-lg font-extrabold">{formatBRL(Number(p.amount_cents))} <StatusBadge status={p.status as string} /></p>
              </div>
              {p.status === "requested" ? (
                <form action={reviewPayoutAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="payout_id" value={p.id as string} />
                  <Field id={`pn-${p.id}`} label="Observação" className="min-w-48 flex-1"><Input id={`pn-${p.id}`} name="note" /></Field>
                  <ConfirmField id={`ca-${p.id}`} />
                  <Button type="submit" name="decision" value="approved" size="sm">Aprovar</Button>
                  <Button type="submit" name="decision" value="rejected" size="sm" variant="outline" formNoValidate>Reprovar</Button>
                </form>
              ) : (
                <form action={markPayoutPaidAction} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                  <input type="hidden" name="payout_id" value={p.id as string} />
                  <input type="hidden" name="campaign_id" value={p.campaign_id as string} />
                  <Field id={`ref-${p.id}`} label="Referência (E2E/TED)"><Input id={`ref-${p.id}`} name="external_reference" required /></Field>
                  <Field id={`proof-${p.id}`} label="Comprovante"><Input id={`proof-${p.id}`} name="file" type="file" accept="application/pdf,image/jpeg,image/png" required className="pt-2" /></Field>
                  <ConfirmField id={`cp-${p.id}`} />
                  <Button type="submit" size="sm">Registrar pagamento</Button>
                </form>
              )}
            </Card>
          ))}
          {(payouts ?? []).length === 0 && <p className="text-sm text-muted">Nenhum repasse pendente.</p>}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold">Conciliação: divergências ({(issues ?? []).length})</h2>
        <Card className="mt-3 divide-y divide-line text-sm">
          {(issues ?? []).length === 0 && <p className="p-4 text-muted">Nenhuma divergência entre gateway e livro.</p>}
          {(issues ?? []).map((i, idx) => (
            <div key={idx} className="flex flex-wrap justify-between gap-2 p-3">
              <span><strong>{ISSUE_LABELS[i.issue as string] ?? (i.issue as string)}</strong> · doação {String(i.donation_id).slice(0, 8)}</span>
              <span>esperado {formatBRL(Number(i.expected_cents))} · livro {formatBRL(Number(i.ledger_cents))}</span>
            </div>
          ))}
        </Card>
        <p className="mt-2 text-xs text-muted">A importação de extrato bancário (OFX/CSV) está prevista; ver docs/FINANCEIRO.md.</p>
      </section>

      <section>
        <h2 className="text-lg font-bold">Últimas transações no gateway</h2>
        <Card className="mt-3 overflow-x-auto" role="region" aria-label="Últimas transações no gateway" tabIndex={0}>
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase text-muted"><tr><th className="p-3">Doação</th><th className="p-3">Gateway</th><th className="p-3">Valor</th><th className="p-3">Taxa</th><th className="p-3">Estornado</th><th className="p-3">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {(recent ?? []).map((t) => (
                <tr key={t.external_id as string}>
                  <td className="p-3 font-mono text-xs">{String(t.donation_id).slice(0, 8)}</td>
                  <td className="p-3">{t.provider as string}</td>
                  <td className="p-3">{formatBRL(Number(t.amount_cents))}</td>
                  <td className="p-3">{formatBRL(Number(t.fee_cents))}</td>
                  <td className="p-3">{formatBRL(Number(t.refunded_cents))}</td>
                  <td className="p-3"><StatusBadge status={t.status as string} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <h2 className="text-lg font-bold">Solicitar estorno</h2>
        <Card className="mt-3 p-4">
          <form action={requestRefundAction} className="grid gap-3 sm:grid-cols-2">
            <Field id="donation_id" label="ID da doação"><Input id="donation_id" name="donation_id" required /></Field>
            <Field id="amount" label="Valor (R$)"><Input id="amount" name="amount" inputMode="decimal" required /></Field>
            <Field id="reason" label="Motivo" className="sm:col-span-2"><Input id="reason" name="reason" required /></Field>
            <ConfirmField id="confirm-refund" />
            <div className="flex items-end"><Button type="submit" variant="danger">Solicitar estorno</Button></div>
          </form>
        </Card>
      </section>
    </div>
  );
}
