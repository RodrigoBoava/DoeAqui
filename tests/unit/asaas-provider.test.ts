import { describe, expect, it, vi } from "vitest";
import { AsaasProvider, mapAsaasStatus } from "@/server/payments/providers/asaas";
import { PaymentProviderError } from "@/server/payments/types";

const TOKEN = "t".repeat(40);

function provider(fetchImpl?: typeof fetch) {
  return new AsaasProvider({ apiKey: "chave-teste", webhookToken: TOKEN, environment: "sandbox", fetchImpl });
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("mapAsaasStatus", () => {
  it.each([
    ["RECEIVED", "paid"],
    ["CONFIRMED", "paid"],
    ["REFUND_REQUESTED", "paid"],
    ["REFUNDED", "refunded"],
    ["CHARGEBACK_REQUESTED", "charged_back"],
    ["PENDING", "pending"],
    // PIX vencido ainda pode ser pago: não pode virar "expirado" (terminal).
    ["OVERDUE", "pending"],
    ["STATUS_NOVO_DESCONHECIDO", "pending"],
  ])("%s → %s", (raw, expected) => {
    expect(mapAsaasStatus(raw)).toBe(expected);
  });
});

describe("validateWebhook", () => {
  it("aceita apenas o token configurado", async () => {
    const p = provider();
    expect(await p.validateWebhook(new Headers({ "asaas-access-token": TOKEN }))).toBe(true);
    expect(await p.validateWebhook(new Headers({ "asaas-access-token": TOKEN.slice(1) + "x" }))).toBe(false);
    expect(await p.validateWebhook(new Headers())).toBe(false);
  });
});

describe("normalizeWebhookEvent", () => {
  it("extrai id do evento, tipo e pagamento", () => {
    const e = provider().normalizeWebhookEvent(
      JSON.stringify({ id: "evt_abc&123", event: "PAYMENT_RECEIVED", payment: { id: "pay_1", status: "RECEIVED" } }),
    );
    expect(e).toEqual({
      eventId: "evt_abc&123",
      eventType: "PAYMENT_RECEIVED",
      paymentExternalId: "pay_1",
      suggestedStatus: "paid",
    });
  });

  it("lança com payload inválido", () => {
    expect(() => provider().normalizeWebhookEvent("{}")).toThrow();
    expect(() => provider().normalizeWebhookEvent("não é json")).toThrow();
  });
});

describe("getPayment", () => {
  it("converte valores decimais para centavos e calcula taxa", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ id: "pay_1", status: "RECEIVED", value: 150.1, netValue: 148.61, externalReference: "d1" }),
    );
    const snap = await provider(fetchImpl as unknown as typeof fetch).getPayment("pay_1");
    expect(snap).toMatchObject({ status: "paid", amountCents: 15010, netCents: 14861, feeCents: 149 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api-sandbox.asaas.com/v3/payments/pay_1");
    expect((init.headers as Record<string, string>).access_token).toBe("chave-teste");
  });

  it("detecta estorno parcial pela lista de estornos concluídos", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        id: "pay_2",
        status: "RECEIVED",
        value: 100,
        refunds: [
          { value: 30, status: "DONE" },
          { value: 10, status: "PENDING" },
        ],
      }),
    );
    const snap = await provider(fetchImpl as unknown as typeof fetch).getPayment("pay_2");
    expect(snap).toMatchObject({ status: "partially_refunded", refundedTotalCents: 3000 });
  });

  it("erro 5xx é marcado como retentável; 4xx não", async () => {
    const p500 = provider((async () => new Response("x", { status: 503 })) as unknown as typeof fetch);
    await expect(p500.getPayment("x")).rejects.toMatchObject({ retryable: true });
    const p400 = provider((async () => new Response("x", { status: 400 })) as unknown as typeof fetch);
    const err = await p400.getPayment("x").catch((e) => e);
    expect(err).toBeInstanceOf(PaymentProviderError);
    expect(err.retryable).toBe(false);
  });
});

describe("createPayment", () => {
  it("cria cliente, cobrança PIX e busca QR Code", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith("/customers")) return jsonResponse({ id: "cus_1" });
      if (url.endsWith("/payments")) return jsonResponse({ id: "pay_9", status: "PENDING", value: 25 });
      return jsonResponse({ encodedImage: "base64", payload: "000201...", expirationDate: "2030-01-01 23:59:59" });
    });
    const result = await provider(fetchImpl as unknown as typeof fetch).createPayment({
      donationId: "d1",
      amountCents: 2500,
      method: "pix",
      description: "Doação",
      payer: { name: "Ana", email: "ana@x.com", document: "52998224725" },
      idempotencyKey: "k".repeat(20),
    });
    expect(result).toMatchObject({ externalId: "pay_9", status: "pending", pixCopyPaste: "000201..." });
    expect(calls.map((u) => u.replace("https://api-sandbox.asaas.com/v3", ""))).toEqual([
      "/customers",
      "/payments",
      "/payments/pay_9/pixQrCode",
    ]);
  });

  it("recusa se o gateway criar valor diferente do solicitado", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith("/customers") ? jsonResponse({ id: "c" }) : jsonResponse({ id: "p", status: "PENDING", value: 99 }),
    );
    await expect(
      provider(fetchImpl as unknown as typeof fetch).createPayment({
        donationId: "d",
        amountCents: 2500,
        method: "pix",
        description: "x",
        payer: { name: "A", email: "a@a.com" },
        idempotencyKey: "k".repeat(20),
      }),
    ).rejects.toThrow("diverge");
  });
});
