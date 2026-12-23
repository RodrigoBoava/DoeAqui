"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getServerEnv } from "@/lib/env";
import { getAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/server/auth";
import { createDonation, type CreateDonationResult } from "@/server/donations/donation-service";
import { SupabaseDonationRepository } from "@/server/donations/supabase-repository";
import { logger } from "@/server/logger";
import { getPaymentProvider } from "@/server/payments/provider-factory";
import { SandboxProvider } from "@/server/payments/providers/sandbox";
import { SupabasePaymentRepository } from "@/server/payments/supabase-repository";
import { processPaymentWebhook } from "@/server/payments/webhook-service";
import { rateLimit } from "@/server/security/rate-limit";
import type { DonationInput } from "@/validation/donation";

export async function createDonationAction(input: DonationInput): Promise<CreateDonationResult> {
  if (!(await rateLimit("donation", 8, 10 * 60 * 1000))) {
    return { ok: false, error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }
  try {
    const user = await getSessionUser();
    return await createDonation(input, { userId: user?.id ?? null }, {
      repo: new SupabaseDonationRepository(getAdminClient()),
      provider: getPaymentProvider(),
    });
  } catch (error) {
    logger.error("donation.create_failed", { reason: (error as Error).name });
    return { ok: false, error: "Não foi possível iniciar o pagamento agora. Tente novamente em instantes." };
  }
}

const statusSchema = z.object({ donationId: z.string().uuid(), idempotencyKey: z.string().min(16).max(100) });

/** Consulta de status pelo próprio doador (prova de posse: chave de idempotência da tentativa). */
export async function getDonationStatusAction(input: z.input<typeof statusSchema>) {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { status: null };
  if (!(await rateLimit("donation-status", 150, 10 * 60 * 1000, { shared: false }))) return { status: null };
  const { data } = await getAdminClient()
    .from("donations")
    .select("status")
    .eq("id", parsed.data.donationId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();
  return { status: (data?.status as string | undefined) ?? null };
}

/** SOMENTE SANDBOX: simula a confirmação do PIX pelo gateway (fluxo idêntico ao webhook real). */
export async function simulateSandboxPaymentAction(input: z.input<typeof statusSchema>) {
  const env = getServerEnv();
  if (env.PAYMENT_PROVIDER !== "sandbox" || env.PAYMENT_ENVIRONMENT !== "sandbox" || process.env.VERCEL_ENV === "production") {
    return { ok: false };
  }
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const db = getAdminClient();
  const { data } = await db
    .from("donations")
    .select("id, payment_transactions(external_id)")
    .eq("id", parsed.data.donationId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();
  const externalId = (data?.payment_transactions as { external_id: string }[] | null)?.[0]?.external_id;
  if (!externalId) return { ok: false };

  const provider = getPaymentProvider("sandbox");
  if (!(provider instanceof SandboxProvider)) return { ok: false };
  try {
    provider.setStatus(externalId, "paid");
  } catch {
    return { ok: false };
  }
  const body = JSON.stringify({ eventId: `sbx_evt_${randomUUID()}`, type: "payment.updated", paymentId: externalId, status: "paid" });
  const result = await processPaymentWebhook(
    provider,
    new SupabasePaymentRepository(db),
    new Headers({ "x-sandbox-signature": provider.sign(body) }),
    body,
  );
  return { ok: result.outcome === "processed" };
}
