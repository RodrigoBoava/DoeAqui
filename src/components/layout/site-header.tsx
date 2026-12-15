import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { brand } from "@/config/brand";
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
    <header className="sticky top-0 z-40 border-b border-line/80 bg-offwhite/90 backdrop-blur supports-[backdrop-filter]:bg-offwhite/75">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Pular para o conteúdo
      </a>
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${brand.name} — página inicial`}>
          <Image src={brand.logo.src} alt="" width={brand.logo.width} height={brand.logo.height} priority />
          <span className="text-lg font-bold tracking-tight text-trust">{brand.name}</span>
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-2 text-sm font-medium text-graphite/80 transition-colors hover:bg-white hover:text-trust"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ButtonLink href="/campanhas" size="sm" className="hidden sm:inline-flex">
            <Search aria-hidden />
            Encontrar campanhas
          </ButtonLink>
          <Suspense fallback={<span className="hidden h-9 w-20 sm:block" />}>
            <UserMenu />
          </Suspense>
          <Suspense fallback={<span className="size-10 lg:hidden" aria-hidden />}>
            <MobileMenu links={NAV_LINKS} />
          </Suspense>
        </div>
      </Container>
    </header>
  );
}
