import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DashboardShell, StatusBadge, statusLabel } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { EXPENSE_CATEGORY_LABELS, mediaUrl } from "@/server/repositories/public-data";
import { transitionCampaignAction } from "../../actions";
import { ADMIN_NAV } from "../../nav";

export const metadata: Metadata = { title: "Análise de campanha", robots: { index: false } };

const NEXT: Record<string, { v: string; l: string }[]> = {
  submitted: [{ v: "under_review", l: "Iniciar análise" }, { v: "draft", l: "Solicitar alterações" }, { v: "rejected", l: "Reprovar" }],
  under_review: [{ v: "approved", l: "Aprovar" }, { v: "draft", l: "Solicitar alterações" }, { v: "rejected", l: "Reprovar" }],
  approved: [{ v: "published", l: "Publicar" }, { v: "cancelled", l: "Cancelar" }],
  published: [{ v: "paused", l: "Pausar" }, { v: "completed", l: "Encerrar" }, { v: "suspended", l: "Suspender" }, { v: "cancelled", l: "Cancelar" }],
  paused: [{ v: "published", l: "Reativar" }, { v: "completed", l: "Encerrar" }, { v: "suspended", l: "Suspender" }, { v: "cancelled", l: "Cancelar" }],
  suspended: [{ v: "published", l: "Reativar" }, { v: "completed", l: "Encerrar" }, { v: "cancelled", l: "Cancelar" }],
};

export default function CampaignReviewPage({ params, searchParams }: PageProps<"/admin/campanhas/[id]">) {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <Content params={params} />
      </Suspense>
    </DashboardShell>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff(`/admin/campanhas/${id}`);
  const db = (await getServerClient())!;
  const [{ data: c }, { data: media }, { data: budget }, { data: history }] = await Promise.all([
    db.from("campaigns").select("*, organization:organizations(public_name, verification_status)").eq("id", id).maybeSingle(),
    db.from("campaign_media").select("storage_path, alt_text").eq("campaign_id", id).order("sort_order"),
    db.from("campaign_expense_budgets").select("category, description, planned_amount_cents").eq("campaign_id", id),
    db.from("campaign_status_history").select("*").eq("campaign_id", id).order("created_at", { ascending: false }),
  ]);
  if (!c) notFound();
  const org = c.organization as unknown as { public_name: string; verification_status: string } | null;
  const options = NEXT[c.status as string] ?? [];
  const budgetTotal = (budget ?? []).reduce((s, b) => s + Number(b.planned_amount_cents), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{c.title as string}</h1>
          <p className="text-sm text-muted">{org?.public_name} · organização {statusLabel(org?.verification_status ?? "")}</p>
        </div>
        <StatusBadge status={c.status as string} />
      </div>

      {org && org.verification_status !== "approved" && (
        <Notice tone="warning" title="O cadastro do responsável ainda não foi aprovado">
          Você pode analisar a campanha agora, mas ela só pode ser publicada depois.{" "}
          <Link href={`/admin/organizacoes/${c.organization_id as string}`} className="font-semibold underline">Analisar o cadastro de {org.public_name}</Link>
        </Notice>
      )}

      <Card className="space-y-3 p-5 text-sm">
        <p><strong>Meta:</strong> {formatBRL(Number(c.goal_amount_cents))} · <strong>Orçamento detalhado:</strong> {formatBRL(budgetTotal)} {budgetTotal !== Number(c.goal_amount_cents) && <span className="text-danger">(diferente da meta)</span>}</p>
        <p><strong>Local:</strong> {c.city as string}/{c.state as string} · <strong>Encerramento:</strong> {formatDate(c.ends_at as string | null)}</p>
        <p><strong>Resumo:</strong> {c.summary as string}</p>
        {c.need_description && <p><strong>Necessidade:</strong> {c.need_description as string}</p>}
        <p><strong>Objetivo:</strong> {c.objective as string}</p>
        <p className="whitespace-pre-line"><strong>História:</strong> {c.story as string}</p>
        <p><strong>Política de excedentes:</strong> {c.surplus_policy as string}</p>
      </Card>

      <Card className="p-5">
        <h2 className="font-bold">Orçamento</h2>
        <ul className="mt-2 text-sm">
          {(budget ?? []).map((b, i) => <li key={i}>{b.description as string} ({EXPENSE_CATEGORY_LABELS[b.category as string]}): {formatBRL(Number(b.planned_amount_cents))}</li>)}
        </ul>
        <h2 className="mt-4 font-bold">Fotos ({(media ?? []).length})</h2>
        <ul className="mt-2 flex flex-wrap gap-2 text-sm">
          {(media ?? []).map((m, i) => {
            const url = mediaUrl(m.storage_path as string);
            return <li key={i}>{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="text-hope underline">{m.alt_text as string}</a> : (m.alt_text as string)}</li>;
          })}
        </ul>
      </Card>

      {options.length > 0 && (
        <Card className="p-5">
          <h2 className="font-bold">Decisão</h2>
          <form action={transitionCampaignAction} className="mt-4 space-y-3">
            <input type="hidden" name="campaign_id" value={id} />
            <Field id="to_status" label="Ação">
              <Select id="to_status" name="to_status" required defaultValue="">
                <option value="" disabled>Selecione</option>
                {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
              </Select>
            </Field>
            <Field id="reason" label="Justificativa" hint="Obrigatória para reprovar, pedir alterações, pausar, suspender ou cancelar. Visível ao beneficiário.">
              <Textarea id="reason" name="reason" maxLength={4000} />
            </Field>
            <Button type="submit">Registrar</Button>
          </form>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="font-bold">Histórico</h2>
        <ol className="mt-3 space-y-2 text-sm">
          {(history ?? []).map((h) => (
            <li key={h.id as string}>
              <span className="text-muted">{formatDateTime(h.created_at as string)}</span> · {statusLabel(h.from_status as string)} → <strong>{statusLabel(h.to_status as string)}</strong>
              {h.reason && <p className="text-muted">{h.reason as string}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
