# Financeiro, livro e conciliação

## Livro financeiro (`financial_ledger`)

Cada movimentação é um lançamento. **Sinal**: positivo entra na campanha, negativo sai.

| Tipo | Sinal | Gerado por | Vínculo obrigatório |
|---|---|---|---|
| donation | + | `apply_payment_update` (paid) | donation_id (único) |
| gateway_fee | − | `apply_payment_update` (paid) | payment_transaction_id (único) |
| refund | − | `apply_payment_update` (estorno confirmado) | refund_id (único) |
| chargeback | − | `apply_payment_update` | donation_id (único) |
| expense | − | `review_expense` (aprovada) | expense_id (único) |
| payout | − | `mark_payout_paid` | payout_id (único) |
| adjustment | ± | `create_ledger_adjustment` | justificativa + responsável |
| reversal | −original | `reverse_ledger_entry` | reverses_entry_id (único) |

**Imutabilidade:** confirmados não mudam; `DELETE` e `TRUNCATE` bloqueados por trigger. Correção = reversão (espelho exato) ou ajuste documentado.

## Saldos

- **Arrecadado líquido** = doações + estornos + chargebacks.
- **Saldo contábil da campanha** = soma de todos os lançamentos confirmados.
- **Disponível para repasse** = saldo contábil − repasses solicitados/aprovados ainda não pagos.
- **Saldo bancário** é da conta institucional, inclui valores ainda não liquidados pelo gateway e não é calculado pelo sistema. **Não confundir.**

Aprovações de despesa e repasse travam a linha da campanha (`FOR UPDATE`) para evitar aprovações concorrentes acima do saldo.

## Conciliação

A view `reconciliation_issues` aponta:

- `paid_without_ledger`: pago no gateway sem lançamento;
- `fee_mismatch`: taxa da transação ≠ taxa lançada;
- `refund_mismatch`: estornado no gateway ≠ estornos lançados;
- `stale_pending`: cobrança pendente há mais de 2 dias.

Rotina sugerida (mensal, financeiro):

1. Exportar o extrato do gateway e o extrato bancário.
2. Conferir o painel `/admin/financeiro`: zero divergências.
3. Somar taxas do mês no livro × relatório do gateway.
4. Conferir saques do gateway para a conta institucional × extrato bancário.
5. Registrar em `bank_statement_entries` (importação OFX/CSV: melhoria futura).

## Repasses

Hoje o sistema **não transfere dinheiro**. O fluxo é: beneficiário solicita → financeiro (outra pessoa) aprova → transferência feita fora, pela conta institucional → financeiro registra referência e comprovante → lançamento `payout`.
