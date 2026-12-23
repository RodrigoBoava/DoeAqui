"use server";

import { z } from "zod";
import { getPublicClient } from "@/lib/supabase/server";
import { rateLimit } from "@/server/security/rate-limit";

export type PublicFormState = { ok?: boolean; error?: string; values?: Record<string, string> } | undefined;

/** Devolve o que foi digitado: o React limpa o formulário depois de cada envio. */
function failure(formData: FormData, error: string): PublicFormState {
  const values: Record<string, string> = {};
  for (const [k, v] of formData) if (typeof v === "string" && !k.startsWith("$")) values[k] = v.slice(0, 5000);
  return { error, values };
}

const REASONS = ["fraude", "informacao_falsa", "imagem_nao_autorizada", "maus_tratos", "uso_indevido_recursos", "dados_pessoais_expostos", "outro"] as const;

export async function submitComplaintAction(_prev: PublicFormState, formData: FormData): Promise<PublicFormState> {
  if (!(await rateLimit("complaint", 5, 60 * 60 * 1000))) return failure(formData, "Muitas denúncias enviadas. Tente mais tarde.");
  const db = getPublicClient();
  if (!db) return failure(formData, "Serviço indisponível no momento.");

  const parsed = z
    .object({
      campaignSlug: z.string().trim().max(120).optional(),
      reason: z.enum(REASONS),
      description: z.string().trim().min(10, "Descreva com pelo menos 10 caracteres").max(5000),
      email: z.union([z.literal(""), z.string().trim().email()]).optional(),
    })
    .safeParse({
      campaignSlug: formData.get("campaignSlug") || undefined,
      reason: formData.get("reason"),
      description: formData.get("description"),
      email: formData.get("email") ?? "",
    });
  if (!parsed.success) return failure(formData, parsed.error.issues[0]?.message ?? "Verifique os campos.");

  let campaignId: string | null = null;
  if (parsed.data.campaignSlug) {
    const { data } = await db.from("campaigns").select("id").eq("slug", parsed.data.campaignSlug).maybeSingle();
    campaignId = (data?.id as string | undefined) ?? null;
  }

  // Endereço não localizado (digitado errado ou campanha já fora do ar): a equipe ainda precisa saber qual era.
  const unmatched = parsed.data.campaignSlug && !campaignId ? `[Campanha informada: ${parsed.data.campaignSlug}]\n` : "";

  const { error } = await db.from("complaints").insert({
    campaign_id: campaignId,
    reason: parsed.data.reason,
    description: (unmatched + parsed.data.description).slice(0, 5000),
    reporter_email: parsed.data.email || null,
  });
  if (error) return failure(formData, "Não foi possível registrar a denúncia. Tente novamente.");
  return { ok: true };
}

export async function submitPrivacyRequestAction(_prev: PublicFormState, formData: FormData): Promise<PublicFormState> {
  if (!(await rateLimit("privacy", 5, 60 * 60 * 1000))) return failure(formData, "Muitas solicitações. Tente mais tarde.");
  const db = getPublicClient();
  if (!db) return failure(formData, "Serviço indisponível no momento.");
  const parsed = z
    .object({
      email: z.string().trim().email("Informe um e-mail válido"),
      type: z.enum(["access", "correction", "deletion", "portability", "consent_revocation", "information"]),
      details: z.string().trim().max(4000).optional(),
    })
    .safeParse({ email: formData.get("email"), type: formData.get("type"), details: formData.get("details") || undefined });
  if (!parsed.success) return failure(formData, parsed.error.issues[0]?.message ?? "Verifique os campos.");
  const { error } = await db.from("privacy_requests").insert({
    contact_email: parsed.data.email,
    request_type: parsed.data.type,
    details: parsed.data.details ?? null,
  });
  if (error) return failure(formData, "Não foi possível registrar a solicitação.");
  return { ok: true };
}
