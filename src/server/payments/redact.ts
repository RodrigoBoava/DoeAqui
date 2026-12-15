/**
 * Remove dados pessoais de payloads antes de persistir (payment_webhook_events)
 * ou registrar em log. Mantém apenas o necessário para auditoria e reprocessamento.
 */

const SENSITIVE_KEYS = new Set(
  [
    "name",
    "email",
    "cpf",
    "cnpj",
    "cpfcnpj",
    "document",
    "phone",
    "mobilephone",
    "address",
    "addressnumber",
    "complement",
    "province",
    "postalcode",
    "city",
    "state",
    "creditcard",
    "creditcardholderinfo",
    "creditcardtoken",
    "card",
    "holder",
    "holdername",
    "number",
    "ccv",
    "cvv",
    "expirymonth",
    "expiryyear",
    "remoteip",
    "ip",
    "pixqrcode",
    "payload",
    "encodedimage",
    "bankaccount",
    "agency",
    "account",
    "accountdigit",
    "pixaddresskey",
    "description",
  ].map((k) => k.toLowerCase()),
);

const REDACTED = "[removido]";

export function redactPersonalData(value: unknown, depth = 0): unknown {
  if (depth > 8) return REDACTED;
  if (Array.isArray(value)) return value.map((v) => redactPersonalData(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? REDACTED : redactPersonalData(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string") {
    // Mascara padrões de CPF/CNPJ/e-mail em textos livres.
    return value
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, REDACTED)
      .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, REDACTED)
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, REDACTED);
  }
  return value;
}

export function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
