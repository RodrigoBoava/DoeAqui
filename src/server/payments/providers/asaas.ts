import { z } from "zod";
import { centsToDecimal, decimalToCents } from "@/lib/money";
import { safeEqual } from "../security";
import {
  type CreatePaymentInput,
  type CreatePaymentResult,
  type NormalizedWebhookEvent,
  type PaymentProvider,
  PaymentProviderError,
  type PaymentSnapshot,
  type PaymentStatus,
  type RecurringPaymentInput,
  type RefundResult,
} from "../types";

/**
 * Integração Asaas (API v3).
 * Docs: https://docs.asaas.com
 *
 * Pontos importantes (confirmados na documentação oficial):
 * - O webhook NÃO é assinado. A autenticação é o token configurado, enviado no
 *   header `asaas-access-token`. Por isso, o processamento SEMPRE reconsulta o
 *   pagamento na API (getPayment) antes de lançar valores.
 * - A entrega é "at least once": o mesmo evento pode chegar mais de uma vez.
 * - PIX vencido (OVERDUE) ainda pode ser pago depois; não é tratado como expirado.
 *
 * Itens a validar na homologação estão em docs/GATEWAY.md.
 */

const BASE_URL = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  production: "https://api.asaas.com/v3",
} as const;

export function mapAsaasStatus(raw: string): PaymentStatus {
  switch (raw) {
    case "CONFIRMED": // pago; saldo ainda não disponível (cartão)
    case "RECEIVED": // pago e disponível
    case "RECEIVED_IN_CASH":
    case "REFUND_REQUESTED": // continua pago até o estorno concluir
    case "REFUND_IN_PROGRESS":
      return "paid";
    case "REFUNDED":
      return "refunded";
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "AWAITING_CHARGEBACK_REVERSAL":
      return "charged_back";
    case "PENDING":
    case "OVERDUE":
    case "AWAITING_RISK_ANALYSIS":
    case "DUNNING_REQUESTED":
    case "DUNNING_RECEIVED":
      return "pending";
    default:
      // Status desconhecido: conservador, sem efeito financeiro.
      return "pending";
  }
}

const EVENT_STATUS: Record<string, PaymentStatus | undefined> = {
  PAYMENT_CREATED: "pending",
  PAYMENT_CONFIRMED: "paid",
  PAYMENT_RECEIVED: "paid",
  PAYMENT_OVERDUE: "pending",
  PAYMENT_DELETED: "cancelled",
  PAYMENT_REFUNDED: "refunded",
  PAYMENT_PARTIALLY_REFUNDED: "partially_refunded",
  PAYMENT_CHARGEBACK_REQUESTED: "charged_back",
  PAYMENT_CHARGEBACK_DISPUTE: "charged_back",
  PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: "failed",
  PAYMENT_REPROVED_BY_RISK_ANALYSIS: "failed",
};

const webhookSchema = z.object({
  id: z.string().min(1).max(200),
  event: z.string().min(1).max(100),
  payment: z.object({ id: z.string().min(1).max(100) }).passthrough().optional(),
});

const paymentSchema = z
  .object({
    id: z.string(),
    status: z.string(),
    value: z.number(),
    netValue: z.number().optional().nullable(),
    externalReference: z.string().optional().nullable(),
    invoiceUrl: z.string().url().optional().nullable(),
    refunds: z
      .array(z.object({ value: z.number(), status: z.string().optional() }).passthrough())
      .optional()
      .nullable(),
  })
  .passthrough();

const pixSchema = z.object({
  encodedImage: z.string(),
  payload: z.string(),
  expirationDate: z.string().optional().nullable(),
});

export interface AsaasConfig {
  apiKey: string;
  webhookToken: string;
  environment: "sandbox" | "production";
  fetchImpl?: typeof fetch;
}

