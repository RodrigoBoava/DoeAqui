import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeOrigin, safeInternalPath } from "@/lib/url";
import { formatDate, toDateInput } from "@/lib/utils";
import { SupabasePaymentRepository } from "@/server/payments/supabase-repository";

vi.mock("server-only", () => ({}));

describe("endereço do site (variáveis da Vercel)", () => {
  it("aceita domínio sem https:// e remove barra final", () => {
    expect(normalizeOrigin("doeaqui.vercel.app", "X")).toBe("https://doeaqui.vercel.app");
    expect(normalizeOrigin(" https://doeaqui.com.br/ ", "X")).toBe("https://doeaqui.com.br");
    expect(normalizeOrigin("localhost:3000", "X")).toBe("http://localhost:3000");
    expect(normalizeOrigin("", "X")).toBeUndefined();
  });
  it("valor inválido cita o nome da variável", () => {
    expect(() => normalizeOrigin("meu site", "NEXT_PUBLIC_SITE_URL")).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe("redirecionamento após login", () => {
  it("mantém caminhos internos com busca", () => {
    expect(safeInternalPath("/painel/organizacao/nova?tipo=pessoa_fisica")).toBe("/painel/organizacao/nova?tipo=pessoa_fisica");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/.//evil.com", "javascript:alert(1)", null, undefined])(
    "recusa %j",
    (v) => expect(safeInternalPath(v)).toBe("/minha-conta"),
  );
});

describe("datas no fuso do Brasil", () => {
  it("data sem hora não volta um dia", () => {
    expect(formatDate("2026-12-15")).toBe("15 de dezembro de 2026");
  });
  it("encerramento às 23:59 de Brasília não avança um dia no formulário", () => {
    expect(toDateInput("2027-07-01T02:59:59+00:00")).toBe("2027-06-30");
    expect(toDateInput(null)).toBe("");
  });
});

describe("provedor sandbox", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("é bloqueado no site de produção da Vercel", async () => {
    vi.stubEnv("SANDBOX_WEBHOOK_SECRET", "x".repeat(40));
    const { resetServerEnvCache } = await import("@/lib/env");
    const { paymentsConfigured } = await import("@/server/payments/provider-factory");
    resetServerEnvCache();
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(paymentsConfigured()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(paymentsConfigured()).toBe(false);
    resetServerEnvCache();
  });
});

describe("webhook de pagamento perdido", () => {
  it("primeira notícia é um estorno: registra o pagamento e depois o estorno", async () => {
    const calls: string[] = [];
    const db = {
      rpc: async (_: string, p: { p_status: string }) => {
        calls.push(p.p_status);
        return calls.length === 1
          ? { data: { applied: false, reason: "transition_not_allowed", from: "created" }, error: null }
          : { data: { applied: true }, error: null };
      },
    };
    const repo = new SupabasePaymentRepository(db as never);
    const r = await repo.applyPaymentUpdate("t", {
      externalId: "p", status: "partially_refunded", rawStatus: "RECEIVED", amountCents: 1000, refundedTotalCents: 300,
    });
    expect(calls).toEqual(["partially_refunded", "paid", "partially_refunded"]);
    expect(r.applied).toBe(true);
  });
});
