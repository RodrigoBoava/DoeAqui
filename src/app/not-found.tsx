import Link from "next/link";
import { LogoSymbol } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main id="conteudo" className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <LogoSymbol className="mb-5 size-14" />
      <p className="text-sm font-semibold text-hope">Erro 404</p>
      <h1 className="mt-2 text-3xl font-extrabold">Página não encontrada</h1>
      <p className="mt-2 max-w-md text-muted">A campanha pode ter sido encerrada ou o endereço está incorreto.</p>
      <Link href="/campanhas" className="mt-6 rounded-full bg-hope px-6 py-3 font-semibold text-white hover:bg-hope-700">
        Encontre uma causa para apoiar
      </Link>
    </main>
  );
}
