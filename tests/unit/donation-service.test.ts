import { describe, expect, it } from "vitest";
import { createDonation, type DonationRepository, type ExistingDonation } from "@/server/donations/donation-service";
import { SandboxProvider } from "@/server/payments/providers/sandbox";
import { DEFAULT_DONATION_SETTINGS, type DonationSettings } from "@/validation/donation";

const CAMPAIGN = "22222222-2222-4222-8222-222222222222";

function repo(overrides: Partial<DonationSettings> = {}, campaignStatus = "published", beneficiaryApproved = true) {
  const donations = new Map<string, ExistingDonation>();
  const inserted: Record<string, unknown>[] = [];
  const r: DonationRepository = {
    async getSettings() {
      return { ...DEFAULT_DONATION_SETTINGS, ...overrides };
    },
    async getCampaign(id) {
      return id === CAMPAIGN ? { id, title: "Cirurgia da Mel", status: campaignStatus, endsAt: null, beneficiaryApproved } : null;
    },
    async findByIdempotencyKey(key) {
      return donations.get(key) ?? null;
    },
    async insertDonation(row) {
      const id = `don-${inserted.length + 1}`;
      inserted.push(row);
      donations.set(row.idempotencyKey, { donationId: id, transaction: null });
      return id;
    },
    async insertTransaction(row) {
      for (const d of donations.values()) {
        if (d.donationId === row.donationId) {
          d.transaction = {
            externalId: row.externalId,
            status: row.status,
            pixCopyPaste: row.pixCopyPaste ?? null,
            pixQrCodeBase64: null,
            checkoutUrl: null,
            expiresAt: null,
          };
        }
      }
    },
  };
  return { r, inserted };
}

const provider = new SandboxProvider("x".repeat(40));

const valid = {
  campaignId: CAMPAIGN,
  amountCents: 2500,
  method: "pix" as const,
  donorName: "Maria Souza",
  donorEmail: "MARIA@exemplo.com",
  donorDocument: "529.982.247-25",
  showNamePublicly: true,
  idempotencyKey: "a".repeat(24),
  acceptedDonationPolicy: true as const,
};

describe("createDonation", () => {
  it("cria doação e cobrança PIX (sandbox), sem salvar CPF", async () => {
    const { r, inserted } = repo();
    const result = await createDonation(valid, { userId: "u1" }, { repo: r, provider });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pixCopyPaste).toContain("SANDBOX");
      expect(result.sandbox).toBe(true);
    }
    expect(inserted[0]).toMatchObject({ donorEmail: "maria@exemplo.com", publicDisplayName: "Maria", isPublicAnonymous: false });
    expect(JSON.stringify(inserted[0])).not.toContain("52998224725");
  });

  it("mesma chave de idempotência não cria segunda cobrança", async () => {
    const { r, inserted } = repo();
    const a = await createDonation(valid, { userId: "u1" }, { repo: r, provider });
    const b = await createDonation(valid, { userId: "u1" }, { repo: r, provider });
    expect(inserted).toHaveLength(1);
    expect(a.ok && b.ok && a.donationId === b.donationId).toBe(true);
  });

  it("anônimo por padrão: não expõe nome", async () => {
    const { r, inserted } = repo();
    await createDonation({ ...valid, showNamePublicly: false, idempotencyKey: "b".repeat(24) }, { userId: "u1" }, { repo: r, provider });
    expect(inserted[0]).toMatchObject({ isPublicAnonymous: true, publicDisplayName: null });
  });

  it("exige login quando doação sem cadastro está desabilitada", async () => {
    const { r } = repo({ guestEnabled: false });
    const result = await createDonation(valid, { userId: null }, { repo: r, provider });
    expect(result).toMatchObject({ ok: false, error: "Entre na sua conta para doar." });
  });

  it("respeita limites e métodos configurados", async () => {
    const { r } = repo({ minAmountCents: 5000 });
    expect((await createDonation(valid, { userId: "u" }, { repo: r, provider })).ok).toBe(false);
    const { r: r2 } = repo();
    const card = await createDonation({ ...valid, method: "credit_card" }, { userId: "u" }, { repo: r2, provider });
    expect(card).toMatchObject({ ok: false, error: expect.stringContaining("Cartão") });
  });

  it("recusa campanha não publicada", async () => {
    const { r } = repo({}, "draft");
    const result = await createDonation(valid, { userId: "u" }, { repo: r, provider });
    expect(result).toMatchObject({ ok: false, error: "Esta campanha não está recebendo doações." });
  });

  it("recusa doação quando o responsável está sem verificação válida", async () => {
    const { r, inserted } = repo({}, "published", false);
    const result = await createDonation(valid, { userId: "u" }, { repo: r, provider });
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("pausadas") });
    expect(inserted).toHaveLength(0);
  });

  it("valida CPF e aceite da política no servidor", async () => {
    const { r } = repo();
    const bad = await createDonation({ ...valid, donorDocument: "123" }, { userId: "u" }, { repo: r, provider });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.fieldErrors?.donorDocument).toBeDefined();
    const noPolicy = await createDonation(
      { ...valid, acceptedDonationPolicy: false as unknown as true },
      { userId: "u" },
      { repo: r, provider },
    );
    expect(noPolicy.ok).toBe(false);
  });
});
