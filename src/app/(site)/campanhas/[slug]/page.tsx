import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeCheck, CalendarDays, Flag, HeartHandshake, MapPin, ReceiptText, ShieldCheck, Users } from "lucide-react";
import { CampaignCard } from "@/components/campaigns/campaign-card";
import { ShareButtons } from "@/components/campaigns/share-buttons";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, Container, Notice, Progress, Skeleton } from "@/components/ui/primitives";
import { formatBRL, progressPercent } from "@/lib/money";
import { formatDate, slugify } from "@/lib/utils";
import {
  EXPENSE_CATEGORY_LABELS,
  getPublicCampaign,
  listRelatedCampaigns,
  ORG_TYPE_LABELS,
  type CampaignDetail,
} from "@/server/repositories/public-data";

export async function generateMetadata({ params }: PageProps<"/campanhas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug).catch(() => null);
  if (!campaign) return { title: "Campanha não encontrada", robots: { index: false } };
  return {
    title: campaign.title,
    description: campaign.summary,
    alternates: { canonical: `/campanhas/${campaign.slug}` },
    openGraph: {
      title: campaign.title,
      description: campaign.summary,
      images: campaign.coverUrl ? [{ url: campaign.coverUrl, alt: campaign.coverAlt }] : undefined,
    },
  };
}

export default function CampaignPage({ params }: PageProps<"/campanhas/[slug]">) {
  return (
    <Suspense fallback={<CampaignSkeleton />}>
      <CampaignContent params={params} />
    </Suspense>
  );
}

