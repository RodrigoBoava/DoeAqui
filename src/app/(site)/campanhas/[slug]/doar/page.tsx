import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeCheck, LogIn } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, Container, Notice, Skeleton } from "@/components/ui/primitives";
import { getSessionUser } from "@/server/auth";
import { paymentsConfigured } from "@/server/payments/provider-factory";
import { getDonationSettings, getPublicCampaign } from "@/server/repositories/public-data";
import { DonationForm } from "./donation-form";

export const metadata: Metadata = { title: "Doar", robots: { index: false } };

export default function DonatePage({ params }: PageProps<"/campanhas/[slug]/doar">) {
  return (
    <Container className="max-w-2xl py-10 sm:py-14">
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <DonateContent params={params} />
      </Suspense>
    </Container>
  );
}

async function DonateContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [campaign, settings, user] = await Promise.all([getPublicCampaign(slug), getDonationSettings(), getSessionUser()]);
  if (!campaign) notFound();

  const header = (
    <div className="mb-6">
      <Link href={`/campanhas/${campaign.slug}`} className="text-sm text-muted hover:underline">
        ← Voltar para a campanha
      </Link>
      <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Doar para: {campaign.title}</h1>
      {campaign.organization && (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
          Responsável: {campaign.organization.name}
          {campaign.organization.verified && <BadgeCheck className="size-4 text-hope" aria-label="verificado" role="img" />}
        </p>
      )}
    </div>
  );

  if (campaign.status !== "published") {
    return (
      <>
        {header}
        <Notice tone="info">Esta campanha não está recebendo doações no momento.</Notice>
      </>
    );
  }

  if (!paymentsConfigured()) {
    return (
      <>
        {header}
        <Notice tone="warning" title="Pagamentos ainda não configurados">
          O meio de pagamento está em homologação. As doações serão abertas assim que o gateway aprovar a operação.
        </Notice>
      </>
    );
  }

  if (!user && !settings.guestEnabled) {
    return (
      <>
        {header}
        <Card className="p-6 text-center">
          <p className="font-semibold text-trust">Entre ou crie sua conta para doar</p>
          <p className="mt-1 text-sm text-muted">Leva menos de um minuto. Você acompanha suas doações e recibos em um só lugar.</p>
          <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href={`/entrar?next=/campanhas/${campaign.slug}/doar`}>
              <LogIn aria-hidden /> Entrar
            </ButtonLink>
            <ButtonLink href={`/cadastrar?next=/campanhas/${campaign.slug}/doar`} variant="outline">
              Criar conta
            </ButtonLink>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <DonationForm
        campaignId={campaign.id}
        campaignSlug={campaign.slug}
        settings={settings}
        defaultName={user?.name ?? ""}
        defaultEmail={user?.email ?? ""}
      />
    </>
  );
}
