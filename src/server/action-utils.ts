import "server-only";
import { redirect } from "next/navigation";
import { flashQuery } from "@/server/flash";

/**
 * Utilitários para Server Actions de formulários simples (sem JS obrigatório).
 * Mensagens voltam pela URL (?ok= / ?erro=), assinadas, e são exibidas por <FlashMessage>.
 */

export function back(path: string, kind: "ok" | "erro", message: string): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${flashQuery(kind, message)}`);
}

/** Mensagens de regra de negócio do banco (RAISE ... P0001/42501/P0002) são seguras para exibir. */
export function dbErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "Erro inesperado.";
  if (error.code && ["P0001", "P0002", "42501"].includes(error.code) && error.message) return error.message;
  if (error.code === "23505") return "Registro duplicado.";
  if (error.code === "23514") return "Algum valor está fora do formato permitido.";
  if (error.message?.includes("row-level security")) return "Você não tem permissão para esta ação.";
  return "Não foi possível concluir a operação.";
}

export function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export const ALLOWED_UPLOAD = {
  documents: { types: ["application/pdf", "image/jpeg", "image/png", "image/webp"], maxBytes: 4 * 1024 * 1024 },
  images: { types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 4 * 1024 * 1024 },
  /** Mesmos tipos aceitos pelo bucket "payout-proofs" (sem WEBP). */
  proofs: { types: ["application/pdf", "image/jpeg", "image/png"], maxBytes: 4 * 1024 * 1024 },
} as const;

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Valida arquivo pelo tipo declarado E pela assinatura binária (magic bytes),
 * evitando que um executável renomeado passe como PDF/imagem.
 */
export async function validateUpload(
  file: unknown,
  kind: keyof typeof ALLOWED_UPLOAD,
): Promise<{ ok: true; file: File; ext: string } | { ok: false; error: string }> {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Selecione um arquivo." };
  const rule = ALLOWED_UPLOAD[kind];
  if (!(rule.types as readonly string[]).includes(file.type)) return { ok: false, error: "Tipo de arquivo não permitido." };
  if (file.size > rule.maxBytes) return { ok: false, error: `Arquivo maior que ${rule.maxBytes / 1024 / 1024} MB.` };

  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const hex = Array.from(head, (b) => b.toString(16).padStart(2, "0")).join("");
  const signatureOk =
    (file.type === "application/pdf" && hex.startsWith("25504446")) ||
    (file.type === "image/jpeg" && hex.startsWith("ffd8ff")) ||
    (file.type === "image/png" && hex.startsWith("89504e47")) ||
    (file.type === "image/webp" && hex.startsWith("52494646") && hex.slice(16, 24) === "57454250");
  if (!signatureOk) return { ok: false, error: "O conteúdo do arquivo não corresponde ao tipo informado." };

  return { ok: true, file, ext: EXT[file.type]! };
}
