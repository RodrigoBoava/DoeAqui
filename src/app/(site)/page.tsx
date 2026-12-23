import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  FileCheck2,
  HandHeart,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { brand } from "@/config/brand";
import { LogoSymbol } from "@/components/brand/logo";
import { CampaignCard } from "@/components/campaigns/campaign-card";
import { categoryIcon } from "@/components/campaigns/category-icon";
import { groupCategories } from "@/lib/categories";
import { ButtonLink } from "@/components/ui/button";
import { Card, Container, EmptyState, SectionHeading, Skeleton } from "@/components/ui/primitives";
import { formatBRL } from "@/lib/money";
import { getPlatformImpact, listCategories, listPublicCampaigns } from "@/server/repositories/public-data";


export default function HomePage() {
  return (
    <>
      <Hero />

      <section aria-labelledby="destaques" className="py-16 sm:py-20">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading id="destaques"
              eyebrow="Campanhas em destaque"
              title="Quem precisa de ajuda agora"
              description="Todas as campanhas passam por análise humana antes de serem publicadas."
            />
            <Link href="/campanhas" className="inline-flex items-center gap-1 font-semibold text-hope hover:underline">
              Ver todas <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <Suspense fallback={<CampaignGridSkeleton />}>
            <FeaturedCampaigns />
          </Suspense>
        </Container>
      </section>

      <Suspense fallback={<Skeleton className="h-64" />}>
        <Categories />
      </Suspense>

      <Suspense fallback={null}>
        <ImpactIndicators />
      </Suspense>

      <HowItWorks />
      <TransparencySection />

      <Suspense fallback={null}>
        <Stories />
      </Suspense>

      <OrganizationsCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line/70 bg-white">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 size-[32rem] rounded-full bg-hope-100/60 blur-3xl"
      />
      <Container className="relative grid grid-cols-[minmax(0,1fr)] gap-10 py-16 sm:py-24 lg:grid-cols-[1.15fr_1fr] lg:items-center">
        <div className="animate-fade-in">
          <p className="inline-flex items-center gap-2 rounded-full border border-hope/20 bg-hope-50 px-3 py-1 text-sm font-semibold text-hope-700">
            <ShieldCheck className="size-4" aria-hidden /> Beneficiários verificados · contas abertas
          </p>
          <h1 className="mt-5 text-4xl font-extrabold sm:text-5xl lg:text-[3.5rem]">
            Sua ajuda pode mudar <span className="text-hope">uma história.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Apoie pessoas, animais e causas verificadas. Doe por PIX em poucos segundos e acompanhe, com
            comprovantes, como cada real foi usado. Precisa de ajuda? Crie sua arrecadação e conte sua história.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <ButtonLink href="/campanhas" size="lg">
              <Search aria-hidden /> Encontre uma causa para apoiar
            </ButtonLink>
            <ButtonLink href="/criar-arrecadacao" size="lg" variant="outline">
              <Plus aria-hidden /> Criar arrecadação
            </ButtonLink>
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm font-medium text-muted">
            <span aria-hidden className="size-2 rounded-full bg-warmth" />
            {brand.messages.everyHelp}
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          <p className="text-sm font-semibold text-trust">Em poucos segundos, você entende:</p>
          <ul className="mt-5 space-y-4">
            {[
              { icon: Users, title: "Quem recebe", text: "Pessoas, ONGs, canis e protetores com documentos analisados." },
              { icon: HandHeart, title: "Como doar", text: "Escolha um valor, pague via PIX e receba seu recibo." },
              { icon: Eye, title: "Como acompanhar", text: "Despesas, comprovantes e atualizações públicas." },
              { icon: BadgeCheck, title: "Como pedir ajuda", text: "Crie sua arrecadação com seu CPF; ela vai ao ar após revisão." },
            ].map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-hope-50 text-hope">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-trust">{title}</p>
                  <p className="text-sm text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </Container>
    </section>
  );
}

async function FeaturedCampaigns() {
  const { configured, items } = await listPublicCampaigns({ sort: "relevance" });
  if (!configured || items.length === 0) {
    return (
      <div className="mt-8">
        <EmptyState
          title="As primeiras campanhas estão em análise"
          action={<ButtonLink href="/criar-arrecadacao" variant="outline">Criar arrecadação</ButtonLink>}
        >
          Publicamos uma campanha somente depois de verificar quem pede e a necessidade. Volte em breve ou
          crie a sua.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.slice(0, 6).map((c, i) => (
        <CampaignCard key={c.id} campaign={c} priority={i < 3} />
      ))}
    </div>
  );
}

function CampaignGridSkeleton() {
  return (
    <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Carregando campanhas">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-96" />
      ))}
    </div>
  );
}

