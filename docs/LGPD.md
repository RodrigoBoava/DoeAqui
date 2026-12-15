# LGPD: privacidade desde a concepção

## Inventário (resumo do registro de operações)

| Dado | Titular | Finalidade | Base legal (a validar) | Onde | Acesso |
|---|---|---|---|---|---|
| Nome, e-mail | Doador | Processar doação, recibo | Execução de contrato / obrigação legal | donations | doador, financeiro |
| CPF/CNPJ | Doador | Exigência do gateway | Execução de contrato | **não armazenado** (só no gateway) | — |
| CNPJ, CPF, endereço, banco | Beneficiário | Verificação, repasses | Execução de contrato / legítimo interesse | organization_private_details | gestores, analistas, financeiro |
| Documentos | Beneficiário | Verificação | Execução de contrato | bucket privado | membros, analistas |
| Consentimentos | Usuário | Prova de aceite | Obrigação legal | consents | titular, admin |
| IP | Todos | Segurança (rate limit) | Legítimo interesse | hash em memória, não persistido | — |

## Minimização
- CPF do doador não é salvo.
- Lista pública de doadores: anônimo por padrão.
- Payloads de webhook gravados sem dados pessoais.
- Logs sem dados pessoais.

## Retenção (proposta para validação jurídica)
| Dado | Prazo sugerido |
|---|---|
| Registros financeiros e doações | 5 anos após o exercício (legislação contábil/fiscal) |
| Documentos de beneficiários reprovados | 1 ano após a decisão |
| Documentos de beneficiários ativos | enquanto ativo + 5 anos |
| Denúncias | 5 anos |
| Logs de auditoria | 5 anos |
| Eventos de webhook | 1 ano |

## Direitos do titular
Canal: `/privacidade/solicitacao` → tabela `privacy_requests` → tratado pelo admin. Prazo de resposta a definir pelo DPO.

## Incidentes
1. Conter (revogar chaves, suspender acessos).
2. Avaliar dados e titulares afetados.
3. Comunicar ANPD e titulares quando houver risco relevante, no prazo regulamentar.
4. Registrar o incidente e as medidas tomadas.
