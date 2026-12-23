# Análise do backend

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

Examinado: Server Actions, rotas, serviços, repositórios, sessão e tratamento de erros.

## O que está correto (preservado)

- Regras críticas no banco; o servidor valida formato.
- Doação idempotente e confirmada só pelo servidor.
- Uploads conferidos por tipo e assinatura binária.
- Logs sem dados pessoais.

## Problemas (10)

### BE-01 · Financeiro e admin viam doações de todos em “Minha conta”

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/minha-conta/page.tsx:45` |
| **Descrição** | A consulta não filtrava pelo próprio usuário e contava com o RLS, que mostra tudo à equipe. |
| **Causa** | Filtro ausente. |
| **Consequência** | Doações alheias somadas e exibidas como próprias, com acesso aos recibos. |
| **Como reproduzir** | Entrar como financeiro: exibia “Total confirmado: R$ 1.250,00” de outras pessoas. |
| **Solução** | Filtro por `donor_user_id` em doações e recorrências. |
| **Evidência** | Navegador, antes e depois |

### BE-02 · Saldo errado em campanhas com mais de 1.000 lançamentos

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/painel/campanhas/[id]/page.tsx:57` |
| **Descrição** | O painel baixava os lançamentos e somava na tela; a API do Supabase devolve no máximo 1.000 linhas por padrão. |
| **Causa** | Soma feita fora do banco. |
| **Consequência** | A partir de cerca de 500 doações, o beneficiário via saldo e total errados. |
| **Como reproduzir** | Campanha com 1.500 lançamentos: o painel mostrou R$ 1.497,01; o correto era R$ 2.048,52. |
| **Solução** | Total calculado no banco (`get_campaign_public_stats`). |
| **Evidência** | Navegador, antes e depois |

### BE-03 · Pagamento recusado pelo banco era marcado como “processado”

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/server/payments/webhook-service.ts:135` |
| **Descrição** | O resultado de `applyPaymentUpdate` era ignorado. |
| **Causa** | Retorno não verificado. |
| **Consequência** | Dinheiro movimentado no gateway e ausente do livro, sem nenhum aviso. |
| **Como reproduzir** | Webhook `paid` para transação contestada. |
| **Solução** | Vira pendência, e o financeiro ganhou a lista “Avisos do gateway não aplicados” (antes esses avisos não apareciam em tela nenhuma). |
| **Evidência** | Teste automatizado |

### BE-04 · Resposta inesperada do gateway liberava segundo estorno

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/admin/actions.ts:156` |
| **Descrição** | Qualquer erro que não fosse de rede contava como recusa, inclusive HTTP 200 com formato inesperado. |
| **Causa** | Classificação de erro invertida. |
| **Consequência** | Estorno feito, valor liberado e possibilidade de devolver duas vezes. |
| **Como reproduzir** | — |
| **Solução** | Só resposta 4xx conta como recusa. O gateway é conferido antes de reservar o valor. |
| **Evidência** | Teste automatizado (classificação do erro) |

### BE-05 · Tela dizia “salvo” quando nada era gravado

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/painel/actions.ts:73, 117, 308; src/app/(site)/admin/actions.ts:59, 172` |
| **Descrição** | O RLS ignora em silêncio a linha sem permissão, e o código só olhava erros. |
| **Causa** | Contagem de linhas não verificada. |
| **Consequência** | Usuário acredita que alterou o cadastro. |
| **Como reproduzir** | Membro “editor” salvando dados públicos. |
| **Solução** | Confere a quantidade de linhas e informa. |
| **Evidência** | Navegador, antes e depois |

### BE-06 · Fila de análise perdia pedidos novos após 200 cadastros ou 300 campanhas

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/admin/organizacoes/page.tsx:33; src/app/(site)/admin/campanhas/page.tsx:32` |
| **Descrição** | Lista única, da mais antiga para a mais nova, com limite. |
| **Causa** | Fila e histórico na mesma consulta. |
| **Consequência** | Beneficiário novo esperando sem ninguém ver. |
| **Como reproduzir** | — |
| **Solução** | Fila com consulta própria. |
| **Evidência** | Leitura do código |

### BE-07 · Pedidos LGPD eram gravados e ninguém via

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/denunciar/actions.ts:66` |
| **Descrição** | O formulário promete resposta no prazo legal, mas não havia tela. |
| **Causa** | Funcionalidade incompleta. |
| **Consequência** | Descumprimento de prazo legal. |
| **Como reproduzir** | — |
| **Solução** | Tela `/admin/privacidade`, restrita a administradores. |
| **Evidência** | Navegador |

### BE-08 · Aceite da Política de Doações não é guardado

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/app/(site)/campanhas/[slug]/doar/donation-form.tsx:121` |
| **Descrição** | O aceite é exigido, mas não vira registro em `consents`. |
| **Causa** | Etapa ausente. |
| **Consequência** | Sem prova do aceite numa disputa. |
| **Como reproduzir** | — |
| **Solução** | Gravar consentimento com a versão do documento, quando os textos forem definitivos. |
| **Evidência** | Leitura do código |

### BE-09 · Notificações são gravadas e nunca exibidas

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000001_foundation.sql:332` |
| **Descrição** | Não há tela nem e-mail. |
| **Causa** | Funcionalidade incompleta. |
| **Consequência** | A tela promete “Você será notificado da decisão”, mas isso não acontece. |
| **Como reproduzir** | — |
| **Solução** | Lista no painel e e-mail transacional (O9). |
| **Evidência** | Leitura do código |

### BE-10 · Ajustes menores de validação

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/denunciar/actions.ts:41; src/app/(site)/painel/actions.ts:356; src/app/(site)/admin/actions.ts:110` |
| **Descrição** | Denúncia com endereço errado perdia a campanha; e-mail do denunciante não aparecia; despesa aceitava data futura; comprovante WEBP era aceito na tela e recusado no armazenamento. |
| **Causa** | Validações incompletas. |
| **Consequência** | Retrabalho e perda de informação. |
| **Como reproduzir** | — |
| **Solução** | Os quatro corrigidos. |
| **Evidência** | Denúncia no navegador; demais por leitura |
