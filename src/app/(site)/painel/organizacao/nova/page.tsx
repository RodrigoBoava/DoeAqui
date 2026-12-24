import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Select } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { requireUser } from "@/server/auth";
import { createOrganizationAction } from "../../actions";
import { PANEL_NAV } from "../../nav";
import { OrgPublicFields } from "../org-fields";

export const metadata: Metadata = { title: "Cadastrar organização", robots: { index: false } };

export default function NewOrgPage({ searchParams }: PageProps<"/painel/organizacao/nova">) {
  return (
    <DashboardShell title="Organização" nav={PANEL_NAV}>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <NewOrgForm searchParams={searchParams} />
      </Suspense>
    </DashboardShell>
  );
}

async function NewOrgForm({ searchParams }: { searchParams: PageProps<"/painel/organizacao/nova">["searchParams"] }) {
  const sp = await searchParams;
  const tipo = typeof sp.tipo === "string" ? sp.tipo : "";
  await requireUser(tipo ? `/painel/organizacao/nova?tipo=${encodeURIComponent(tipo)}` : "/painel/organizacao/nova");
  // Pessoa física usa o assistente, que cria o cadastro junto com a arrecadação.
  if (tipo === "pessoa_fisica") redirect("/criar-arrecadacao");

  return (
    <>
      <h1 className="text-2xl font-extrabold">Cadastrar organização</h1>
      <p className="mt-1 text-muted">
        Primeiro os dados públicos. Depois você informa os dados privados e envia os documentos.
      </p>
      <p className="mt-1 text-sm text-muted">É pessoa física? <Link href="/criar-arrecadacao" className="font-semibold text-hope hover:underline">Crie sua arrecadação por aqui</Link>.</p>
      <Card className="mt-6 p-5 sm:p-6">
        <form action={createOrganizationAction} className="space-y-4">
          <Field id="type" label="Quem vai receber as doações?" required>
            <Select id="type" name="type" required defaultValue={tipo || ""}>
              <option value="" disabled>Selecione</option>
              <option value="protetor_independente">Protetor(a) independente de animais (sem CNPJ)</option>
              <option value="ong">ONG</option>
              <option value="canil">Canil</option>
              <option value="outro">Outra instituição com CNPJ</option>
            </Select>
          </Field>
          <OrgPublicFields />
          <Notice tone="info">
            Nada é publicado antes da revisão da equipe. Isso protege quem doa e dá mais credibilidade à sua arrecadação.
          </Notice>
          <Button type="submit">Continuar</Button>
        </form>
      </Card>
    </>
  );
}
