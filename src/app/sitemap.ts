import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { getPublicClient } from "@/lib/supabase/server";

const STATIC = [
  "", "/campanhas", "/sobre", "/como-funciona", "/como-ajudamos", "/transparencia", "/criar-arrecadacao", "/seja-beneficiario",
  "/perguntas-frequentes", "/politica-de-privacidade", "/termos-de-uso", "/politica-de-doacoes", "/politica-de-reembolso", "/contato",
];

/** Somente campanhas publicadas/concluídas entram no sitemap. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  const base = publicEnv.NEXT_PUBLIC_SITE_URL;
  const entries: MetadataRoute.Sitemap = STATIC.map((p) => ({ url: `${base}${p}` }));
  const db = getPublicClient();
  if (db) {
    const { data } = await db.from("campaigns").select("slug, published_at").in("status", ["published", "completed"]).limit(5000);
    for (const c of data ?? []) {
      entries.push({ url: `${base}/campanhas/${c.slug}`, lastModified: (c.published_at as string | null) ?? undefined });
    }
  }
  return entries;
}
