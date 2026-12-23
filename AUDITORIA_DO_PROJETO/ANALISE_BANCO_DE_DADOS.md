# Análise do banco de dados

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

Examinado: as 9 migrations, 32 tabelas, políticas, permissões, triggers e funções, executadas num Postgres 16 local.

**Limite:** o DoeAqui ainda não tem banco em produção. Por isso não existem registros órfãos, dados inconsistentes ou consultas lentas *reais* para examinar. A conta Supabase conectada contém outro projeto (PataViva), que não faz parte desta auditoria.

## O que está correto (preservado)

- RLS ativo em todas as tabelas; visitante executa só 3 funções, todas de leitura pública.
- Livro financeiro imutável, com índices que impedem lançamento duplicado.
- Dinheiro em centavos inteiros; datas em UTC.
- Travas de linha contra aprovações simultâneas.
- A migration 0010 foi aplicada sobre um banco já populado: contagens e somas idênticas antes e depois.

## Problemas (12)

### BD-01 · Repasse era aprovado mesmo com a chave PIX trocada depois do pedido

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215000005_expenses_payouts_transparency.sql:311` |
| **Descrição** | `review_payout` não conferia se o cadastro continuava aprovado. |
| **Causa** | A regra existia só no pedido (`request_payout`), não na aprovação. |
| **Consequência** | Quem invadisse a conta de um beneficiário depois do pedido de repasse trocava o PIX e recebia o dinheiro. |
| **Como reproduzir** | Pedir repasse, trocar o PIX e aprovar como financeiro: era aceito. |
| **Solução** | `review_payout` exige cadastro aprovado (migration 0010). A tela mostra o destino atual e o alerta “Não transfira”. |
| **Evidência** | Teste automatizado + navegador |

### BD-02 · Campanha de beneficiário suspenso continuava recebendo doações

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215000004_payments_and_ledger.sql:341-361` |
| **Descrição** | A entrada de doação conferia o status da campanha, mas não o do responsável. |
| **Causa** | Suspender o cadastro não afeta as campanhas já publicadas. |
| **Consequência** | Dinheiro entrando para alguém sob investigação, numa página sem o nome do responsável (o RLS o esconde). |
| **Como reproduzir** | Suspender a organização e doar: era aceito, e a página exibia “Doar agora”. |
| **Solução** | Banco, serviço e telas exigem verificação válida. Pagamento já iniciado continua sendo confirmado. |
| **Evidência** | Teste automatizado + navegador |

### BD-03 · Repasse aprovado e não transferido travava o saldo para sempre

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215000001_foundation.sql:55` |
| **Descrição** | Os status `failed` e `cancelled` existiam, mas nenhuma função chegava neles. |
| **Causa** | Fluxo incompleto. |
| **Consequência** | Banco recusa a transferência e o valor fica reservado sem saída: nem novo repasse, nem despesa. |
| **Como reproduzir** | Aprovar repasse do saldo total e tentar outro pedido. |
| **Solução** | Função `cancel_payout` (financeiro + MFA + motivo + auditoria) e botão na tela. |
| **Evidência** | Teste automatizado + navegador |

### BD-04 · Repasse e despesa paga com o repasse descontam o saldo duas vezes

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ❓ Decisão sua |
| **Arquivo e linha** | `supabase/migrations/20261215000005_expenses_payouts_transparency.sql:154 e 362` |
| **Descrição** | `payout` e `expense` são ambos lançados como saída. |
| **Causa** | Falta definir se a despesa comprova o repasse ou é um pagamento separado. |
| **Consequência** | A prestação de contas pública mostra saldo menor que o real. Se tudo for repassado, nenhuma nota pode ser aprovada. |
| **Como reproduzir** | Saldo de R$ 1.000; repasse de R$ 1.000; nota de R$ 100: recusada por saldo. |
| **Solução** | Definir com o contador. Sugestão: vincular a despesa ao repasse e, nesse caso, só comprovar, sem novo débito. |
| **Evidência** | Leitura do código (já constava da auditoria anterior) |

### BD-05 · Cadastro aprovado podia trocar o nome público sem nova análise

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215000002_organizations.sql:397` |
| **Descrição** | A política de edição liberava `public_name` em qualquer status, exceto suspenso. |
| **Causa** | Só os dados bancários tinham essa proteção (migration 0009). |
| **Consequência** | Alguém aprovado como “Maria” passava a se chamar “Hospital X”, mantendo o selo de verificado. |
| **Como reproduzir** | Atualizar `public_name` de um cadastro aprovado. |
| **Solução** | Volta para análise, registra nome antigo e novo, e fica travado durante a análise. Descrição e cidade seguem livres. |
| **Evidência** | Teste automatizado |

