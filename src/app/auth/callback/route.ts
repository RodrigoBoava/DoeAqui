import { NextResponse } from "next/server";
import { safeInternalPath } from "@/lib/url";
import { getServerClient } from "@/lib/supabase/server";

/** Retorno dos links de e-mail do Supabase (confirmação de conta, redefinição de senha). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeInternalPath(url.searchParams.get("next"));

  if (code) {
    const db = await getServerClient();
    const { error } = (await db?.auth.exchangeCodeForSession(code)) ?? { error: new Error("not configured") };
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/entrar?erro=link", url.origin));
}
