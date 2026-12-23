import { redactPersonalData, safeJsonParse } from "./redact";
import type { PaymentProvider, PaymentSnapshot, PaymentStatus, ProviderId } from "./types";

/**
 * Processamento de webhooks de pagamento.
 *
 * Fluxo:
 *  1. Verifica autenticidade (token/assinatura). Inválido → 401, nada é aplicado.
 *  2. Normaliza o evento e registra (payload sem dados pessoais) com chave única
 *     (provider, event_id). Evento já processado → 200 (idempotente).
 *  3. Localiza a transação pelo ID externo.
 *  4. RECONSULTA o pagamento no gateway (não confia no corpo do webhook).
 *  5. Aplica via função do banco `apply_payment_update` (idempotente e com
 *     máquina de estados). O banco impede dupla contabilização.
 *  6. Marca o evento como processado/ignorado/falho. Falhas retornam 500 para
 *     o gateway reenviar (retentativa controlada pelo gateway + job de reconciliação).
 */

export interface TransactionRef {
  id: string;
  donationId: string;
  amountCents: number;
  status: PaymentStatus;
}

export interface PaymentRepository {
  /** Registra o evento. Retorna `duplicate` se (provider, eventId) já existir e estiver processado. */
  recordWebhookEvent(input: {
    provider: ProviderId;
    eventId: string;
    eventType: string;
    paymentExternalId?: string;
    payloadRedacted: unknown;
    signatureValid: boolean;
  }): Promise<{ id: string; duplicate: boolean }>;
  markWebhookEvent(
    id: string,
    status: "processed" | "ignored" | "failed",
    error?: string,
  ): Promise<void>;
  findTransactionByExternalId(provider: ProviderId, externalId: string): Promise<TransactionRef | null>;
  applyPaymentUpdate(
    transactionId: string,
    snapshot: PaymentSnapshot,
  ): Promise<{ applied: boolean; reason?: string }>;
}

export interface WebhookResult {
  httpStatus: number;
  outcome:
    | "invalid_signature"
    | "invalid_payload"
    | "duplicate"
    | "ignored_unknown_payment"
    | "ignored_non_payment"
    | "processed"
    | "failed";
  detail?: string;
}

export interface WebhookLogger {
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

const noopLogger: WebhookLogger = { warn: () => {}, error: () => {} };

export async function processPaymentWebhook(
  provider: PaymentProvider,
  repo: PaymentRepository,
  headers: Headers,
  rawBody: string,
  logger: WebhookLogger = noopLogger,
): Promise<WebhookResult> {
  if (rawBody.length > 256 * 1024) {
    return { httpStatus: 413, outcome: "invalid_payload", detail: "payload muito grande" };
  }

  const authentic = await provider.validateWebhook(headers, rawBody);
  if (!authentic) {
    logger.warn("webhook.invalid_signature", { provider: provider.id });
    // Não registramos o payload de requisições não autenticadas (evita poluição/abuso).
    return { httpStatus: 401, outcome: "invalid_signature" };
  }

  let event;
  try {
    event = provider.normalizeWebhookEvent(rawBody);
  } catch {
    logger.warn("webhook.invalid_payload", { provider: provider.id });
    return { httpStatus: 400, outcome: "invalid_payload" };
  }

  const recorded = await repo.recordWebhookEvent({
    provider: provider.id,
    eventId: event.eventId,
    eventType: event.eventType,
    paymentExternalId: event.paymentExternalId,
    payloadRedacted: redactPersonalData(safeJsonParse(rawBody)),
    signatureValid: true,
  });

  if (recorded.duplicate) {
    return { httpStatus: 200, outcome: "duplicate" };
  }

  if (!event.paymentExternalId) {
    await repo.markWebhookEvent(recorded.id, "ignored");
    return { httpStatus: 200, outcome: "ignored_non_payment" };
  }

  try {
    const tx = await repo.findTransactionByExternalId(provider.id, event.paymentExternalId);
    if (!tx) {
      // Pagamento não criado por esta plataforma (ou outro ambiente). Não há o que aplicar.
      await repo.markWebhookEvent(recorded.id, "ignored", "transação desconhecida");
      return { httpStatus: 200, outcome: "ignored_unknown_payment" };
    }

    // Fonte da verdade: consulta direta ao gateway.
    const snapshot = await provider.getPayment(event.paymentExternalId);

    if (snapshot.amountCents !== tx.amountCents) {
      await repo.markWebhookEvent(recorded.id, "failed", "valor divergente entre gateway e doação");
      logger.error("webhook.amount_mismatch", { transactionId: tx.id });
      // 200: reenviar não resolve; vai para a fila de conciliação manual.
      return { httpStatus: 200, outcome: "failed", detail: "amount_mismatch" };
    }
    if (snapshot.externalReference && snapshot.externalReference !== tx.donationId) {
      await repo.markWebhookEvent(recorded.id, "failed", "referência externa divergente");
      logger.error("webhook.reference_mismatch", { transactionId: tx.id });
      return { httpStatus: 200, outcome: "failed", detail: "reference_mismatch" };
    }

    const result = await repo.applyPaymentUpdate(tx.id, snapshot);
    if (!result.applied && result.reason === "transition_not_allowed") {
      // Ex.: contestação ganha (charged_back → paid). O banco não lançou nada: alguém precisa conferir.
      await repo.markWebhookEvent(recorded.id, "failed", `status não aplicado: gateway informou ${snapshot.status}`);
      logger.error("webhook.transition_rejected", { transactionId: tx.id, status: snapshot.status });
      return { httpStatus: 200, outcome: "failed", detail: "transition_not_allowed" };
    }
    await repo.markWebhookEvent(recorded.id, "processed");
    return { httpStatus: 200, outcome: "processed" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "erro desconhecido";
    await repo.markWebhookEvent(recorded.id, "failed", message.slice(0, 500)).catch(() => undefined);
    logger.error("webhook.processing_failed", { provider: provider.id, eventId: event.eventId });
    // 500 → o gateway reenvia; o evento falho é reprocessável pelo job de reconciliação.
    return { httpStatus: 500, outcome: "failed" };
  }
}
