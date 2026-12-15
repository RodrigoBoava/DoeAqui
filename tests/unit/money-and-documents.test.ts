import { describe, expect, it } from "vitest";
import { centsToDecimal, decimalToCents, formatBRL, parseBRLToCents, progressPercent } from "@/lib/money";
import { isValidCnpj, isValidCpf, maskCpf } from "@/lib/documents";
import { redactPersonalData } from "@/server/payments/redact";

describe("dinheiro", () => {
  it("formata em reais", () => {
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
    expect(formatBRL(500000, { compact: true })).toBe("R$ 5.000");
  });

  it("converte texto digitado em centavos sem float", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(parseBRLToCents("R$ 10,5")).toBe(1050);
    expect(parseBRLToCents("50")).toBe(5000);
    expect(parseBRLToCents("0,1")).toBe(10);
    expect(parseBRLToCents("abc")).toBeNull();
    expect(parseBRLToCents("10,999")).toBeNull();
  });

  it("converte decimais de APIs evitando erro de ponto flutuante", () => {
    expect(decimalToCents(0.1 + 0.2)).toBe(30);
    expect(decimalToCents(150.1)).toBe(15010);
    expect(decimalToCents("19.99")).toBe(1999);
    expect(decimalToCents(-5.5)).toBe(-550);
    expect(centsToDecimal(15010)).toBe(150.1);
    expect(centsToDecimal(5)).toBe(0.05);
  });

  it("recusa valores não inteiros em centavos", () => {
    expect(() => formatBRL(10.5)).toThrow();
  });

  it("percentual de progresso é limitado a 0–100", () => {
    expect(progressPercent(2500, 10000)).toBe(25);
    expect(progressPercent(20000, 10000)).toBe(100);
    expect(progressPercent(100, 0)).toBe(0);
  });
});

describe("documentos", () => {
  it("valida CPF", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-26")).toBe(false);
  });

  it("valida CNPJ", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
  });

  it("mascara CPF", () => {
    expect(maskCpf("52998224725")).toBe("***.982.247-**");
  });
});

describe("remoção de dados pessoais", () => {
  it("remove campos sensíveis e mascara padrões em texto", () => {
    const out = redactPersonalData({
      id: "evt_1",
      payment: {
        id: "pay_1",
        value: 10,
        customer: { name: "Fulano", email: "f@x.com", cpfCnpj: "52998224725" },
        notes: "pagador 529.982.247-25 contato f@x.com",
        creditCard: { number: "4111" },
      },
    }) as { payment: Record<string, unknown> };
    expect(out.payment.id).toBe("pay_1");
    expect(out.payment.value).toBe(10);
    expect(JSON.stringify(out)).not.toMatch(/Fulano|f@x\.com|529\.982|52998224725|4111/);
  });
});
