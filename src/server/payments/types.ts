/**
 * Contrato comum para gateways de pagamento.
 * A aplicação depende SOMENTE desta interface, nunca de um provedor específico.
 */

export type ProviderId = "sandbox" | "asaas";

export type PaymentStatus =
  | "created"
  | "pending"
  | "paid"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded"
  | "charged_back"
  | "expired";

export type PaymentMethod = "pix" | "credit_card";

export interface PayerInfo {
  name: string;
  email: string;
  /**
   * CPF/CNPJ exigido por alguns gateways. É repassado ao gateway e NÃO é
   * persistido no banco da plataforma (minimização de dados — LGPD).
   */
  document?: string;
}

export interface CreatePaymentInput {
  /** ID da doação; enviado como referência externa para conciliação. */
  donationId: string;
  amountCents: number;
  method: PaymentMethod;
  description: string;
  payer: PayerInfo;
  /** Chave de idempotência repassada ao gateway quando suportado. */
  idempotencyKey: string;
}

export interface CreatePaymentResult {
  externalId: string;
  status: PaymentStatus;
  rawStatus: string;
  pixCopyPaste?: string;
  pixQrCodeBase64?: string;
  /** Página hospedada do gateway (cartão): dados do cartão nunca passam pela plataforma. */
  checkoutUrl?: string;
  expiresAt?: Date;
}

export interface PaymentSnapshot {
  externalId: string;
  status: PaymentStatus;
  rawStatus: string;
  amountCents: number;
  feeCents?: number;
  netCents?: number;
  refundedTotalCents?: number;
  /** Referência que enviamos na criação (ID da doação). */
  externalReference?: string;
}

export interface RefundResult {
  status: PaymentStatus;
  rawStatus: string;
}

export interface NormalizedWebhookEvent {
  /** ID único do evento no provedor (base da idempotência). */
  eventId: string;
  eventType: string;
  /** ID do pagamento no provedor, quando o evento é de pagamento. */
  paymentExternalId?: string;
  /** Status sugerido pelo evento. A confirmação final vem de getPayment(). */
  suggestedStatus?: PaymentStatus;
}

export interface RecurringPaymentInput {
  amountCents: number;
  method: PaymentMethod;
  payer: PayerInfo;
  description: string;
}

export interface PaymentProvider {
  readonly id: ProviderId;
  readonly environment: "sandbox" | "production";

  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  getPayment(externalId: string): Promise<PaymentSnapshot>;
  refundPayment(externalId: string, amountCents: number, reason: string): Promise<RefundResult>;
  createRecurringPayment(input: RecurringPaymentInput): Promise<{ externalSubscriptionId: string }>;
  cancelRecurringPayment(externalSubscriptionId: string): Promise<void>;

  /** Verifica autenticidade da requisição (token/assinatura). Nunca lança: retorna boolean. */
  validateWebhook(headers: Headers, rawBody: string): Promise<boolean>;
  /** Converte o payload do provedor no formato interno. Lança se o payload for inválido. */
  normalizeWebhookEvent(rawBody: string): NormalizedWebhookEvent;
}

export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly provider: ProviderId,
    readonly retryable: boolean,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}

export class FeatureDisabledError extends Error {
  constructor(feature: string) {
    super(`Recurso desabilitado: ${feature}. Depende de aprovação do gateway/jurídica.`);
    this.name = "FeatureDisabledError";
  }
}

/**
 * O gateway recusou o estorno com certeza (resposta 4xx)? Qualquer outra falha é ambígua:
 * liberar o valor nesses casos permitiria estornar duas vezes a mesma doação.
 */
export function refundWasRefused(error: unknown): boolean {
  return error instanceof PaymentProviderError && !error.retryable && (error.httpStatus ?? 0) >= 400;
}
