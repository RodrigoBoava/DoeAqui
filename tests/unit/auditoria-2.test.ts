/** Regressões da segunda auditoria. */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { flashQuery, readFlash } from "@/server/flash";
import { SandboxProvider } from "@/server/payments/providers/sandbox";
import { PaymentProviderError, refundWasRefused } from "@/server/payments/types";
import { processPaymentWebhook, type PaymentRepository } from "@/server/payments/webhook-service";
import { z } from "zod";

const parse = (qs: string) => Object.fromEntries(new URLSearchParams(qs));

describe("avisos pela URL", () => {
  it("aceita só mensagem assinada pelo servidor", () => {
    const sp = parse(flashQuery("ok", "Dados salvos: 100% & pronto"));
    expect(readFlash(sp)).toEqual({ kind: "ok", message: "Dados salvos: 100% & pronto" });
    expect(readFlash({ ok: "Faça um PIX para golpista@exemplo" })).toBeNull();
    expect(readFlash({ ...sp, ok: "Outro texto" })).toBeNull();
    expect(readFlash({ erro: sp.ok, sig: sp.sig })).toBeNull();
  });
});

describe("estorno: só libera o valor quando a recusa é certa", () => {
  it("4xx é recusa; rede, 5xx e resposta ilegível são ambíguos", () => {
    expect(refundWasRefused(new PaymentProviderError("x", "asaas", false, 400))).toBe(true);
    expect(refundWasRefused(new PaymentProviderError("x", "asaas", true, 502))).toBe(false);
    expect(refundWasRefused(new PaymentProviderError("rede", "asaas", true))).toBe(false);
    // HTTP 200 com formato inesperado: o estorno pode ter sido feito.
    expect(refundWasRefused(z.object({ id: z.string() }).safeParse({}).error)).toBe(false);
  });
});

describe("webhook com status que o banco recusa", () => {
  it("vira pendência de conciliação, e não 'processado'", async () => {
    const provider = new SandboxProvider("s".repeat(40));
    const { externalId } = await provider.createPayment({
      donationId: "d1", amountCents: 5000, method: "pix", description: "t", payer: { name: "A", email: "a@a.com" }, idempotencyKey: "k".repeat(20),
    });
    const markWebhookEvent = vi.fn(async () => {});
    const repo: PaymentRepository = {
      recordWebhookEvent: async () => ({ id: "e1", duplicate: false }),
      markWebhookEvent,
      findTransactionByExternalId: async () => ({ id: "t1", donationId: "d1", amountCents: 5000, status: "charged_back" }),
      applyPaymentUpdate: async () => ({ applied: false, reason: "transition_not_allowed" }),
    };
    const body = JSON.stringify({ eventId: "ev", type: "payment.updated", paymentId: externalId, status: "paid" });
    const r = await processPaymentWebhook(provider, repo, new Headers({ "x-sandbox-signature": provider.sign(body) }), body);
    expect(r).toMatchObject({ httpStatus: 200, outcome: "failed", detail: "transition_not_allowed" });
    expect(markWebhookEvent).toHaveBeenCalledWith("e1", "failed", expect.stringContaining("status não aplicado"));
  });
});
