import type { NextConfig } from "next";
import { normalizeOrigin } from "./src/lib/url";

const supabaseOrigin = normalizeOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL");
const supabaseHost = supabaseOrigin ? new URL(supabaseOrigin).hostname : null;

/**
 * Cabeçalhos de segurança aplicados a todas as rotas.
 * A CSP abaixo cobre o que não depende de nonce; restringir scripts exige nonce no proxy.ts (ver SECURITY.md).
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
  // Sem "preload": a lista de preload dos navegadores é difícil de reverter. Adicione só depois
  // de o domínio definitivo da DoeAqui estar comprado e todos os subdomínios em HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: {
    // Uploads de até 4 MB (limite de corpo da Vercel: 4,5 MB). Arquivos maiores: ver docs (URLs assinadas de upload).
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Áreas privadas nunca indexadas
      {
        source: "/(admin|painel|minha-conta|entrar|cadastrar|mfa|recuperar-senha|redefinir-senha)(.*)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
