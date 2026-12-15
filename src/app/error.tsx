"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="conteudo" className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="text-2xl font-extrabold">Algo deu errado</h1>
      <p className="mt-2 max-w-md text-muted">Não conseguimos carregar esta página agora. Nenhuma doação foi afetada.</p>
      <button type="button" onClick={reset} className="mt-6 rounded-full bg-hope px-6 py-3 font-semibold text-white hover:bg-hope-700">
        Tentar novamente
      </button>
    </main>
  );
}
