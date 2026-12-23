import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/logo";
import { statusLabel } from "@/components/layout/dashboard-shell";
import { Card, Container, Notice, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Recibo de doação", robots: { index: false } };

export default function ReceiptPage({ params }: PageProps<"/minha-conta/recibos/[id]">) {
  return (
    <Container className="max-w-2xl py-10">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Receipt params={params} />
      </Suspense>
    </Container>
  );
}

async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/minha-conta/recibos/${id}`);
  const db = (await getServerClient())!;
  // RLS: só retorna se a doação for do usuário logado.
  const { data } = await db
    .from("receipts")
    .select("receipt_number, verification_code, amount_cents, issued_at, institution_snapshot, is_tax_deductible, donation:donations(id, status, donor_name, campaign:campaigns(title))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();

  const donation = data.donation as unknown as { id: string; status: string; donor_name: string; campaign: { title: string } | null };
  const inst = (data.institution_snapshot ?? {}) as { legal_name?: string; cnpj?: string };

  return (
    <Card className="p-5 sm:p-8 print:border-0 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Logo size="sm" tagline />
          <span className="sr-only">{brand.name}</span>
          <h1 className="mt-4 text-2xl font-extrabold">Recibo de doação</h1>
        </div>
        <PrintButton />
      </div>
      <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <div><dt className="text-muted">Número do recibo</dt><dd className="font-semibold">{data.receipt_number as string}</dd></div>
        <div><dt className="text-muted">Código de verificação</dt><dd className="font-mono font-semibold">{data.verification_code as string}</dd></div>
        <div><dt className="text-muted">Identificador da doação</dt><dd className="break-all font-mono text-xs">{donation.id}</dd></div>
        <div><dt className="text-muted">Data</dt><dd className="font-semibold">{formatDateTime(data.issued_at as string)}</dd></div>
        <div><dt className="text-muted">Doador(a)</dt><dd className="font-semibold">{donation.donor_name}</dd></div>
        <div><dt className="text-muted">Valor</dt><dd className="text-lg font-extrabold text-trust">{formatBRL(Number(data.amount_cents))}</dd></div>
        <div className="sm:col-span-2"><dt className="text-muted">Campanha</dt><dd className="font-semibold">{donation.campaign?.title ?? "—"}</dd></div>
        <div><dt className="text-muted">Status atual</dt><dd className="font-semibold">{statusLabel(donation.status)}</dd></div>
        <div>
          <dt className="text-muted">Entidade recebedora</dt>
          <dd className="font-semibold">{inst.legal_name ? `${inst.legal_name}${inst.cnpj ? ` · CNPJ ${inst.cnpj}` : ""}` : "Identificação institucional a configurar"}</dd>
        </div>
      </dl>
      {!data.is_tax_deductible && (
        <Notice tone="info" className="mt-6">
          Este recibo comprova a doação, mas não constitui comprovante para dedução no Imposto de Renda.
        </Notice>
      )}
    </Card>
  );
}
