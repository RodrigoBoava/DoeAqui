import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, HeartHandshake, MapPin } from "lucide-react";
import { Badge, Card, Progress } from "@/components/ui/primitives";
import { formatBRL, progressPercent } from "@/lib/money";
import type { CampaignCard as CampaignCardData } from "@/server/repositories/public-data";

export function CampaignCard({ campaign, priority = false }: { campaign: CampaignCardData; priority?: boolean }) {
  const pct = progressPercent(campaign.stats.netRaisedCents, campaign.goalCents);
  const titleId = `campanha-${campaign.id}`;

  return (
    <Card className="group relative flex h-full flex-col overflow-hidden transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-raised)]">
      <div className="relative aspect-[4/3] overflow-hidden bg-hope-50">
        {campaign.coverUrl ? (
          <Image
            src={campaign.coverUrl}
            alt={campaign.coverAlt}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            priority={priority}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-hope/40">
            <HeartHandshake className="size-12" aria-hidden />
          </div>
        )}
        {campaign.category && (
          <Badge tone="trust" className="absolute left-3 top-3 bg-white/95">
            {campaign.category.name}
          </Badge>
        )}
        {campaign.status === "completed" && (
          <Badge tone="hope" className="absolute right-3 top-3 bg-white/95">
            Meta encerrada
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 id={titleId} className="text-lg font-bold leading-snug text-trust">
          <Link href={`/campanhas/${campaign.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {campaign.title}
          </Link>
        </h3>

        {campaign.organization && (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted">
            <span className="truncate">{campaign.organization.name}</span>
            {campaign.organization.verified && (
              <BadgeCheck className="size-4 shrink-0 text-hope" aria-label="Beneficiário verificado" role="img" />
            )}
          </p>
        )}
        <p className="mt-1 flex items-center gap-1 text-xs text-muted">
          <MapPin className="size-3.5" aria-hidden />
          {campaign.city}/{campaign.state}
        </p>

        <div className="mt-auto pt-5">
          <Progress value={pct} label={`${pct}% da meta de ${campaign.title}`} />
          <div className="mt-2.5 flex items-baseline justify-between gap-2 text-sm">
            <p>
              <span className="font-bold text-trust">{formatBRL(campaign.stats.netRaisedCents)}</span>
              <span className="text-muted"> de {formatBRL(campaign.goalCents, { compact: true })}</span>
            </p>
            <p className="font-semibold text-hope-700">{pct}%</p>
          </div>
          <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-warmth-600 group-hover:underline" aria-hidden>
            Conhecer e doar <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </p>
        </div>
      </div>
    </Card>
  );
}
