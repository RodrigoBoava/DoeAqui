import { NextResponse } from "next/server";
import { getServerClient } from "@/lib/supabase/server";

/** Retorno dos links de e-mail do Supabase (confirmação de conta, redefinição de senha). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/minha-conta";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/minha-conta";

  if (code) {
    const db = await getServerClient();
    const { error } = (await db?.auth.exchangeCodeForSession(code)) ?? { error: new Error("not configured") };
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/entrar?erro=link", url.origin));
}
