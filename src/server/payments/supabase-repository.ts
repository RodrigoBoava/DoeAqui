import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentRepository, TransactionRef } from "./webhook-service";
import type { PaymentSnapshot, ProviderId } from "./types";

/** Implementação do repositório de pagamentos usando o cliente service_role. */
export class SupabasePaymentRepository implements PaymentRepository {
  constructor(private readonly db: SupabaseClient) {}

  async recordWebhookEvent(input: Parameters<PaymentRepository["recordWebhookEvent"]>[0]) {
    const { data, error } = await this.db
      .from("payment_webhook_events")
      .insert({
        provider: input.provider,
        external_event_id: input.eventId,
        event_type: input.eventType,
        payment_external_id: input.paymentExternalId ?? null,
        payload_redacted: input.payloadRedacted ?? {},
        signature_valid: input.signatureValid,
        attempts: 1,
      })
      .select("id")
      .single();

    if (!error && data) return { id: data.id as string, duplicate: false };

    if (error?.code !== "23505") throw new Error(`Falha ao registrar webhook: ${error?.message}`);

    // Já existe: só reprocessa se a tentativa anterior não concluiu.
    const existing = await this.db
      .from("payment_webhook_events")
      .select("id, processing_status, attempts")
      .eq("provider", input.provider)
      .eq("external_event_id", input.eventId)
      .single();
    if (existing.error || !existing.data) throw new Error("Falha ao ler webhook existente.");

    const { id, processing_status, attempts } = existing.data as {
      id: string;
      processing_status: string;
      attempts: number;
    };
    if (processing_status === "processed" || processing_status === "ignored") {
      return { id, duplicate: true };
    }
    if (attempts >= 10) {
      // Limite de retentativas: segue para conciliação manual.
      return { id, duplicate: true };
    }
    await this.db
      .from("payment_webhook_events")
      .update({ attempts: attempts + 1 })
      .eq("id", id);
    return { id, duplicate: false };
  }

  async markWebhookEvent(id: string, status: "processed" | "ignored" | "failed", error?: string) {
    const { error: err } = await this.db
      .from("payment_webhook_events")
      .update({
        processing_status: status,
        last_error: error ?? null,
        processed_at: status === "failed" ? null : new Date().toISOString(),
      })
      .eq("id", id);
    if (err) throw new Error(`Falha ao atualizar webhook: ${err.message}`);
  }

  async findTransactionByExternalId(provider: ProviderId, externalId: string): Promise<TransactionRef | null> {
    const { data, error } = await this.db
      .from("payment_transactions")
      .select("id, donation_id, amount_cents, status")
      .eq("provider", provider)
      .eq("external_id", externalId)
      .maybeSingle();
    if (error) throw new Error(`Falha ao buscar transação: ${error.message}`);
    if (!data) return null;
    return {
      id: data.id as string,
      donationId: data.donation_id as string,
      amountCents: Number(data.amount_cents),
      status: data.status as TransactionRef["status"],
    };
  }

  async applyPaymentUpdate(transactionId: string, s: PaymentSnapshot) {
    const result = await this.rpcApply(transactionId, s);
    // Webhook de pagamento perdido: a primeira notícia já é um estorno/contestação. Registra a
    // doação e depois o estorno; sem isso, o banco recusa o salto e o dinheiro some do livro.
    const skippedPaid =
      result.reason === "transition_not_allowed" &&
      ["created", "pending"].includes(result.from ?? "") &&
      ["refunded", "partially_refunded", "charged_back"].includes(s.status);
    if (!skippedPaid) return result;
    await this.rpcApply(transactionId, { ...s, status: "paid", refundedTotalCents: undefined });
    return this.rpcApply(transactionId, s);
  }

  private async rpcApply(transactionId: string, s: PaymentSnapshot) {
    const { data, error } = await this.db.rpc("apply_payment_update", {
      p_transaction_id: transactionId,
      p_status: s.status,
      p_fee_cents: s.feeCents ?? null,
      p_net_cents: s.netCents ?? null,
      p_raw_status: s.rawStatus,
      p_refunded_total_cents: s.refundedTotalCents ?? null,
    });
    if (error) throw new Error(`Falha ao aplicar pagamento: ${error.message}`);
    return data as { applied: boolean; reason?: string; from?: string };
  }
}
