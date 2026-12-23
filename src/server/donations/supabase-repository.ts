import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DonationSettings } from "@/validation/donation";
import type { DonationRepository, ExistingDonation } from "./donation-service";
import type { PaymentStatus } from "@/server/payments/types";
import { getDonationSettings } from "@/server/repositories/public-data";

/** Repositório de doações com cliente service_role (escrita só pelo servidor). */
export class SupabaseDonationRepository implements DonationRepository {
  constructor(private readonly db: SupabaseClient) {}

  getSettings(): Promise<DonationSettings> {
    return getDonationSettings();
  }

  async getCampaign(campaignId: string) {
    const { data } = await this.db
      .from("campaigns")
      .select("id, title, status, ends_at, organization:organizations(verification_status)")
      .eq("id", campaignId)
      .maybeSingle();
    if (!data) return null;
    const org = data.organization as unknown as { verification_status: string } | null;
    return {
      id: data.id as string,
      title: data.title as string,
      status: data.status as string,
      endsAt: data.ends_at as string | null,
      beneficiaryApproved: org?.verification_status === "approved",
    };
  }

  async findByIdempotencyKey(key: string): Promise<ExistingDonation | null> {
    const { data } = await this.db
      .from("donations")
      .select("id, payment_transactions(external_id, status, pix_copy_paste, pix_qr_code_base64, checkout_url, expires_at)")
      .eq("idempotency_key", key)
      .maybeSingle();
    if (!data) return null;
    const tx = (data.payment_transactions as Record<string, unknown>[] | null)?.[0];
    return {
      donationId: data.id as string,
      transaction: tx
        ? {
            externalId: (tx.external_id as string | null) ?? null,
            status: tx.status as PaymentStatus,
            pixCopyPaste: (tx.pix_copy_paste as string | null) ?? null,
            pixQrCodeBase64: (tx.pix_qr_code_base64 as string | null) ?? null,
            checkoutUrl: (tx.checkout_url as string | null) ?? null,
            expiresAt: (tx.expires_at as string | null) ?? null,
          }
        : null,
    };
  }

  async insertDonation(row: Parameters<DonationRepository["insertDonation"]>[0]) {
    const { data, error } = await this.db
      .from("donations")
      .insert({
        campaign_id: row.campaignId,
        donor_user_id: row.donorUserId,
        donor_name: row.donorName,
        donor_email: row.donorEmail,
        public_display_name: row.publicDisplayName,
        is_public_anonymous: row.isPublicAnonymous,
        public_message: row.publicMessage,
        amount_cents: row.amountCents,
        method: row.method,
        idempotency_key: row.idempotencyKey,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`Falha ao registrar doação: ${error?.message}`);
    return data.id as string;
  }

  async insertTransaction(row: Parameters<DonationRepository["insertTransaction"]>[0]) {
    const { error } = await this.db.from("payment_transactions").insert({
      donation_id: row.donationId,
      provider: row.provider,
      environment: row.environment,
      external_id: row.externalId,
      raw_status: row.rawStatus,
      method: row.method,
      amount_cents: row.amountCents,
      pix_copy_paste: row.pixCopyPaste ?? null,
      pix_qr_code_base64: row.pixQrCodeBase64 ?? null,
      checkout_url: row.checkoutUrl ?? null,
      expires_at: row.expiresAt?.toISOString() ?? null,
    });
    if (error) throw new Error(`Falha ao registrar transação: ${error.message}`);
  }
}
