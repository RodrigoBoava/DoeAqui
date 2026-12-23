# Relatório geral — auditoria de 23/12/2026

Base: commit `f26dde9`. Nenhum push foi feito e nada foi alterado em produção.

## Resumo executivo

**O DoeAqui está pronto como vitrine e não está pronto para receber doações reais.**

- O site publicado não tem banco conectado: só as páginas informativas funcionam.
- O código tem base acima da média: regras no banco, livro financeiro imutável, tipagem estrita e testes.
- Mesmo assim havia falhas graves no caminho do dinheiro que os 130 testes existentes não cobriam. As corrigíveis sem decisão sua foram corrigidas.
- Nenhum problema foi classificado como crítico porque ainda não há dados nem dinheiro reais. **Com o banco ligado, BD-01, BD-02 e BE-04 seriam os mais perigosos.**

| Gravidade | Total | Corrigidos | Pendentes | Decisão sua |
|---|---|---|---|---|
| CRÍTICO | 0 | 0 | 0 | 0 |
| ALTO | 11 | 7 | 3 | 1 |
| MÉDIO | 24 | 12 | 11 | 1 |
| BAIXO | 13 | 5 | 7 | 1 |
| **Total** | **48** | **24** | **21** | **3** |

## O que falta para receber doações

1. Decidir a regra contábil com o contador (BD-04).
2. Criar o Supabase e aplicar as migrations 0001 a 0010 (INF-01).
3. Homologar o Asaas no sandbox (API-03).
4. Resolver a parte jurídica e a identificação da associação (INF-02).
5. Testar no Supabase real: e-mail, recuperação de senha, MFA e upload.

## Todos os problemas

| ID | Gravidade | Problema | Situação | Detalhes |
|---|---|---|---|---|
| BD-01 | ALTO | Repasse era aprovado mesmo com a chave PIX trocada depois do pedido | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-02 | ALTO | Campanha de beneficiário suspenso continuava recebendo doações | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-03 | ALTO | Repasse aprovado e não transferido travava o saldo para sempre | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-04 | ALTO | Repasse e despesa paga com o repasse descontam o saldo duas vezes | ❓ Decisão sua | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BE-01 | ALTO | Financeiro e admin viam doações de todos em “Minha conta” | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| BE-02 | ALTO | Saldo errado em campanhas com mais de 1.000 lançamentos | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| BE-03 | ALTO | Pagamento recusado pelo banco era marcado como “processado” | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| BE-04 | ALTO | Resposta inesperada do gateway liberava segundo estorno | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| API-03 | ALTO | Asaas nunca foi testado de verdade | ⏳ Pendente | [ANALISE_APIS](ANALISE_APIS.md) |
| INF-01 | ALTO | Site publicado sem banco de dados | ⏳ Pendente | [RELATORIO_GERAL](RELATORIO_GERAL.md) |
| INF-02 | ALTO | Sem identificação da associação, contato ou encarregado (DPO) | ⏳ Pendente | [RELATORIO_GERAL](RELATORIO_GERAL.md) |
| SEG-01 | MÉDIO | Equipe pode aprovar a si mesma | ❓ Decisão sua | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| BD-05 | MÉDIO | Cadastro aprovado podia trocar o nome público sem nova análise | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-06 | MÉDIO | Despesa aceitava comprovante de outra campanha | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-08 | MÉDIO | Não é possível eliminar a conta de um beneficiário (LGPD) | ⏳ Pendente | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| SEG-02 | MÉDIO | Link podia exibir aviso falso dentro do site | ✅ Corrigido | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| SEG-03 | MÉDIO | Limite de tentativas valia por servidor | ✅ Corrigido | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| BE-05 | MÉDIO | Tela dizia “salvo” quando nada era gravado | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| BE-06 | MÉDIO | Fila de análise perdia pedidos novos após 200 cadastros ou 300 campanhas | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| BE-07 | MÉDIO | Pedidos LGPD eram gravados e ninguém via | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| API-01 | MÉDIO | Conciliação consultava até 250 pagamentos em série | ✅ Corrigido | [ANALISE_APIS](ANALISE_APIS.md) |
| FE-01 | MÉDIO | Campanha com prazo vencido mostrava “Doar agora” | ✅ Corrigido | [ANALISE_FRONTEND](ANALISE_FRONTEND.md) |
| FE-02 | MÉDIO | Estorno exigia um ID que a tela não mostrava | ✅ Corrigido | [ANALISE_FRONTEND](ANALISE_FRONTEND.md) |
| GH-01 | MÉDIO | Nenhuma verificação automática ao enviar código | ✅ Corrigido | [ANALISE_GITHUB](ANALISE_GITHUB.md) |
| BD-07 | MÉDIO | Mudança de configuração não ficava na auditoria | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-09 | MÉDIO | Contestação ganha não devolve o valor ao livro | ⏳ Pendente | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| BD-10 | MÉDIO | Verificação vence em 1 ano, mas nada aplica o vencimento | ⏳ Pendente | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| SEG-04 | MÉDIO | Denúncias e pedidos LGPD podem ser enviados em massa pela API | ⏳ Pendente | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| SEG-05 | MÉDIO | Mensagem de doador é publicada sem moderação | ⏳ Pendente | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| SEG-06 | MÉDIO | Dados bancários sem criptografia própria | ⏳ Pendente | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| BE-08 | MÉDIO | Aceite da Política de Doações não é guardado | ⏳ Pendente | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| BE-09 | MÉDIO | Notificações são gravadas e nunca exibidas | ⏳ Pendente | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| API-02 | MÉDIO | PIX não pago vira “divergência” permanente | ⏳ Pendente | [ANALISE_APIS](ANALISE_APIS.md) |
| FE-03 | MÉDIO | Atualizar a página perde o código PIX | ⏳ Pendente | [ANALISE_FRONTEND](ANALISE_FRONTEND.md) |
| FE-04 | MÉDIO | Erros nos painéis apagam o texto digitado; não há como remover foto ou documento | ⏳ Pendente | [ANALISE_FRONTEND](ANALISE_FRONTEND.md) |
| BD-11 | BAIXO | Chaves estrangeiras sem índice | ✅ Corrigido | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| GH-02 | BAIXO | Tudo é enviado direto para a `main` | ⏳ Pendente | [ANALISE_GITHUB](ANALISE_GITHUB.md) |
| BD-12 | BAIXO | Data da despesa vai para o livro à meia-noite UTC | ⏳ Pendente | [ANALISE_BANCO_DE_DADOS](ANALISE_BANCO_DE_DADOS.md) |
| SEG-07 | BAIXO | CSP não restringe scripts | ⏳ Pendente | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| SEG-08 | BAIXO | Troca de senha não pede a senha atual | ⏳ Pendente | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| SEG-09 | BAIXO | Usuário logado lê colunas internas de registros públicos | ⏳ Pendente | [ANALISE_SEGURANCA](ANALISE_SEGURANCA.md) |
| BE-10 | BAIXO | Ajustes menores de validação | ✅ Corrigido | [ANALISE_BACKEND](ANALISE_BACKEND.md) |
| FE-05 | BAIXO | Detalhes de interface | ✅ Corrigido | [ANALISE_FRONTEND](ANALISE_FRONTEND.md) |
| PERF-01 | BAIXO | Cada comprovante na tela gerava uma URL assinada | ✅ Corrigido | [ANALISE_PERFORMANCE](ANALISE_PERFORMANCE.md) |
| PERF-02 | BAIXO | Páginas públicas consultam o banco a cada visita | ⏳ Pendente | [ANALISE_PERFORMANCE](ANALISE_PERFORMANCE.md) |
| GH-03 | BAIXO | Repositório público com e-mail pessoal nos commits | ❓ Decisão sua | [ANALISE_GITHUB](ANALISE_GITHUB.md) |
| GH-04 | BAIXO | 11 dependências com versão nova | ⏳ Pendente | [ANALISE_GITHUB](ANALISE_GITHUB.md) |
| GH-05 | BAIXO | E2E completo não rodava no Windows e podia atingir produção | ✅ Corrigido | [ANALISE_GITHUB](ANALISE_GITHUB.md) |

