import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignUpForm } from "../auth-forms";
import { readNext } from "../next-param";

export const metadata: Metadata = { title: "Criar conta", robots: { index: false } };

export default function SignUpPage({ searchParams }: PageProps<"/cadastrar">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Criar conta</h1>
      <p className="mt-1 text-sm text-muted">Para doar, acompanhar recibos ou cadastrar sua organização.</p>
      <div className="mt-6">
        <Suspense fallback={null}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
      <p className="mt-6 text-center text-sm text-muted">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-semibold text-hope hover:underline">
          Entrar
        </Link>
      </p>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/cadastrar">["searchParams"] }) {
  return <SignUpForm next={await readNext(searchParams)} />;
}
