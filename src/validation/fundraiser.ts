import { z } from "zod";
import { BR_STATES } from "@/lib/utils";

/** Regras do assistente "Criar arrecadação". As mesmas no navegador (aviso na hora) e no servidor. */

export const basicsSchema = z.object({
  categoryId: z.string().uuid("Escolha uma causa"),
  title: z.string().trim().min(8, "Dê um título com pelo menos 8 letras").max(140, "Use até 140 letras"),
  /** Reais inteiros: centavos só atrapalham numa meta. */
  goalReais: z.number({ error: "Informe o valor" }).int().min(10, "A meta mínima é R$ 10").max(1_000_000_000, "Valor alto demais"),
  city: z.string().trim().min(2, "Informe a cidade").max(120),
  state: z.enum(BR_STATES, { error: "Escolha o estado" }),
});

export const storySchema = z.object({
  story: z.string().trim().min(50, "Conte um pouco mais (mínimo de 50 letras)").max(20_000),
  objective: z.string().trim().min(10, "Explique em poucas palavras (mínimo de 10 letras)").max(300, "Use até 300 letras"),
});

export const fundraiserSchema = basicsSchema.extend(storySchema.shape);

/** O que está digitado, ainda incompleto. */
export interface FundraiserForm {
  categoryId: string;
  title: string;
  goalReais: number | null;
  city: string;
  state: string;
  story: string;
  objective: string;
}

export const EMPTY_FORM: FundraiserForm = { categoryId: "", title: "", goalReais: null, city: "", state: "", story: "", objective: "" };

export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(schema: z.ZodType, value: unknown): FieldErrors {
  const parsed = schema.safeParse(value);
  const errors: FieldErrors = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0] ?? "form")] ??= i.message;
  return errors;
}

/** Resumo do card, tirado do começo da história e cortado entre palavras. */
export function summaryFrom(story: string, max = 200): string {
  const text = story.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.6 ? space : max).replace(/[\s.,;:!?-]+$/, "")}…`;
}

export function maskCpfInput(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  const main = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(".");
  return d.length > 9 ? `${main}-${d.slice(9)}` : main;
}
