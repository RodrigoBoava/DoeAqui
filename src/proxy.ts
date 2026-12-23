import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

/**
 * Proxy (antigo middleware):
 * 1. Renova a sessão do Supabase (cookies) a cada requisição.
 * 2. Verificação OTIMISTA de acesso às áreas privadas (redireciona para login).
 *    A autorização real acontece no servidor (requireUser/requireStaff) e no banco (RLS).
 */
const PROTECTED = ["/minha-conta", "/painel", "/admin"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  const key = publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;

  if (!data?.claims && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    const login = request.nextUrl.clone();
    login.pathname = "/entrar";
    // Preserva a query (ex.: ?tipo=pessoa_fisica) para voltar ao mesmo ponto após o login.
    login.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|brand/|api/webhooks|api/cron|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
