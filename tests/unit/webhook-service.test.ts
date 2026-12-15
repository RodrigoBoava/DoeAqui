import { describe, expect, it, vi } from "vitest";
import { SandboxProvider } from "@/server/payments/providers/sandbox";
import {
  processPaymentWebhook,
  type PaymentRepository,
  type TransactionRef,
} from "@/server/payments/webhook-service";
import type { PaymentSnapshot } from "@/server/payments/types";

const SECRET = "s".repeat(40);

/** Repositório em memória com a mesma semântica de idempotência do banco. */
function memoryRepo(tx: TransactionRef | null) {
  const events = new Map<string, { id: string; status: string }>();
  const applied: PaymentSnapshot[] = [];
  const repo: PaymentRepository = {
    async recordWebhookEvent(input) {
      const key = `${input.provider}:${input.eventId}`;
      const existing = events.get(key);
      if (existing) {
        return { id: existing.id, duplicate: ["processed", "ignored"].includes(existing.status) };
      }
      const id = `evt-${events.size + 1}`;
      events.set(key, { id, status: "received" });
      return { id, duplicate: false };
    },
    async markWebhookEvent(id, status) {
      for (const e of events.values()) if (e.id === id) e.status = status;
    },
    async findTransactionByExternalId() {
      return tx;
    },
    async applyPaymentUpdate(_id, snapshot) {
      applied.push(snapshot);
      return { applied: true };
    },
  };
  return { repo, applied, events };
}

async function setup(amount = 5000) {
  const provider = new SandboxProvider(SECRET);
  const created = await provider.createPayment({
    donationId: "11111111-1111-4111-8111-111111111111",
    amountCents: amount,
    method: "pix",
    description: "Teste",
    payer: { name: "A", email: "a@a.com" },
    idempotencyKey: "k".repeat(20),
  });
  const tx: TransactionRef = {
    id: "tx-1",
    donationId: "11111111-1111-4111-8111-111111111111",
    amountCents: amount,
    status: "created",
  };
  return { provider, externalId: created.externalId, tx };
}

function signedRequest(provider: SandboxProvider, body: object) {
  const raw = JSON.stringify(body);
  const headers = new Headers({ "x-sandbox-signature": provider.sign(raw) });
  return { raw, headers };
}

describe("processPaymentWebhook", () => {
  it("rejeita assinatura inválida sem registrar nem aplicar nada", async () => {
    const { provider, externalId, tx } = await setup();
    const { repo, applied, events } = memoryRepo(tx);
    const raw = JSON.stringify({ eventId: "e1", type: "payment", paymentId: externalId, status: "paid" });
    const result = await processPaymentWebhook(provider, repo, new Headers({ "x-sandbox-signature": "forjada" }), raw);
    expect(result).toMatchObject({ httpStatus: 401, outcome: "invalid_signature" });
    expect(events.size).toBe(0);
    expect(applied).toHaveLength(0);
  });

  it("rejeita requisição sem assinatura", async () => {
    const { provider, externalId, tx } = await setup();
    const { repo } = memoryRepo(tx);
    const raw = JSON.stringify({ eventId: "e1", type: "payment", paymentId: externalId, status: "paid" });
    const result = await processPaymentWebhook(provider, repo, new Headers(), raw);
    expect(result.httpStatus).toBe(401);
  });

  it("payload malformado (assinado) retorna 400", async () => {
    const { provider, tx } = await setup();
    const { repo } = memoryRepo(tx);
    const { raw, headers } = signedRequest(provider, { foo: "bar" });
    const result = await processPaymentWebhook(provider, repo, headers, raw);
    expect(result).toMatchObject({ httpStatus: 400, outcome: "invalid_payload" });
  });

  it("usa o status CONSULTADO no gateway, não o enviado no webhook", async () => {
    const { provider, externalId, tx } = await setup();
    const { repo, applied } = memoryRepo(tx);
    // Webhook diz "pago", mas o gateway ainda está pendente (ex.: webhook forjado com token vazado)
    const { raw, headers } = signedRequest(provider, { eventId: "e1", type: "payment", paymentId: externalId, status: "paid" });
    await processPaymentWebhook(provider, repo, headers, raw);
    expect(applied[0]?.status).toBe("pending");
  });

  it("processa pagamento confirmado e trata reenvio como duplicado", async () => {
    const { provider, externalId, tx } = await setup();
    const { repo, applied } = memoryRepo(tx);
    provider.setStatus(externalId, "paid");
    const { raw, headers } = signedRequest(provider, { eventId: "e2", type: "payment", paymentId: externalId, status: "paid" });

    const first = await processPaymentWebhook(provider, repo, headers, raw);
    const second = await processPaymentWebhook(provider, repo, headers, raw);

    expect(first.outcome).toBe("processed");
    expect(second).toMatchObject({ httpStatus: 200, outcome: "duplicate" });
    expect(applied).toHaveLength(1);
    expect(applied[0]).toMatchObject({ status: "paid", amountCents: 5000, feeCents: 49 });
  });

  it("ignora pagamento desconhecido (não criado pela plataforma)", async () => {
    const { provider, externalId } = await setup();
    const { repo, applied } = memoryRepo(null);
    const { raw, headers } = signedRequest(provider, { eventId: "e3", type: "payment", paymentId: externalId, status: "paid" });
    const result = await processPaymentWebhook(provider, repo, headers, raw);
    expect(result.outcome).toBe("ignored_unknown_payment");
    expect(applied).toHaveLength(0);
  });

  it("bloqueia valor divergente entre gateway e doação", async () => {
    const { provider, externalId, tx } = await setup(5000);
    const { repo, applied } = memoryRepo({ ...tx, amountCents: 9999 });
    provider.setStatus(externalId, "paid");
    const { raw, headers } = signedRequest(provider, { eventId: "e4", type: "payment", paymentId: externalId, status: "paid" });
    const result = await processPaymentWebhook(provider, repo, headers, raw);
    expect(result).toMatchObject({ outcome: "failed", detail: "amount_mismatch" });
    expect(applied).toHaveLength(0);
  });

  it("falha de processamento retorna 500 (gateway reenvia) e permite nova tentativa", async () => {
    const { provider, externalId, tx } = await setup();
    const { repo, applied } = memoryRepo(tx);
    provider.setStatus(externalId, "paid");
    const original = repo.applyPaymentUpdate;
    repo.applyPaymentUpdate = vi.fn().mockRejectedValueOnce(new Error("db indisponível"));
    const { raw, headers } = signedRequest(provider, { eventId: "e5", type: "payment", paymentId: externalId, status: "paid" });

    const first = await processPaymentWebhook(provider, repo, headers, raw);
    expect(first.httpStatus).toBe(500);

    repo.applyPaymentUpdate = original;
    const retry = await processPaymentWebhook(provider, repo, headers, raw);
    expect(retry.outcome).toBe("processed");
    expect(applied).toHaveLength(1);
  });

  it("recusa payload gigante", async () => {
    const { provider, tx } = await setup();
    const { repo } = memoryRepo(tx);
    const result = await processPaymentWebhook(provider, repo, new Headers(), "x".repeat(300 * 1024));
    expect(result.httpStatus).toBe(413);
  });
});
