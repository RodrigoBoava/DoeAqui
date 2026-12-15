import type { Metadata } from "next";
import { Suspense } from "react";
import { InfoPage } from "@/components/layout/info-page";
import { ComplaintForm } from "./forms";

export const metadata: Metadata = { title: "Denunciar campanha", robots: { index: false } };

export default function ReportPage({ searchParams }: PageProps<"/denunciar">) {
  return (
    <InfoPage title="Denunciar campanha" intro="Viu algo errado? Conte para a gente. Toda denúncia é analisada.">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </InfoPage>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/denunciar">["searchParams"] }) {
  const v = (await searchParams).campanha;
  return <ComplaintForm campaignSlug={typeof v === "string" ? v.slice(0, 120) : undefined} />;
}
