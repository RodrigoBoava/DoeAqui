# Auditoria técnica — 23/12/2026

Base: commit `9e80e44`. Next.js 16.5, React 19, Supabase, Tailwind 4. Nenhum push foi feito e nenhum banco real foi acessado.

## A. Diagnóstico geral

Arquitetura boa: regras críticas no banco (RLS, livro financeiro imutável, MFA para a equipe), código tipado e com testes. O projeto original já compilava, com 0 erros de tipo e lint e 0 vulnerabilidades conhecidas nas dependências. Os problemas estavam na configuração de deploy, em casos que os testes não cobriam e no celular.

## B e C. Problemas corrigidos

| # | Gravidade | Problema e consequência | Arquivo | Correção e teste |
|---|---|---|---|---|
| 1 | Crítica | Agendamento a cada 15 min: o plano gratuito da Vercel recusa o deploy | `vercel.json` | 1x por dia, framework e região definidos. Limite confirmado na documentação da Vercel; deploy real não testado |
| 2 | Crítica | "Simular pagamento" funcionava em produção: qualquer usuário lançava doação falsa no livro, que não pode ser apagado | `provider-factory.ts`, `doar/actions.ts` | Sandbox bloqueado em produção. Reproduzido antes; teste automatizado |
| 3 | Alta | `NEXT_PUBLIC_SITE_URL` sem `https://` quebrava o build | `env.ts`, `lib/url.ts` | Endereço normalizado. Build repetido com o valor que falhava |
| 4 | Alta | Trocar a chave PIX de cadastro aprovado não deixava registro nem exigia conferência; a equipe também não via a chave | migration `0009`, telas de organização | Volta para análise, bloqueia repasse, registra auditoria. Testes de banco |
| 5 | Alta | Link de login podia levar a outro site (`?next=/<tab>/site`) | `lib/url.ts`, login, callback | Validação única. Reproduzido antes; testes |
| 6 | Alta | Se o gateway falhasse uma vez, a doação ficava presa em "sendo processada" | `donation-form.tsx` | Nova chave por tentativa que falhou. Testado no navegador |
| 7 | Alta | Rolagem horizontal em 152 de 672 combinações de página e largura | cabeçalho, painéis | 0 de 672 |
| 8 | Média | Queda de internet ao doar apagava o formulário | `donation-form.tsx` | Mensagem e dados mantidos. Testado no navegador |
| 9 | Média | Cada "Salvar rascunho" adiava o encerramento em 1 dia | `painel/campanhas/[id]` | Conversão de fuso. Testado com 3 salvamentos |
| 10 | Média | Data de despesa aparecia um dia antes | `lib/utils.ts` | Teste automatizado |
| 11 | Média | Busca prometia cidade, mas só olhava o título e não usava o índice | migration `0009`, `public-data.ts` | Título, resumo e cidade. Teste de banco |
| 12 | Média | Estorno recusado pelo gateway bloqueava o valor para sempre | migration `0009`, `admin/actions.ts` | Marca como falho e libera. Teste de banco |
| 13 | Média | Aviso de pagamento perdido seguido de estorno sumia do livro | `payments/supabase-repository.ts` | Lança pagamento e depois estorno. Teste unitário |
| 14 | Média | Conciliação misturava pagas e pendentes no limite de 100 e podia atrasar as pendentes | `reconcile-payments` | Pendentes primeiro. Só revisão e tipagem |
| 15 | Média | Sem a chave secreta, o cadastro criava a conta e mostrava erro | `(auth)/actions.ts` | Falha registrada, sem erro ao usuário. Só revisão |
| 16 | Baixa | Login, cadastro e denúncia apagavam os campos após erro | formulários públicos | Valores mantidos, exceto senha. Denúncia testada no navegador |
| 17 | Baixa | Sem a variável, sitemap e links apontavam para localhost; faltava canonical | `env.ts`, `layout.tsx` | Usa o domínio da Vercel. Conferido no HTML |
| 18 | Baixa | Sobras do modelo Vite e `.env.example` ausente | raiz, `src/` | Sobras removidas, exemplo criado |

## D. Responsividade

42 páginas (públicas, doador, organização e equipe) em 320, 360, 375, 390, 414, 430, 600, 768, 820, 912, 1024, 1280, 1366, 1440, 1600 e 1920px, no Chrome. Também: campos com 16px no celular (o iPhone não dá zoom), áreas de toque maiores, menu com rolagem, respeito à área segura e rodapé livre do botão fixo de doar.

Pendente: aparelhos reais e Safari/iOS.

## E. Performance

Lighthouse mobile em servidor local, uma medição por página (variação de alguns pontos é normal):

| Página | Antes | Depois |
|---|---|---|
| Início | 97 | 99 |
| Campanhas | 99 | 97 |
| Campanha | 92 | 94 |

Ou seja, a velocidade já era boa e ficou praticamente igual. As consultas de sessão e de campanha deixaram de ser repetidas na mesma requisição. Medir de novo no site publicado, com fotos reais.

## F. Segurança: riscos restantes

- Limite de tentativas fica na memória de cada servidor; na Vercel, com vários servidores, é fraco.
- Denúncias e pedidos LGPD podem ser enviados direto à API do Supabase, sem limite.
- Usuário logado consegue ler pela API campos internos de registros públicos (autor da campanha, observações da despesa).
- Um analista pode aprovar a própria organização ou campanha.
- Dados bancários sem criptografia adicional; CSP ainda não restringe scripts.

## G. Testes

- Tipagem e lint: 0 erros. Unitários e banco (Postgres 16): 130/130, sendo 20 novos.
- Navegador (público, desktop e celular): 64 aprovados, 0 falhas, 2 ignorados (testes exclusivos do outro formato).
- Acessibilidade (axe, WCAG A/AA) nas 42 páginas: 0 violações. Links internos: 95 verificados, 0 quebrados.
- Fluxos com dados usaram Postgres + PostgREST reais, com **autenticação e arquivos simulados**.

Não testado: deploy real na Vercel, Supabase real (e-mail de confirmação, recuperação de senha, MFA, upload), Asaas, carga e invasão. O teste `test:e2e:full` não foi executado.

## H. Pendências

1. **Regra contábil (alta).** O repasse desconta o saldo e a despesa paga com esse mesmo repasse desconta de novo. Teste: saldo R$ 1.122,56; repasse de R$ 200 → R$ 922,56; nota de R$ 50 paga com o repasse → R$ 872,56. Se tudo for repassado, nenhuma nota pode ser aprovada. Precisa de decisão com o contador.
2. A verificação vence em 1 ano, mas nada aplica o vencimento.
3. Notificações são gravadas, mas não há tela nem e-mail.
4. Não há como remover uma foto enviada nem como definir relatórios pela tela.
5. Erros nos formulários dos painéis recarregam a página e podem perder o texto digitado.
6. Itens jurídicos e do gateway em `PENDENCIAS.md`.

## I. Avaliação final

**Pronto para publicar como vitrine/demonstração. Não está pronto para receber doações reais.** Antes disso: configurar o Supabase e testar nele, homologar o Asaas, resolver a regra contábil e os itens jurídicos.
