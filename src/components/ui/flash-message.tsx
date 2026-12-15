import { Notice } from "./primitives";

type SP = Record<string, string | string[] | undefined>;

/** Exibe ?ok= / ?erro= vindos de Server Actions. */
export async function FlashMessage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const erro = typeof sp.erro === "string" ? sp.erro : null;
  if (!ok && !erro) return null;
  return (
    <Notice tone={erro ? "danger" : "success"} className="mb-6">
      {(erro ?? ok)!.slice(0, 300)}
    </Notice>
  );
}
