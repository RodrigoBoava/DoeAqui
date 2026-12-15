/** Lê ?next= de forma segura (somente caminhos internos). */
export async function readNext(searchParams: Promise<Record<string, string | string[] | undefined>>, fallback = "/minha-conta") {
  const v = (await searchParams).next;
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.startsWith("/") && !s.startsWith("//") ? s : fallback;
}
