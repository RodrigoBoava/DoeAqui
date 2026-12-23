import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Criar arrecadação", robots: { index: false } };

export default function NewOrgPage({ searchParams }: PageProps<"/painel/organizacao/nova">) {
  return (
    <DashboardShell title="Arrecadação" nav={PANEL_NAV}>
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
  const person = tipo === "pessoa_fisica";

  return (
    <>
      <h1 className="text-2xl font-extrabold">{person ? "Criar arrecadação" : "Cadastrar organização"}</h1>
      <p className="mt-1 text-muted">
        {person
          ? "Etapa 1 de 3: quem está pedindo. Depois você confirma seu CPF e envia documentos; aprovado o cadastro, cria a arrecadação com a história, as fotos e a meta."
          : "Etapa 1 de 3: dados públicos. Depois você informa os dados privados e envia documentos."}
      </p>
      <Card className="mt-6 p-5 sm:p-6">
        <form action={createOrganizationAction} className="space-y-4">
          <Field id="type" label="Quem vai receber as doações?" required>
            <Select id="type" name="type" required defaultValue={tipo || ""}>
              <option value="" disabled>Selecione</option>
              <option value="pessoa_fisica">Pessoa física (eu, com meu CPF)</option>
              <option value="protetor_independente">Protetor(a) independente de animais (sem CNPJ)</option>
              <option value="ong">ONG</option>
              <option value="canil">Canil</option>
              <option value="outro">Outra instituição com CNPJ</option>
            </Select>
          </Field>
          <OrgPublicFields person={person} />
          <Notice tone="info">
            Nada é publicado antes da revisão da equipe. Isso protege quem doa e dá mais credibilidade à sua arrecadação.
          </Notice>
          <Button type="submit">Continuar</Button>
        </form>
      </Card>
    </>
  );
}
