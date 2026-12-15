import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv, publicEnv } from "@/lib/env";

/**
 * Cliente com a chave SECRETA (service_role). Ignora RLS.
 * Uso restrito a: webhooks, criação de doações e jobs de reconciliação.
 * Nunca importe este arquivo em Client Components (o "server-only" garante isso no build).
 */
let client: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  const url = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  const key = getServerEnv().SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Supabase não configurado (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY).");
  }
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
