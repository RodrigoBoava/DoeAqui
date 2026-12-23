import { z } from "zod";
import { normalizeOrigin } from "./url";

/**
 * Variáveis de ambiente.
 * - Públicas (NEXT_PUBLIC_*): podem ir para o navegador.
 * - Servidor: NUNCA importar `serverEnv` em Client Components.
 *
 * A aplicação funciona em "modo não configurado" sem Supabase: as páginas
 * mostram estados vazios honestos em vez de dados fictícios.
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
});

export const publicEnv = publicSchema.parse({
  // Sem a variável, a Vercel informa o domínio de produção (evita links e sitemap apontando para localhost).
  NEXT_PUBLIC_SITE_URL:
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL, "NEXT_PUBLIC_SITE_URL") ??
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL, "VERCEL_PROJECT_PRODUCTION_URL"),
  NEXT_PUBLIC_SUPABASE_URL: normalizeOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined,
});

export function supabaseIsConfigured(): boolean {
  return Boolean(publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

const serverSchema = z
  .object({
    SUPABASE_SECRET_KEY: z.string().min(20).optional(),
    PAYMENT_PROVIDER: z.enum(["sandbox", "asaas"]).default("sandbox"),
    PAYMENT_ENVIRONMENT: z.enum(["sandbox", "production"]).default("sandbox"),
    /** Liberação explícita de produção. Só "true" depois de aprovação do gateway e jurídica. */
    PAYMENTS_PRODUCTION_APPROVED: z.enum(["true", "false"]).default("false"),
    ASAAS_API_KEY: z.string().optional(),
    ASAAS_WEBHOOK_TOKEN: z.string().min(32).optional(),
    SANDBOX_WEBHOOK_SECRET: z.string().min(32).optional(),
    CRON_SECRET: z.string().min(32).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_ENVIRONMENT === "production") {
      if (env.PAYMENTS_PRODUCTION_APPROVED !== "true") {
        ctx.addIssue({
          code: "custom",
          message: "Pagamentos em produção exigem PAYMENTS_PRODUCTION_APPROVED=true (após aprovação do gateway).",
        });
      }
      if (env.PAYMENT_PROVIDER === "sandbox") {
        ctx.addIssue({ code: "custom", message: "O provedor sandbox não pode operar em produção." });
      }
    }
  });

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() não pode ser usado no navegador.");
  }
  cached ??= serverSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER || undefined,
    PAYMENT_ENVIRONMENT: process.env.PAYMENT_ENVIRONMENT || undefined,
    PAYMENTS_PRODUCTION_APPROVED: process.env.PAYMENTS_PRODUCTION_APPROVED || undefined,
    ASAAS_API_KEY: process.env.ASAAS_API_KEY || undefined,
    ASAAS_WEBHOOK_TOKEN: process.env.ASAAS_WEBHOOK_TOKEN || undefined,
    SANDBOX_WEBHOOK_SECRET: process.env.SANDBOX_WEBHOOK_SECRET || undefined,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
  });
  return cached;
}

/** Apenas para testes. */
export function resetServerEnvCache() {
  cached = null;
}
