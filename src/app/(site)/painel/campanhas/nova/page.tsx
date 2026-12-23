import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { requireUser } from "@/server/auth";
import { listCategories } from "@/server/repositories/public-data";
import { createCampaignAction } from "../../actions";
import { PANEL_NAV } from "../../nav";
import { CampaignFields } from "../campaign-fields";
import { groupCategories } from "@/lib/categories";

export const metadata: Metadata = { title: "Nova campanha", robots: { index: false } };

export default function NewCampaignPage({ searchParams }: PageProps<"/painel/campanhas/nova">) {
  return (
    <DashboardShell title="Organização" nav={PANEL_NAV}>
      <h1 className="text-2xl font-extrabold">Nova campanha</h1>
      <p className="mt-1 text-muted">Você cria um rascunho, adiciona fotos e orçamento, e envia para análise.</p>
      <Suspense fallback={<Skeleton className="mt-6 h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <Form searchParams={searchParams} />
      </Suspense>
    </DashboardShell>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/painel/campanhas/nova">["searchParams"] }) {
  await requireUser("/painel/campanhas/nova");
  const org = (await searchParams).org;
  if (typeof org !== "string") return <Notice tone="warning">Escolha a organização no painel.</Notice>;
  const categories = groupCategories(await listCategories());
  return (
    <Card className="mt-6 p-5 sm:p-6">
      <form action={createCampaignAction} className="space-y-4">
        <input type="hidden" name="organization_id" value={org} />
        <CampaignFields categories={categories} />
        <Button type="submit">Criar rascunho</Button>
      </form>
    </Card>
  );
}
