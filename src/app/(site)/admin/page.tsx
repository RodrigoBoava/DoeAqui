import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { ADMIN_NAV } from "./nav";

export const metadata: Metadata = { title: "Administração", robots: { index: false } };

export default function AdminPage() {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Dashboard</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-64" />}>
        <Metrics />
      </Suspense>
    </DashboardShell>
  );
}

async function Metrics() {
  const user = await requireStaff("/admin");
  const db = (await getServerClient())!;
  const { data } = await db.rpc("get_admin_dashboard");
  const d = (data ?? {}) as Record<string, number>;
  const items = [
    { label: "Doações confirmadas", value: formatBRL(Number(d.confirmed_donations_cents ?? 0)), href: "/admin/financeiro" },
    { label: "Campanhas ativas", value: d.active_campaigns, href: "/admin/campanhas" },
    { label: "Campanhas aguardando análise", value: d.campaigns_awaiting_review, href: "/admin/campanhas", alert: true },
    { label: "Beneficiários aguardando verificação", value: d.organizations_awaiting_review, href: "/admin/organizacoes", alert: true },
    { label: "Despesas pendentes", value: d.expenses_pending, href: "/admin/financeiro", alert: true },
    { label: "Repasses pendentes", value: d.payouts_pending, href: "/admin/financeiro", alert: true },
    { label: "Estornos", value: formatBRL(Number(d.refunds_cents ?? 0)), href: "/admin/financeiro" },
    { label: "Chargebacks", value: formatBRL(Number(d.chargebacks_cents ?? 0)), href: "/admin/financeiro" },
    { label: "Divergências de conciliação", value: d.reconciliation_issues, href: "/admin/financeiro", alert: true },
    { label: "Denúncias abertas", value: d.open_complaints, href: "/admin/denuncias", alert: true },
  ];
  return (
    <>
      <p className="mt-1 text-sm text-muted">Papéis: {user.roles.join(", ")} · indicadores calculados a partir dos dados reais.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => (
          <Link key={i.label} href={i.href}>
            <Card className={`p-4 transition-shadow hover:shadow-[var(--shadow-raised)] ${i.alert && Number(i.value) > 0 ? "border-warmth" : ""}`}>
              <p className="text-xs text-muted">{i.label}</p>
              <p className="mt-1 text-2xl font-extrabold text-trust">{i.value ?? 0}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
