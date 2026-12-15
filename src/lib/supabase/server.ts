import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, supabaseIsConfigured } from "@/lib/env";

/**
 * Cliente com a sessão do usuário (cookies). Respeita RLS.
 * Lê cookies → só pode ser chamado dentro de <Suspense> ou em Server Actions/Route Handlers.
 */
export async function getServerClient(): Promise<SupabaseClient | null> {
  if (!supabaseIsConfigured()) return null;
  const cookieStore = await cookies();
  return createServerClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Chamado de Server Component: a renovação de sessão é feita no proxy.
        }
      },
    },
  });
}

/**
 * Cliente anônimo, sem cookies. Para leituras públicas (campanhas publicadas),
 * que podem ser cacheadas e compartilhadas entre visitantes.
 */
let publicClient: SupabaseClient | null = null;

export function getPublicClient(): SupabaseClient | null {
  if (!supabaseIsConfigured()) return null;
  publicClient ??= createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return publicClient;
}
