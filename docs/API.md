# API

A aplicação usa Server Actions para formulários. As rotas HTTP públicas são:

## `POST /api/webhooks/payments/{provider}`

`provider`: `asaas` | `sandbox`.

| Resposta | Quando |
|---|---|
| 200 `{outcome: "processed"}` | Evento aplicado |
| 200 `{outcome: "duplicate"}` | Evento já processado (idempotência) |
| 200 `ignored_*` | Evento sem pagamento ou de pagamento desconhecido |
| 200 `failed` | Divergência de valor/referência ou status que o banco não aceita, ex.: contestação ganha (aparece em `/admin/financeiro`, sem reenvio) |
| 400 | Payload inválido |
| 401 | Token/assinatura inválidos (nada é registrado) |
| 404 | Provedor desconhecido |
| 413 | Payload > 256 KB |
| 500 | Falha temporária (o gateway reenvia) |
| 503 | Provedor não configurado |

Autenticação: Asaas → header `asaas-access-token`; sandbox → `x-sandbox-signature` (HMAC-SHA256 do corpo).

## `GET /api/cron/reconcile-payments`

Header `Authorization: Bearer $CRON_SECRET`. Consulta no gateway até 150 transações abertas (30 dias) e 100 já pagas (120 dias), em lotes de 5 e por até 40 s, e aplica o status real. Retorna `{checked, applied, failed, remaining}`.

## `POST /api/sandbox/simulate`

Somente com `PAYMENT_PROVIDER=sandbox` e fora de produção. Header `x-sandbox-key: $SANDBOX_WEBHOOK_SECRET`.

```json
{ "externalId": "sbx_...", "status": "paid" | "failed" | "refunded" | "partially_refunded" | "charged_back" | "cancelled", "refundedTotalCents": 1000 }
```

## `GET /comprovantes/despesa/{id}`

Redireciona para URL assinada (60 s) do comprovante, apenas se a despesa estiver aprovada, marcada como pública e a campanha for pública.

## `GET /auth/callback?code=...&next=/...`

Retorno dos e-mails do Supabase Auth (confirmação e redefinição de senha). `next` aceita apenas caminhos internos.

## RPC do banco (via supabase-js)

Ver tabela de funções em [BANCO-DE-DADOS.md](BANCO-DE-DADOS.md).
