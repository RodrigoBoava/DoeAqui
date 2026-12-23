import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell, StatusBadge } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Input, Select } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { updatePrivacyRequestAction } from "../actions";
import { ADMIN_NAV } from "../nav";

export const metadata: Metadata = { title: "Pedidos LGPD", robots: { index: false } };

const TYPES: Record<string, string> = {
  access: "Acesso aos dados",
  correction: "Correção",
  deletion: "Eliminação",
  portability: "Portabilidade",
  consent_revocation: "Revogação de consentimento",
  information: "Informações sobre compartilhamento",
};

export default function PrivacyRequestsPage({ searchParams }: PageProps<"/admin/privacidade">) {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Pedidos LGPD</h1>
      <p className="mt-1 text-sm text-muted">
        Solicitações enviadas em “Seus dados (LGPD)”. A resposta ao titular é enviada por fora, no e-mail informado: confirme a identidade antes.
      </p>
      <Suspense fallback={<Skeleton className="mt-6 h-64" />}>
        <div className="mt-6"><FlashMessage searchParams={searchParams} /></div>
        <List />
      </Suspense>
    </DashboardShell>
  );
}

async function List() {
  const user = await requireStaff("/admin/privacidade");
  if (!user.roles.includes("admin")) return <Notice tone="info">Apenas administradores tratam pedidos de titulares.</Notice>;
  const db = (await getServerClient())!;
  const { data } = await db
    .from("privacy_requests")
    .select("id, contact_email, request_type, details, status, response_note, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <div className="space-y-3">
      {(data ?? []).length === 0 && <p className="text-sm text-muted">Nenhum pedido.</p>}
      {(data ?? []).map((r) => (
        <Card key={r.id as string} className="p-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <p className="min-w-0 [overflow-wrap:anywhere]">
              <strong>{TYPES[r.request_type as string] ?? (r.request_type as string)}</strong> · {formatDateTime(r.created_at as string)} · {r.contact_email as string}
            </p>
            <StatusBadge status={r.status as string} />
          </div>
          {r.details && <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]">{r.details as string}</p>}
          <form action={updatePrivacyRequestAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="request_id" value={r.id as string} />
            <label className="sr-only" htmlFor={`st-${r.id}`}>Status</label>
            <Select id={`st-${r.id}`} name="status" defaultValue={r.status === "open" ? "in_progress" : (r.status as string)} className="w-44">
              <option value="in_progress">Em andamento</option>
              <option value="completed">Atendido</option>
              <option value="rejected">Recusado</option>
            </Select>
            <label className="sr-only" htmlFor={`rn-${r.id}`}>Nota</label>
            <Input id={`rn-${r.id}`} name="response_note" placeholder="Nota interna" maxLength={2000} defaultValue={(r.response_note as string) ?? ""} className="min-w-full flex-1 sm:min-w-60" />
            <Button type="submit" size="sm">Salvar</Button>
          </form>
        </Card>
      ))}
    </div>
  );
}
