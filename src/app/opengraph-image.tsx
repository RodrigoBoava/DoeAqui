import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";

export const alt = brand.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: brand.colors.offWhite }}>
        <div style={{ display: "flex", width: 120, height: 12, background: brand.colors.warmth, borderRadius: 6 }} />
        <div style={{ fontSize: 84, fontWeight: 800, color: brand.colors.trust, marginTop: 40 }}>{brand.name}</div>
        <div style={{ fontSize: 40, color: brand.colors.hope, marginTop: 16 }}>{brand.slogan}</div>
      </div>
    ),
    size,
  );
}
