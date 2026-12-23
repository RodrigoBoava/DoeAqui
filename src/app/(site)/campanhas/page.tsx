import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { HeartHandshake, Plus, SearchX } from "lucide-react";
import { categoryIcon } from "@/components/campaigns/category-icon";
import { causeOf, groupCategories } from "@/lib/categories";
import { CampaignCard } from "@/components/campaigns/campaign-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Container, EmptyState, Skeleton } from "@/components/ui/primitives";
import { BR_STATES, cn } from "@/lib/utils";
import { listCategories, listPublicCampaigns, PAGE_SIZE, type CampaignFilters } from "@/server/repositories/public-data";

export const metadata: Metadata = {
  title: "Campanhas",
  description: "Encontre arrecadações verificadas por causa (animais, saúde, crianças, emergências e mais) e acompanhe como cada doação é usada.",
  alternates: { canonical: "/campanhas" },
};

type SP = Record<string, string | string[] | undefined>;

const CHIP =
  "inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition-colors [&_svg]:size-4";
const CHIP_ACTIVE = "border-hope bg-hope text-white shadow-sm shadow-hope/20";
const CHIP_IDLE = "border-line bg-white text-trust hover:border-hope/40 hover:bg-hope-50";

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() ? s.trim().slice(0, 100) : undefined;
}

function parseFilters(sp: SP): CampaignFilters {
  const state = one(sp.uf)?.toUpperCase();
  const sort = one(sp.ordem);
  const page = Number(one(sp.pagina) ?? "1");
  return {
    q: one(sp.q),
    category: one(sp.categoria),
    state: state && (BR_STATES as readonly string[]).includes(state) ? state : undefined,
    status: one(sp.situacao) === "concluidas" ? "completed" : "published",
    sort: sort === "recentes" ? "recent" : sort === "encerrando" ? "ending" : "relevance",
    page: Number.isInteger(page) && page > 0 && page < 1000 ? page : 1,
  };
}

