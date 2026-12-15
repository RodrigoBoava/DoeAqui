# Gateway de pagamento

## Interface

`src/server/payments/types.ts` → `PaymentProvider`:

`createPayment`, `getPayment`, `refundPayment`, `createRecurringPayment`, `cancelRecurringPayment`, `validateWebhook`, `normalizeWebhookEvent`.

Implementações: `SandboxProvider` (desenvolvimento) e `AsaasProvider`. A escolha é feita por `PAYMENT_PROVIDER` em `provider-factory.ts`.

## Modelo financeiro pretendido

Doador → gateway → **conta da associação** → destinação documentada ao beneficiário.

O gateway precisa **aprovar expressamente** esse modelo (a associação recebe e repassa a terceiros, inclusive pessoas físicas). Até lá: `PAYMENTS_PRODUCTION_APPROVED=false` e repasses só por registro manual.

## Asaas: configuração

1. Crie a conta **em nome da associação** e, primeiro, use o sandbox (`api-sandbox.asaas.com`).
2. Gere a chave de API → `ASAAS_API_KEY`.
3. Crie o webhook de cobranças apontando para `https://SEU-DOMINIO/api/webhooks/payments/asaas` com um `authToken` de 32–255 caracteres → `ASAAS_WEBHOOK_TOKEN`. Eventos: `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE`, `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`, `PAYMENT_REPROVED_BY_RISK_ANALYSIS`.
4. `PAYMENT_PROVIDER=asaas`, `PAYMENT_ENVIRONMENT=sandbox`.

Fatos confirmados na documentação oficial do Asaas: o webhook **não é assinado** (só o token no header), a entrega é "at least once" e um PIX vencido (`OVERDUE`) ainda pode ser pago. Por isso: reconsulta obrigatória ao gateway, idempotência, e `OVERDUE` mapeado para `pending` (não terminal).

### Mapeamento de status

| Asaas | Interno |
|---|---|
| PENDING, OVERDUE, AWAITING_RISK_ANALYSIS, DUNNING_* | pending |
| CONFIRMED, RECEIVED, RECEIVED_IN_CASH, REFUND_REQUESTED, REFUND_IN_PROGRESS | paid |
| REFUNDED | refunded |
| (paid com `refunds[]` concluídos) | partially_refunded |
| CHARGEBACK_REQUESTED, CHARGEBACK_DISPUTE, AWAITING_CHARGEBACK_REVERSAL | charged_back |
| desconhecido | pending (sem efeito financeiro) |

### Validar na homologação (checklist)

- [ ] Formato do campo `refunds` em `GET /payments/{id}` para estorno parcial.
- [ ] `netValue` presente para PIX e cartão (cálculo da taxa).
- [ ] Exigência de `cpfCnpj` na criação do cliente.
- [ ] Chargeback revertido (disputa ganha): hoje exige ajuste manual do financeiro.
- [ ] Cartão via `invoiceUrl` (página hospedada) e retorno ao site.
- [ ] Assinaturas (`/subscriptions`) para recorrência.
- [ ] Limites e IPs oficiais de webhook.

## Adicionar Pagar.me

1. `src/server/payments/providers/pagarme.ts` implementando `PaymentProvider`.
2. Adicionar `"pagarme"` em `ProviderId`, no enum de `env.ts` e no `CHECK` de `provider` das tabelas (nova migration).
3. Registrar em `provider-factory.ts` e criar testes como `tests/unit/asaas-provider.test.ts`.

## Garantias (testadas)

- Webhook com token inválido: 401, nada registrado.
- Mesmo evento N vezes: um lançamento só.
- Webhook dizendo "pago" com gateway ainda "pendente": aplica "pendente".
- Valor divergente: não aplica; vai para conciliação.
- Webhook e reconciliação simultâneos: índices únicos impedem duplicidade.
- Pagamento só é confirmado pelo servidor; redirecionamento do navegador não confirma nada.