export class AsaasProvider implements PaymentProvider {
  readonly id = "asaas" as const;
  readonly environment: "sandbox" | "production";
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly config: AsaasConfig) {
    this.environment = config.environment;
    this.baseUrl = BASE_URL[config.environment];
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private async request<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "plataforma-doacoes/1.0",
          access_token: this.config.apiKey,
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
    } catch (error) {
      throw new PaymentProviderError(`Falha de rede com o Asaas: ${(error as Error).message}`, "asaas", true);
    }

    if (!response.ok) {
      // Não registra o corpo completo (pode conter dados pessoais).
      const retryable = response.status >= 500 || response.status === 429;
      throw new PaymentProviderError(`Asaas respondeu ${response.status} em ${path}`, "asaas", retryable, response.status);
    }
    return (await response.json()) as T;
  }

  private async createCustomer(payer: CreatePaymentInput["payer"]): Promise<string> {
    const customer = await this.request<{ id: string }>("/customers", {
      method: "POST",
      body: JSON.stringify({
        name: payer.name,
        email: payer.email,
        cpfCnpj: payer.document,
        notificationDisabled: true,
      }),
    });
    return customer.id;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const customer = await this.createCustomer(input.payer);
    const dueDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const raw = await this.request<unknown>("/payments", {
      method: "POST",
      body: JSON.stringify({
        customer,
        billingType: input.method === "pix" ? "PIX" : "CREDIT_CARD",
        value: centsToDecimal(input.amountCents),
        dueDate,
        description: input.description.slice(0, 500),
        externalReference: input.donationId,
      }),
    });
    const payment = paymentSchema.parse(raw);

    if (decimalToCents(payment.value) !== input.amountCents) {
      throw new PaymentProviderError("Valor criado no gateway diverge do solicitado.", "asaas", false);
    }

    const result: CreatePaymentResult = {
      externalId: payment.id,
      status: mapAsaasStatus(payment.status),
      rawStatus: payment.status,
    };

    if (input.method === "pix") {
      const pix = pixSchema.parse(await this.request<unknown>(`/payments/${encodeURIComponent(payment.id)}/pixQrCode`));
      result.pixCopyPaste = pix.payload;
      result.pixQrCodeBase64 = pix.encodedImage;
      if (pix.expirationDate) result.expiresAt = new Date(pix.expirationDate);
    } else if (payment.invoiceUrl) {
      // Cartão: página hospedada do Asaas. Dados do cartão não passam por nós (PCI).
      result.checkoutUrl = payment.invoiceUrl;
    }
    return result;
  }

  async getPayment(externalId: string): Promise<PaymentSnapshot> {
    const payment = paymentSchema.parse(await this.request<unknown>(`/payments/${encodeURIComponent(externalId)}`));
    const amountCents = decimalToCents(payment.value);
    const netCents = payment.netValue != null ? decimalToCents(payment.netValue) : undefined;
    const status = mapAsaasStatus(payment.status);

    let refundedTotalCents: number | undefined;
    if (status === "refunded") {
      refundedTotalCents = amountCents;
    } else if (payment.refunds?.length) {
      refundedTotalCents = payment.refunds
        .filter((r) => !r.status || r.status === "DONE")
        .reduce((sum, r) => sum + decimalToCents(r.value), 0);
    }

    const partially = status === "paid" && refundedTotalCents !== undefined && refundedTotalCents > 0;

    return {
      externalId: payment.id,
      status: partially ? "partially_refunded" : status,
      rawStatus: payment.status,
      amountCents,
      netCents,
      feeCents: netCents !== undefined ? Math.max(0, amountCents - netCents) : undefined,
      refundedTotalCents,
      externalReference: payment.externalReference ?? undefined,
    };
  }

  async refundPayment(externalId: string, amountCents: number, reason: string): Promise<RefundResult> {
    const raw = await this.request<unknown>(`/payments/${encodeURIComponent(externalId)}/refund`, {
      method: "POST",
      body: JSON.stringify({ value: centsToDecimal(amountCents), description: reason.slice(0, 500) }),
    });
    const payment = paymentSchema.parse(raw);
    return { status: mapAsaasStatus(payment.status), rawStatus: payment.status };
  }

  async createRecurringPayment(input: RecurringPaymentInput) {
    const customer = await this.createCustomer(input.payer);
    const sub = await this.request<{ id: string }>("/subscriptions", {
      method: "POST",
      body: JSON.stringify({
        customer,
        billingType: input.method === "pix" ? "PIX" : "CREDIT_CARD",
        value: centsToDecimal(input.amountCents),
        nextDueDate: new Date().toISOString().slice(0, 10),
        cycle: "MONTHLY",
        description: input.description.slice(0, 500),
      }),
    });
    return { externalSubscriptionId: sub.id };
  }

  async cancelRecurringPayment(externalSubscriptionId: string) {
    await this.request(`/subscriptions/${encodeURIComponent(externalSubscriptionId)}`, { method: "DELETE" });
  }

  async validateWebhook(headers: Headers): Promise<boolean> {
    const token = headers.get("asaas-access-token");
    if (!token || !this.config.webhookToken) return false;
    return safeEqual(token, this.config.webhookToken);
  }

  normalizeWebhookEvent(rawBody: string): NormalizedWebhookEvent {
    const body = webhookSchema.parse(JSON.parse(rawBody));
    return {
      eventId: body.id,
      eventType: body.event,
      paymentExternalId: body.payment?.id,
      suggestedStatus: EVENT_STATUS[body.event],
    };
  }
}
