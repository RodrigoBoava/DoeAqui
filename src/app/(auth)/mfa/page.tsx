import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { getServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";
import { MfaForm } from "../auth-forms";
import { readNext } from "../next-param";

export const metadata: Metadata = { title: "Verificação em duas etapas", robots: { index: false } };

export default function MfaPage({ searchParams }: PageProps<"/mfa">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Verificação em duas etapas</h1>
      <div className="mt-6">
        <Suspense fallback={<Skeleton className="h-40" />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/mfa">["searchParams"] }) {
  const next = await readNext(searchParams, "/admin");
  await requireUser("/mfa");
  const db = await getServerClient();
  const { data } = (await db?.auth.mfa.listFactors()) ?? { data: null };
  const hasFactor = Boolean(data?.totp.some((f) => f.status === "verified"));
  return <MfaForm next={next} hasFactor={hasFactor} />;
}
