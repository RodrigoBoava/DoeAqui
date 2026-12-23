import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardShell, StatusBadge } from "@/components/layout/dashboard-shell";
import { Card, Skeleton } from "@/components/ui/primitives";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { ORG_TYPE_LABELS } from "@/server/repositories/public-data";
import { ADMIN_NAV } from "../nav";

export const metadata: Metadata = { title: "Beneficiários", robots: { index: false } };

export default function OrgsAdminPage() {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Beneficiários</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-64" />}>
        <List />
      </Suspense>
    </DashboardShell>
  );
}

async function List() {
  await requireStaff("/admin/organizacoes");
  const db = (await getServerClient())!;
  // Consultas separadas: com uma lista única limitada, os pedidos novos sumiam da fila a partir de 200 cadastros.
  const list = () => db.from("organizations").select("id, public_name, type, city, state, verification_status, updated_at");
  const [{ data: queue }, { data: others }] = await Promise.all([
    list().in("verification_status", ["submitted", "under_review"]).order("updated_at", { ascending: true }).limit(200),
    list().in("verification_status", ["approved", "rejected", "suspended", "expired", "needs_revalidation"]).order("updated_at", { ascending: false }).limit(200),
  ]);
  return (
    <>
      <OrgTable items={queue ?? []} title="Fila de análise" />
      <OrgTable items={others ?? []} title="Demais" />
    </>
  );
}

type OrgRow = Record<string, unknown>;

function OrgTable({ items, title }: { items: OrgRow[]; title: string }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-bold">{title} ({items.length})</h2>
      <Card className="mt-3 divide-y divide-line">
        {items.length === 0 && <p className="p-4 text-sm text-muted">Nada aqui.</p>}
        {items.map((o) => (
          <Link key={o.id as string} href={`/admin/organizacoes/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm hover:bg-offwhite">
            <span><strong className="text-trust">{o.public_name as string}</strong> · {ORG_TYPE_LABELS[o.type as string]} · {o.city as string}/{o.state as string}</span>
            <span className="flex items-center gap-3 text-xs text-muted">{formatDateTime(o.updated_at as string)} <StatusBadge status={o.verification_status as string} /></span>
          </Link>
        ))}
      </Card>
    </section>
  );
}
