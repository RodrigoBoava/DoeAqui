import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseIsConfigured } from "@/lib/env";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPublicClient } from "@/lib/supabase/server";

/**
 * Comprovante público de despesa.
 * 1) Confere com o cliente ANÔNIMO (RLS de visitante) que a despesa é pública;
 * 2) só então gera URL assinada de curta duração no bucket privado.
 */
export async function GET(_req: Request, ctx: RouteContext<"/comprovantes/despesa/[id]">) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success || !supabaseIsConfigured()) {
    return new NextResponse("Não encontrado", { status: 404 });
  }

  const { data: expense } = await getPublicClient()!
    .from("expenses")
    .select("id, campaign_id, receipt_is_public, status")
    .eq("id", id)
    .eq("status", "approved")
    .eq("receipt_is_public", true)
    .maybeSingle();
  if (!expense) return new NextResponse("Não encontrado", { status: 404 });

  // receipt_path não é exposto a visitantes; lê com o cliente de serviço após a checagem acima.
  const admin = getAdminClient();
  const { data: row } = await admin.from("expenses").select("receipt_path").eq("id", id).single();
  if (!row?.receipt_path) return new NextResponse("Não encontrado", { status: 404 });

  const { data: signed } = await admin.storage.from("expense-receipts").createSignedUrl(row.receipt_path as string, 60);
  if (!signed?.signedUrl) return new NextResponse("Indisponível", { status: 503 });
  return NextResponse.redirect(signed.signedUrl, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
