import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { DashboardShell, StatusBadge } from "@/components/layout/dashboard-shell";
import { ButtonLink } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { getServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";
import { ORG_TYPE_LABELS } from "@/server/repositories/public-data";
import { PANEL_NAV } from "./nav";

export const metadata: Metadata = { title: "Minhas arrecadações", robots: { index: false } };

export default function PanelPage({ searchParams }: PageProps<"/painel">) {
  return (
    <DashboardShell title="Arrecadações" nav={PANEL_NAV}>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <FlashMessage searchParams={searchParams} />
        <Overview />
      </Suspense>
    </DashboardShell>
  );
}

async function Overview() {
  const user = await requireUser("/painel");
  const db = (await getServerClient())!;
  const { data: memberships } = await db
    .from("organization_members")
    .select("member_role, organization:organizations(id, public_name, type, verification_status, campaigns(id, title, status))")
    .eq("user_id", user.id);

  type Org = { id: string; public_name: string; type: string; verification_status: string; campaigns: { id: string; title: string; status: string }[] };
  const orgs = (memberships ?? []).map((m) => m.organization as unknown as Org).filter(Boolean);

  if (orgs.length === 0) {
    return (
      <>
      <h1 className="mb-6 text-2xl font-extrabold">Suas arrecadações</h1>
      <EmptyState
        title="Você ainda não criou nenhuma arrecadação"
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <ButtonLink href="/painel/organizacao/nova?tipo=pessoa_fisica">Criar arrecadação</ButtonLink>
            <ButtonLink href="/painel/organizacao/nova" variant="outline">Sou ONG ou instituição</ButtonLink>
          </div>
        }
      >
        Qualquer pessoa com CPF pode pedir ajuda para si, para alguém, para um animal ou uma causa. ONGs, canis e
        protetores também podem se cadastrar. Tudo passa por uma revisão rápida antes de ir ao ar.
      </EmptyState>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Suas arrecadações</h1>
      {orgs.map((org) => (
        <Card key={org.id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Link href={`/painel/organizacao/${org.id}`} className="text-lg font-bold text-trust hover:underline">{org.public_name}</Link>
              <p className="text-sm text-muted">{ORG_TYPE_LABELS[org.type]}</p>
            </div>
            <StatusBadge status={org.verification_status} />
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-trust">Campanhas</h2>
              {org.verification_status === "approved" && (
                <ButtonLink href={`/painel/campanhas/nova?org=${org.id}`} size="sm" variant="outline"><Plus aria-hidden /> Nova arrecadação</ButtonLink>
              )}
            </div>
            {org.campaigns.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                {org.verification_status === "approved" ? "Nenhuma campanha ainda." : "Você poderá criar a arrecadação assim que o cadastro for aprovado. Envie os documentos no cadastro para agilizar."}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {org.campaigns.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <Link href={`/painel/campanhas/${c.id}`} className="min-w-0 py-1.5 font-medium text-trust hover:underline">{c.title}</Link>
                    <StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
