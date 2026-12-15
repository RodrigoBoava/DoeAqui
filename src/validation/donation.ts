import { z } from "zod";
import { isValidCnpj, isValidCpf, onlyDigits } from "@/lib/documents";

export const donationInputSchema = z
  .object({
    campaignId: z.string().uuid(),
    amountCents: z.number().int().positive(),
    method: z.enum(["pix", "credit_card"]),
    donorName: z.string().trim().min(2, "Informe seu nome").max(160),
    donorEmail: z.string().trim().toLowerCase().email("E-mail inválido").max(254),
    /** Enviado ao gateway e descartado; não é salvo no banco. */
    donorDocument: z
      .string()
      .transform(onlyDigits)
      .refine((d) => (d.length === 11 ? isValidCpf(d) : d.length === 14 ? isValidCnpj(d) : false), {
        message: "CPF ou CNPJ inválido",
      }),
    showNamePublicly: z.boolean().default(false),
    publicDisplayName: z.string().trim().max(80).optional(),
    publicMessage: z.string().trim().max(280).optional(),
    idempotencyKey: z.string().min(16).max(100),
    acceptedDonationPolicy: z.literal(true, { error: "É necessário aceitar a Política de Doações" }),
  })
  .transform((v) => ({
    ...v,
    publicDisplayName: v.showNamePublicly ? v.publicDisplayName || v.donorName.split(" ")[0] : undefined,
  }));

export type DonationInput = z.input<typeof donationInputSchema>;
export type DonationParsed = z.output<typeof donationInputSchema>;

export interface DonationSettings {
  suggestedAmountsCents: number[];
  minAmountCents: number;
  maxAmountCents: number;
  guestEnabled: boolean;
  pixEnabled: boolean;
  cardEnabled: boolean;
  recurringEnabled: boolean;
}

export const DEFAULT_DONATION_SETTINGS: DonationSettings = {
  suggestedAmountsCents: [1000, 2500, 5000, 10000, 20000],
  minAmountCents: 500,
  maxAmountCents: 5_000_000,
  guestEnabled: false,
  pixEnabled: true,
  cardEnabled: false,
  recurringEnabled: false,
};
