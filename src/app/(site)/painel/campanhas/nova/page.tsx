import { redirect } from "next/navigation";
import { Suspense } from "react";

/** Endereço antigo: a criação agora é pelo assistente. */
export default function NewCampaignPage({ searchParams }: PageProps<"/painel/campanhas/nova">) {
  return (
    <Suspense fallback={null}>
      <ToWizard searchParams={searchParams} />
    </Suspense>
  );
}

async function ToWizard({ searchParams }: { searchParams: PageProps<"/painel/campanhas/nova">["searchParams"] }): Promise<null> {
  const org = (await searchParams).org;
  redirect(typeof org === "string" ? `/criar-arrecadacao?org=${encodeURIComponent(org)}` : "/criar-arrecadacao");
}