## Infraestrutura

### INF-01 · Site publicado sem banco de dados

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `Vercel (variáveis de ambiente)` |
| **Descrição** | A página de campanhas informa: “A plataforma ainda não está conectada ao banco de dados”. |
| **Causa** | Supabase do DoeAqui ainda não criado. |
| **Consequência** | Cadastro, login, campanhas, denúncias e pedidos LGPD não funcionam no ar, mas os botões aparecem. |
| **Como reproduzir** | Abrir `/campanhas` no site. |
| **Solução** | Criar o projeto Supabase (São Paulo), aplicar as migrations 0001 a 0010 e configurar as variáveis. |
| **Evidência** | Site publicado |

### INF-02 · Sem identificação da associação, contato ou encarregado (DPO)

| | |
|---|---|
| **Gravidade / prioridade** | ALTO / 1 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/config/brand.ts:71` |
| **Descrição** | Campos vazios; Termos e Políticas são minutas. |
| **Causa** | Etapa jurídica. |
| **Consequência** | Não pode receber doações nem tratar dados reais. |
| **Como reproduzir** | Rodapé do site: “a configurar”. |
| **Solução** | Itens J1 a J13 de `PENDENCIAS.md`. |
| **Evidência** | Site publicado |

Conferido: HTTPS ativo, região São Paulo (`gru1`) e agendamento diário na `vercel.json`. Não há Docker no projeto.

## O que não foi possível verificar

| Item | Motivo |
|---|---|
| Painel da Vercel (variáveis, logs, domínio, deploys) | Sem acesso |
| Cabeçalhos HTTP do site publicado | Ambiente de teste sem acesso direto; conferidos só na versão local |
| Banco de produção | Não existe ainda |
| Supabase Auth e Storage reais | Simulados nos testes locais |
| Asaas | Sem conta |
| GitHub: proteção de branch, secrets, alertas | Exige acesso de dono |
| Código da sua máquina x GitHub | Sem acesso à pasta do OneDrive; auditei o que está no GitHub |
| Safari, Firefox, celulares físicos, carga, invasão | Fora do ambiente |
