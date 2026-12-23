import { donationInputSchema, type DonationInput, type DonationSettings } from "@/validation/donation";
import type { PaymentMethod, PaymentProvider, PaymentStatus } from "@/server/payments/types";

/**
 * Criação de doação. Regras:
 * - Validação no servidor (Zod), independente do formulário.
 * - Configurações (valores mín./máx., métodos, doação sem cadastro) vêm do banco.
 * - Idempotência: a mesma chave nunca cria duas cobranças.
 * - A doação nasce "created"; só o webhook/reconciliação confirma o pagamento.
 */

export interface CampaignForDonation {
  id: string;
  title: string;
  status: string;
  endsAt: string | null;
  /** Cadastro do responsável com verificação válida. */
  beneficiaryApproved: boolean;
}

export interface ExistingDonation {
  donationId: string;
  transaction: {
    externalId: string | null;
    status: PaymentStatus;
    pixCopyPaste: string | null;
    pixQrCodeBase64: string | null;
    checkoutUrl: string | null;
    expiresAt: string | null;
  } | null;
}

export interface DonationRepository {
  getSettings(): Promise<DonationSettings>;
  getCampaign(campaignId: string): Promise<CampaignForDonation | null>;
  findByIdempotencyKey(key: string): Promise<ExistingDonation | null>;
  insertDonation(row: {
    campaignId: string;
    donorUserId: string | null;
    donorName: string;
    donorEmail: string;
    publicDisplayName: string | null;
    isPublicAnonymous: boolean;
    publicMessage: string | null;
    amountCents: number;
    method: PaymentMethod;
    idempotencyKey: string;
  }): Promise<string>;
  insertTransaction(row: {
    donationId: string;
    provider: string;
    environment: string;
    externalId: string;
    status: PaymentStatus;
    rawStatus: string;
    method: PaymentMethod;
    amountCents: number;
    pixCopyPaste?: string;
    pixQrCodeBase64?: string;
    checkoutUrl?: string;
    expiresAt?: Date;
  }): Promise<void>;
}

export type CreateDonationResult =
  | {
      ok: true;
      donationId: string;
      pixCopyPaste: string | null;
      pixQrCodeBase64: string | null;
      checkoutUrl: string | null;
      expiresAt: string | null;
      sandbox: boolean;
    }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function createDonation(
  rawInput: DonationInput,
  ctx: { userId: string | null },
  deps: { repo: DonationRepository; provider: PaymentProvider },
): Promise<CreateDonationResult> {
  const parsed = donationInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return { ok: false, error: "Verifique os dados informados.", fieldErrors };
  }
  const input = parsed.data;
  const settings = await deps.repo.getSettings();

  if (!ctx.userId && !settings.guestEnabled) {
    return { ok: false, error: "Entre na sua conta para doar." };
  }
  if (input.method === "pix" && !settings.pixEnabled) {
    return { ok: false, error: "PIX indisponível no momento." };
  }
  if (input.method === "credit_card" && !settings.cardEnabled) {
    return { ok: false, error: "Cartão de crédito ainda não está disponível." };
  }
  if (input.amountCents < settings.minAmountCents || input.amountCents > settings.maxAmountCents) {
    return { ok: false, error: "Valor fora dos limites permitidos." };
  }

  // Reenvio do mesmo formulário: devolve a cobrança já criada.
  const existing = await deps.repo.findByIdempotencyKey(input.idempotencyKey);
  if (existing) {
    if (!existing.transaction) {
      return { ok: false, error: "Sua doação anterior está sendo processada. Atualize a página em instantes." };
    }
    return {
      ok: true,
      donationId: existing.donationId,
      pixCopyPaste: existing.transaction.pixCopyPaste,
      pixQrCodeBase64: existing.transaction.pixQrCodeBase64,
      checkoutUrl: existing.transaction.checkoutUrl,
      expiresAt: existing.transaction.expiresAt,
      sandbox: deps.provider.environment === "sandbox",
    };
  }

  const campaign = await deps.repo.getCampaign(input.campaignId);
  if (!campaign || campaign.status !== "published") {
    return { ok: false, error: "Esta campanha não está recebendo doações." };
  }
  if (campaign.endsAt && new Date(campaign.endsAt) < new Date()) {
    return { ok: false, error: "Esta campanha já foi encerrada." };
  }
  if (!campaign.beneficiaryApproved) {
    return { ok: false, error: "As doações desta campanha estão pausadas enquanto a equipe confere o cadastro do responsável." };
  }

  const donationId = await deps.repo.insertDonation({
    campaignId: campaign.id,
    donorUserId: ctx.userId,
    donorName: input.donorName,
    donorEmail: input.donorEmail,
    publicDisplayName: input.publicDisplayName ?? null,
    isPublicAnonymous: !input.showNamePublicly,
    publicMessage: input.publicMessage || null,
    amountCents: input.amountCents,
    method: input.method,
    idempotencyKey: input.idempotencyKey,
  });

  const payment = await deps.provider.createPayment({
    donationId,
    amountCents: input.amountCents,
    method: input.method,
    description: `Doação para: ${campaign.title}`,
    payer: { name: input.donorName, email: input.donorEmail, document: input.donorDocument },
    idempotencyKey: input.idempotencyKey,
  });

  await deps.repo.insertTransaction({
    donationId,
    provider: deps.provider.id,
    environment: deps.provider.environment,
    externalId: payment.externalId,
    status: "created",
    rawStatus: payment.rawStatus,
    method: input.method,
    amountCents: input.amountCents,
    pixCopyPaste: payment.pixCopyPaste,
    pixQrCodeBase64: payment.pixQrCodeBase64,
    checkoutUrl: payment.checkoutUrl,
    expiresAt: payment.expiresAt,
  });

  return {
    ok: true,
    donationId,
    pixCopyPaste: payment.pixCopyPaste ?? null,
    pixQrCodeBase64: payment.pixQrCodeBase64 ?? null,
    checkoutUrl: payment.checkoutUrl ?? null,
    expiresAt: payment.expiresAt?.toISOString() ?? null,
    sandbox: deps.provider.environment === "sandbox",
  };
}