async function Categories() {
  const groups = groupCategories(await listCategories());
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="categorias" className="bg-white py-16 sm:py-20">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            id="categorias"
            eyebrow="Causas"
            title={brand.messages.findCause}
            description="Animais, saúde, crianças, emergências e muito mais. Toda campanha passa pelo mesmo rigor de verificação."
          />
          <Link href="/campanhas" className="inline-flex items-center gap-1 font-semibold text-hope hover:underline">
            Ver todas as campanhas <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {groups.map(({ cause, children }) => {
            const Icon = categoryIcon(cause.icon);
            return (
              <li key={cause.id}>
                <Link
                  href={`/campanhas?categoria=${cause.slug}`}
                  className="group flex h-full items-start gap-3 rounded-2xl border border-line bg-offwhite/60 p-4 transition-colors hover:border-hope/40 hover:bg-hope-50"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-hope shadow-[var(--shadow-card)] transition-colors group-hover:bg-hope group-hover:text-white">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-sm font-bold leading-tight text-trust">{cause.name}</span>
                    {children.length > 0 && (
                      <span className="mt-1 block text-xs leading-snug text-muted">
                        {children.slice(0, 3).map((c) => c.name).join(" · ")}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}

async function ImpactIndicators() {
  const impact = await getPlatformImpact();
  // Somente dados reais: sem doações confirmadas, a seção não aparece.
  if (!impact || impact.paidDonations === 0) return null;
  const items = [
    { value: formatBRL(impact.netRaisedCents, { compact: true }), label: "arrecadados e confirmados" },
    { value: impact.paidDonations.toLocaleString("pt-BR"), label: "doações confirmadas" },
    { value: impact.approvedOrganizations.toLocaleString("pt-BR"), label: "beneficiários verificados" },
    { value: formatBRL(impact.expensesDocumentedCents, { compact: true }), label: "em despesas comprovadas" },
  ];
  return (
    <section aria-labelledby="impacto" className="bg-trust py-14 text-white">
      <Container>
        <h2 id="impacto" className="text-center text-xl font-bold text-white">
          Impacto calculado a partir do livro financeiro
        </h2>
        <dl className="mt-8 grid grid-cols-2 gap-6 text-center lg:grid-cols-4">
          {items.map((i) => (
            <div key={i.label}>
              <dt className="sr-only">{i.label}</dt>
              <dd>
                <span className="block text-3xl font-extrabold text-white sm:text-4xl">{i.value}</span>
                <span className="mt-1 block text-sm text-white/70">{i.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { title: "Encontre uma causa", text: "Filtre por tipo de ajuda e cidade. Leia a história e a necessidade." },
    { title: "Confira quem pede", text: "Veja o selo de verificação, a organização e o orçamento previsto." },
    { title: "Doe com segurança", text: "Pagamento processado por gateway regulado. Recibo na hora." },
    { title: "Acompanhe o uso", text: "Despesas, comprovantes e atualizações ficam públicos na campanha." },
  ];
  return (
    <section aria-labelledby="como-funciona" className="py-16 sm:py-20">
      <Container>
        <SectionHeading
          id="como-funciona"
          eyebrow="Como funciona"
          title="Quatro passos, nenhuma surpresa"
          description={brand.messages.smallContribution}
        />
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-line bg-white p-6">
              <span className="flex size-9 items-center justify-center rounded-full bg-warmth-100 font-display text-sm font-bold text-warmth-800">
                {i + 1}
              </span>
              <h3 className="mt-4 font-bold">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

function TransparencySection() {
  return (
    <section aria-labelledby="transparencia" className="bg-white py-16 sm:py-20">
      <Container className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionHeading id="transparencia"
            eyebrow="Transparência"
            title="Cada movimentação vira um registro que não pode ser apagado"
            description="Doações, taxas, estornos, despesas e repasses são lançados individualmente. Correções são feitas por lançamentos de reversão, nunca por edição silenciosa."
          />
          <ButtonLink href="/transparencia" variant="institutional" className="mt-6">
            Ver a transparência financeira
          </ButtonLink>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {[
            { icon: FileCheck2, title: "Beneficiários verificados", text: "Documentos analisados por pessoas, com revalidação periódica." },
            { icon: ReceiptText, title: "Despesas comprovadas", text: "Notas e recibos conferidos antes de entrar na prestação de contas." },
            { icon: ShieldCheck, title: "Pagamento confirmado pelo gateway", text: "Nenhum valor é contado antes da confirmação no servidor." },
            { icon: Eye, title: "Dados pessoais protegidos", text: "Documentos e dados bancários nunca ficam públicos." },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl border border-line bg-offwhite/60 p-5">
              <Icon className="size-5 text-hope" aria-hidden />
              <h3 className="mt-3 font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

async function Stories() {
  const { items } = await listPublicCampaigns({ status: "completed" });
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="historias" className="py-16 sm:py-20">
      <Container>
        <SectionHeading id="historias"
          eyebrow="Histórias e resultados"
          title="Campanhas concluídas"
          description="Veja o que foi feito com as doações, com prestação de contas."
        />
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 3).map((c) => (
            <CampaignCard key={c.id} campaign={c} />
          ))}
        </div>
      </Container>
    </section>
  );
}

function OrganizationsCta() {
  return (
    <section aria-labelledby="organizacoes" className="pt-8">
      <Container>
        <div className="relative grid gap-6 overflow-hidden rounded-3xl bg-hope px-6 py-10 text-white sm:px-10 lg:grid-cols-[1.5fr_1fr] lg:items-center">
          <LogoSymbol bare className="pointer-events-none absolute -bottom-14 -right-10 size-64 text-white opacity-10" />
          <div>
            <h2 id="organizacoes" className="text-2xl font-bold text-white sm:text-3xl">
              {brand.messages.tellStory}
            </h2>
            <p className="mt-3 max-w-xl text-white/85">
              Qualquer pessoa com CPF pode pedir ajuda para si, para alguém, para um animal ou uma causa. ONGs,
              canis e protetores também. Cadastro gratuito; tudo passa por uma revisão antes de ir ao ar no{" "}
              {brand.name}.
            </p>
          </div>
          <div className="flex lg:justify-end">
            <ButtonLink href="/criar-arrecadacao" size="lg" className="relative bg-white text-hope-700 shadow-none hover:bg-hope-50">
              Criar arrecadação <ArrowRight aria-hidden />
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  );
}
