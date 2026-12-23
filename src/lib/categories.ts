/**
 * Causas e subcategorias de campanhas.
 * Causa principal = categoria sem `parentId` (Animais, Saúde e doenças, Crianças…).
 * Uma campanha pode usar a causa principal ou uma subcategoria; o filtro por causa
 * inclui as subcategorias.
 */
export interface CategoryLike {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
  parentId: string | null;
}

export interface CategoryGroup<C extends CategoryLike = CategoryLike> {
  cause: C;
  children: C[];
}

/** Agrupa a lista plana (já ordenada) em causas com suas subcategorias. Subcategorias órfãs são ignoradas. */
export function groupCategories<C extends CategoryLike>(categories: C[]): CategoryGroup<C>[] {
  const groups = new Map<string, CategoryGroup<C>>();
  for (const c of categories) if (!c.parentId) groups.set(c.id, { cause: c, children: [] });
  for (const c of categories) if (c.parentId) groups.get(c.parentId)?.children.push(c);
  return [...groups.values()];
}

/** IDs que um filtro por `slug` deve incluir: a própria categoria e, se for causa, suas subcategorias. */
export function categoryFilterIds(categories: CategoryLike[], slug: string): string[] {
  const cat = categories.find((c) => c.slug === slug);
  if (!cat) return [];
  return [cat.id, ...categories.filter((c) => c.parentId === cat.id).map((c) => c.id)];
}

/** Causa principal de uma categoria (ela mesma, se já for causa). */
export function causeOf<C extends CategoryLike>(categories: C[], slug: string): C | undefined {
  const cat = categories.find((c) => c.slug === slug);
  if (!cat?.parentId) return cat;
  return categories.find((c) => c.id === cat.parentId);
}
