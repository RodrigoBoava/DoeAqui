import { randomUUID } from "node:crypto";
import { z } from "zod";
import { hmacSha256Hex, safeEqual } from "../security";
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  NormalizedWebhookEvent,
  PaymentProvider,
  PaymentSnapshot,
  PaymentStatus,
  RecurringPaymentInput,
  RefundResult,
} from "../types";

/**
 * Provedor SANDBOX para desenvolvimento local e testes automatizados.
 *
 * - NÃO movimenta dinheiro e NÃO pode ser usado em produção (bloqueado em env.ts).
 * - Mantém o estado em memória do processo.
 * - Os webhooks são assinados com HMAC-SHA256 (header x-sandbox-signature) para
 *   exercitar o mesmo caminho de verificação usado com gateways reais.
 * - O QR Code exibido é marcado como "SANDBOX" e não é um PIX válido.
 */

interface SandboxPayment extends PaymentSnapshot {
  reference: string;
}

// Compartilhado entre módulos do mesmo processo (rotas e Server Actions em dev).
const globalStore = globalThis as unknown as { __sandboxPayments?: Map<string, SandboxPayment> };
const store = (globalStore.__sandboxPayments ??= new Map<string, SandboxPayment>());

const webhookSchema = z.object({
  eventId: z.string().min(1).max(200),
  type: z.string().min(1).max(100),
  paymentId: z.string().min(1).max(100),
  status: z.enum([
    "pending",
    "paid",
    "failed",
    "cancelled",
    "refunded",
    "partially_refunded",
    "charged_back",
    "expired",
  ]),
  refundedTotalCents: z.number().int().nonnegative().optional(),
});

export type SandboxWebhookBody = z.infer<typeof webhookSchema>;

/** Taxa fictícia do sandbox: 0,99% (somente para exercitar os lançamentos de taxa). */
const SANDBOX_FEE_BPS = 99;

export class SandboxProvider implements PaymentProvider {
  readonly id = "sandbox" as const;
  readonly environment = "sandbox" as const;

  constructor(private readonly webhookSecret: string) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const externalId = `sbx_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const fee = Math.floor((input.amountCents * SANDBOX_FEE_BPS) / 10_000);
    store.set(externalId, {
      externalId,
      reference: input.donationId,
      externalReference: input.donationId,
      status: "pending",
      rawStatus: "PENDING",
      amountCents: input.amountCents,
      feeCents: fee,
      netCents: input.amountCents - fee,
    });
    return {
      externalId,
      status: "pending",
      rawStatus: "PENDING",
      pixCopyPaste: input.method === "pix" ? `SANDBOX-NAO-E-UM-PIX-VALIDO-${externalId}` : undefined,
      checkoutUrl: input.method === "credit_card" ? `/sandbox/checkout/${externalId}` : undefined,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };
  }

  async getPayment(externalId: string): Promise<PaymentSnapshot> {
    const payment = store.get(externalId);
    if (!payment) throw new Error("Pagamento sandbox não encontrado");
    return { ...payment };
  }

  /** Usado pelo simulador de sandbox para mudar o "estado no gateway". */
  setStatus(externalId: string, status: PaymentStatus, refundedTotalCents?: number) {
    const payment = store.get(externalId);
    if (!payment) throw new Error("Pagamento sandbox não encontrado");
    payment.status = status;
    payment.rawStatus = status.toUpperCase();
    if (refundedTotalCents !== undefined) payment.refundedTotalCents = refundedTotalCents;
    if (status === "refunded") payment.refundedTotalCents = payment.amountCents;
  }

  /** Para testes: registra um pagamento existente (ex.: após reinício do processo). */
  seed(snapshot: SandboxPayment) {
    store.set(snapshot.externalId, { ...snapshot });
  }

  async refundPayment(externalId: string, amountCents: number): Promise<RefundResult> {
    const payment = store.get(externalId);
    if (!payment) throw new Error("Pagamento sandbox não encontrado");
    const total = (payment.refundedTotalCents ?? 0) + amountCents;
    this.setStatus(externalId, total >= payment.amountCents ? "refunded" : "partially_refunded", total);
    return { status: payment.status, rawStatus: payment.rawStatus };
  }

  async createRecurringPayment(input: RecurringPaymentInput) {
    void input;
    return { externalSubscriptionId: `sbx_sub_${randomUUID().slice(0, 12)}` };
  }

  async cancelRecurringPayment() {}

  sign(rawBody: string): string {
    return hmacSha256Hex(this.webhookSecret, rawBody);
  }

  async validateWebhook(headers: Headers, rawBody: string): Promise<boolean> {
    const signature = headers.get("x-sandbox-signature");
    if (!signature || !this.webhookSecret) return false;
    return safeEqual(signature, this.sign(rawBody));
  }

  normalizeWebhookEvent(rawBody: string): NormalizedWebhookEvent {
    const body = webhookSchema.parse(JSON.parse(rawBody));
    return {
      eventId: body.eventId,
      eventType: body.type,
      paymentExternalId: body.paymentId,
      suggestedStatus: body.status,
    };
  }
}
