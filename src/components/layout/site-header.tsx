import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/primitives";
import { MobileMenu } from "./mobile-menu";
import { UserMenu } from "./user-menu";

export const NAV_LINKS = [
  { href: "/campanhas", label: "Campanhas" },
  { href: "/como-funciona", label: "Como funciona" },
  { href: "/transparencia", label: "Transparência" },
  { href: "/seja-beneficiario", label: "Para organizações" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Pular para o conteúdo
      </a>
      <Container className="flex h-16 items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="shrink-0 rounded-xl" >
          <span className="sr-only">Página inicial · </span>
          <Logo tagline compactOnMobile />
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium xl:px-3.5 text-graphite/80 transition-colors hover:bg-hope-50 hover:text-hope-700"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <ButtonLink href="/criar-arrecadacao" size="sm" className="hidden sm:inline-flex">
            <Plus aria-hidden />
            Criar arrecadação
          </ButtonLink>
          <Suspense fallback={<span className="hidden h-9 w-20 sm:block" />}>
            <UserMenu />
          </Suspense>
          <Suspense fallback={<span className="size-11 lg:hidden" aria-hidden />}>
            <MobileMenu links={NAV_LINKS} />
          </Suspense>
        </div>
      </Container>
    </header>
  );
}
