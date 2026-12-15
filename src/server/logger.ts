import "server-only";

/**
 * Logger estruturado mínimo. Nunca passe CPF, e-mail, documentos, dados bancários
 * ou payloads de gateway — apenas IDs internos e códigos de evento.
 * Em produção, conecte a um serviço de monitoramento (ver docs/SEGURANCA-OPERACIONAL.md).
 */
type Level = "info" | "warn" | "error";

function log(level: Level, message: string, meta?: Record<string, unknown>) {
  const entry = { level, message, time: new Date().toISOString(), ...meta };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logger = {
  info: (m: string, meta?: Record<string, unknown>) => log("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => log("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => log("error", m, meta),
};
