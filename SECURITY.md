# Segurança

## Reportar vulnerabilidades

Envie para o e-mail de segurança da equipe (a definir em `src/config/brand.ts` → `contact`). Não abra issue pública. Resposta inicial em até 72 horas.

## Princípios

1. **O banco é a última linha de defesa.** Toda regra crítica está no Postgres (RLS, GRANTs por coluna, triggers e funções `SECURITY DEFINER` com `search_path` vazio). O frontend e as Server Actions só validam formato.
2. **Menor privilégio.** A migration `0007` revoga tudo de `anon`/`authenticated` e concede apenas o necessário, inclusive por coluna. Visitantes não leem `created_by`, `receipt_path` etc.
3. **Segregação de funções.** Papéis `reviewer` (análise) e `finance` (dinheiro) são separados; `admin` **não** herda aprovação financeira. Quem registra despesa ou pede repasse não pode aprová-lo.
4. **MFA obrigatório para equipe, no banco.** `private.has_role()` só reconhece `admin`/`reviewer`/`finance` quando o JWT tem `aal = aal2`. Mesmo um token roubado sem MFA não aprova nada.
5. **Dinheiro imutável.** Lançamentos confirmados não podem ser alterados nem apagados (nem por superusuário: triggers bloqueiam `UPDATE`, `DELETE` e `TRUNCATE`).

## Controles implementados

| Controle | Onde |
|---|---|
| Validação server-side | Zod em `src/validation`, Server Actions, constraints `CHECK` no banco |
| SQL injection | Somente consultas parametrizadas (supabase-js/PostgREST); funções com `search_path = ''` |
| XSS | React escapa por padrão; nenhum `dangerouslySetInnerHTML`; textos longos renderizados como texto |
| CSRF | Server Actions do Next verificam `Origin`; cookies de sessão `SameSite=Lax` (Supabase SSR) |
| Rate limiting | `src/server/security/rate-limit.ts` (login, cadastro, doação, denúncia, MFA): memória + banco, compartilhado entre servidores |
| Avisos pela URL | `?ok=`/`?erro=` só aparecem se assinados pelo servidor (`src/server/flash.ts`) |
| Sessão | `proxy.ts` renova a sessão; `getUser()` valida o token no servidor do Supabase |
| Webhooks | Token/assinatura verificados em tempo constante; reconsulta ao gateway; idempotência por `(provider, event_id)` |
| Confirmação de pagamento | Somente `service_role` executa `apply_payment_update`; status não muda por `UPDATE` direto nem pelo próprio service_role |
| Storage | Buckets privados para documentos, comprovantes e relatórios; URLs assinadas de 1 a 5 minutos |
| Upload | Tipo declarado **e** assinatura binária (magic bytes), limite de 4 MB, caminho gerado no servidor (UUID) |
| Logs | JSON estruturado sem dados pessoais; payloads de webhook passam por `redactPersonalData` |
| Auditoria | `audit_logs` append-only (papéis, decisões, pagamentos, despesas, repasses, reversões) |
| Cabeçalhos | CSP básica (`base-uri`, `object-src`, `frame-ancestors`, `form-action`), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS; `noindex` em áreas privadas |
| Segredos | Só em variáveis de ambiente; `server-only` impede import no navegador; `.env*` no `.gitignore` |
| Produção de pagamentos | Bloqueada sem `PAYMENTS_PRODUCTION_APPROVED=true`; sandbox proibido em produção |
| Ações financeiras críticas | Exigem digitar `CONFIRMO` (aprovar repasse, registrar pagamento, estornar) |

## Antes de ir para produção

- [ ] Ativar backups diários + PITR no Supabase (plano Pro).
- [ ] Conectar monitoramento de erros (Sentry ou similar) ao `logger`.
- [ ] Criptografar `organization_private_details.bank_account` com Supabase Vault.
- [ ] Restringir scripts na CSP com nonce no `proxy.ts`.
- [ ] Restringir o webhook do Asaas aos IPs oficiais (firewall da Vercel).
- [ ] Alertas para eventos financeiros suspeitos (chargeback, divergência de conciliação, muitas doações do mesmo IP).
- [ ] Revisar a lista de membros com papéis de equipe trimestralmente.
- [ ] Teste de invasão independente.
