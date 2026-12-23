import { safeInternalPath } from "@/lib/url";

/** Lê ?next= de forma segura (somente caminhos internos). */
export async function readNext(searchParams: Promise<Record<string, string | string[] | undefined>>, fallback = "/minha-conta") {
  const v = (await searchParams).next;
  return safeInternalPath(Array.isArray(v) ? v[0] : v, fallback);
}
