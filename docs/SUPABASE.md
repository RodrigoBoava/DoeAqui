# Configuração do Supabase

## Projeto
1. Crie o projeto na região **South America (São Paulo)**, organização da associação (não pessoal).
2. Plano Pro em produção (backups diários + Point-in-Time Recovery).

## Migrations
```bash
supabase link --project-ref <ref>
supabase db push            # aplica supabase/migrations
```
Ou cole os arquivos 0001 → 0007 no SQL Editor, em ordem. **Não** aplique `supabase/tests/*` em produção.

## Auth
- **URL Configuration:** Site URL = domínio de produção; Redirect URLs = `https://SEU-DOMINIO/auth/callback`.
- **Providers › Email:** confirmação de e-mail ativa; senha mínima 10.
- **MFA:** habilitar TOTP.
- **SMTP próprio** (Settings › Auth) para e-mails de confirmação e senha com o domínio institucional.
- **Rate limits** de Auth: manter os padrões ou mais restritos.

## Chaves
- Publicável (`sb_publishable_...`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Secreta (`sb_secret_...`) → `SUPABASE_SECRET_KEY` (somente Vercel, nunca no navegador).

## Storage
A migration 0006 cria os buckets. Confira em Storage que apenas `campaign-media` é público.

## Data API
Exponha apenas o schema `public`. O schema `private` **não** deve ser exposto.

## Primeiro administrador
```sql
insert into public.user_roles (user_id, role_id)
select '<USER_ID>', id from public.roles where code in ('admin', 'reviewer');
-- financeiro: conceda 'finance' a pessoas DIFERENTES (segregação).
```

## Identidade institucional no recibo
```sql
update public.platform_settings
set value = '{"legal_name": "<RAZÃO SOCIAL REAL>", "cnpj": "<CNPJ REAL>"}'
where key = 'institution.receipt_identity';
```
Somente com dados reais, após a constituição da associação.

## Tipos TypeScript
```bash
supabase gen types typescript --linked > src/types/database.ts
```

## Desenvolvimento local
```bash
supabase start
supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/e2e-seed.sql   # só para E2E
```
