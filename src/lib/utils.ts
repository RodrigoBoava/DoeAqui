import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Datas são armazenadas em UTC e apresentadas no fuso de São Paulo. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  // Coluna DATE ("2026-12-15") não tem fuso: ao meio-dia UTC, o dia é o mesmo no Brasil.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return dateFormatter.format(new Date(`${value}T12:00:00Z`));
  return dateFormatter.format(typeof value === "string" ? new Date(value) : value);
}

/** Valor para <input type="date"> no fuso de São Paulo (AAAA-MM-DD). */
export function toDateInput(value: string | null | undefined): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(value));
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return dateTimeFormatter.format(typeof value === "string" ? new Date(value) : value);
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const BR_STATES = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;
