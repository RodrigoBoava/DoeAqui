import { Suspense, type ReactNode } from "react";
import { LogoSymbol } from "@/components/brand/logo";
import { DashboardNav, NavList } from "./dashboard-nav";
import { Container } from "@/components/ui/primitives";

export function DashboardShell({
  title,
  nav,
  children,
}: {
  title: string;
  nav: { href: string; label: string }[];
  children: ReactNode;
}) {
  return (
    <div className="bg-offwhite">
      <Container className="py-8 sm:py-12">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
          <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-[var(--radius-card)] border border-line bg-white p-3 shadow-[var(--shadow-card)]">
              <p className="flex items-center gap-2 px-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted">
                <LogoSymbol className="size-5" />
                {title}
              </p>
              <Suspense fallback={<NavList title={title} nav={nav} />}>
                <DashboardNav title={title} nav={nav} />
              </Suspense>
            </div>
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </Container>
    </div>
  );
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Rascunho",
  submitted: "Enviado",
  under_review: "Em análise",
  approved: "Aprovado",
  published: "Publicada",
  paused: "Pausada",
  completed: "Concluída",
  rejected: "Reprovado",
  suspended: "Suspenso",
  cancelled: "Cancelado",
  expired: "Expirado",
  needs_revalidation: "Revalidação pendente",
  created: "Criado",
  pending: "Aguardando pagamento",
  paid: "Pago",
  failed: "Falhou",
  refunded: "Estornado",
  partially_refunded: "Estorno parcial",
  charged_back: "Contestado",
  requested: "Solicitado",
  open: "Aberta",
  investigating: "Em apuração",
  resolved: "Resolvida",
  dismissed: "Arquivada",
  in_progress: "Em andamento",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    ["approved", "published", "paid", "completed", "resolved"].includes(status)
      ? "bg-hope-50 text-hope-700 border-hope/20"
      : ["rejected", "suspended", "failed", "charged_back", "cancelled", "expired"].includes(status)
        ? "bg-danger-50 text-danger border-danger/20"
        : ["submitted", "under_review", "requested", "pending", "investigating", "needs_revalidation"].includes(status)
          ? "bg-warmth-100 text-graphite border-warmth/40"
          : "bg-offwhite text-muted border-line";
  return (
    <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{statusLabel(status)}</span>
  );
}
