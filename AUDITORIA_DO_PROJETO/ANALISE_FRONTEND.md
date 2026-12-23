# Análise do frontend

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

Examinado: as 38 páginas, componentes, formulários, menus e estados de erro. Uso no Chrome com dados reais de teste. **Não testado:** Safari, Firefox e aparelhos físicos.

## O que está correto (preservado)

- 19 páginas públicas testadas em 16 larguras (320 a 1920 px), sem rolagem horizontal.
- 13 telas alteradas ou privadas em 10 larguras: 130 combinações, nenhuma com rolagem.
- Campos com rótulo, foco de teclado, link “pular para o conteúdo” e imagens com texto alternativo.
- Estados vazios honestos: nenhum número fictício.

## Problemas (5)

### FE-01 · Campanha com prazo vencido mostrava “Doar agora”

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/campanhas/[slug]/page.tsx:51; src/server/repositories/public-data.ts:152` |
| **Descrição** | A tela olhava só o status, que não muda sozinho. |
| **Causa** | Prazo ignorado. |
| **Consequência** | O doador preenchia tudo e recebia um erro no fim. |
| **Como reproduzir** | Abrir campanha com `ends_at` no passado. |
| **Solução** | Sai da lista, mostra o aviso e não abre o formulário. |
| **Evidência** | Navegador, antes e depois |

### FE-02 · Estorno exigia um ID que a tela não mostrava

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/admin/financeiro/page.tsx:149` |
| **Descrição** | A tabela exibia 8 dos 36 caracteres. |
| **Causa** | Corte visual. |
| **Consequência** | Financeiro dependia do recibo do doador para estornar. |
| **Como reproduzir** | — |
| **Solução** | ID completo. |
| **Evidência** | Navegador |

### FE-03 · Atualizar a página perde o código PIX

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/app/(site)/campanhas/[slug]/doar/donation-form.tsx:71` |
| **Descrição** | O código fica só na memória da aba. |
| **Causa** | Sem página própria da doação. |
| **Consequência** | No celular, ir ao app do banco e voltar pode recarregar a aba. |
| **Como reproduzir** | — |
| **Solução** | Link “Continuar pagamento” em Minha conta. |
| **Evidência** | Leitura do código |

### FE-04 · Erros nos painéis apagam o texto digitado; não há como remover foto ou documento

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/app/(site)/painel/` |
| **Descrição** | Formulários recarregam a página. |
| **Causa** | Estrutura de envio. |
| **Consequência** | Perda de uma história longa por um erro simples. |
| **Como reproduzir** | — |
| **Solução** | Usar o mesmo padrão do login (`useActionState`). |
| **Evidência** | Leitura do código (já constava da auditoria anterior) |

### FE-05 · Detalhes de interface

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/not-found.tsx:6; src/app/auth/callback/route.ts:16; src/app/(site)/campanhas/page.tsx:157` |
| **Descrição** | 404 com dois `<main>`; link de e-mail inválido sem explicação; filtros cortados em 1040 px; “Minha conta” quebrando linha para a equipe; ajuda do CPF contraditória. |
| **Causa** | — |
| **Consequência** | Acessibilidade e clareza. |
| **Como reproduzir** | — |
| **Solução** | Todos corrigidos. |
| **Evidência** | Navegador |
