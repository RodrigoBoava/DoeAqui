import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DashboardShell, StatusBadge, statusLabel } from "@/components/layout/dashboard-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, toDateInput } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { EXPENSE_CATEGORY_LABELS, listCategories, mediaUrl } from "@/server/repositories/public-data";
import {
  addBudgetItemAction,
  createExpenseAction,
  postUpdateAction,
  removeBudgetItemAction,
  requestPayoutAction,
  updateCampaignAction,
  uploadCampaignMediaAction,
} from "../../actions";
import { PANEL_NAV } from "../../nav";
import { CampaignFields } from "../campaign-fields";
import { groupCategories } from "@/lib/categories";

export const metadata: Metadata = { title: "Campanha", robots: { index: false } };

export default function PanelCampaignPage({ params, searchParams }: PageProps<"/painel/campanhas/[id]">) {
  return (
    <DashboardShell title="Organização" nav={PANEL_NAV}>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <Content params={params} />
      </Suspense>
    </DashboardShell>
  );
}

function centsToInput(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/painel/campanhas/${id}`);
  const db = (await getServerClient())!;

  const [{ data: c }, { data: media }, { data: budget }, { data: totals }, { data: expenses }, { data: payouts }, { data: history }, categories] =
    await Promise.all([
      db.from("campaigns").select("*").eq("id", id).maybeSingle(),
      db.from("campaign_media").select("id, storage_path, alt_text, is_cover").eq("campaign_id", id).order("sort_order"),
      db.from("campaign_expense_budgets").select("id, category, description, planned_amount_cents").eq("campaign_id", id).order("created_at"),
      // Somado no banco: a API devolve no máximo 1.000 linhas, e o saldo ficaria errado em campanhas grandes.
      db.rpc("get_campaign_public_stats", { p_campaign_ids: [id] }),
      db.from("expenses").select("id, description, amount_cents, status, expense_date").eq("campaign_id", id).order("created_at", { ascending: false }),
      db.from("beneficiary_payouts").select("id, amount_cents, status, purpose, requested_at, decision_note").eq("campaign_id", id).order("requested_at", { ascending: false }),
      db.from("campaign_status_history").select("from_status, to_status, reason, created_at").eq("campaign_id", id).order("created_at", { ascending: false }),
      listCategories(),
    ]);
  if (!c) notFound();

  const status = c.status as string;
  const isDraft = status === "draft";
  const isLive = ["published", "paused", "completed"].includes(status);
  const stats = ((totals ?? []) as { raised_cents: number; balance_cents: number }[])[0];
  const balance = Number(stats?.balance_cents ?? 0);
  const raised = Number(stats?.raised_cents ?? 0);
  const lastReason = ((history ?? []) as { reason: string | null; to_status: string }[]).find((h) => h.reason);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{c.title as string}</h1>
          {isLive && <Link href={`/campanhas/${c.slug}`} className="text-sm text-hope hover:underline">Ver página pública</Link>}
        </div>
        <StatusBadge status={status} />
      </div>

      {isDraft && lastReason && <Notice tone="warning" title="Ajustes solicitados pela equipe">{lastReason.reason}</Notice>}
      {isDraft && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-hope/30 bg-hope-50 p-5">
          <div>
            <h2 className="text-lg font-bold">Falta pouco para enviar</h2>
            <p className="text-sm text-muted">Siga o passo a passo. Abaixo ficam os ajustes avançados: prazo, excedentes e orçamento detalhado.</p>
          </div>
          <ButtonLink href={`/criar-arrecadacao/${id}`}>Continuar passo a passo</ButtonLink>
        </Card>
      )}
      {["submitted", "under_review", "approved"].includes(status) && <Notice tone="info">Campanha em análise. Edições ficam bloqueadas até a decisão.</Notice>}

      {isLive && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-4"><p className="text-xs text-muted">Doações confirmadas</p><p className="text-xl font-extrabold text-trust">{formatBRL(raised)}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted">Meta</p><p className="text-xl font-extrabold text-trust">{formatBRL(Number(c.goal_amount_cents))}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted">Saldo contábil</p><p className="text-xl font-extrabold text-trust">{formatBRL(balance)}</p></Card>
        </div>
      )}

      {isDraft && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-bold">Dados da campanha</h2>
          <form action={updateCampaignAction} className="mt-4 space-y-4">
            <input type="hidden" name="campaign_id" value={id} />
            <CampaignFields
              categories={groupCategories(categories)}
              d={{
                title: c.title as string,
                summary: c.summary as string,
                category_id: c.category_id as string,
                goal: centsToInput(Number(c.goal_amount_cents)),
                need_description: (c.need_description as string | null) ?? "",
                objective: c.objective as string,
                story: c.story as string,
                city: c.city as string,
                state: c.state as string,
                ends_at: toDateInput(c.ends_at as string | null),
                surplus_policy: c.surplus_policy as string,
              }}
            />
            <Button type="submit" variant="outline">Salvar rascunho</Button>
          </form>
        </Card>
      )}

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-bold">Fotos</h2>
        <p className="mt-1 text-sm text-muted">Use apenas fotos reais, com autorização. A primeira é a capa.</p>
        {(media ?? []).length > 0 && (
          <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {(media ?? []).map((m) => {
              const url = mediaUrl(m.storage_path as string);
              return (
                <li key={m.id as string} className="relative aspect-square overflow-hidden rounded-xl bg-hope-50">
                  {url && <Image src={url} alt={m.alt_text as string} fill sizes="160px" className="object-cover" />}
                  {m.is_cover && <span className="absolute left-1 top-1 rounded bg-white/90 px-1.5 text-[10px] font-bold">CAPA</span>}
                </li>
              );
            })}
          </ul>
        )}
        {isDraft && (
          <form action={uploadCampaignMediaAction} className="mt-4 space-y-3">
            <input type="hidden" name="campaign_id" value={id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="file" label="Imagem (JPG, PNG, WEBP até 4 MB)"><Input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required className="pt-2" /></Field>
              <Field id="alt_text" label="Descrição da imagem" hint="Para leitores de tela. Ex.: Seu João sorrindo no hospital · Mel deitada após o resgate."><Input id="alt_text" name="alt_text" required minLength={3} maxLength={300} /></Field>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="usage_authorized" required className="mt-1 size-4 accent-[var(--color-hope)]" />
              Declaro que a foto é real, não foi gerada nem alterada para enganar, e que tenho autorização para publicá-la.
            </label>
            <Button type="submit" variant="outline">Enviar foto</Button>
          </form>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-bold">Destinação planejada (orçamento)</h2>
        {(budget ?? []).length > 0 ? (
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
            {(budget ?? []).map((b) => (
              <li key={b.id as string} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span><strong>{b.description as string}</strong> · {EXPENSE_CATEGORY_LABELS[b.category as string]}</span>
                <span className="flex items-center gap-3">
                  {formatBRL(Number(b.planned_amount_cents))}
                  {isDraft && (
                    <form action={removeBudgetItemAction}>
                      <input type="hidden" name="campaign_id" value={id} />
                      <input type="hidden" name="item_id" value={b.id as string} />
                      <Button type="submit" variant="ghost" size="sm" aria-label={`Remover ${b.description}`}>Remover</Button>
                    </form>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Nenhum item ainda.</p>
        )}
        {isDraft && (
          <form action={addBudgetItemAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_1fr_auto] sm:items-end">
            <input type="hidden" name="campaign_id" value={id} />
            <ExpenseCategorySelect />
            <Field id="b_description" label="Descrição"><Input id="b_description" name="description" required /></Field>
            <Field id="b_amount" label="Valor (R$)"><Input id="b_amount" name="amount" inputMode="decimal" required /></Field>
            <Button type="submit" variant="outline">Adicionar</Button>
          </form>
        )}
      </Card>

      {isLive && (
        <>
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold">Publicar atualização</h2>
            <form action={postUpdateAction} className="mt-4 space-y-3">
              <input type="hidden" name="campaign_id" value={id} />
              <Field id="u_title" label="Título"><Input id="u_title" name="title" required maxLength={160} /></Field>
              <Field id="u_body" label="Texto"><Textarea id="u_body" name="body" required minLength={10} /></Field>
              <Button type="submit" variant="outline">Publicar</Button>
            </form>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold">Despesas e comprovantes</h2>
            <p className="mt-1 text-sm text-muted">A despesa só entra na prestação de contas depois da conferência da equipe financeira.</p>
            {(expenses ?? []).length > 0 && (
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
                {(expenses ?? []).map((e) => (
                  <li key={e.id as string} className="flex items-center justify-between gap-3 p-3">
                    <span>{e.description as string} · {formatDate(e.expense_date as string)}</span>
                    <span className="flex items-center gap-2">{formatBRL(Number(e.amount_cents))} <StatusBadge status={e.status as string} /></span>
                  </li>
                ))}
              </ul>
            )}
            <form action={createExpenseAction} className="mt-4 space-y-3">
              <input type="hidden" name="campaign_id" value={id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="e_description" label="Descrição"><Input id="e_description" name="description" required /></Field>
                <ExpenseCategorySelect />
                <Field id="e_supplier" label="Fornecedor"><Input id="e_supplier" name="supplier_name" required /></Field>
                <Field id="e_amount" label="Valor (R$)"><Input id="e_amount" name="amount" inputMode="decimal" required /></Field>
                <Field id="e_date" label="Data"><Input id="e_date" name="expense_date" type="date" required /></Field>
                <Field id="e_file" label="Comprovante (PDF/imagem até 4 MB)"><Input id="e_file" name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required className="pt-2" /></Field>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" name="receipt_is_public" className="mt-1 size-4 accent-[var(--color-hope)]" />
                O comprovante não contém dados pessoais (CPF, endereço residencial) e pode ser publicado.
              </label>
              <Button type="submit" variant="outline">Enviar despesa</Button>
            </form>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold">Repasses</h2>
            <p className="mt-1 text-sm text-muted">Saldo contábil disponível: <strong>{formatBRL(balance)}</strong> (descontadas solicitações em aberto no momento do pedido).</p>
            {(payouts ?? []).length > 0 && (
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
                {(payouts ?? []).map((p) => (
                  <li key={p.id as string} className="p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span>{formatBRL(Number(p.amount_cents))} · {formatDateTime(p.requested_at as string)}</span>
                      <StatusBadge status={p.status as string} />
                    </div>
                    <p className="text-muted">{p.purpose as string}</p>
                    {p.decision_note && <p className="text-xs text-muted">Equipe: {p.decision_note as string}</p>}
                  </li>
                ))}
              </ul>
            )}
            <form action={requestPayoutAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <input type="hidden" name="campaign_id" value={id} />
              <Field id="p_amount" label="Valor (R$)"><Input id="p_amount" name="amount" inputMode="decimal" required /></Field>
              <Field id="p_purpose" label="Finalidade"><Input id="p_purpose" name="purpose" required minLength={10} /></Field>
              <Button type="submit" variant="outline">Solicitar</Button>
            </form>
          </Card>
        </>
      )}

      {(history ?? []).length > 0 && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-bold">Histórico</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {((history ?? []) as { from_status: string; to_status: string; reason: string | null; created_at: string }[]).map((h, i) => (
              <li key={i}>
                <span className="text-muted">{formatDateTime(h.created_at)}</span> · {statusLabel(h.from_status)} → <strong>{statusLabel(h.to_status)}</strong>
                {h.reason && <p className="text-muted">{h.reason}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

function ExpenseCategorySelect() {
  return (
    <Field id="category" label="Categoria">
      <Select id="category" name="category" required defaultValue="">
        <option value="" disabled>Selecione</option>
        {Object.entries(EXPENSE_CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
    </Field>
  );
}
