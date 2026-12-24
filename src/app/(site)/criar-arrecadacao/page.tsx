import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Camera, Megaphone, PenLine, ShieldCheck } from "lucide-react";
import { NewWizard } from "@/components/fundraiser/new-wizard";
import { Container, Notice, SectionHeading, Skeleton } from "@/components/ui/primitives";
import { groupCategories } from "@/lib/categories";
import { getServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";
import { getFundraiserContext } from "@/server/repositories/fundraiser";
import { listCategories } from "@/server/repositories/public-data";

export const metadata: Metadata = {
  title: "Criar arrecadação",
  description:
    "Crie sua arrecadação em poucos minutos: para você, para outra pessoa, para um animal ou uma causa. Cadastro com CPF e revisão antes de publicar.",
  alternates: { canonical: "/criar-arrecadacao" },
};

const STEPS = [
  { icon: PenLine, title: "Conte a história", text: "Causa, título, meta e o que aconteceu. Nem precisa de conta para começar." },
  { icon: Camera, title: "Envie fotos e documento", text: "Direto do celular. Seus dados pessoais ficam privados." },
  { icon: ShieldCheck, title: "Nossa equipe revisa", text: "Conferimos quem pede e a necessidade. Se faltar algo, avisamos." },
  { icon: Megaphone, title: "Divulgue", text: "Compartilhe o link e publique atualizações com comprovantes de gastos." },
];

export default function CreateFundraiserPage({ searchParams }: PageProps<"/criar-arrecadacao">) {
  return (
    <>
      <Container className="pb-4 pt-8 sm:pt-12">
        <div className="mb-6 max-w-2xl">
          <h1 className="text-3xl font-extrabold sm:text-4xl">Crie sua arrecadação</h1>
          <p className="mt-2 text-muted">
            Para você, para alguém, para um animal ou uma causa. É grátis e qualquer pessoa com CPF pode criar.
          </p>
        </div>
        <Suspense fallback={<Skeleton className="h-[40rem] rounded-[var(--radius-card)]" />}>
          <Start searchParams={searchParams} />
        </Suspense>
      </Container>

      <section aria-labelledby="passos" className="py-16 sm:py-20">
        <Container>
          <SectionHeading id="passos" eyebrow="Como funciona" title="Da sua história à primeira doação" />
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="rounded-2xl border border-line bg-white p-6">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-warmth-100 font-display text-sm font-bold text-warmth-800">
                    {i + 1}
                  </span>
                  <Icon className="size-5 text-hope" aria-hidden />
                </div>
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-1.5 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section aria-labelledby="duvidas" className="py-16 sm:py-20">
        <Container className="max-w-3xl">
          <SectionHeading id="duvidas" eyebrow="Dúvidas" title="Antes de começar" />
          <dl className="mt-8 divide-y divide-line rounded-2xl border border-line bg-white">
            {[
              {
                q: "Posso criar uma arrecadação para outra pessoa?",
                a: "Sim, com autorização dela ou do responsável legal. Você fica como responsável pela campanha e pela prestação de contas.",
              },
              {
                q: "Por que existe revisão antes de publicar?",
                a: "Para proteger quem doa contra golpes. Conferimos a identidade de quem pede e os comprovantes da necessidade. Se faltar algo, avisamos o que complementar.",
              },
              {
                q: "Meus documentos ficam públicos?",
                a: "Não. CPF, documentos, laudos e dados bancários ficam em área privada, acessível só à equipe de análise. Na página pública aparecem a história, as fotos e a meta.",
              },
              {
                q: "Como o dinheiro chega até quem precisa?",
                a: "As doações são confirmadas pelo meio de pagamento e registradas no livro financeiro. Os repasses seguem a Política de Doações, com prestação de contas pública.",
              },
            ].map(({ q, a }) => (
              <div key={q} className="p-5">
                <dt className="font-display font-bold text-trust">{q}</dt>
                <dd className="mt-1.5 text-sm text-muted">{a}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted">
            Leia também a{" "}
            <Link href="/politica-de-doacoes" className="font-semibold text-hope underline-offset-4 hover:underline">
              Política de Doações
            </Link>{" "}
            e os{" "}
            <Link href="/termos-de-uso" className="font-semibold text-hope underline-offset-4 hover:underline">
              Termos de Uso
            </Link>
            .
          </p>
        </Container>
      </section>
    </>
  );
}

async function Start({ searchParams }: { searchParams: PageProps<"/criar-arrecadacao">["searchParams"] }) {
  const sp = await searchParams;
  const causes = groupCategories(await listCategories()).map(({ cause }) => ({ id: cause.id, slug: cause.slug, name: cause.name, icon: cause.icon }));
  if (causes.length === 0) {
    return <Notice tone="warning" title="Em breve">A criação de arrecadações ainda não está disponível. Volte em alguns instantes.</Notice>;
  }
  const user = await getSessionUser();
  const db = user ? await getServerClient() : null;
  const drafts = user && db ? (await getFundraiserContext(db, user.id)).drafts : [];
  return (
    <>
      {drafts.length > 0 && (
        <Notice tone="info" title="Você tem um rascunho" className="mb-6">
          <ul className="space-y-1">
            {drafts.slice(0, 3).map((d) => (
              <li key={d.id}>
                <Link href={`/criar-arrecadacao/${d.id}`} className="font-semibold text-hope underline underline-offset-4">Continuar “{d.title}”</Link>
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <NewWizard causes={causes} loggedIn={Boolean(user)} owner={typeof sp.org === "string" ? sp.org : undefined} resume={sp.continuar === "1"} />
      <p className="mt-4 text-sm text-muted">
        É uma ONG, canil ou instituição com CNPJ?{" "}
        <Link href="/painel/organizacao/nova" className="font-semibold text-hope hover:underline">Cadastre a instituição</Link>.
      </p>
    </>
  );
}
