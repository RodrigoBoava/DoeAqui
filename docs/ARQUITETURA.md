# Arquitetura

## Visão geral

```
Navegador ──► Next.js (Vercel)
               ├─ Server Components: leitura (RLS do usuário ou anônimo)
               ├─ Server Actions: escrita (sessão do usuário → RLS decide)
               ├─ Route Handlers: webhooks, cron, comprovantes
               └─ proxy.ts: renova sessão, redireciona áreas privadas
                     │
                     ▼
               Supabase
               ├─ Postgres: tabelas, RLS, funções de fluxo, livro financeiro
               ├─ Auth: e-mail/senha, MFA TOTP
               └─ Storage: buckets privados + campaign-media público
                     ▲
Gateway (Asaas) ─────┘ webhook → /api/webhooks/payments/asaas → apply_payment_update()
```

## Camadas

| Camada | Pasta | Regra |
|---|---|---|
| Páginas | `src/app` | Sem regra de negócio; compõem componentes e chamam serviços |
| Componentes | `src/components` | UI pura; nada de acesso a dados em Client Components |
| Validação | `src/validation`, `src/lib/documents.ts` | Zod; usada no cliente (UX) e no servidor (segurança) |
| Serviços | `src/server/donations`, `src/server/payments` | Regras testáveis, recebem dependências (repositório, provedor) por parâmetro |
| Repositórios | `src/server/**/supabase-repository.ts`, `src/server/repositories` | Único lugar que monta consultas |
| Integrações | `src/server/payments/providers` | Implementações de `PaymentProvider` |
| Configuração | `src/config`, `src/lib/env.ts` | Marca e ambiente; env validado por Zod |
| Banco | `supabase/migrations` | Fonte da verdade de regras críticas |

## Decisões

- **Regras críticas no banco.** Transições de status, segregação de funções, saldo disponível e imutabilidade do livro estão em funções Postgres. Assim nenhum bug ou rota esquecida no Next contorna a regra.
- **Três clientes Supabase.** `getPublicClient` (anônimo, sem cookies, para páginas públicas), `getServerClient` (sessão do usuário, RLS) e `getAdminClient` (service_role, só webhooks/doações/cron).
- **Cache Components (Next 16).** Partes que dependem de dados ficam em `<Suspense>`; o resto é pré-renderizado. Áreas logadas chamam `connection()` para nunca serem geradas no build.
- **Gateway desacoplado.** A aplicação só conhece `PaymentProvider`. Trocar Asaas por Pagar.me = nova classe + registro em `provider-factory.ts`.
- **Webhook não é fonte da verdade.** O evento dispara uma consulta ao gateway; o status consultado é o aplicado.
- **Categorias como dados.** Novas causas (crianças, saúde…) são linhas em `campaign_categories`, já cadastradas como inativas.
- **Marca centralizada.** `src/config/brand.ts` + tokens em `globals.css`.

## Fluxo de doação

1. Formulário gera uma `idempotencyKey` por tentativa.
2. `createDonationAction` → rate limit → `createDonation` (Zod, configurações, campanha publicada).
3. Insere `donations` (status `created`) e chama `provider.createPayment` (CPF vai ao gateway, não ao banco).
4. Insere `payment_transactions` com QR/copia e cola.
5. Gateway envia webhook → verificação → registro idempotente → `getPayment` → `apply_payment_update`.
6. `apply_payment_update` lança doação + taxa no livro (índices únicos impedem duplicidade) e emite recibo.
7. Cron de reconciliação cobre webhooks perdidos.
