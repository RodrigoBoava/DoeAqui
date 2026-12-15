"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerClient } from "@/lib/supabase/server";
import { back, dbErrorMessage, str } from "@/server/action-utils";
import { getPaymentProvider } from "@/server/payments/provider-factory";
import { requireUser } from "@/server/auth";

export async function updatePreferencesAction(formData: FormData) {
  const user = await requireUser("/minha-conta");
  const db = (await getServerClient())!;
  const parsed = z
    .object({ display_name: z.string().max(80) })
    .safeParse({ display_name: str(formData, "display_name") });
  if (!parsed.success) back("/minha-conta", "erro", "Nome de exibição inválido.");
  const { error } = await db
    .from("profiles")
    .update({
      display_name: parsed.data.display_name || null,
      accepts_email_updates: formData.get("accepts_email_updates") === "on",
      donate_anonymously_by_default: formData.get("donate_anonymously_by_default") === "on",
    })
    .eq("id", user.id);
  if (error) back("/minha-conta", "erro", dbErrorMessage(error));
  revalidatePath("/minha-conta");
  back("/minha-conta", "ok", "Preferências salvas.");
}

export async function cancelRecurringAction(formData: FormData) {
  await requireUser("/minha-conta");
  const db = (await getServerClient())!;
  const id = z.string().uuid().safeParse(str(formData, "id"));
  if (!id.success) back("/minha-conta", "erro", "Recorrência inválida.");
  const { data: rec } = await db.from("recurring_donations").select("provider, external_subscription_id").eq("id", id.data).maybeSingle();
  if (rec?.external_subscription_id) {
    // Cancela primeiro no gateway; se falhar, não marca como cancelada.
    try {
      await getPaymentProvider(rec.provider as "asaas" | "sandbox").cancelRecurringPayment(rec.external_subscription_id as string);
    } catch {
      back("/minha-conta", "erro", "Não foi possível cancelar no meio de pagamento. Tente novamente.");
    }
  }
  const { error } = await db.rpc("cancel_my_recurring_donation", { p_id: id.data });
  if (error) back("/minha-conta", "erro", dbErrorMessage(error));
  revalidatePath("/minha-conta");
  back("/minha-conta", "ok", "Doação recorrente cancelada.");
}
