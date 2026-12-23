/** Funções puras de endereço. Usadas também em next.config.ts: não importe nada do app aqui. */

/**
 * Aceita "doeaqui.com.br", "https://doeaqui.com.br/" etc. e devolve só a origem ("https://doeaqui.com.br").
 * Vazio → undefined. Inválido → erro com o nome da variável (em vez de um erro críptico no build).
 */
export function normalizeOrigin(value: string | undefined, name: string): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  const isLocal = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw);
  const candidate = /^https?:\/\//i.test(raw) ? raw : `${isLocal ? "http" : "https"}://${raw}`;
  try {
    return new URL(candidate).origin;
  } catch {
    throw new Error(`A variável ${name} não é um endereço válido. Exemplo: https://meusite.com.br`);
  }
}

const INTERNAL = "http://interno.invalid";

/**
 * Evita redirecionamento para outros sites (?next=). O navegador trata "/\evil.com" e "/<tab>/evil.com"
 * como "//evil.com"; por isso o valor é interpretado como URL, e não só comparado como texto.
 */
export function safeInternalPath(value: unknown, fallback = "/minha-conta"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  try {
    const url = new URL(value, INTERNAL);
    if (url.origin !== INTERNAL || url.pathname.startsWith("//")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
