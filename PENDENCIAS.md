# Pendências jurídicas, financeiras e operacionais

Itens que **dependem de você, de advogado, de contador ou do gateway**. O software está preparado para cada um, e os recursos afetados estão desabilitados ou marcados como minuta até a resolução.

## Jurídico (advogado especializado em terceiro setor)

| # | Pendência | Impacto no sistema |
|---|---|---|
| J1 | Constituir a associação (estatuto, diretoria, conselho fiscal, CNPJ) | Preencher `institution` em `src/config/brand.ts` e `institution.receipt_identity` em `platform_settings` |
| J2 | Contrato entre associação e empresa de tecnologia (serviços, valores justificáveis) | Nenhum código; documento externo |
| J3 | Validar se a associação pode receber e repassar a terceiros (canis, protetores e **pessoas físicas**, inclusive arrecadações para tratamento de saúde) e o enquadramento tributário desses repasses | Arrecadações de pessoa física estão abertas (cadastro + revisão), mas repasses seguem **registro manual**; automático desabilitado (`payouts.automatic_enabled = false`) |
| J4 | Revisar Termos de Uso, Política de Privacidade, Política de Doações e de Reembolsos | Páginas exibem aviso "Minuta em revisão jurídica" (`draft` em `InfoPage`) |
| J5 | Doação sem cadastro: aprovar ou não | `donations.guest_enabled = false` |
| J6 | Enquadramento tributário e possibilidade de recibo dedutível (não presumir isenção) | `receipts.is_tax_deductible = false`; recibo avisa que não é dedutível |
| J7 | Declaração do protetor independente: texto final | Texto provisório em `/painel/organizacao/[id]` |
| J8 | Nomear encarregado (DPO) e publicar canal | Preencher `brand.contact.privacyEmail` |
| J9 | Prazos de retenção de dados por categoria | Ver `docs/LGPD.md` (proposta) |
| J10 | Busca de anterioridade e registro da marca **DoeAqui** no INPI (nominativa e mista); verificar e registrar o domínio | Nome definido em `brand.name`; logotipo em `public/brand` (ver `docs/IDENTIDADE-VISUAL.md`, seção "Exclusividade do símbolo") |
| J11 | Política para excedentes e campanhas suspensas | Texto padrão em `campaigns.surplus_policy` e na Política de Doações |
| J12 | Arrecadações de pessoa física: crianças (autorização do responsável legal, ECA) e dados de saúde (dado sensível na LGPD: base legal e consentimento para laudos) | Formulário de campanha já orienta; declaração de veracidade e autorização no cadastro; laudos ficam só nos documentos privados |
| J13 | Revisar Termos de Uso e Política de Doações para incluir pessoas físicas como beneficiárias e as novas causas | Minutas atuais citam principalmente proteção animal |

## Financeiro e gateway

| # | Pendência | Impacto no sistema |
|---|---|---|
| F1 | Abrir conta no gateway (Asaas e/ou Pagar.me) **em nome da associação** e obter aprovação expressa do fluxo doador → associação → beneficiário | `PAYMENTS_PRODUCTION_APPROVED=false` impede produção |
| F2 | Homologar no sandbox do Asaas: status, estornos parciais (`refunds[]`), chargeback, PIX vencido | Itens marcados em `docs/GATEWAY.md` |
| F3 | Habilitar cartão de crédito (página hospedada do gateway, sem dados de cartão na plataforma) | `donations.card_enabled = false` |
| F4 | Habilitar doação recorrente | `donations.recurring_enabled = false` |
| F5 | Conta bancária institucional e procedimento de conciliação mensal | Painel de conciliação pronto; importação OFX/CSV é melhoria futura |
| F6 | Política de taxas: quem absorve a taxa do gateway | Hoje a taxa é lançada contra a campanha (transparente) |
| F7 | Contador independente: plano de contas e mapeamento dos tipos do livro | `docs/FINANCEIRO.md` |
| F8 | Implementar Pagar.me (se for usado) | Interface pronta; provedor não implementado |

## Operacional e técnico

| # | Pendência |
|---|---|
| O1 | Criar projeto Supabase de produção (região São Paulo), ativar PITR e backups |
| O2 | Rate limit compartilhado (Upstash Redis/tabela) antes de tráfego real |
| O3 | Criptografar dados bancários com Supabase Vault |
| O4 | Uploads acima de 4 MB: URLs assinadas de upload direto ao Storage |
| O5 | Monitoramento de erros e alertas financeiros |
| O6 | Rodar `npm run test:e2e:full` com Supabase local (não executado neste ambiente: ver relatório de testes) |
| O7 | Conciliação roda 1x por dia (limite do Vercel Hobby). Antes de receber doações reais, usar o plano Pro com intervalo de 15 min |
| O8 | Fotos reais e autorizadas para as primeiras campanhas |
| O9 | Definir e-mails transacionais (SMTP próprio no Supabase Auth) |
| O10 | Gerar tipos do banco (`supabase gen types typescript`) e tipar o cliente |
| O11 | **Regra contábil**: repasse e despesa paga com o repasse descontam o saldo duas vezes. Definir com o contador (ver `docs/AUDITORIA-2026-12-23.md`) |
| O12 | Vencimento da verificação (1 ano) é gravado, mas nada o aplica automaticamente |
