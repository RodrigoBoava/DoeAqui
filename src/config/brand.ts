/**
 * IDENTIDADE DA MARCA — arquivo único de configuração.
 *
 * Nenhum componente deve escrever o nome da marca diretamente: use `brand.*`.
 * Para trocar o nome, logotipo, cores ou contatos, altere APENAS este arquivo
 * (e os arquivos de imagem em /public/brand, gerados a partir do logotipo oficial).
 *
 * ATENÇÃO: não preencha CNPJ, endereço ou representantes com dados inventados.
 * A identificação institucional real fica em `institution` e começa vazia.
 */

export const brand = {
  /** Nome oficial. Antes do lançamento comercial: verificar domínio e registro no INPI. */
  name: "DoeAqui",
  shortName: "DoeAqui",
  /** Assinatura institucional (aparece junto ao logotipo e no rodapé). */
  tagline: "Solidariedade que transforma",
  slogan: "Sua ajuda pode mudar uma história.",
  description:
    "Plataforma de doações para pessoas, animais e causas: qualquer pessoa ou organização verificada pode pedir ajuda, e cada real arrecadado tem prestação de contas pública.",

  /** Chamadas institucionais aprovadas para uso em páginas e campanhas. */
  messages: {
    everyHelp: "Toda ajuda faz a diferença.",
    smallContribution: "Uma pequena contribuição pode transformar uma vida.",
    findCause: "Encontre uma causa para apoiar.",
    tellStory: "Crie sua campanha e conte sua história.",
    together: "Juntos, podemos fazer mais.",
  },

  logo: {
    /** Símbolo (marcador + coração). Versões completas em /public/brand. */
    src: "/brand/symbol.svg",
    horizontal: "/brand/logo-horizontal.svg",
    horizontalWhite: "/brand/logo-horizontal-white.svg",
    stacked: "/brand/logo-stacked.svg",
    alt: "DoeAqui",
    width: 32,
    height: 32,
  },

  /**
   * Paleta oficial (espelhada como variáveis CSS em globals.css).
   * Os nomes técnicos dos tokens (hope/trust/warmth) foram mantidos para não
   * alterar centenas de classes; os valores agora seguem a identidade DoeAqui.
   */
  colors: {
    primary: "#2563EB", // azul royal — cor principal (token: hope)
    primaryDark: "#1D4ED8",
    primaryLight: "#E8EFFE", // fundo do selo do logotipo
    navy: "#0F2A5C", // azul-marinho — títulos e áreas institucionais (token: trust)
    orange: "#F97316", // laranja — detalhes e destaques (token: warmth)
    orangeCta: "#C94D0B", // laranja para botões "Doar" com texto branco (contraste AA)
    white: "#FFFFFF",
    lightGray: "#F5F7FA", // fundos (token: offwhite)
    line: "#E2E8F0",
    text: "#172033",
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
