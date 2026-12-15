import "server-only";
import { headers } from "next/headers";
import { createHash } from "node:crypto";

/**
 * Limite de requisições em memória (janela deslizante simples).
 * LIMITAÇÃO: vale por instância. Em produção na Vercel (várias instâncias),
 * substitua por um armazenamento compartilhado (ex.: Upstash Redis ou tabela
 * no Postgres) — ver PENDENCIAS.md. A interface permanece a mesma.
 */
const buckets = new Map<string, number[]>();

export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.every((t) => now - t > windowMs)) buckets.delete(k);
  }
  return true;
}

/** Identificador do cliente sem guardar o IP em claro. */
export async function clientFingerprint(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconhecido";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export async function rateLimit(action: string, limit: number, windowMs: number): Promise<boolean> {
  return checkRateLimit(`${action}:${await clientFingerprint()}`, limit, windowMs);
}
