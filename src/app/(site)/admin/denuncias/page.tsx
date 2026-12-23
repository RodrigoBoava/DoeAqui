import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardShell, StatusBadge } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Input, Select } from "@/components/ui/form";
import { Card, Skeleton } from "@/components/ui/primitives";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { updateComplaintAction } from "../actions";
import { ADMIN_NAV } from "../nav";

export const metadata: Metadata = { title: "Denúncias", robots: { index: false } };

export default function ComplaintsPage({ searchParams }: PageProps<"/admin/denuncias">) {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <h1 className="text-2xl font-extrabold">Denúncias</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-64" />}>
        <div className="mt-6"><FlashMessage searchParams={searchParams} /></div>
        <List />
      </Suspense>
    </DashboardShell>
  );
}

async function List() {
  await requireStaff("/admin/denuncias");
  const db = (await getServerClient())!;
  const { data } = await db
    .from("complaints")
    .select("id, reason, description, reporter_email, status, created_at, resolution_note, campaign:campaigns(id, title)")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <div className="space-y-3">
      {(data ?? []).length === 0 && <p className="text-sm text-muted">Nenhuma denúncia.</p>}
      {(data ?? []).map((c) => {
        const campaign = c.campaign as unknown as { id: string; title: string } | null;
        return (
          <Card key={c.id as string} className="p-4 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <p><strong>{c.reason as string}</strong> · {formatDateTime(c.created_at as string)}{campaign && <> · <Link href={`/admin/campanhas/${campaign.id}`} className="text-hope underline">{campaign.title}</Link></>}</p>
              <StatusBadge status={c.status as string} />
            </div>
            <p className="mt-2 whitespace-pre-line">{c.description as string}</p>
            {c.reporter_email && <p className="mt-1 text-muted [overflow-wrap:anywhere]">Retorno para: {c.reporter_email as string}</p>}
            <form action={updateComplaintAction} className="mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="complaint_id" value={c.id as string} />
              <label className="sr-only" htmlFor={`st-${c.id}`}>Status</label>
              <Select id={`st-${c.id}`} name="status" defaultValue={c.status === "open" ? "investigating" : (c.status as string)} className="w-44">
                <option value="investigating">Em apuração</option>
                <option value="resolved">Resolvida</option>
                <option value="dismissed">Arquivada</option>
              </Select>
              <label className="sr-only" htmlFor={`rn-${c.id}`}>Nota</label>
              <Input id={`rn-${c.id}`} name="resolution_note" placeholder="Nota de resolução" defaultValue={(c.resolution_note as string) ?? ""} className="min-w-full flex-1 sm:min-w-60" />
              <Button type="submit" size="sm">Salvar</Button>
            </form>
          </Card>
        );
      })}
    </div>
  );
}
