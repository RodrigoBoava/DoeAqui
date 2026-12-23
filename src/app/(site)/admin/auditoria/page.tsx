import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { ADMIN_NAV } from "../nav";

export const metadata: Metadata = { title: "Auditoria", robots: { index: false } };

export default function AuditPage() {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Logs de auditoria</h1>
      <p className="mt-1 text-sm text-muted">Registros imutáveis. Nem administradores podem alterá-los ou excluí-los.</p>
      <Suspense fallback={<Skeleton className="mt-6 h-64" />}>
        <List />
      </Suspense>
    </DashboardShell>
  );
}

async function List() {
  const user = await requireStaff("/admin/auditoria");
  if (!user.roles.includes("admin")) return <Notice tone="info" className="mt-6">Apenas administradores visualizam a auditoria.</Notice>;
  const db = (await getServerClient())!;
  const { data } = await db.from("audit_logs").select("id, action, entity_type, entity_id, actor_user_id, metadata, created_at").order("created_at", { ascending: false }).limit(300);
  return (
    <Card className="mt-6 overflow-x-auto" role="region" aria-label="Registros de auditoria" tabIndex={0}>
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs uppercase text-muted"><tr><th className="p-3">Quando</th><th className="p-3">Ação</th><th className="p-3">Entidade</th><th className="p-3">Por</th><th className="p-3">Detalhes</th></tr></thead>
        <tbody className="divide-y divide-line">
          {(data ?? []).map((l) => (
            <tr key={l.id as string}>
              <td className="p-3 whitespace-nowrap">{formatDateTime(l.created_at as string)}</td>
              <td className="p-3 font-semibold">{l.action as string}</td>
              <td className="p-3 font-mono text-xs">{l.entity_type as string}:{String(l.entity_id ?? "").slice(0, 8)}</td>
              <td className="p-3 font-mono text-xs">{String(l.actor_user_id ?? "sistema").slice(0, 8)}</td>
              <td className="p-3 font-mono text-xs">{JSON.stringify(l.metadata)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
