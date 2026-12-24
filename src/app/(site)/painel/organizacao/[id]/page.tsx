import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { DashboardShell, StatusBadge, statusLabel } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { maskCpf } from "@/lib/documents";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import {
  submitOrganizationAction,
  updateOrganizationAction,
  updatePrivateDetailsAction,
  uploadOrganizationDocumentAction,
} from "../../actions";
import { PANEL_NAV } from "../../nav";
import { OrgPublicFields } from "../org-fields";

export const metadata: Metadata = { title: "Organização", robots: { index: false } };

/** Documentos pedidos para quem se identifica por CPF (pessoa física e protetor independente). */
const CPF_DOC_TYPES: Record<string, string> = {
  responsible_id: "Documento de identidade (RG ou CNH)",
  activity_evidence: "Comprovante da necessidade (laudo, orçamento, fotos, notas)",
  proof_of_address: "Comprovante de endereço",
  bank_proof: "Comprovante bancário",
  other: "Outro",
};

const DOC_TYPES: Record<string, string> = {
  cnpj_card: "Cartão CNPJ",
  bylaws: "Estatuto",
  board_minutes: "Ata de eleição da diretoria",
  responsible_id: "Documento do responsável",
  proof_of_address: "Comprovante de endereço",
  bank_proof: "Comprovante bancário",
  activity_evidence: "Evidência de atuação",
  veterinary_partnership: "Parceria com clínica veterinária",
  other: "Outro",
};

