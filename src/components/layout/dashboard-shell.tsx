import Link from "next/link";
import type { ReactNode } from "react";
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
    <Container className="py-8 sm:py-12">
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <aside>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
          <nav aria-label={title} className="mt-3">
            <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    className="block whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-trust hover:bg-white"
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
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
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{statusLabel(status)}</span>
  );
}
