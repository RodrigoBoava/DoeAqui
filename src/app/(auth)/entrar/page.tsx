import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/ui/primitives";
import { SignInForm } from "../auth-forms";
import { readNext } from "../next-param";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Entrar</h1>
      <p className="mt-1 text-sm text-muted">Acompanhe suas doações, recibos e campanhas.</p>
      <div className="mt-6">
        <Suspense fallback={null}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  const next = await readNext(searchParams);
  const invalidLink = (await searchParams).erro === "link";
  return (
    <>
      {invalidLink && (
        <Notice tone="warning" className="mb-4">
          O link do e-mail expirou, já foi usado ou foi aberto em outro navegador. Se você estava confirmando o cadastro, tente entrar; para trocar a senha, peça um novo link.
        </Notice>
      )}
      <SignInForm next={next} />
      <p className="mt-6 text-center text-sm text-muted">
        Ainda não tem conta?{" "}
        <Link href={`/cadastrar?next=${encodeURIComponent(next)}`} className="font-semibold text-hope hover:underline">
          Criar conta
        </Link>
      </p>
    </>
  );
}