export default function OrgPage({ params, searchParams }: PageProps<"/painel/organizacao/[id]">) {
  return (
    <DashboardShell title="Organização" nav={PANEL_NAV}>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <Content params={params} />
      </Suspense>
    </DashboardShell>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/painel/organizacao/${id}`);
  const db = (await getServerClient())!;

  const [{ data: org }, { data: priv }, { data: docs }, { data: history }] = await Promise.all([
    db.from("organizations").select("id, public_name, type, city, state, description, website, social_links, verification_status, verification_expires_at").eq("id", id).maybeSingle(),
    db.from("organization_private_details").select("*").eq("organization_id", id).maybeSingle(),
    db.from("organization_documents").select("id, document_type, file_name, review_status, created_at").eq("organization_id", id).order("created_at"),
    db.rpc("get_organization_verification_history", { p_organization_id: id }),
  ]);
  if (!org) notFound();

  const status = org.verification_status as string;
  const editable = ["draft", "rejected", "needs_revalidation", "expired"].includes(status);
  const isPerson = org.type === "pessoa_fisica";
  // Pessoa física e protetor independente se identificam por CPF (sem CNPJ).
  const isProtector = org.type === "protetor_independente" || isPerson;
  const docTypes = isProtector ? CPF_DOC_TYPES : DOC_TYPES;
  const p = (priv ?? {}) as Record<string, unknown>;
  const addr = (p.private_address ?? {}) as Record<string, string>;
  const bank = (p.bank_account ?? {}) as Record<string, string>;
  const social = (org.social_links ?? {}) as Record<string, string>;
  // O que o banco exige para o envio (submit_organization_for_review), mostrado ao lado do botão.
  const checks = [
    ...(isProtector
      ? [
          { label: "CPF salvo nos dados privados", ok: Boolean(p.responsible_cpf) },
          { label: "Declaração marcada e salva nos dados privados", ok: Boolean(p.independent_declaration_accepted_at) },
        ]
      : [{ label: "CNPJ salvo nos dados privados", ok: Boolean(p.cnpj) }]),
    { label: "Pelo menos um documento enviado", ok: (docs ?? []).length > 0 },
  ];
  const canSubmit = checks.every((c) => c.ok);
  const lastMessage = ((history ?? []) as { message_to_beneficiary: string | null; to_status: string }[]).find((h) => h.message_to_beneficiary);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">{org.public_name as string}</h1>
        <StatusBadge status={status} />
      </div>

      {lastMessage && ["rejected", "needs_revalidation", "suspended"].includes(status) && (
        <Notice tone="warning" title="Mensagem da equipe de análise">{lastMessage.message_to_beneficiary}</Notice>
      )}
      {status === "approved" && (
        <Notice tone="success">
          {isPerson ? "Cadastro verificado." : "Organização verificada."}
        </Notice>
      )}

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-bold">1. Dados públicos</h2>
        <form action={updateOrganizationAction} className="mt-4 space-y-4">
          <input type="hidden" name="organization_id" value={id} />
          <OrgPublicFields
            person={isPerson}
            defaults={{
              public_name: org.public_name as string,
              city: org.city as string,
              state: org.state as string,
              description: (org.description as string | null) ?? "",
              website: (org.website as string | null) ?? "",
              instagram: social.instagram ?? "",
            }}
          />
          {status === "approved" && (
            <Notice tone="warning">Alterar o nome público envia seu cadastro para uma nova análise e pausa novas doações até a aprovação.</Notice>
          )}
          <Button type="submit" variant="outline" disabled={status === "suspended"}>Salvar dados públicos</Button>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-bold">2. Dados privados (somente para análise)</h2>
        <p className="mt-1 text-sm text-muted">Nunca exibidos publicamente. Acesso restrito à equipe de análise e financeira.</p>
        <form action={updatePrivateDetailsAction} className="mt-4 space-y-4">
          <input type="hidden" name="organization_id" value={id} />
          <div className="grid gap-4 sm:grid-cols-2">
            {!isProtector && (
              <>
                <Field id="legal_name" label="Razão social"><Input id="legal_name" name="legal_name" defaultValue={(p.legal_name as string) ?? ""} /></Field>
                <Field id="cnpj" label="CNPJ" required><Input id="cnpj" name="cnpj" inputMode="numeric" defaultValue={(p.cnpj as string) ?? ""} /></Field>
              </>
            )}
            <Field id="responsible_name" label={isPerson ? "Seu nome completo" : "Nome do responsável"}><Input id="responsible_name" name="responsible_name" defaultValue={(p.responsible_name as string) ?? ""} /></Field>
            <Field id="responsible_cpf" label={isPerson ? "Seu CPF" : "CPF do responsável"} required={isProtector} hint={p.responsible_cpf ? `Atual: ${maskCpf(p.responsible_cpf as string)} (deixe em branco para manter)` : undefined}>
              <Input id="responsible_cpf" name="responsible_cpf" inputMode="numeric" autoComplete="off" />
            </Field>
            <Field id="contact_email" label="E-mail de contato"><Input id="contact_email" name="contact_email" type="email" defaultValue={(p.contact_email as string) ?? ""} /></Field>
            <Field id="contact_phone" label="Telefone"><Input id="contact_phone" name="contact_phone" defaultValue={(p.contact_phone as string) ?? ""} /></Field>
            <Field id="street" label="Endereço (privado)"><Input id="street" name="street" defaultValue={addr.street ?? ""} /></Field>
            <Field id="postal_code" label="CEP"><Input id="postal_code" name="postal_code" defaultValue={addr.postal_code ?? ""} /></Field>
            <Field id="bank_name" label="Banco"><Input id="bank_name" name="bank_name" defaultValue={bank.bank ?? ""} /></Field>
            <Field id="bank_agency" label="Agência"><Input id="bank_agency" name="bank_agency" defaultValue={bank.agency ?? ""} /></Field>
            <Field id="bank_account" label="Conta"><Input id="bank_account" name="bank_account" defaultValue={bank.account ?? ""} /></Field>
            <Field id="pix_key" label="Chave PIX"><Input id="pix_key" name="pix_key" defaultValue={bank.pix_key ?? ""} /></Field>
          </div>
          <Field
            id="activity_references"
            label={isPerson ? "Quem pode confirmar a necessidade" : "Redes sociais, referências e parceiros"}
            hint={isPerson ? "Ex.: hospital, médico, escola, clínica veterinária, igreja ou associação de bairro." : "Ex.: clínicas parceiras, ONGs que conhecem seu trabalho."}
          >
            <Textarea id="activity_references" name="activity_references" defaultValue={(p.activity_references as string) ?? ""} />
          </Field>
          {isProtector && (
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="independent_declaration" defaultChecked={Boolean(p.independent_declaration_accepted_at)} className="mt-1 size-4 accent-[var(--color-hope)]" />
              {isPerson
                ? "Declaro, sob as penas da lei, que as informações e documentos enviados são verdadeiros, que a necessidade descrita é real, que tenho autorização da pessoa beneficiada (ou de seu responsável legal) para criar a arrecadação e que usarei os recursos exclusivamente na finalidade informada, prestando contas com comprovantes."
                : "Declaro, sob as penas da lei, que atuo como protetor(a) independente, que as informações prestadas são verdadeiras e que usarei os recursos exclusivamente nas finalidades das campanhas, prestando contas com comprovantes."}
            </label>
          )}
          {status === "approved" && (
            <Notice tone="warning">Alterar CPF, CNPJ ou dados bancários envia seu cadastro para uma nova análise e pausa novas doações até a aprovação.</Notice>
          )}
          <Button type="submit" variant="outline" disabled={!editable && status !== "approved"}>Salvar dados privados</Button>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-bold">3. Documentos</h2>
        <p className="mt-1 text-sm text-muted">
          {isPerson
            ? "Envie seu documento de identidade e comprovantes da necessidade (laudo médico, orçamento, fotos, boletim de ocorrência em emergências). Eles são vistos só pela equipe de análise."
            : isProtector
              ? "Envie documento de identificação e evidências de atuação (fotos com data, notas de clínicas, referências)."
              : "Envie cartão CNPJ, estatuto e ata da diretoria vigente."}{" "}
          PDF, JPG, PNG ou WEBP, até 4 MB. Armazenamento privado.
        </p>
        {(docs ?? []).length > 0 && (
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
            {(docs ?? []).map((d) => (
              <li key={d.id as string} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{docTypes[d.document_type as string] ?? DOC_TYPES[d.document_type as string]}</strong> · {d.file_name as string}</span>
                <span className="shrink-0 text-xs text-muted">{d.review_status === "pending" ? "Aguardando conferência" : d.review_status === "accepted" ? "Aceito" : "Recusado"}</span>
              </li>
            ))}
          </ul>
        )}
        <form action={uploadOrganizationDocumentAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="organization_id" value={id} />
          <Field id="document_type" label="Tipo">
            <Select id="document_type" name="document_type" required defaultValue="">
              <option value="" disabled>Selecione</option>
              {Object.entries(docTypes).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field id="file" label="Arquivo">
            <Input id="file" name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required className="pt-2" />
          </Field>
          <Button type="submit" variant="outline">Enviar</Button>
        </form>
      </Card>

      {editable && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-bold">Enviar para análise</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-2">
                {c.ok ? <CheckCircle2 className="size-5 shrink-0 text-hope" aria-label="Pronto" role="img" /> : <Circle className="size-5 shrink-0 text-danger" aria-label="Falta" role="img" />}
                {c.label}
              </li>
            ))}
          </ul>
          {!canSubmit && <p className="mt-3 text-sm text-muted">Cada parte acima tem o próprio botão de salvar. Complete o que falta para liberar o envio.</p>}
          <form action={submitOrganizationAction} className="mt-4">
            <input type="hidden" name="organization_id" value={id} />
            <Button type="submit" disabled={!canSubmit}>Enviar para análise</Button>
          </form>
        </Card>
      )}

      {(history ?? []).length > 0 && (
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-bold">Histórico</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {((history ?? []) as { from_status: string; to_status: string; message_to_beneficiary: string | null; created_at: string }[]).map((h, i) => (
              <li key={i}>
                <span className="text-muted">{formatDateTime(h.created_at)}</span> · {statusLabel(h.from_status)} → <strong>{statusLabel(h.to_status)}</strong>
                {h.message_to_beneficiary && <p className="text-muted">{h.message_to_beneficiary}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
