import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { PawPrint, SearchX } from "lucide-react";
import { CampaignCard } from "@/components/campaigns/campaign-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Container, EmptyState, Skeleton } from "@/components/ui/primitives";
import { BR_STATES, cn } from "@/lib/utils";
import { listCategories, listPublicCampaigns, PAGE_SIZE, type CampaignFilters } from "@/server/repositories/public-data";

export const metadata: Metadata = {
  title: "Campanhas",
  description: "Encontre campanhas verificadas de proteção animal e acompanhe como cada doação é usada.",
  alternates: { canonical: "/campanhas" },
};

type SP = Record<string, string | string[] | undefined>;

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
      <h1 className="text-3xl font-extrabold sm:text-4xl">Campanhas</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Todas foram analisadas antes da publicação. Os valores exibidos são doações confirmadas pelo meio de pagamento.
      </p>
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
  const subcategories = categories.filter((c) => c.parentId);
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
      {/* Formulário GET: filtros ficam na URL (compartilhável) e funcionam sem JavaScript. */}
      <Form action="/campanhas" className="mt-8 rounded-2xl border border-line bg-white p-4 sm:p-5" role="search" aria-label="Filtrar campanhas">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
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
              <option value="">Todas as categorias</option>
              {subcategories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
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
          <Button type="submit" className="w-full md:w-auto">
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
              <span className="inline-block rounded-full border border-line px-3 py-1 font-medium text-muted peer-checked:border-hope peer-checked:bg-hope-50 peer-checked:text-hope-700 peer-focus-visible:ring-2 peer-focus-visible:ring-hope">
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
              Tente outra cidade ou categoria.
            </EmptyState>
          ) : (
            <EmptyState icon={<PawPrint />} title="Nenhuma campanha publicada ainda">
              As campanhas aparecem aqui depois da análise da equipe.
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
                  "flex size-10 items-center justify-center rounded-full text-sm font-semibold",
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
