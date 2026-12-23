import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { getAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/server/logger";
import { getPaymentProvider } from "@/server/payments/provider-factory";
import { safeEqual } from "@/server/payments/security";
import { SupabasePaymentRepository } from "@/server/payments/supabase-repository";
import type { ProviderId } from "@/server/payments/types";

/**
 * Reconciliação periódica (Vercel Cron, ver vercel.json).
 * Consulta no gateway as transações em aberto e aplica o status real.
 * Cobre webhooks perdidos e eventos que falharam. Idempotente.
 */
export async function GET(request: Request) {
  const secret = getServerEnv().CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getAdminClient();
  const repo = new SupabasePaymentRepository(db);
  const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
  const pick = (statuses: string[], since: string, limit: number) =>
    db
      .from("payment_transactions")
      .select("id, provider, external_id, amount_cents")
      .in("status", statuses)
      .gte("created_at", since)
      .not("external_id", "is", null)
      .order("last_synced_at", { ascending: true, nullsFirst: true })
      .limit(limit);

  // Em aberto primeiro (webhook perdido = doação não contada). Depois, as já pagas, para detectar
  // estornos e contestações, em rodízio pela última conferência.
  const [open, settled] = await Promise.all([
    pick(["created", "pending"], daysAgo(30), 150),
    pick(["paid", "partially_refunded"], daysAgo(120), 100),
  ]);
  if (open.error || settled.error) {
    logger.error("reconcile.query_failed");
    return NextResponse.json({ error: "query_failed" }, { status: 500 });
  }
  const transactions = [...(open.data ?? []), ...(settled.data ?? [])];

  let applied = 0;
  let failed = 0;
  for (const tx of transactions) {
    try {
      const provider = getPaymentProvider(tx.provider as ProviderId);
      const snapshot = await provider.getPayment(tx.external_id as string);
      if (snapshot.amountCents !== Number(tx.amount_cents)) {
        logger.error("reconcile.amount_mismatch", { transactionId: tx.id });
        failed++;
        continue;
      }
      const result = await repo.applyPaymentUpdate(tx.id as string, snapshot);
      if (result.applied) applied++;
    } catch {
      failed++;
      logger.warn("reconcile.transaction_failed", { transactionId: tx.id });
    }
  }

  logger.info("reconcile.done", { checked: transactions.length, applied, failed });
  return NextResponse.json({ checked: transactions.length, applied, failed });
}
