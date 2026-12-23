import "server-only";
import { randomBytes } from "node:crypto";
import { hmacSha256Hex, safeEqual } from "@/server/payments/security";

/**
 * Mensagens de retorno que viajam pela URL (?ok= / ?erro=), assinadas.
 * Sem assinatura, qualquer link poderia exibir um aviso falso dentro do site
 * (ex.: "Sua conta foi bloqueada, faça um PIX para…").
 */
export type FlashKind = "ok" | "erro";

// Sem Supabase não há ações que gerem mensagens; a chave aleatória só evita um valor fixo no código.
const fallbackKey = randomBytes(32).toString("hex");

function sign(kind: FlashKind, message: string): string {
  return hmacSha256Hex(process.env.SUPABASE_SECRET_KEY || fallbackKey, `flash:${kind}:${message}`).slice(0, 32);
}

export function flashQuery(kind: FlashKind, text: string): string {
  const message = text.slice(0, 300);
  return `${kind}=${encodeURIComponent(message)}&sig=${sign(kind, message)}`;
}

/** Devolve a mensagem apenas se foi gerada por este servidor. */
export function readFlash(sp: Record<string, string | string[] | undefined>): { kind: FlashKind; message: string } | null {
  const kind: FlashKind | null = typeof sp.erro === "string" ? "erro" : typeof sp.ok === "string" ? "ok" : null;
  if (!kind || typeof sp.sig !== "string") return null;
  const message = sp[kind] as string;
  return safeEqual(sp.sig, sign(kind, message)) ? { kind, message } : null;
}
