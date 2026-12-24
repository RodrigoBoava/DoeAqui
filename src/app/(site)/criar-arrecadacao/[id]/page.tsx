import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { DraftWizard } from "@/components/fundraiser/draft-wizard";
import { StatusBadge } from "@/components/layout/dashboard-shell";
import { ButtonLink } from "@/components/ui/button";
import { Card, Container, Skeleton } from "@/components/ui/primitives";
import { groupCategories } from "@/lib/categories";
import { getServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";
import { getFundraiserDraft, type FundraiserDraft } from "@/server/repositories/fundraiser";
import { listCategories } from "@/server/repositories/public-data";

export const metadata: Metadata = { title: "Sua arrecadação", robots: { index: false } };

export default function FundraiserPage({ params }: PageProps<"/criar-arrecadacao/[id]">) {
  return (
    <Container className="py-8 sm:py-12">
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-[var(--radius-card)]" />}>
        <Content params={params} />
      </Suspense>
    </Container>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/criar-arrecadacao/${id}`);
  const db = (await getServerClient())!;
  const draft = await getFundraiserDraft(db, id);
  if (!draft) notFound();
  if (draft.status !== "draft") return <Sent draft={draft} />;

  const groups = groupCategories(await listCategories());
  // Subcategoria escolhida no painel (ex.: Gatos) aparece junto das causas, para não se perder ao editar.
  const child = groups.flatMap((g) => g.children).find((c) => c.id === draft.form.categoryId);
  const causes = [...groups.map((g) => g.cause), ...(child ? [child] : [])].map((c) => ({ id: c.id, slug: c.slug, name: c.name, icon: c.icon }));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-extrabold sm:text-3xl">Sua arrecadação</h1>
        <p className="text-sm text-muted">Rascunho salvo. Você pode sair e <Link href="/painel" className="font-semibold text-hope hover:underline">continuar depois</Link>.</p>
      </div>
      <DraftWizard draft={draft} causes={causes} />
    </>
  );
}

function Sent({ draft }: { draft: FundraiserDraft }) {
  const live = ["published", "paused", "completed"].includes(draft.status);
  return (
    <Card className="mx-auto max-w-xl p-6 text-center sm:p-10">
      <CheckCircle2 className="mx-auto size-14 text-hope" aria-hidden />
      <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">{live ? "Sua arrecadação está no ar" : "Recebemos sua arrecadação!"}</h1>
      <p className="mt-2 font-semibold text-trust">{draft.form.title}</p>
      <p className="mt-2"><StatusBadge status={draft.status} /></p>
      {!live && (
        <ol className="mx-auto mt-6 max-w-sm list-decimal space-y-2 pl-5 text-left text-sm text-muted">
          <li>Nossa equipe confere seus dados e a história.</li>
          <li>Se faltar algo, a mensagem aparece no seu painel.</li>
          <li>Aprovada, ela vai ao ar e você já pode compartilhar o link.</li>
        </ol>
      )}
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        {live && <ButtonLink href={`/campanhas/${draft.slug}`}>Ver página</ButtonLink>}
        <ButtonLink href="/painel" variant={live ? "outline" : "primary"}>Ir para o meu painel</ButtonLink>
      </div>
    </Card>
  );
}