export default function CampaignsPage({ searchParams }: PageProps<"/campanhas">) {
  return (
    <Container className="py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Campanhas</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Todas foram analisadas antes da publicação. Os valores exibidos são doações confirmadas pelo meio de pagamento.
          </p>
        </div>
        <ButtonLink href="/criar-arrecadacao" variant="outline">
          <Plus aria-hidden /> Criar arrecadação
        </ButtonLink>
      </div>
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function Results({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const [categories, result] = await Promise.all([listCategories(), listPublicCampaigns(filters)]);
  const groups = groupCategories(categories);
  const activeCause = filters.category ? causeOf(categories, filters.category) : undefined;

  /** Link de causa que preserva busca, estado e ordem (e volta para a página 1). */
  const causeHref = (slug?: string) => {
    const params = new URLSearchParams();
    for (const k of ["q", "uf", "ordem", "situacao"]) {
      const val = one(sp[k]);
      if (val) params.set(k, val);
    }
    if (slug) params.set("categoria", slug);
    const qs = params.toString();
    return qs ? `/campanhas?${qs}` : "/campanhas";
  };
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const val = one(v);
      if (val && k !== "pagina") params.set(k, val);
    }
    if (page > 1) params.set("pagina", String(page));
    const qs = params.toString();
    return `/campanhas${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      {groups.length > 0 && (
        <nav aria-label="Filtrar por causa" className="-mx-4 mt-8 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <ul className="flex gap-2 sm:flex-wrap">
            <li>
              <Link
                href={causeHref()}
                aria-current={!filters.category ? "page" : undefined}
                className={cn(CHIP, !filters.category ? CHIP_ACTIVE : CHIP_IDLE)}
              >
                <HeartHandshake aria-hidden /> Todas
              </Link>
            </li>
            {groups.map(({ cause }) => {
              const Icon = categoryIcon(cause.icon);
              const active = activeCause?.id === cause.id;
              return (
                <li key={cause.id}>
                  <Link
                    href={causeHref(cause.slug)}
                    aria-current={active ? "page" : undefined}
                    className={cn(CHIP, active ? CHIP_ACTIVE : CHIP_IDLE)}
                  >
                    <Icon aria-hidden /> {cause.name}
                  </Link>
                </li>
              );
            })}
          </ul>
          {activeCause && (groups.find((g) => g.cause.id === activeCause.id)?.children.length ?? 0) > 0 && (
            <ul className="mt-3 flex gap-2 sm:flex-wrap" aria-label={`Subcategorias de ${activeCause.name}`}>
              {groups
                .find((g) => g.cause.id === activeCause.id)!
                .children.map((c) => {
                  const active = filters.category === c.slug;
                  return (
                    <li key={c.id}>
                      <Link
                        href={causeHref(active ? activeCause.slug : c.slug)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "inline-flex min-h-9 items-center whitespace-nowrap rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors",
                          active ? "border-hope bg-hope-50 text-hope-700" : "border-line bg-white text-muted hover:border-hope/40 hover:text-hope-700",
                        )}
                      >
                        {c.name}
                      </Link>
                    </li>
                  );
                })}
            </ul>
          )}
        </nav>
      )}

      {/* Formulário GET: filtros ficam na URL (compartilhável) e funcionam sem JavaScript. */}
      <Form action="/campanhas" className="mt-5 rounded-2xl border border-line bg-white p-4 sm:p-5" role="search" aria-label="Filtrar campanhas">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.6fr_1.3fr_1.1fr_1.2fr_auto]">
          <div>
            <label htmlFor="q" className="sr-only">
              Buscar
            </label>
            <Input id="q" name="q" type="search" placeholder="Buscar por nome, cidade…" defaultValue={filters.q} />
          </div>
          <div>
            <label htmlFor="categoria" className="sr-only">
              Categoria
            </label>
            <Select id="categoria" name="categoria" defaultValue={filters.category ?? ""}>
              <option value="">Todas as causas</option>
              {groups.map(({ cause, children }) =>
                children.length === 0 ? (
                  <option key={cause.id} value={cause.slug}>
                    {cause.name}
                  </option>
                ) : (
                  <optgroup key={cause.id} label={cause.name}>
                    <option value={cause.slug}>{cause.name} (todas)</option>
                    {children.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ),
              )}
            </Select>
          </div>
          <div>
            <label htmlFor="uf" className="sr-only">
              Estado
            </label>
            <Select id="uf" name="uf" defaultValue={filters.state ?? ""}>
              <option value="">Todo o Brasil</option>
              {BR_STATES.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="ordem" className="sr-only">
              Ordenar
            </label>
            <Select
              id="ordem"
              name="ordem"
              defaultValue={filters.sort === "recent" ? "recentes" : filters.sort === "ending" ? "encerrando" : ""}
            >
              <option value="">Mais relevantes</option>
              <option value="recentes">Mais recentes</option>
              <option value="encerrando">Encerrando em breve</option>
            </Select>
          </div>
          <Button type="submit" className="w-full lg:w-auto">
            Filtrar
          </Button>
        </div>
        <fieldset className="mt-3 flex flex-wrap gap-2 text-sm">
          <legend className="sr-only">Situação</legend>
          {[
            { v: "", label: "Recebendo doações" },
            { v: "concluidas", label: "Concluídas" },
          ].map((o) => (
            <label key={o.v} className="cursor-pointer">
              <input
                type="radio"
                name="situacao"
                value={o.v}
                defaultChecked={(filters.status === "completed" ? "concluidas" : "") === o.v}
                className="peer sr-only"
              />
              <span className="inline-flex min-h-10 items-center rounded-full border border-line px-4 py-1 font-medium text-muted peer-checked:border-hope peer-checked:bg-hope-50 peer-checked:text-hope-700 peer-focus-visible:ring-2 peer-focus-visible:ring-hope">
                {o.label}
              </span>
            </label>
          ))}
        </fieldset>
      </Form>

      <p className="mt-6 text-sm text-muted" aria-live="polite">
        {result.configured
          ? `${result.total} ${result.total === 1 ? "campanha encontrada" : "campanhas encontradas"}`
          : "A plataforma ainda não está conectada ao banco de dados."}
      </p>

      {result.items.length === 0 ? (
        <div className="mt-6">
          {filters.q || filters.category || filters.state ? (
            <EmptyState
              icon={<SearchX />}
              title="Nenhuma campanha com esses filtros"
              action={
                <ButtonLink href="/campanhas" variant="outline">
                  Limpar filtros
                </ButtonLink>
              }
            >
              Tente outra cidade ou causa.
            </EmptyState>
          ) : (
            <EmptyState
              title="Nenhuma campanha publicada ainda"
              action={<ButtonLink href="/criar-arrecadacao">Criar arrecadação</ButtonLink>}
            >
              As campanhas aparecem aqui depois da análise da equipe. Que tal ser a primeira?
            </EmptyState>
          )}
        </div>
      ) : (
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((c, i) => (
            <CampaignCard key={c.id} campaign={c} priority={i < 3} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Paginação" className="mt-10 flex items-center justify-center gap-2">
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => Math.abs(p - (filters.page ?? 1)) <= 2 || p === 1 || p === totalPages)
            .map((p) => (
              <Link
                key={p}
                href={pageHref(p)}
                aria-current={p === filters.page ? "page" : undefined}
                className={cn(
                  "flex size-11 items-center justify-center rounded-full text-sm font-semibold",
                  p === filters.page ? "bg-trust text-white" : "bg-white text-trust hover:bg-trust-50",
                )}
              >
                {p}
              </Link>
            ))}
        </nav>
      )}
    </>
  );
}

function ResultsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando campanhas">
      <Skeleton className="mt-8 h-32" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-96" />
        ))}
      </div>
    </div>
  );
}
