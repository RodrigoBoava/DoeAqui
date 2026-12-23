import { describe, expect, it } from "vitest";
import { categoryFilterIds, causeOf, groupCategories } from "@/lib/categories";

const cats = [
  { id: "a", slug: "protecao-animal", name: "Animais", icon: "paw-print", parentId: null },
  { id: "a1", slug: "cachorros", name: "Cachorros", icon: "dog", parentId: "a" },
  { id: "a2", slug: "gatos", name: "Gatos", icon: "cat", parentId: "a" },
  { id: "s", slug: "saude", name: "Saúde e doenças", icon: "activity", parentId: null },
  { id: "s1", slug: "tratamento-medico", name: "Tratamentos médicos", icon: null, parentId: "s" },
  { id: "c", slug: "criancas", name: "Crianças", icon: "baby", parentId: null },
  { id: "x", slug: "orfa", name: "Órfã", icon: null, parentId: "inexistente" },
];

describe("categorias", () => {
  it("agrupa causas com suas subcategorias, mantendo a ordem", () => {
    const g = groupCategories(cats);
    expect(g.map((x) => x.cause.slug)).toEqual(["protecao-animal", "saude", "criancas"]);
    expect(g[0]!.children.map((c) => c.slug)).toEqual(["cachorros", "gatos"]);
    expect(g[2]!.children).toEqual([]);
  });

  it("filtro por causa inclui as subcategorias", () => {
    expect(categoryFilterIds(cats, "protecao-animal")).toEqual(["a", "a1", "a2"]);
    expect(categoryFilterIds(cats, "criancas")).toEqual(["c"]);
  });

  it("filtro por subcategoria inclui só ela", () => {
    expect(categoryFilterIds(cats, "gatos")).toEqual(["a2"]);
  });

  it("categoria inexistente não retorna nada", () => {
    expect(categoryFilterIds(cats, "nao-existe")).toEqual([]);
  });

  it("encontra a causa principal", () => {
    expect(causeOf(cats, "cachorros")?.slug).toBe("protecao-animal");
    expect(causeOf(cats, "saude")?.slug).toBe("saude");
    expect(causeOf(cats, "nao-existe")).toBeUndefined();
  });
});
