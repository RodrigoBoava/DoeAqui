# Análise de APIs e integrações

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

| Endpoint | Proteção | Resultado |
|---|---|---|
| `/api/webhooks/payments/[provider]` | token ou assinatura | recusa sem credencial (testado) |
| `/api/cron/reconcile-payments` | `CRON_SECRET` | 401 sem segredo (testado no site publicado) |
| `/api/sandbox/simulate` | chave + bloqueio em produção | correto |
| `/comprovantes/despesa/[id]` | só despesa pública aprovada | correto; ver BD-06 |
| `/auth/callback` | só caminhos internos | correto |

Também: BE-03 e BE-04 (webhook e estorno), em `ANALISE_BACKEND.md`.

## O que está correto (preservado)

- Tempo limite de 15 s nas chamadas ao gateway.
- Webhook repetido não duplica lançamento.

## Problemas (3)

### API-01 · Conciliação consultava até 250 pagamentos em série

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/api/cron/reconcile-payments/route.ts:49` |
| **Descrição** | Até 15 s por consulta, uma de cada vez. |
| **Causa** | Sem paralelismo nem limite de tempo. |
| **Consequência** | Com o gateway lento, a função é encerrada no meio. |
| **Como reproduzir** | — |
| **Solução** | Lotes de 5, parada em 40 s e campo `remaining`. |
| **Evidência** | Execução local |

### API-02 · PIX não pago vira “divergência” permanente

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000005_expenses_payouts_transparency.sql:475-478` |
| **Descrição** | Todo PIX abandonado há mais de 2 dias entra na lista e nunca sai. |
| **Causa** | O status de expiração não é aplicado para o Asaas. |
| **Consequência** | A lista enche e esconde problemas reais. |
| **Como reproduzir** | — |
| **Solução** | Parcial: divergências reais agora vêm primeiro. Falta encerrar cobranças antigas; definir na homologação. |
| **Evidência** | Leitura do código |

### API-03 · Asaas nunca foi testado de verdade

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/server/payments/providers/asaas.ts` |
| **Descrição** | Só há testes com respostas simuladas. |
| **Causa** | Conta ainda não aberta (F1, F2). |
| **Consequência** | Comportamento real desconhecido em estorno, contestação e taxas. |
| **Como reproduzir** | — |
| **Solução** | Homologar no sandbox com a lista de `docs/GATEWAY.md`. |
| **Evidência** | Leitura do código |
