import Link from "next/link";
import { brand, institution, techCompany } from "@/config/brand";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/primitives";

const COLUMNS = [
  {
    title: "Plataforma",
    links: [
      { href: "/sobre", label: "Sobre" },
      { href: "/como-funciona", label: "Como funciona" },
      { href: "/como-ajudamos", label: "Como ajudamos" },
      { href: "/transparencia", label: "Transparência financeira" },
      { href: "/perguntas-frequentes", label: "Perguntas frequentes" },
    ],
  },
  {
    title: "Participe",
    links: [
      { href: "/campanhas", label: "Encontrar campanhas" },
      { href: "/criar-arrecadacao", label: "Criar arrecadação" },
      { href: "/seja-beneficiario", label: "Seja um beneficiário" },
      { href: "/contato", label: "Contato" },
      { href: "/denunciar", label: "Denunciar campanha" },
    ],
  },
  {
    title: "Políticas",
    links: [
      { href: "/termos-de-uso", label: "Termos de uso" },
      { href: "/politica-de-privacidade", label: "Política de privacidade" },
      { href: "/politica-de-doacoes", label: "Política de doações" },
      { href: "/politica-de-reembolso", label: "Política de reembolsos" },
      { href: "/privacidade/solicitacao", label: "Seus dados (LGPD)" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-trust text-white/85">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo tone="dark" tagline />
          <p className="mt-5 max-w-xs font-display text-base font-semibold leading-snug text-white">{brand.slogan}</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/70">{brand.messages.together}</p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-sm font-semibold text-white">{col.title}</h2>
            <ul className="mt-3 space-y-1 text-sm md:space-y-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-block py-1.5 text-white/75 hover:text-white hover:underline md:py-0">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-2 py-6 text-xs text-white/60 sm:flex-row sm:justify-between">
          <p>
            {institution.legalName && institution.showInFooter
              ? `${institution.legalName}${institution.cnpj ? ` · CNPJ ${institution.cnpj}` : ""}`
              : "Identificação institucional da associação: a configurar."}
          </p>
          {techCompany.legalName && techCompany.showInFooter && (
            <p>
              Tecnologia: {techCompany.legalName}
              {techCompany.cnpj ? ` · CNPJ ${techCompany.cnpj}` : ""}
            </p>
          )}
        </Container>
      </div>
    </footer>
  );
}
