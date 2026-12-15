import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerEnv } from "@/lib/env";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "@/server/payments/provider-factory";
import { SandboxProvider } from "@/server/payments/providers/sandbox";
import { safeEqual } from "@/server/payments/security";
import { SupabasePaymentRepository } from "@/server/payments/supabase-repository";
import { processPaymentWebhook } from "@/server/payments/webhook-service";

/**
 * SIMULADOR DE SANDBOX — somente desenvolvimento/testes.
 * Muda o status de um pagamento no gateway simulado e dispara o webhook
 * assinado pelo mesmo caminho de produção. Retorna 404 fora do sandbox.
 */
const schema = z.object({
  externalId: z.string().startsWith("sbx_"),
  status: z.enum(["paid", "failed", "refunded", "partially_refunded", "charged_back", "cancelled"]),
  refundedTotalCents: z.number().int().nonnegative().optional(),
});

export async function POST(request: Request) {
  const env = getServerEnv();
  if (env.PAYMENT_PROVIDER !== "sandbox" || env.PAYMENT_ENVIRONMENT !== "sandbox" || process.env.VERCEL_ENV === "production") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  // Mesmo em sandbox, exige a chave (evita que terceiros "paguem" doações num ambiente de homologação).
  const key = request.headers.get("x-sandbox-key") ?? "";
  if (!env.SANDBOX_WEBHOOK_SECRET || !safeEqual(key, env.SANDBOX_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const provider = getPaymentProvider("sandbox");
  if (!(provider instanceof SandboxProvider)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  try {
    provider.setStatus(parsed.data.externalId, parsed.data.status, parsed.data.refundedTotalCents);
  } catch {
    return NextResponse.json({ error: "payment_not_found" }, { status: 404 });
  }

  const body = JSON.stringify({
    eventId: `sbx_evt_${randomUUID()}`,
    type: "payment.updated",
    paymentId: parsed.data.externalId,
    status: parsed.data.status,
    refundedTotalCents: parsed.data.refundedTotalCents,
  });
  const result = await processPaymentWebhook(
    provider,
    new SupabasePaymentRepository(getAdminClient()),
    new Headers({ "x-sandbox-signature": provider.sign(body) }),
    body,
  );
  return NextResponse.json(result, { status: result.httpStatus });
}
