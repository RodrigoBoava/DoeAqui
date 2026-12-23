# Deploy na Vercel

> Não faça deploy de produção sem autorização formal. Use um ambiente de **Preview** com Supabase e gateway em sandbox.

1. Importe o repositório na Vercel (framework: Next.js; Node 22).
2. **Environment Variables** (Preview e Production separados), conforme `.env.example`. O site abre sem nenhuma (modo não configurado):
   - `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (sensível)
   - `PAYMENT_PROVIDER`, `PAYMENT_ENVIRONMENT`, `PAYMENTS_PRODUCTION_APPROVED=false`
   - `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` (sensíveis) ou `SANDBOX_WEBHOOK_SECRET`
   - `CRON_SECRET` (sensível; a Vercel envia como `Authorization: Bearer`)
3. Região das funções: **gru1 (São Paulo)**, perto do Supabase.
4. `vercel.json` agenda `/api/cron/reconcile-payments` **uma vez por dia** (limite do plano Hobby; um agendamento mais frequente faz o deploy falhar). No plano Pro, volte para `*/15 * * * *`.
5. Domínio próprio + HTTPS. Atualize Site URL/Redirect URLs no Supabase e a URL do webhook no Asaas.
6. Após o deploy de Preview:
   - `npm run test:e2e` apontando `E2E_PORT`/baseURL para o Preview;
   - doação de teste no sandbox ponta a ponta;
   - webhook de teste enviado pelo painel do Asaas.
7. Produção: somente após checklist de `SECURITY.md` e `PENDENCIAS.md` (F1, J1–J4).

Limite de corpo de requisição na Vercel: 4,5 MB (uploads limitados a 4 MB).
