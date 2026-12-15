import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/server/logger";
import { getPaymentProvider } from "@/server/payments/provider-factory";
import { SupabasePaymentRepository } from "@/server/payments/supabase-repository";
import { processPaymentWebhook } from "@/server/payments/webhook-service";
import type { ProviderId } from "@/server/payments/types";

/**
 * POST /api/webhooks/payments/{asaas|sandbox}
 * Configure no painel do gateway: https://SEU-DOMINIO/api/webhooks/payments/asaas
 */
const PROVIDERS: ProviderId[] = ["asaas", "sandbox"];

export async function POST(request: Request, ctx: RouteContext<"/api/webhooks/payments/[provider]">) {
  const { provider: providerParam } = await ctx.params;
  if (!PROVIDERS.includes(providerParam as ProviderId)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let provider;
  try {
    provider = getPaymentProvider(providerParam as ProviderId);
  } catch {
    logger.warn("webhook.provider_not_configured", { provider: providerParam });
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const rawBody = await request.text();
  const result = await processPaymentWebhook(
    provider,
    new SupabasePaymentRepository(getAdminClient()),
    request.headers,
    rawBody,
    logger,
  );

  if (result.outcome !== "processed" && result.outcome !== "duplicate") {
    logger.info("webhook.result", { provider: provider.id, outcome: result.outcome });
  }
  return NextResponse.json({ outcome: result.outcome }, { status: result.httpStatus });
}
