import "server-only";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { supabaseIsConfigured } from "@/lib/env";
import { getAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/server/logger";

/**
 * Limite de requisições em duas camadas:
 *  1. memória da instância (barata, corta rajadas);
 *  2. banco (função consume_rate_limit, migration 0010), compartilhada por todas as instâncias da Vercel.
 * Se o banco falhar, vale só a memória: o limite nunca derruba o login ou a doação.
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

/** `shared: false` para consultas muito frequentes (ex.: status do PIX a cada 5 s). */
export async function rateLimit(
  action: string,
  limit: number,
  windowMs: number,
  { shared = true }: { shared?: boolean } = {},
): Promise<boolean> {
  const key = `${action}:${await clientFingerprint()}`;
  if (!checkRateLimit(key, limit, windowMs)) return false;
  if (!shared || !supabaseIsConfigured()) return true;
  try {
    const { data, error } = await getAdminClient().rpc("consume_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_seconds: Math.ceil(windowMs / 1000),
    });
    if (!error) return data !== false;
    logger.warn("rate_limit.shared_unavailable", { code: error.code });
  } catch {
    logger.warn("rate_limit.shared_unavailable");
  }
  return true;
}
