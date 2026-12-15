/**
 * IDENTIDADE DA MARCA — arquivo único de configuração.
 *
 * Nenhum componente deve escrever o nome da marca diretamente: use `brand.*`.
 * Para trocar o nome, logotipo, cores ou contatos, altere APENAS este arquivo
 * (e os arquivos de imagem em /public/brand).
 *
 * ATENÇÃO: não preencha CNPJ, endereço ou representantes com dados inventados.
 * A identificação institucional real fica em `institution` e começa vazia.
 */

export const brand = {
  /** Nome provisório. Substitua quando a marca for definida. */
  name: "Elo Solidário",
  shortName: "Elo",
  slogan: "Ajuda que chega. Transparência que você vê.",
  description:
    "Plataforma de doações que conecta quem quer ajudar a organizações e protetores verificados, com prestação de contas pública de cada real arrecadado.",

  logo: {
    /** SVG com fundo transparente. Use `currentColor` para herdar a cor. */
    src: "/brand/logo.svg",
    alt: "Logotipo",
    width: 32,
    height: 32,
  },
  favicon: "/favicon.ico",
  ogImage: "/brand/og-image.png",

  /** Paleta institucional (também exposta como variáveis CSS em globals.css). */
  colors: {
    hope: "#16845B", // verde esperança — ação principal
    warmth: "#F2A94A", // amarelo acolhimento — detalhes
    trust: "#203B50", // azul confiança — institucional
    offWhite: "#F7F5EF", // fundos claros
    graphite: "#252B2A", // texto
  },

  social: {
    instagram: "",
    facebook: "",
    youtube: "",
    linkedin: "",
    tiktok: "",
  },

  contact: {
    email: "",
    whatsapp: "",
    privacyEmail: "", // canal do encarregado (DPO) — obrigatório antes do lançamento
  },
} as const;

/**
 * Identificação da ASSOCIAÇÃO (entidade que recebe as doações).
 * Preencha somente com dados reais e validados juridicamente.
 */
export const institution = {
  legalName: "",
  cnpj: "",
  address: "",
  /** Mostrado no rodapé quando preenchido. */
  showInFooter: true,
} as const;

/**
 * Identificação da EMPRESA DE TECNOLOGIA (desenvolvedora/mantenedora).
 * Separada da associação: patrimônio e receitas não se misturam.
 */
export const techCompany = {
  legalName: "",
  cnpj: "",
  showInFooter: false,
} as const;

export function institutionIsConfigured(): boolean {
  return institution.legalName.length > 0 && institution.cnpj.length > 0;
}
