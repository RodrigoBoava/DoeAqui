import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";

/**
 * Logotipo DoeAqui.
 * Selo (coração + aperto de mão em quadrado arredondado verde-claro) + nome + assinatura.
 * O texto é HTML (usa a fonte da marca e fica nítido em qualquer tela). Para uso fora do
 * site (redes sociais, impressos), use os SVGs em /public/brand.
 */

const HEART_HANDSHAKE =
  "M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762";

/** `bare`: só o traço do coração, na cor do texto (para marcas d'água e fundos coloridos). */
export function LogoSymbol({ className, bare = false }: { className?: string; bare?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("size-9 shrink-0", className)}>
      {!bare && <rect width="48" height="48" rx="11" fill="#E8EFFE" />}
      <g
        transform="translate(10.08 10.56) scale(1.16)"
        fill="none"
        stroke={bare ? "currentColor" : "#2563EB"}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={HEART_HANDSHAKE} />
      </g>
    </svg>
  );
}

type LogoProps = {
  /** "light" para fundos claros; "dark" para fundos escuros (rodapé). */
  tone?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  /** Mostra a assinatura "SOLIDARIEDADE QUE TRANSFORMA". */
  tagline?: boolean;
  /** Esconde a assinatura em telas estreitas, onde ela não cabe ao lado do menu. */
  compactOnMobile?: boolean;
  className?: string;
};

const SIZES = {
  sm: { symbol: "size-8", name: "text-lg", tag: "text-[0.55rem]" },
  md: { symbol: "size-10", name: "text-[1.35rem]", tag: "text-[0.6rem]" },
  lg: { symbol: "size-14", name: "text-3xl", tag: "text-[0.72rem]" },
} as const;

export function Logo({ tone = "light", size = "md", tagline = false, compactOnMobile = false, className }: LogoProps) {
  const s = SIZES[size];
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoSymbol className={s.symbol} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display font-bold tracking-[-0.015em]",
            s.name,
            tone === "dark" ? "text-hope-300" : "text-hope",
          )}
        >
          {brand.name}
        </span>
        {tagline && (
          <span
            className={cn(
              "mt-1 font-display font-semibold uppercase tracking-[0.06em]",
              s.tag,
              compactOnMobile && "hidden min-[480px]:block lg:hidden xl:block",
              tone === "dark" ? "text-white/80" : "text-muted",
            )}
          >
            {brand.tagline}
          </span>
        )}
      </span>
    </span>
  );
}
