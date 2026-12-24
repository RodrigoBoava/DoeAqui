import { describe, expect, it } from "vitest";
import { EMPTY_FORM, basicsSchema, fieldErrors, maskCpfInput, storySchema, summaryFrom } from "@/validation/fundraiser";

const basics = { categoryId: "3f2b8c1e-5a4d-4c3b-9f2a-1b2c3d4e5f60", title: "Cirurgia da cadela Mel", goalReais: 3000, city: "Ibiúna", state: "SP" };

describe("assistente de arrecadação", () => {
  it("aponta cada campo que falta no passo 1", () => {
    expect(Object.keys(fieldErrors(basicsSchema, EMPTY_FORM)).sort()).toEqual(["categoryId", "city", "goalReais", "state", "title"]);
    expect(fieldErrors(basicsSchema, basics)).toEqual({});
  });

  it("recusa meta abaixo de R$ 10 e história curta", () => {
    expect(fieldErrors(basicsSchema, { ...basics, goalReais: 9 }).goalReais).toContain("R$ 10");
    expect(fieldErrors(storySchema, { story: "curta", objective: "Cirurgia e remédios" })).toHaveProperty("story");
    expect(fieldErrors(storySchema, { story: `  ${"a".repeat(49)}  `, objective: "Cirurgia e remédios" })).toHaveProperty("story");
  });

  it("tira o resumo do começo da história sem cortar palavra", () => {
    expect(summaryFrom("Uma história\n\n curta.")).toBe("Uma história curta.");
    const long = summaryFrom("palavra ".repeat(60));
    expect(long.length).toBeLessThanOrEqual(201);
    expect(long.endsWith("palavra…")).toBe(true);
  });

  it("aplica a máscara de CPF enquanto a pessoa digita", () => {
    expect(["", "529", "5299", "529982247", "52998224725", "529.982.247-2599", "abc"].map(maskCpfInput)).toEqual([
      "", "529", "529.9", "529.982.247", "529.982.247-25", "529.982.247-25", "",
    ]);
  });
});
