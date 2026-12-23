import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getServerClient } from "@/lib/supabase/server";

/**
 * Camada de acesso à sessão. Toda autorização REAL acontece no banco (RLS +
 * funções). Estes helpers apenas decidem o que mostrar e para onde redirecionar.
 */

export interface SessionUser {
  id: string;
  email: string | null;
  name: string | null;
  roles: string[];
  /** Sessão com MFA concluído (aal2). */
  mfa: boolean;
}

/** Memorizado por requisição: cabeçalho e página não repetem as consultas de sessão. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Sessão é sempre por requisição: nunca pré-renderizar no build.
  await connection();
  const db = await getServerClient();
  if (!db) return null;
  // getUser() valida o token no servidor do Supabase (não confia só no cookie).
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return null;

  const [{ data: roleRows }, { data: aal }, { data: profile }] = await Promise.all([
    db.from("user_roles").select("role:roles(code)").eq("user_id", data.user.id),
    db.auth.mfa.getAuthenticatorAssuranceLevel(),
    db.from("profiles").select("full_name, display_name").eq("id", data.user.id).maybeSingle(),
  ]);

  const roles = ((roleRows ?? []) as { role: { code: string } | { code: string }[] | null }[])
    .flatMap((r) => (Array.isArray(r.role) ? r.role : r.role ? [r.role] : []))
    .map((r) => r.code);

  return {
    id: data.user.id,
    email: data.user.email ?? null,
    name: (profile?.display_name as string | null) ?? (profile?.full_name as string | null) ?? null,
    roles,
    mfa: aal?.currentLevel === "aal2",
  };
});

export async function requireUser(next: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  return user;
}

export const STAFF_ROLES = ["admin", "reviewer", "finance"] as const;

export function isStaff(user: SessionUser | null): boolean {
  return Boolean(user?.roles.some((r) => (STAFF_ROLES as readonly string[]).includes(r)));
}

/** Área administrativa: exige papel de equipe E MFA concluído. */
export async function requireStaff(next: string): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!isStaff(user)) redirect("/minha-conta");
  if (!user.mfa) redirect(`/mfa?next=${encodeURIComponent(next)}`);
  return user;
}
