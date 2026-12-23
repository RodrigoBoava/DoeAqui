import "server-only";
import { getServerEnv } from "@/lib/env";
import { AsaasProvider } from "./providers/asaas";
import { SandboxProvider } from "./providers/sandbox";
import type { PaymentProvider, ProviderId } from "./types";

/**
 * Único ponto que conhece provedores concretos.
 * Para adicionar Pagar.me: implementar PaymentProvider em providers/pagarme.ts
 * e registrar aqui (ver docs/GATEWAY.md).
 */
export function getPaymentProvider(id?: ProviderId): PaymentProvider {
  const env = getServerEnv();
  const provider = id ?? env.PAYMENT_PROVIDER;

  switch (provider) {
    case "sandbox": {
      // No site de produção da Vercel, um pagamento simulado viraria lançamento permanente no livro.
      if (env.PAYMENT_ENVIRONMENT === "production" || process.env.VERCEL_ENV === "production") {
        throw new Error("Provedor sandbox bloqueado em produção.");
      }
      if (!env.SANDBOX_WEBHOOK_SECRET) {
        throw new Error("Defina SANDBOX_WEBHOOK_SECRET (mín. 32 caracteres).");
      }
      return new SandboxProvider(env.SANDBOX_WEBHOOK_SECRET);
    }
    case "asaas": {
      if (!env.ASAAS_API_KEY || !env.ASAAS_WEBHOOK_TOKEN) {
        throw new Error("Defina ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN.");
      }
      return new AsaasProvider({
        apiKey: env.ASAAS_API_KEY,
        webhookToken: env.ASAAS_WEBHOOK_TOKEN,
        environment: env.PAYMENT_ENVIRONMENT,
      });
    }
  }
}

export function paymentsConfigured(): boolean {
  try {
    getPaymentProvider();
    return true;
  } catch {
    return false;
  }
}
