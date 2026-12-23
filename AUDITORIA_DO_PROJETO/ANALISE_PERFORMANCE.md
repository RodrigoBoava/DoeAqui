# Análise de performance

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

O bundle e os componentes não mostraram excesso relevante: as páginas são renderizadas no servidor e o código no navegador se limita a formulários e menu. **Não medido:** Lighthouse nesta rodada, carga e consultas com volume real. BE-02 e API-01 também têm origem em volume.

## O que está correto (preservado)

- Fontes locais, imagens otimizadas pelo Next.
- Sessão e campanha lidas uma vez por requisição.
- Busca com índice.

## Problemas (2)

### PERF-01 · Cada comprovante na tela gerava uma URL assinada

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/app/(site)/campanhas/[slug]/page.tsx:128` |
| **Descrição** | `<Link>` pré-carrega o destino. |
| **Causa** | Componente inadequado para arquivo. |
| **Consequência** | Chamadas extras ao Storage a cada visita. |
| **Como reproduzir** | — |
| **Solução** | Link comum, em nova aba. |
| **Evidência** | Leitura do código |

### PERF-02 · Páginas públicas consultam o banco a cada visita

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/server/repositories/public-data.ts` |
| **Descrição** | Sem cache; a página da campanha faz 7 consultas. |
| **Causa** | Escolha conservadora: os valores ficam sempre atuais. |
| **Consequência** | Só pesa com muito tráfego. |
| **Como reproduzir** | — |
| **Solução** | Cache curto (30 a 60 s) quando houver volume medido. |
| **Evidência** | Leitura do código |
