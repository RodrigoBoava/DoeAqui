import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardShell, StatusBadge } from "@/components/layout/dashboard-shell";
import { Card, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { ADMIN_NAV } from "../nav";

export const metadata: Metadata = { title: "Campanhas", robots: { index: false } };

export default function CampaignsAdminPage() {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Campanhas</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-64" />}>
        <List />
      </Suspense>
    </DashboardShell>
  );
}

async function List() {
  await requireStaff("/admin/campanhas");
  const db = (await getServerClient())!;
  // A fila tem consulta própria: com uma lista única limitada, os pedidos novos sumiam a partir de 300 campanhas.
  const list = () => db.from("campaigns").select("id, title, status, goal_amount_cents, updated_at, organization:organizations(public_name)");
  const [{ data: queue }, { data: others }] = await Promise.all([
    list().in("status", ["submitted", "under_review", "approved"]).order("updated_at", { ascending: true }).limit(200),
    list().in("status", ["published", "paused", "suspended", "completed", "rejected", "cancelled"]).order("updated_at", { ascending: false }).limit(300),
  ]);
  const rows = [...(queue ?? []), ...(others ?? [])];
  const order = ["submitted", "under_review", "approved", "published", "paused", "suspended", "completed", "rejected", "cancelled"];
  rows.sort((a, b) => order.indexOf(a.status as string) - order.indexOf(b.status as string));
  return (
    <Card className="mt-6 divide-y divide-line">
      {rows.length === 0 && <p className="p-4 text-sm text-muted">Nenhuma campanha enviada.</p>}
      {rows.map((c) => (
        <Link key={c.id as string} href={`/admin/campanhas/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm hover:bg-offwhite">
          <span>
            <strong className="text-trust">{c.title as string}</strong>
            <span className="text-muted"> · {(c.organization as unknown as { public_name: string } | null)?.public_name} · meta {formatBRL(Number(c.goal_amount_cents))}</span>
          </span>
          <StatusBadge status={c.status as string} />
        </Link>
      ))}
    </Card>
  );
}
