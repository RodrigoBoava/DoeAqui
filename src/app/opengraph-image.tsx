import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";

export const alt = `${brand.name} — ${brand.slogan}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Imagem de compartilhamento (WhatsApp, redes sociais): logotipo oficial + slogan. */
export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), "public/brand/logo-horizontal.svg"), "utf8");
  const logoSrc = `data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: brand.colors.white,
          borderBottom: `16px solid ${brand.colors.primary}`,
        }}
      >
        <img src={logoSrc} alt="" height={128} style={{ height: 128 }} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, fontWeight: 800, color: brand.colors.navy, lineHeight: 1.1, letterSpacing: -1.5 }}>
            {brand.slogan}
          </div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 28, fontSize: 32, color: "#5B6472" }}>
            <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: brand.colors.orange, marginRight: 16 }} />
            {brand.messages.everyHelp} Doações verificadas e com prestação de contas.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
