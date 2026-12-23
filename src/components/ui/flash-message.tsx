import { readFlash } from "@/server/flash";
import { Notice } from "./primitives";

type SP = Record<string, string | string[] | undefined>;

/** Exibe ?ok= / ?erro= vindos de Server Actions (somente mensagens assinadas pelo servidor). */
export async function FlashMessage({ searchParams }: { searchParams: Promise<SP> }) {
  const flash = readFlash(await searchParams);
  if (!flash) return null;
  return (
    <Notice tone={flash.kind === "erro" ? "danger" : "success"} className="mb-6">
      {flash.message}
    </Notice>
  );
}
