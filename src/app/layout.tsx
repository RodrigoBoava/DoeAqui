import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { brand } from "@/config/brand";
import { publicEnv } from "@/lib/env";
import "./globals.css";

/* Fontes servidas pelo próprio site (sem depender do Google Fonts em tempo de execução). Licença OFL em ./fonts. */
const jakarta = localFont({
  src: "./fonts/PlusJakartaSans-latin-var.woff2",
  weight: "200 800",
  variable: "--font-jakarta",
  display: "swap",
});
const inter = localFont({
  src: "./fonts/Inter-latin-var.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: {
    default: `${brand.name} — ${brand.slogan}`,
    template: `%s · ${brand.name}`,
  },
  description: brand.description,
  applicationName: brand.name,
  // "./" = a própria página, sem parâmetros de busca. Páginas com regra própria sobrescrevem.
  alternates: { canonical: "./" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: brand.name,
    title: `${brand.name} — ${brand.slogan}`,
    description: brand.description,
  },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: brand.colors.lightGray,
  width: "device-width",
  initialScale: 1,
  // Permite usar env(safe-area-inset-*) em iPhones com entalhe.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${jakarta.variable} ${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
