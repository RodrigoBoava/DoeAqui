"use client";

import { useSyncExternalStore } from "react";
import { EMPTY_FORM, type FundraiserForm } from "@/validation/fundraiser";

/**
 * Rascunho no navegador, para a pessoa começar sem conta e não perder nada ao se cadastrar.
 * Só guarda o texto da arrecadação: CPF, PIX e documentos nunca passam por aqui.
 */
const KEY = "doeaqui:arrecadacao";
const listeners = new Set<() => void>();
let current: FundraiserForm | null = null;

function read(): FundraiserForm {
  if (current) return current;
  try {
    const raw = localStorage.getItem(KEY);
    current = raw ? { ...EMPTY_FORM, ...(JSON.parse(raw) as Partial<FundraiserForm>) } : EMPTY_FORM;
  } catch {
    current = EMPTY_FORM; // armazenamento bloqueado: segue só na memória
  }
  return current;
}

export function saveLocalDraft(form: FundraiserForm | null) {
  current = form ?? EMPTY_FORM;
  try {
    if (form) localStorage.setItem(KEY, JSON.stringify(form));
    else localStorage.removeItem(KEY);
  } catch {
    // sem armazenamento, a memória basta enquanto a aba estiver aberta
  }
  listeners.forEach((l) => l());
}

export function useLocalDraft(): FundraiserForm {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY_FORM,
  );
}
