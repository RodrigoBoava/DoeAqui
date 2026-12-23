# DoeAqui — Solidariedade que transforma

*Sua ajuda pode mudar uma história.*

Plataforma em que **qualquer pessoa com CPF**, além de ONGs, canis e protetores, cria uma arrecadação (animais, saúde e doenças, crianças, emergências e outras causas). Tudo passa por **revisão antes de publicar**, a doação é simples (PIX) e a **prestação de contas é pública**, baseada em um livro financeiro imutável.

> Marca oficial: **DoeAqui** (antes "Elo Solidário"). Nome, assinatura, slogan, cores e chamadas ficam em `src/config/brand.ts`; o guia visual está em [docs/IDENTIDADE-VISUAL.md](docs/IDENTIDADE-VISUAL.md). Antes do lançamento comercial: verificar domínio e registro no INPI.

## Estado atual (dezembro de 2026)

| Área | Situação |
|---|---|
| Banco de dados (28+ tabelas, RLS, livro financeiro, fluxos) | ✅ Pronto e testado (64 testes contra Postgres real) |
| Pagamentos (interface, Asaas, sandbox, webhooks, reconciliação) | ✅ Pronto em sandbox · Asaas aguardando homologação |
| Site público (início, campanhas, campanha, institucionais) | ✅ Pronto |
| Doação PIX (formulário, idempotência, confirmação pelo servidor) | ✅ Pronto (sandbox) |
| Autenticação (login, cadastro, recuperação, MFA para equipe) | ✅ Pronto |
| Painel do beneficiário | ✅ Pronto (cadastro, documentos, campanhas, despesas, repasses, atualizações) |
| Arrecadações de pessoa física (CPF) e filtro por causa | ✅ Pronto (migration `0008`, página `/criar-arrecadacao`) · repasses a pessoa física dependem de J3/J12 |
| Painel administrativo | ✅ Pronto (dashboard, verificação, campanhas, financeiro, denúncias, auditoria) |
| Doação por cartão e recorrente | ⏸️ Estrutura pronta, **desabilitada** até aprovação do gateway |
| Repasse automático | ⏸️ **Desabilitado**: apenas registro de transferência manual |
| Itens jurídicos/financeiros | ⏳ Ver [PENDENCIAS.md](PENDENCIAS.md) |

## Stack

Next.js 16 (App Router, Cache Components) · Node.js 22.12+ · React 19 · TypeScript strict · Tailwind CSS 4 · componentes no padrão shadcn/ui · Supabase (Postgres, Auth, Storage) · Zod · React Hook Form · Vitest · Playwright · Vercel.

## Começando

```bash
npm install
cp .env.example .env.local      # preencha as variáveis
npm run dev                     # http://localhost:3000
```

Sem Supabase configurado, o site abre em **modo não configurado**: páginas públicas funcionam com estados vazios honestos (nunca dados fictícios).

### Banco de dados

```bash
# Com a CLI do Supabase (requer Docker):
supabase start
supabase db reset          # aplica supabase/migrations/*
```

Ou aplique os arquivos de `supabase/migrations/` em ordem no SQL Editor do projeto. Detalhes: [docs/SUPABASE.md](docs/SUPABASE.md).

### Primeiro administrador

Depois de criar sua conta pelo site, no SQL Editor:

```sql
insert into public.user_roles (user_id, role_id)
select '<SEU_USER_ID>', id from public.roles where code in ('admin', 'reviewer');
```

Ao entrar em `/admin`, você será levado a configurar o MFA (obrigatório para a equipe).

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run typecheck` | Gera tipos de rotas e roda `tsc` |
| `npm run lint` | ESLint |
| `npm run test:unit` | Testes unitários (pagamentos, webhooks, dinheiro, validações) |
| `npm run test:db` | Testes de banco: RLS, isolamento, integridade financeira (requer Postgres) |
| `npm run test:e2e` | Playwright: site público, acessibilidade, responsividade |
| `npm run test:e2e:full` | Fluxo completo de doação (requer Supabase local) |
| `npm run check` | Tipos, lint, testes unitários e de banco, build (não inclui o E2E) |

## Estrutura

```
src/
  app/                 rotas (site público, auth, painel, admin, API)
  components/          UI (ui/, layout/, campaigns/)
  config/brand.ts      identidade da marca (único lugar)
  lib/                 utilitários: dinheiro, documentos, env, clientes Supabase
  server/              regras de negócio e integrações (somente servidor)
    payments/          interface PaymentProvider, Asaas, sandbox, webhooks
    donations/         serviço de doação
    repositories/      leituras públicas
    security/          rate limit
  validation/          schemas Zod
supabase/
  migrations/          esquema versionado (fonte da verdade)
  tests/               testes de banco + réplica mínima do Supabase
tests/
  unit/  e2e/
docs/                  arquitetura, banco, API, gateway, manuais, deploy
```

## Documentação

- [Identidade visual DoeAqui](docs/IDENTIDADE-VISUAL.md)
- [Arquitetura](docs/ARQUITETURA.md)
- [Banco de dados](docs/BANCO-DE-DADOS.md) · [Financeiro e livro](docs/FINANCEIRO.md)
- [API e webhooks](docs/API.md) · [Gateway de pagamento](docs/GATEWAY.md)
- [Manual administrativo](docs/MANUAL-ADMIN.md) · [Manual do beneficiário](docs/MANUAL-BENEFICIARIO.md)
- [Configuração do Supabase](docs/SUPABASE.md) · [Deploy na Vercel](docs/DEPLOY-VERCEL.md)
- [LGPD](docs/LGPD.md) · [Segurança](SECURITY.md)
- [Relatório de testes](docs/RELATORIO-TESTES.md)
- [Pendências jurídicas e financeiras](PENDENCIAS.md) · [Melhorias futuras](docs/MELHORIAS-FUTURAS.md)