async function CampaignContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getPublicCampaign(slug);
  if (!c) notFound();

  const pct = progressPercent(c.stats.netRaisedCents, c.goalCents);
  const accepting = c.acceptingDonations;

  return (
    <>
      <Container className="py-8 sm:py-12">
        <nav aria-label="Trilha" className="text-sm text-muted">
          <Link href="/campanhas" className="hover:underline">
            Campanhas
          </Link>
          {c.category && (
            <>
              {" / "}
              <Link href={`/campanhas?categoria=${c.category.slug}`} className="hover:underline">
                {c.category.name}
              </Link>
            </>
          )}
        </nav>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <article className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {c.category && <Badge tone="trust">{c.category.name}</Badge>}
              {c.status === "paused" && <Badge tone="warmth">Pausada</Badge>}
              {c.status === "completed" && <Badge tone="hope">Concluída</Badge>}
            </div>
            <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{c.title}</h1>
            <p className="mt-3 text-lg text-muted">{c.summary}</p>

            <Gallery campaign={c} />

            {/* Resumo financeiro no mobile, antes da história */}
            <div className="mt-6 lg:hidden">
              <DonationBox campaign={c} pct={pct} accepting={accepting} />
            </div>

            {c.needDescription && (
              <Section title="A necessidade">
                <p className="whitespace-pre-line">{c.needDescription}</p>
              </Section>
            )}

            <Section title="A história">
              <div className="prose-content whitespace-pre-line">{c.story}</div>
              <p className="mt-4 rounded-xl bg-warmth-100 p-4 text-sm">
                <strong className="text-trust">Objetivo: </strong>
                {c.objective}
              </p>
            </Section>

            {c.budget.length > 0 && (
              <Section title="Para que o dinheiro será usado">
                <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
                  {c.budget.map((b, i) => (
                    <li key={i} className="flex items-start justify-between gap-4 p-4 text-sm">
                      <div>
                        <p className="font-semibold text-trust">{b.description}</p>
                        <p className="text-muted">{EXPENSE_CATEGORY_LABELS[b.category] ?? b.category}</p>
                      </div>
                      <p className="shrink-0 font-semibold">{formatBRL(b.plannedCents)}</p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Section title="Prestação de contas" id="prestacao-de-contas">
              <FinancialSummary campaign={c} />
              {c.expenses.length > 0 ? (
                <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white">
                  {c.expenses.map((e) => (
                    <li key={e.id} className="flex items-start justify-between gap-4 p-4 text-sm">
                      <div>
                        <p className="font-semibold text-trust">{e.description}</p>
                        <p className="text-muted">
                          {EXPENSE_CATEGORY_LABELS[e.category]} · {e.supplier} · {formatDate(e.date)}
                        </p>
                        {e.hasPublicReceipt && (
                          // <a>, e não <Link>: o pré-carregamento geraria uma URL assinada por comprovante na tela.
                          <a
                            href={`/comprovantes/despesa/${e.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-semibold text-hope hover:underline"
                          >
                            <ReceiptText className="size-3.5" aria-hidden /> Ver comprovante
                          </a>
                        )}
                      </div>
                      <p className="shrink-0 font-semibold">{formatBRL(e.amountCents)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  Nenhuma despesa aprovada ainda. Despesas aparecem aqui depois da conferência do comprovante.
                </p>
              )}
              {c.reports.length > 0 && (
                <div className="mt-6">
                  <h3 className="font-bold">Relatórios</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {c.reports.map((r) => (
                      <li key={r.id}>
                        <span className="font-semibold">{r.title}</span>
                        {r.publishedAt && <span className="text-muted"> · {formatDate(r.publishedAt)}</span>}
                        {r.summary && <p className="text-muted">{r.summary}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>

            <Section title="Atualizações">
              {c.updates.length > 0 ? (
                <ol className="space-y-4">
                  {c.updates.map((u) => (
                    <li key={u.id} className="rounded-2xl border border-line bg-white p-5">
                      <p className="text-xs text-muted">{formatDate(u.createdAt)}</p>
                      <h3 className="mt-1 font-bold">{u.title}</h3>
                      <p className="mt-2 whitespace-pre-line text-sm">{u.body}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">O responsável ainda não publicou atualizações.</p>
              )}
            </Section>

            <Section title="Se sobrar dinheiro">
              <p className="text-sm">{c.surplusPolicy}</p>
              <p className="mt-2 text-sm">
                Veja a{" "}
                <Link href="/politica-de-doacoes" className="font-semibold text-hope hover:underline">
                  Política de Doações
                </Link>
                .
              </p>
            </Section>

            {c.donors.length > 0 && (
              <Section title="Quem já apoiou">
                <ul className="grid gap-2 sm:grid-cols-2">
                  {c.donors.map((d, i) => (
                    <li key={i} className="rounded-xl border border-line bg-white p-3 text-sm">
                      <p className="font-semibold text-trust">{d.name ?? "Doador anônimo"}</p>
                      {d.message && <p className="mt-0.5 text-muted">“{d.message}”</p>}
                      <p className="mt-1 text-xs text-muted">{formatDate(d.paidAt)}</p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
              <ShareButtons title={c.title} path={`/campanhas/${c.slug}`} />
              <Link
                href={`/denunciar?campanha=${c.slug}`}
                className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-danger hover:underline"
              >
                <Flag className="size-4" aria-hidden /> Denunciar esta campanha
              </Link>
            </div>
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <DonationBox campaign={c} pct={pct} accepting={accepting} />
              <OrganizationBox campaign={c} />
            </div>
          </aside>
        </div>
        <div className="mt-8 lg:hidden">
          <OrganizationBox campaign={c} />
        </div>
      </Container>

      {/* Botão fixo de doação no celular */}
      {accepting && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <ButtonLink href={`/campanhas/${c.slug}/doar`} variant="accent" className="w-full" size="lg">
            <HeartHandshake aria-hidden /> Doar agora
          </ButtonLink>
        </div>
      )}

      {/* Espaço para o rodapé não ficar escondido atrás do botão fixo. */}
      {accepting && <style>{"@media (max-width: 1023px) { body { padding-bottom: calc(5rem + env(safe-area-inset-bottom)); } }"}</style>}

      <Suspense fallback={null}>
        <Related categoryId={c.categoryId} excludeId={c.id} />
      </Suspense>
    </>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  const sectionId = id ?? slugify(title);
  return (
    <section className="mt-10" aria-labelledby={sectionId}>
      <h2 id={sectionId} className="mb-4 scroll-mt-24 text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Gallery({ campaign }: { campaign: CampaignDetail }) {
  if (campaign.gallery.length === 0) return null;
  const [first, ...rest] = campaign.gallery;
  return (
    <div className="mt-6 space-y-3">
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-hope-50">
        <Image src={first!.url} alt={first!.alt} fill priority sizes="(min-width: 1024px) 700px, 100vw" className="object-cover" />
      </div>
      {rest.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {rest.slice(0, 8).map((m, i) => (
            <li key={i} className="relative aspect-square overflow-hidden rounded-xl bg-hope-50">
              <Image src={m.url} alt={m.alt} fill sizes="200px" className="object-cover" loading="lazy" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DonationBox({ campaign: c, pct, accepting }: { campaign: CampaignDetail; pct: number; accepting: boolean }) {
  return (
    <Card className="p-6">
      <p className="text-3xl font-extrabold text-trust">{formatBRL(c.stats.netRaisedCents)}</p>
      <p className="text-sm text-muted">arrecadados de {formatBRL(c.goalCents)} (doações confirmadas)</p>
      <Progress value={pct} label={`${pct}% da meta`} className="mt-4" />
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">Meta atingida</dt>
          <dd className="font-bold text-hope-700">{pct}%</dd>
        </div>
        {c.showDonorCount && (
          <div>
            <dt className="flex items-center gap-1 text-muted">
              <Users className="size-3.5" aria-hidden /> Doações
            </dt>
            <dd className="font-bold">{c.stats.donationCount.toLocaleString("pt-BR")}</dd>
          </div>
        )}
        {c.endsAt && (
          <div className="col-span-2">
            <dt className="flex items-center gap-1 text-muted">
              <CalendarDays className="size-3.5" aria-hidden /> Prazo
            </dt>
            <dd className="font-semibold">{formatDate(c.endsAt)}</dd>
          </div>
        )}
      </dl>
      {accepting ? (
        <ButtonLink href={`/campanhas/${c.slug}/doar`} variant="accent" size="lg" className="mt-6 w-full">
          <HeartHandshake aria-hidden /> Doar agora
        </ButtonLink>
      ) : (
        <Notice tone="info" className="mt-6">
          {closedMessage(c)}
        </Notice>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-muted">
        <ShieldCheck className="size-4 shrink-0 text-hope" aria-hidden />
        Pagamento processado por gateway. O valor só é contado após confirmação do pagamento.
      </p>
    </Card>
  );
}

function closedMessage(c: CampaignDetail): string {
  if (c.status === "completed") return "Esta campanha foi concluída.";
  if (c.status === "published" && !c.organization) {
    return "As doações estão pausadas enquanto a equipe confere o cadastro do responsável.";
  }
  if (c.status === "published") return "O prazo desta campanha terminou.";
  return "Esta campanha não está recebendo doações no momento.";
}

function OrganizationBox({ campaign: c }: { campaign: CampaignDetail }) {
  const org = c.organizationDetail;
  if (!org) return null;
  return (
    <Card className="p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Responsável pela campanha</p>
      <p className="mt-2 flex items-center gap-1.5 text-lg font-bold text-trust">
        {org.name}
        {org.verifiedAt && <BadgeCheck className="size-5 text-hope" aria-hidden />}
      </p>
      <p className="text-sm text-muted">{ORG_TYPE_LABELS[org.type] ?? org.type}</p>
      <p className="mt-1 flex items-center gap-1 text-sm text-muted">
        <MapPin className="size-3.5" aria-hidden /> {org.city}/{org.state}
      </p>
      {org.verifiedAt && (
        <div className="mt-4 rounded-xl bg-hope-50 p-3 text-sm text-hope-700">
          <p className="font-semibold">Beneficiário verificado</p>
          <p className="mt-0.5">
            Documentação analisada pela equipe em {formatDate(org.verifiedAt)}. A verificação é revalidada periodicamente.
          </p>
        </div>
      )}
      {org.description && <p className="mt-4 line-clamp-6 text-sm">{org.description}</p>}
    </Card>
  );
}

function FinancialSummary({ campaign: c }: { campaign: CampaignDetail }) {
  const s = c.stats;
  const rows = [
    { label: "Doações confirmadas", value: s.raisedCents },
    { label: "Estornos e contestações", value: -s.refundedCents },
    { label: "Taxas de pagamento", value: -s.feesCents },
    { label: "Despesas pagas", value: -s.expensesCents },
    { label: "Repasses ao beneficiário", value: -s.payoutsCents },
    ...(s.adjustmentsCents !== 0 ? [{ label: "Ajustes documentados", value: s.adjustmentsCents }] : []),
  ];
  return (
    <div className="rounded-2xl border border-line bg-white p-5">
      <table className="w-full text-sm">
        <caption className="sr-only">Resumo financeiro da campanha</caption>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="py-2 text-left font-normal text-muted">
                {r.label}
              </th>
              <td className="py-2 text-right font-semibold">{formatBRL(r.value)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-trust/20">
            <th scope="row" className="pt-3 text-left font-bold text-trust">
              Saldo ainda não utilizado
            </th>
            <td className="pt-3 text-right font-extrabold text-trust">{formatBRL(s.balanceCents)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-3 text-xs text-muted">
        Saldo contábil da campanha, calculado a partir do livro financeiro. Não corresponde ao saldo bancário da associação.
      </p>
    </div>
  );
}

async function Related({ categoryId, excludeId }: { categoryId: string; excludeId: string }) {
  const related = await listRelatedCampaigns(categoryId, excludeId);
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="relacionadas" className="border-t border-line bg-white py-14">
      <Container>
        <h2 id="relacionadas" className="text-2xl font-bold">
          Outras campanhas parecidas
        </h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((r) => (
            <CampaignCard key={r.id} campaign={r} />
          ))}
        </div>
      </Container>
    </section>
  );
}

function CampaignSkeleton() {
  return (
    <Container className="py-12" aria-busy="true">
      <Skeleton className="h-10 w-2/3" />
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <Skeleton className="aspect-[16/10]" />
        <Skeleton className="h-80" />
      </div>
    </Container>
  );
}
