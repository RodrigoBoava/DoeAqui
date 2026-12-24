import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DashboardShell, StatusBadge, statusLabel } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { FlashMessage } from "@/components/ui/flash-message";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Card, Notice, Skeleton } from "@/components/ui/primitives";
import { maskCpf } from "@/lib/documents";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireStaff } from "@/server/auth";
import { ORG_TYPE_LABELS } from "@/server/repositories/public-data";
import { markDocumentAction, reviewOrganizationAction } from "../../actions";
import { ADMIN_NAV } from "../../nav";

export const metadata: Metadata = { title: "Análise de beneficiário", robots: { index: false } };

export default function OrgReviewPage({ params, searchParams }: PageProps<"/admin/organizacoes/[id]">) {
  return (
    <DashboardShell title="Administração" nav={ADMIN_NAV}>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <FlashMessage searchParams={searchParams} />
        <Content params={params} />
      </Suspense>
    </DashboardShell>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff(`/admin/organizacoes/${id}`);
  const db = (await getServerClient())!;
  const [{ data: org }, { data: priv }, { data: docs }, { data: history }, { data: campaigns }] = await Promise.all([
    db.from("organizations").select("*").eq("id", id).maybeSingle(),
    db.from("organization_private_details").select("*").eq("organization_id", id).maybeSingle(),
    db.from("organization_documents").select("*").eq("organization_id", id).order("created_at"),
    db.from("organization_verifications").select("*").eq("organization_id", id).order("created_at", { ascending: false }),
    db.from("campaigns").select("id, title, status").eq("organization_id", id).neq("status", "draft").order("created_at", { ascending: false }).limit(20),
  ]);
  if (!org) notFound();

  // URLs assinadas de 5 minutos; RLS de storage permite apenas a analistas.
  const signed = await Promise.all(
    (docs ?? []).map(async (d) => {
      const { data } = await db.storage.from("organization-documents").createSignedUrl(d.storage_path as string, 300);
      return { ...d, url: data?.signedUrl ?? null };
    }),
  );
  const p = (priv ?? {}) as Record<string, unknown>;
  const bank = (p.bank_account ?? {}) as Record<string, string>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{org.public_name as string}</h1>
          <p className="text-sm text-muted">{ORG_TYPE_LABELS[org.type as string]} · {org.city as string}/{org.state as string}</p>
        </div>
        <StatusBadge status={org.verification_status as string} />
      </div>

      <Notice tone="warning">Dados sensíveis. Não copie, não compartilhe, não exporte fora dos procedimentos internos.</Notice>

      <Card className="p-5">
        <h2 className="font-bold">Dados privados</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">Razão social</dt><dd>{(p.legal_name as string) || "—"}</dd></div>
          <div><dt className="text-muted">CNPJ</dt><dd>{(p.cnpj as string) || "—"}</dd></div>
          <div><dt className="text-muted">Responsável</dt><dd>{(p.responsible_name as string) || "—"}</dd></div>
          <div><dt className="text-muted">CPF</dt><dd>{p.responsible_cpf ? maskCpf(p.responsible_cpf as string) : "—"}</dd></div>
          <div><dt className="text-muted">Contato</dt><dd>{(p.contact_email as string) || "—"} {(p.contact_phone as string) || ""}</dd></div>
          <div><dt className="text-muted">Banco</dt><dd>{bank.bank ? `${bank.bank} · ag. ${bank.agency} · cc ${bank.account}` : "—"}</dd></div>
          <div><dt className="text-muted">Chave PIX</dt><dd className="break-all">{bank.pix_key || "—"}</dd></div>
          <div className="sm:col-span-2"><dt className="text-muted">Referências</dt><dd className="whitespace-pre-line">{(p.activity_references as string) || "—"}</dd></div>
          {(org.type === "protetor_independente" || org.type === "pessoa_fisica") && (
            <div><dt className="text-muted">{org.type === "pessoa_fisica" ? "Declaração de veracidade" : "Declaração de protetor"}</dt><dd>{p.independent_declaration_accepted_at ? formatDateTime(p.independent_declaration_accepted_at as string) : "Não aceita"}</dd></div>
          )}
        </dl>
        <p className="mt-3 text-sm"><span className="text-muted">Descrição pública: </span>{(org.description as string) || "—"}</p>
      </Card>

      <Card className="p-5">
        <h2 className="font-bold">Documentos</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {signed.length === 0 && <li className="py-2 text-muted">Nenhum documento.</li>}
          {signed.map((d) => (
            <li key={d.id as string} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-hope underline">{d.file_name as string}</a> : (d.file_name as string)}
                <span className="text-muted"> · {d.document_type as string} · {d.review_status as string}</span>
              </span>
              <span className="flex gap-2">
                {(["accepted", "rejected"] as const).map((s) => (
                  <form key={s} action={markDocumentAction}>
                    <input type="hidden" name="organization_id" value={id} />
                    <input type="hidden" name="document_id" value={d.id as string} />
                    <input type="hidden" name="review_status" value={s} />
                    <Button type="submit" size="sm" variant={s === "accepted" ? "outline" : "ghost"}>{s === "accepted" ? "Aceitar" : "Recusar"}</Button>
                  </form>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-5">
        <h2 className="font-bold">Decisão</h2>
        <p className="mt-1 text-xs text-muted">A aprovação é humana e fica registrada com seu usuário, data e justificativa.</p>
        <form action={reviewOrganizationAction} className="mt-4 space-y-3">
          <input type="hidden" name="organization_id" value={id} />
          <Field id="to_status" label="Novo status">
            <Select id="to_status" name="to_status" required defaultValue="">
              <option value="" disabled>Selecione</option>
              <option value="under_review">Iniciar análise</option>
              <option value="approved">Aprovar</option>
              <option value="needs_revalidation">Solicitar documentos / revalidação</option>
              <option value="rejected">Reprovar</option>
              <option value="suspended">Suspender</option>
              <option value="expired">Marcar verificação como expirada</option>
            </Select>
          </Field>
          <Field id="message" label="Mensagem ao beneficiário" hint="Obrigatória para reprovação, suspensão e pedido de documentos.">
            <Textarea id="message" name="message" maxLength={4000} />
          </Field>
          <Field id="internal_note" label="Observação interna (não visível ao beneficiário)">
            <Textarea id="internal_note" name="internal_note" maxLength={4000} />
          </Field>
          <Button type="submit">Registrar decisão</Button>
        </form>
      </Card>

      {(campaigns ?? []).length > 0 && (
        <Card className="p-5">
          <h2 className="font-bold">Campanhas deste responsável</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {(campaigns ?? []).map((c) => (
              <li key={c.id as string} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/admin/campanhas/${c.id}`} className="font-semibold text-hope underline">{c.title as string}</Link>
                <StatusBadge status={c.status as string} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="font-bold">Histórico</h2>
        <ol className="mt-3 space-y-2 text-sm">
          {(history ?? []).map((h) => (
            <li key={h.id as string}>
              <span className="text-muted">{formatDateTime(h.created_at as string)}</span> · {statusLabel(h.from_status as string)} → <strong>{statusLabel(h.to_status as string)}</strong>
              {h.message_to_beneficiary && <p>Mensagem: {h.message_to_beneficiary as string}</p>}
              {h.internal_note && <p className="text-muted">Interno: {h.internal_note as string}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
