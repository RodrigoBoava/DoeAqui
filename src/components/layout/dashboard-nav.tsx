"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Navegação lateral dos painéis, com destaque da seção atual. */
export function DashboardNav({ title, nav }: { title: string; nav: { href: string; label: string }[] }) {
  const pathname = usePathname();
  // A rota mais específica que corresponde ao caminho atual fica ativa (ex.: /admin/campanhas/123 → Campanhas).
  const base = (href: string) => href.split("?")[0]!;
  const active = nav
    .filter((n) => pathname === base(n.href) || pathname.startsWith(`${base(n.href)}/`))
    .sort((a, b) => base(b.href).length - base(a.href).length)[0]?.href;
  return <NavList title={title} nav={nav} active={active} />;
}

export function NavList({
  title,
  nav,
  active,
}: {
  title: string;
  nav: { href: string; label: string }[];
  active?: string;
}) {
  return (
    <nav aria-label={title} className="mt-3">
      <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
        {nav.map((n) => {
          const isActive = n.href === active;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative block whitespace-nowrap rounded-xl px-3 py-3 text-sm lg:py-2 font-medium transition-colors",
                  isActive
                    ? "bg-hope-50 font-semibold text-hope-700 lg:before:absolute lg:before:inset-y-2 lg:before:-left-px lg:before:w-1 lg:before:rounded-full lg:before:bg-hope"
                    : "text-trust hover:bg-offwhite",
                )}
              >
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
