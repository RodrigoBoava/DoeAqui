# Banco de dados

Migrations em `supabase/migrations` (aplicar em ordem). Todas as tabelas usam PK UUID, `timestamptz` em UTC e valores monetários em `bigint` (centavos).

## Migrations

| Arquivo | Conteúdo |
|---|---|
| `0001_foundation` | Enums, `profiles`, `roles`, `user_roles`, helpers de papel/MFA, `audit_logs`, `platform_settings`, `consents`, `privacy_requests`, `notifications` |
| `0002_organizations` | `organizations`, `organization_private_details`, `organization_members`, `organization_documents`, `organization_verifications`, fluxo de verificação |
| `0003_campaigns` | `campaign_categories`, `campaigns`, `campaign_status_history`, `campaign_media`, `campaign_updates`, `campaign_expense_budgets`, fluxo de campanha |
| `0004_payments_and_ledger` | `recurring_donations`, `donations`, `payment_transactions`, `payment_webhook_events`, `refunds`, `financial_ledger`, `receipts`, máquina de estados de pagamento |
| `0005_expenses_payouts_transparency` | `expenses`, `expense_approvals`, `beneficiary_payouts`, `reports`, `complaints`, `bank_statement_entries`, view `reconciliation_issues`, funções públicas de transparência |
| `0006_storage` | Buckets e políticas de Storage |
| `0007_grants_and_seed` | Privilégios mínimos (por coluna), papéis, categorias, configurações |
| `0008_pessoa_fisica_e_causas` | Tipo de beneficiário `pessoa_fisica` (CPF + declaração + documentos) e causas ativas: Animais (Cachorros, Gatos…), Saúde e doenças, Crianças, Emergências, Famílias, Educação, Idosos, Situação de rua, Meio ambiente, Sonhos e projetos, Outras |
| `0009_correcoes_auditoria` | Busca com índice, troca de dados bancários exige nova análise, estorno recusado |
| `0010_auditoria_repasses_e_verificacao` | Doação e aprovação de repasse exigem verificação válida, `cancel_payout`, troca de nome público exige nova análise, comprovante preso à campanha, auditoria de configurações, limite de tentativas compartilhado, índices |
| `0011_criacao_simplificada` | Rascunho de campanha antes da aprovação do cadastro, envio conjunto (`submit_fundraiser`), necessidade opcional |

## Tabelas

| Tabela | Propósito | Quem lê | Quem escreve |
|---|---|---|---|
| profiles | Perfil 1:1 com auth.users | dono, equipe | dono (colunas limitadas) |
| roles / user_roles | Papéis (admin, reviewer, finance, beneficiary) | autenticados / dono, admin | admin com MFA |
| organizations | Dados públicos do beneficiário | público se aprovada; membros; equipe | criador; gestores (colunas limitadas) |
| organization_private_details | CNPJ, CPF, endereço, banco | gestores, analistas, financeiro | gestores |
| organization_members | Vínculo usuário–organização | membros, equipe | owner/manager |
| organization_documents | Metadados dos documentos | membros, analistas | membros (inserir), analistas (revisão) |
| organization_verifications | Histórico de decisões (append-only) | equipe; beneficiário via função sem nota interna | funções de fluxo |
| campaign_categories | Causas e subcategorias | todos (ativas) | admin |
| campaigns | Campanhas | público se publicada/pausada/concluída | membros (rascunho); status só por função |
| campaign_status_history | Histórico (append-only) | membros, equipe | funções de fluxo |
| campaign_media / updates / expense_budgets | Fotos, atualizações, orçamento | público com a campanha | membros conforme status |
| donations | Doações | doador (próprias), financeiro | service_role |
| payment_transactions | Cobranças no gateway | doador (próprias), financeiro | service_role; status só por função |
| payment_webhook_events | Eventos recebidos (sem dados pessoais) | financeiro | service_role |
| financial_ledger | Livro financeiro imutável | financeiro, membros da organização; público via agregados | somente funções |
| expenses / expense_approvals | Despesas e decisões | público se aprovada; membros; financeiro | membros/financeiro; aprovação por função |
| beneficiary_payouts | Repasses | membros, financeiro | somente funções |
| receipts | Recibos (imutáveis) | doador | função de pagamento |
| refunds | Estornos | doador, financeiro | funções |
| recurring_donations | Recorrências | doador, financeiro | service_role; cancelamento por função |
| reports | Prestação de contas | público quando publicado | membros (privado), analistas (publicar) |
| complaints | Denúncias | denunciante, equipe | qualquer pessoa (inserir), equipe (tratar) |
| bank_statement_entries | Extrato importado | financeiro | financeiro |
| audit_logs | Auditoria (append-only) | admin | funções |
| consents / privacy_requests | LGPD | titular, admin | titular |
| notifications | Avisos | dono | funções |
| platform_settings | Configurações | públicas para todos; demais admin | admin |

## Funções de fluxo (RPC)

| Função | Papel exigido |
|---|---|
| `submit_organization_for_review(org)` | gestor da organização |
| `review_organization(org, status, msg, nota)` | reviewer/admin + MFA |
| `get_organization_verification_history(org)` | membro ou equipe |
| `submit_campaign_for_review(campanha)` | membro; cadastro aprovado ou em análise |
| `submit_fundraiser(campanha)` | gestor; envia cadastro e campanha juntos |
| `transition_campaign(campanha, status, motivo)` | reviewer/admin + MFA |
| `apply_payment_update(tx, status, taxa, líquido, raw, estornado)` | **somente service_role** |
| `request_refund`, `reverse_ledger_entry`, `create_ledger_adjustment` | finance + MFA |
| `review_expense`, `review_payout`, `mark_payout_paid` | finance + MFA, aprovador ≠ solicitante |
| `cancel_payout(repasse, motivo)` | finance + MFA, só repasse aprovado e não pago |
| `consume_rate_limit(chave, limite, janela)` | **somente service_role** |
| `request_payout(campanha, valor, finalidade)` | gestor da organização |
| `get_campaign_public_stats`, `get_campaign_public_donors`, `get_platform_impact` | qualquer pessoa |
| `get_admin_dashboard()` | equipe + MFA |

## Toda migration nova deve

1. Habilitar RLS e criar políticas.
2. Declarar `GRANT`s explícitos (a 0007 revogou os padrões).
3. Usar `bigint` para dinheiro e `timestamptz` para datas.
4. Ter teste em `supabase/tests/db`.
