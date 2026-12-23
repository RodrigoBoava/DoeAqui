"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, Plus, Search, X } from "lucide-react";

export function MobileMenu({ links }: { links: readonly { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [lastPath, setLastPath] = useState(pathname);

  // Fecha ao navegar (ajuste de estado durante o render, padrão recomendado pelo React).
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 items-center justify-center rounded-full text-trust hover:bg-hope-50"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open && (
        <nav
          id={panelId}
          aria-label="Menu móvel"
          className="absolute inset-x-0 top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-line bg-white px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[var(--shadow-raised)] animate-fade-in"
        >
          <ul className="space-y-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block rounded-xl px-4 py-3 text-base font-medium text-trust hover:bg-hope-50"
                  aria-current={pathname === link.href ? "page" : undefined}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/criar-arrecadacao"
            className="mt-3 flex h-12 items-center justify-center gap-2 rounded-full bg-hope font-semibold text-white"
          >
            <Plus className="size-4" aria-hidden />
            Criar arrecadação
          </Link>
          <Link
            href="/campanhas"
            className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full border border-line bg-white font-semibold text-trust"
          >
            <Search className="size-4" aria-hidden />
            Encontrar campanhas
          </Link>
        </nav>
      )}
    </div>
  );
}