### BD-06 · Despesa aceitava comprovante de outra campanha

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215000005_expenses_payouts_transparency.sql:63-89` |
| **Descrição** | `receipt_path` era texto livre; a rota pública assina esse caminho com a chave do servidor. |
| **Causa** | Falta de validação do vínculo. |
| **Consequência** | Expor um comprovante privado de terceiros. Exige conhecer o caminho e passar pela aprovação do financeiro. |
| **Como reproduzir** | Inserir despesa com `receipt_path` de outra campanha pela API. |
| **Solução** | Trigger obriga o arquivo a estar na pasta da própria campanha. O financeiro agora vê quando o comprovante será público. |
| **Evidência** | Teste automatizado |

### BD-07 · Mudança de configuração não ficava na auditoria

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215000007_grants_and_seed.sql:64` |
| **Descrição** | Admin altera limites e formas de doação sem registro. |
| **Causa** | Tabela criada sem trigger de auditoria. |
| **Consequência** | Impossível saber quem liberou, por exemplo, doação sem cadastro. |
| **Como reproduzir** | Alterar `donations.guest_enabled` e consultar `audit_logs`. |
| **Solução** | Trigger registra quem mudou e qual chave. |
| **Evidência** | Teste automatizado |

### BD-08 · Não é possível eliminar a conta de um beneficiário (LGPD)

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000001_foundation.sql:209 e 232` |
| **Descrição** | A auditoria é imutável, mas a exclusão do usuário precisa anular `actor_user_id`. `organizations.created_by` também impede. |
| **Causa** | Imutabilidade e chaves estrangeiras em conflito. |
| **Consequência** | Pedido legal de eliminação falha com erro. Para doador a exclusão funciona, mas nome e e-mail permanecem nas doações. |
| **Como reproduzir** | `delete from auth.users` de um beneficiário: “Registros de audit_logs são imutáveis”. |
| **Solução** | Criar função de anonimização (não exclusão), com prazos de retenção definidos pelo jurídico (J9). |
| **Evidência** | Reproduzido no banco local |

### BD-09 · Contestação ganha não devolve o valor ao livro

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000004_payments_and_ledger.sql:386` |
| **Descrição** | `charged_back` é estado final. |
| **Causa** | Decisão de projeto documentada em `GATEWAY.md`. |
| **Consequência** | O dinheiro volta ao gateway, mas o saldo continua menor. |
| **Como reproduzir** | Aplicar `paid` depois de `charged_back`: `transition_not_allowed`. |
| **Solução** | Hoje: aparece em “Avisos do gateway não aplicados” e pede ajuste manual. Depois: transição própria com lançamento de reversão. |
| **Evidência** | Reproduzido no banco local |

### BD-10 · Verificação vence em 1 ano, mas nada aplica o vencimento

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000002_organizations.sql:278` |
| **Descrição** | `verification_expires_at` é gravado e nunca lido. |
| **Causa** | Rotina não implementada. |
| **Consequência** | Selo “verificado” permanece indefinidamente, ao contrário do que o site promete. |
| **Como reproduzir** | — |
| **Solução** | Rotina diária que passa para `expired`, com aviso prévio. Atenção: com a 0010, isso também pausa doações. |
| **Evidência** | Leitura do código |

### BD-11 · Chaves estrangeiras sem índice

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 3 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `supabase/migrations/20261215* (32 chaves; 8 índices criados)` |
| **Descrição** | Consultas por organização, transação e usuário varreriam a tabela. |
| **Causa** | Índices não criados junto com as chaves. |
| **Consequência** | Lentidão conforme o volume crescer. |
| **Como reproduzir** | — |
| **Solução** | 8 índices nas que são usadas em consultas ou políticas. As outras 24 são de autoria e não justificam custo de escrita. |
| **Evidência** | Consulta ao catálogo do Postgres |

### BD-12 · Data da despesa vai para o livro à meia-noite UTC

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000005_expenses_payouts_transparency.sql:161` |
| **Descrição** | `expense_date::timestamptz` equivale a 21h do dia anterior em São Paulo. |
| **Causa** | Conversão sem fuso. |
| **Consequência** | Relatório mensal por `occurred_at` pode cair no mês errado. Hoje a tela usa a data correta. |
| **Como reproduzir** | — |
| **Solução** | Converter com `at time zone 'America/Sao_Paulo'` quando houver relatório por período. |
| **Evidência** | Leitura do código |
