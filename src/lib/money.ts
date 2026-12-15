/**
 * Dinheiro: sempre inteiro em centavos. Nunca some ou multiplique floats.
 */

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const brlCompactFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export type Cents = number;

export function assertCents(value: number): asserts value is Cents {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`Valor em centavos inválido: ${value}`);
  }
}

export function formatBRL(cents: Cents | bigint | string, opts: { compact?: boolean } = {}): string {
  const n = typeof cents === "number" ? cents : Number(cents);
  assertCents(n);
  // Divisão apenas para exibição.
  return (opts.compact && n % 100 === 0 ? brlCompactFormatter : brlFormatter).format(n / 100);
}

/**
 * Converte texto digitado ("1.234,56", "50", "R$ 10,5") em centavos.
 * Retorna null se inválido. Não usa aritmética de ponto flutuante.
 */
export function parseBRLToCents(input: string): Cents | null {
  const cleaned = input.replace(/R\$\s?/i, "").replace(/\s/g, "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleaned)) return null;
  const [intPart, decPart = ""] = cleaned.replace(/\./g, "").split(",");
  const cents = Number(intPart) * 100 + Number(decPart.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Converte valor decimal vindo de APIs externas (ex.: 150.5 do gateway) em centavos
 * passando por string, evitando erros como 0.1 + 0.2.
 */
export function decimalToCents(value: number | string): Cents {
  const str = typeof value === "number" ? value.toFixed(2) : value.trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2})\d*)?$/.exec(str);
  if (!match) throw new TypeError(`Valor decimal inválido: ${value}`);
  const [, sign, int, dec = ""] = match;
  const cents = Number(int) * 100 + Number(dec.padEnd(2, "0"));
  return sign ? -cents : cents;
}

/** Converte centavos para o decimal esperado por APIs ("150.50" → 150.5). */
export function centsToDecimal(cents: Cents): number {
  assertCents(cents);
  return Number(`${Math.trunc(cents / 100)}.${String(Math.abs(cents % 100)).padStart(2, "0")}`);
}

/** Percentual inteiro (0–100) para barras de progresso. */
export function progressPercent(raised: Cents, goal: Cents): number {
  if (goal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((raised * 100) / goal)));
}
