"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { safeInternalPath } from "@/lib/url";
import { getAdminClient } from "@/lib/supabase/admin";
import { getServerClient } from "@/lib/supabase/server";
import { flashQuery } from "@/server/flash";
import { logger } from "@/server/logger";
import { rateLimit } from "@/server/security/rate-limit";

export type FormState = { error?: string; success?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | undefined;

/** Devolve o que foi digitado (nunca a senha): o React limpa o formulário depois de cada envio. */
function typed(formData: FormData, ...keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "").slice(0, 300)]));
}

const LEGAL_VERSION = "2026-12-minuta";

const passwordSchema = z
  .string()
  .min(10, "Use pelo menos 10 caracteres")
  .max(128)
  .regex(/[A-Za-z]/, "Inclua letras")
  .regex(/\d/, "Inclua números");

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = typed(formData, "email");
  if (!(await rateLimit("signin", 10, 15 * 60 * 1000))) {
    return { error: "Muitas tentativas. Aguarde alguns minutos.", values };
  }
  const db = await getServerClient();
  if (!db) return { error: "Autenticação ainda não configurada." };
  const parsed = z
    .object({ email: z.string().trim().email(), password: z.string().min(1).max(128) })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Informe e-mail e senha.", values };

  const { error } = await db.auth.signInWithPassword(parsed.data);
  if (error) {
    // Mensagem genérica: não revela se o e-mail existe.
    return { error: "E-mail ou senha incorretos, ou e-mail ainda não confirmado.", values };
  }
  redirect(safeInternalPath(formData.get("next")));
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = typed(formData, "fullName", "email", "acceptTerms", "marketing");
  if (!(await rateLimit("signup", 5, 60 * 60 * 1000))) {
    return { error: "Muitas tentativas. Tente mais tarde.", values };
  }
  const db = await getServerClient();
  if (!db) return { error: "Autenticação ainda não configurada." };

  const parsed = z
    .object({
      fullName: z.string().trim().min(2, "Informe seu nome").max(160),
      email: z.string().trim().toLowerCase().email("E-mail inválido"),
      password: passwordSchema,
      acceptTerms: z.literal("on", { error: "Aceite os Termos e a Política de Privacidade" }),
      marketing: z.string().optional(),
    })
    .safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      password: formData.get("password"),
      acceptTerms: formData.get("acceptTerms"),
      marketing: formData.get("marketing") ?? undefined,
    });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Verifique os campos.", fieldErrors, values };
  }

  const next = safeInternalPath(formData.get("next"));
  const { data, error } = await db.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    logger.warn("auth.signup_failed", { code: error.code });
    return { error: "Não foi possível criar a conta. Verifique os dados ou tente outro e-mail.", values };
  }

  // Registro de consentimento (LGPD) com a versão dos documentos aceitos.
  if (data.user) {
    const consents = [
      { consent_type: "terms_of_use", granted: true },
      { consent_type: "privacy_policy", granted: true },
      { consent_type: "marketing_email", granted: parsed.data.marketing === "on" },
    ].map((c) => ({ ...c, user_id: data.user!.id, document_version: LEGAL_VERSION }));
    // A conta já existe neste ponto: uma falha aqui é registrada, sem mostrar erro a quem se cadastrou.
    try {
      const admin = getAdminClient();
      const { error: consentError } = await admin.from("consents").insert(consents);
      if (consentError) logger.error("auth.consent_failed", { code: consentError.code });
      else if (parsed.data.marketing === "on") {
        await admin.from("profiles").update({ accepts_email_updates: true }).eq("id", data.user.id);
      }
    } catch {
      logger.error("auth.consent_failed", { code: "admin_client" });
    }
  }

  return { success: "Conta criada! Enviamos um link de confirmação para o seu e-mail." };
}

export async function requestPasswordResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await rateLimit("reset", 5, 60 * 60 * 1000))) return { error: "Muitas tentativas. Tente mais tarde." };
  const db = await getServerClient();
  if (!db) return { error: "Autenticação ainda não configurada." };
  const email = z.string().trim().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "Informe um e-mail válido." };
  await db.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/redefinir-senha`,
  });
  // Sempre a mesma resposta (não revela se o e-mail tem conta).
  return { success: "Se houver uma conta com este e-mail, você receberá um link para redefinir a senha." };
}

export async function updatePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const db = await getServerClient();
  if (!db) return { error: "Autenticação ainda não configurada." };
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { error: password.error.issues[0]?.message };
  if (formData.get("password") !== formData.get("confirm")) return { error: "As senhas não coincidem." };
  const { error } = await db.auth.updateUser({ password: password.data });
  if (error) return { error: "Link expirado. Solicite uma nova redefinição." };
  redirect(`/minha-conta?${flashQuery("ok", "Senha alterada.")}`);
}

export async function signOutAction() {
  const db = await getServerClient();
  await db?.auth.signOut();
  redirect("/");
}

// ---------------------------------------------------------------------------
// MFA (TOTP) — obrigatório para a equipe administrativa
// ---------------------------------------------------------------------------
export type MfaState = { error?: string; factorId?: string; qrCode?: string; secret?: string } | undefined;

export async function startMfaEnrollmentAction(): Promise<MfaState> {
  const db = await getServerClient();
  if (!db) return { error: "Autenticação ainda não configurada." };
  const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: `app-${Date.now()}` });
  if (error || !data) return { error: "Não foi possível iniciar o cadastro do autenticador." };
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyMfaAction(_prev: MfaState, formData: FormData): Promise<MfaState> {
  if (!(await rateLimit("mfa", 10, 15 * 60 * 1000))) return { error: "Muitas tentativas. Aguarde." };
  const db = await getServerClient();
  if (!db) return { error: "Autenticação ainda não configurada." };
  const code = z.string().regex(/^\d{6}$/).safeParse(formData.get("code"));
  if (!code.success) return { error: "Informe o código de 6 dígitos." };

  let factorId = String(formData.get("factorId") ?? "");
  if (!factorId) {
    const { data } = await db.auth.mfa.listFactors();
    factorId = data?.totp.find((f) => f.status === "verified")?.id ?? "";
  }
  if (!factorId) return { error: "Nenhum autenticador cadastrado." };

  const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code: code.data });
  if (error) return { error: "Código inválido ou expirado.", factorId };
  redirect(safeInternalPath(formData.get("next"), "/admin"));
}
