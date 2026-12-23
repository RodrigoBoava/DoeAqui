import type { ReactNode } from "react";
import { brand } from "@/config/brand";
import { LogoSymbol } from "@/components/brand/logo";
import { Container, Notice } from "@/components/ui/primitives";

export function InfoPage({
  title,
  intro,
  draft = false,
  updatedAt,
  children,
}: {
  title: string;
  intro?: ReactNode;
  /** Documentos jurídicos ainda não revisados por advogado. */
  draft?: boolean;
  updatedAt?: string;
  children: ReactNode;
}) {
  return (
    <Container className="py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <p className="mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-hope-700">
          <LogoSymbol className="size-6" />
          {brand.name} · {brand.tagline}
        </p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
        {intro && <p className="mt-3 text-lg text-muted">{intro}</p>}
        {updatedAt && <p className="mt-2 text-xs text-muted">Versão: {updatedAt}</p>}
        {draft && (
          <Notice tone="warning" title="Minuta em revisão jurídica" className="mt-6">
            Este documento é um modelo inicial e ainda será revisado por profissional habilitado antes do lançamento.
            Não deve ser interpretado como posição jurídica definitiva da associação.
          </Notice>
        )}
        <div className="prose-content mt-8 max-w-none">{children}</div>
      </div>
    </Container>
  );
}
