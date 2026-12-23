# Correções realizadas

24 problemas corrigidos. Nenhuma funcionalidade foi removida e nenhuma tecnologia foi trocada.

| ID | Problema | Correção | Evidência |
|---|---|---|---|
| BD-01 | Repasse era aprovado mesmo com a chave PIX trocada depois do pedido | `review_payout` exige cadastro aprovado (migration 0010). A tela mostra o destino atual e o alerta “Não transfira”. | Teste automatizado + navegador |
| BD-02 | Campanha de beneficiário suspenso continuava recebendo doações | Banco, serviço e telas exigem verificação válida. Pagamento já iniciado continua sendo confirmado. | Teste automatizado + navegador |
| BD-03 | Repasse aprovado e não transferido travava o saldo para sempre | Função `cancel_payout` (financeiro + MFA + motivo + auditoria) e botão na tela. | Teste automatizado + navegador |
| BD-05 | Cadastro aprovado podia trocar o nome público sem nova análise | Volta para análise, registra nome antigo e novo, e fica travado durante a análise. Descrição e cidade seguem livres. | Teste automatizado |
| BD-06 | Despesa aceitava comprovante de outra campanha | Trigger obriga o arquivo a estar na pasta da própria campanha. O financeiro agora vê quando o comprovante será público. | Teste automatizado |
| BD-07 | Mudança de configuração não ficava na auditoria | Trigger registra quem mudou e qual chave. | Teste automatizado |
| BD-11 | Chaves estrangeiras sem índice | 8 índices nas que são usadas em consultas ou políticas. As outras 24 são de autoria e não justificam custo de escrita. | Consulta ao catálogo do Postgres |
| SEG-02 | Link podia exibir aviso falso dentro do site | Mensagens assinadas (HMAC); sem assinatura, nada aparece. | Navegador, antes e depois |
| SEG-03 | Limite de tentativas valia por servidor | Contagem no Postgres, atômica e só para o servidor. Se o banco falhar, volta para a memória. | Teste automatizado + navegador |
| BE-01 | Financeiro e admin viam doações de todos em “Minha conta” | Filtro por `donor_user_id` em doações e recorrências. | Navegador, antes e depois |
| BE-02 | Saldo errado em campanhas com mais de 1.000 lançamentos | Total calculado no banco (`get_campaign_public_stats`). | Navegador, antes e depois |
| BE-03 | Pagamento recusado pelo banco era marcado como “processado” | Vira pendência, e o financeiro ganhou a lista “Avisos do gateway não aplicados” (antes esses avisos não apareciam em tela nenhuma). | Teste automatizado |
| BE-04 | Resposta inesperada do gateway liberava segundo estorno | Só resposta 4xx conta como recusa. O gateway é conferido antes de reservar o valor. | Teste automatizado (classificação do erro) |
| BE-05 | Tela dizia “salvo” quando nada era gravado | Confere a quantidade de linhas e informa. | Navegador, antes e depois |
| BE-06 | Fila de análise perdia pedidos novos após 200 cadastros ou 300 campanhas | Fila com consulta própria. | Leitura do código |
| BE-07 | Pedidos LGPD eram gravados e ninguém via | Tela `/admin/privacidade`, restrita a administradores. | Navegador |
| BE-10 | Ajustes menores de validação | Os quatro corrigidos. | Denúncia no navegador; demais por leitura |
| API-01 | Conciliação consultava até 250 pagamentos em série | Lotes de 5, parada em 40 s e campo `remaining`. | Execução local |
| FE-01 | Campanha com prazo vencido mostrava “Doar agora” | Sai da lista, mostra o aviso e não abre o formulário. | Navegador, antes e depois |
| FE-02 | Estorno exigia um ID que a tela não mostrava | ID completo. | Navegador |
| FE-05 | Detalhes de interface | Todos corrigidos. | Navegador |
| PERF-01 | Cada comprovante na tela gerava uma URL assinada | Link comum, em nova aba. | Leitura do código |
| GH-01 | Nenhuma verificação automática ao enviar código | Criados `ci.yml` e `dependabot.yml`. **Só passam a valer após o push**, e a primeira execução precisa ser conferida. | Mesmos comandos executados aqui; workflow não executado |
| GH-05 | E2E completo não rodava no Windows e podia atingir produção | Só roda contra Supabase na própria máquina. Documentos desatualizados também corrigidos. | Leitura do código |

## Mudanças de comportamento

1. Trocar **nome público**, CPF, CNPJ ou PIX de um cadastro aprovado **pausa novas doações** até a nova aprovação. Pagamentos em andamento são confirmados normalmente.
2. Campanha com prazo vencido some da lista “Recebendo doações”.
3. Repasse não é aprovado enquanto o cadastro estiver pendente.

## Testes executados

| Verificação | Antes | Depois |
|---|---|---|
| Tipos e lint | 0 erros | 0 erros |
| Unitários e banco (Postgres 16) | 130 aprovados | **140 aprovados** (10 novos) |
| E2E público (computador e celular) | 64 aprovados | 64 aprovados, 2 ignorados (exclusivos do outro formato) |
| Build | com sucesso | com sucesso, com e sem banco |
| Fluxos por papel no navegador | — | 33 verificações, 0 falhas |
| Responsividade das telas alteradas | — | 130 combinações, 0 com rolagem |
| Migration 0010 em banco populado | — | aplicada; totais idênticos |

Os 6 testes de banco novos falhavam no código original. Nos fluxos do navegador, banco e API eram reais; **autenticação, arquivos e pagamento eram simulados**.
