import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  FileText,
  IdCard,
  Landmark,
  Megaphone,
  PenLine,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";
import { brand } from "@/config/brand";
import { categoryIcon } from "@/components/campaigns/category-icon";
import { ButtonLink } from "@/components/ui/button";
import { Card, Container, SectionHeading } from "@/components/ui/primitives";
import { groupCategories } from "@/lib/categories";
import { listCategories } from "@/server/repositories/public-data";

export const metadata: Metadata = {
  title: "Criar arrecadação",
  description:
    "Crie sua arrecadação e conte sua história: para você, para outra pessoa, para um animal ou uma causa. Cadastro com CPF e revisão antes de publicar.",
  alternates: { canonical: "/criar-arrecadacao" },
};

const START_HREF = "/painel/organizacao/nova?tipo=pessoa_fisica";

const STEPS = [
  {
    icon: UserRoundCheck,
    title: "Confirme quem você é",
    text: "Cadastro com CPF, documento com foto e comprovantes da necessidade. Seus dados ficam privados.",
  },
  {
    icon: PenLine,
    title: "Conte a história",
    text: "Escolha a causa, defina a meta, descreva como o dinheiro será usado e envie fotos reais.",
  },
  {
    icon: ShieldCheck,
    title: "Revisão da equipe",
    text: "Conferimos as informações antes de publicar. Isso protege quem doa e dá credibilidade à sua campanha.",
  },
  {
    icon: Megaphone,
    title: "Divulgue e preste contas",
    text: "Compartilhe o link, receba doações por PIX e publique atualizações e comprovantes de gastos.",
  },
];

const CHECKLIST = [
  { icon: IdCard, text: "CPF e documento de identidade com foto (RG ou CNH)" },
  { icon: FileText, text: "Comprovantes da necessidade: laudo, orçamento, notas ou boletim de ocorrência" },
  { icon: Camera, text: "Fotos reais, com autorização de quem aparece nelas" },
  { icon: Landmark, text: "Dados bancários ou chave PIX em nome do responsável" },
];

export default function CreateFundraiserPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line/70 bg-white">
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 size-[30rem] rounded-full bg-hope-100/70 blur-3xl" />
        <Container className="relative grid grid-cols-[minmax(0,1fr)] gap-10 py-16 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div className="animate-fade-in">
            <p className="inline-flex items-center gap-2 rounded-full border border-hope/20 bg-hope-50 px-3 py-1 text-sm font-semibold text-hope-700">
              <BadgeCheck className="size-4" aria-hidden /> Aberto a qualquer pessoa com CPF
            </p>
            <h1 className="mt-5 text-4xl font-extrabold sm:text-5xl">
              {brand.messages.tellStory.replace(".", "")}
              <span className="text-hope">.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              Peça ajuda para você, para alguém da família, para um animal ou para uma causa da sua comunidade. Cada
              arrecadação passa por uma revisão antes de ir ao ar, para quem doa confiar e ajudar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <ButtonLink href={START_HREF} size="lg">
                Começar agora <ArrowRight aria-hidden />
              </ButtonLink>
              <ButtonLink href="/seja-beneficiario" size="lg" variant="outline">
                Sou ONG ou protetor
              </ButtonLink>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm font-medium text-muted">
              <span aria-hidden className="size-2 rounded-full bg-warmth" />
              {brand.messages.together}
            </p>
          </div>

          <Card className="p-6 sm:p-8">
            <h2 className="text-lg font-bold">O que você vai precisar</h2>
            <ul className="mt-5 space-y-4">
              {CHECKLIST.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-hope-50 text-hope">
                    <Icon className="size-4.5" aria-hidden />
                  </span>
                  <p className="pt-1.5 text-sm text-graphite">{text}</p>
                </li>
              ))}
            </ul>
          </Card>
        </Container>
      </section>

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

      <Suspense fallback={null}>
        <Causes />
      </Suspense>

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
          <div className="mt-10 flex justify-center">
            <ButtonLink href={START_HREF} size="lg">
              Começar minha arrecadação <ArrowRight aria-hidden />
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}

async function Causes() {
  const groups = groupCategories(await listCategories());
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="causas" className="bg-white py-16 sm:py-20">
      <Container>
        <SectionHeading
          id="causas"
          eyebrow="Para quais causas"
          title="Escolha a causa da sua arrecadação"
          description={brand.messages.smallContribution}
        />
        <ul className="mt-8 flex flex-wrap gap-2">
          {groups.map(({ cause }) => {
            const Icon = categoryIcon(cause.icon);
            return (
              <li
                key={cause.id}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-offwhite px-4 py-2 text-sm font-semibold text-trust [&_svg]:size-4 [&_svg]:text-hope"
              >
                <Icon aria-hidden /> {cause.name}
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
