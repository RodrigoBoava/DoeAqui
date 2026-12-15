import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Select } from "@/components/ui/form";
import { Card, Notice } from "@/components/ui/primitives";
import { requireUser } from "@/server/auth";
import { createOrganizationAction } from "../../actions";
import { PANEL_NAV } from "../../nav";
import { OrgPublicFields } from "../org-fields";

export const metadata: Metadata = { title: "Cadastrar organização", robots: { index: false } };

export default function NewOrgPage({ searchParams }: PageProps<"/painel/organizacao/nova">) {
  return (
    <DashboardShell title="Organização" nav={PANEL_NAV}>
      <Suspense fallback={null}>
        <Guard />
        <FlashMessage searchParams={searchParams} />
      </Suspense>
      <h1 className="text-2xl font-extrabold">Cadastrar organização</h1>
      <p className="mt-1 text-muted">Etapa 1 de 3: dados públicos. Depois você informa os dados privados e envia documentos.</p>
      <Card className="mt-6 p-5 sm:p-6">
        <form action={createOrganizationAction} className="space-y-4">
          <Field id="type" label="Tipo" required>
            <Select id="type" name="type" required defaultValue="">
              <option value="" disabled>Selecione</option>
              <option value="canil">Canil</option>
              <option value="ong">ONG</option>
              <option value="protetor_independente">Protetor(a) independente (sem CNPJ)</option>
              <option value="outro">Outro</option>
            </Select>
          </Field>
          <OrgPublicFields />
          <Notice tone="info">Nada é publicado antes da aprovação da equipe de análise.</Notice>
          <Button type="submit">Continuar</Button>
        </form>
      </Card>
    </DashboardShell>
  );
}

async function Guard() {
  await requireUser("/painel/organizacao/nova");
  return null;
}
