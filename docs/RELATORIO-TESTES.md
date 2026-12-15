# Relatório de testes

Execução em 15/12/2026, a partir de uma pasta limpa (`rm -rf .next`), Node 22, PostgreSQL 16.15, Google Chrome.

| Etapa | Comando | Resultado |
|---|---|---|
| Typecheck (strict) | `npm run typecheck` | ✅ 0 erros |
| Lint | `npm run lint` | ✅ 0 erros, 0 avisos |
| Unitários + banco | `vitest run` | ✅ **101/101** (7 arquivos) |
| Build de produção | `next build` | ✅ 46 rotas |
| E2E público (desktop + celular) | `npm run test:e2e` | ✅ **61/61** (1 ignorado: teste exclusivo de celular no projeto desktop) |
| E2E fluxo completo | `npm run test:e2e:full` | ⏸️ **Não executado neste ambiente** (ver abaixo) |

## Testes de banco: 60 (Postgres real, papéis simulados como no Supabase)

Cada arquivo cria um banco isolado, aplica as migrations e executa como `anon`, `authenticated` (com e sem MFA) e `service_role`.

**Isolamento e privacidade (`access.test.ts`, 22)**
- Visitante vê só campanhas publicadas; não lê `created_by`, dados privados, documentos, doações, livro, webhooks, auditoria, perfis nem objetos do Storage.
- ONG B não lê dados privados, documentos (tabela e Storage), rascunhos nem livro da ONG A; não envia arquivo para a pasta da ONG A; não edita campanha nem pede repasse da ONG A.
- Beneficiário não altera o próprio status nem publica a própria campanha; nota interna da análise não chega a ele.
- Doador vê só as próprias doações, transações e recibos; não cria doação direto; lista pública respeita anonimato e não expõe e-mail.
- Analista sem MFA não decide; admin sem MFA não concede papéis; usuário não se autopromove; concessão é auditada; auditoria é imutável até para superusuário.

**Integridade financeira (`financial.test.ts`, 29)**
- Pagamento confirmado gera doação + taxa + recibo; totais públicos corretos.
- **Webhook duplicado** (3×) e **5 chamadas concorrentes**: um lançamento só.
- Índice único bloqueia lançamento duplicado inserido à mão.
- Transição inválida (pago → pendente) recusada sem efeito; expiração não lança nada.
- **Confirmação falsa**: usuário não chama `apply_payment_update`; nem o service_role muda status/valor por `UPDATE` direto; doação em campanha não publicada é recusada.
- **Estorno** parcial + total corretos e idempotentes; estorno acima do disponível recusado; **chargeback** lançado uma vez; analista não estorna.
- **Livro imutável**: `UPDATE`, `DELETE` e `TRUNCATE` bloqueados até para superusuário; reversão espelhada, única e com justificativa; ninguém insere direto pela API.
- **Despesas**: aprovação lança no livro e fica pública; acima do saldo recusada; quem registra não aprova; admin não aprova (segregação); beneficiário não insere como aprovada.
- **Repasses**: fluxo completo; não paga antes de aprovar; não solicita além do saldo (considerando pendentes); beneficiário não aprova nem altera status.
- Transparência pública ignora rascunhos; indicadores vêm do livro; painel admin exige MFA; conciliação aponta "pago sem lançamento"; evento de webhook não se repete.

**Fluxos (`workflow.test.ts`, 9)**: rascunho forçado na criação, envio exige documentos, protetor independente (CPF + declaração), transições obrigatórias com justificativa e notificação, organização suspensa some do público e não publica campanhas, campanha exige foto e orçamento, só rascunho é editável, "solicitar alterações" com histórico imutável, publicada não volta a rascunho.

## Testes unitários: 41
- **Webhooks (9)**: assinatura inválida/ausente (401, nada registrado), payload inválido (400), **usa status consultado no gateway e não o do webhook**, duplicado, pagamento desconhecido, valor divergente, falha → 500 → nova tentativa bem-sucedida, payload gigante (413).
- **Asaas (16)**: mapeamento de status (PIX vencido ≠ expirado), token em tempo constante, normalização, centavos sem erro de float, estorno parcial, erros 4xx/5xx, criação PIX, valor divergente recusado.
- **Dinheiro, documentos, LGPD (9)**: formatação, parsing, `0.1 + 0.2`, CPF/CNPJ, máscara, remoção de dados pessoais.
- **Serviço de doação (7)**: CPF não persistido, idempotência, anonimato padrão, login obrigatório, limites/métodos, campanha não publicada, validação no servidor.

## E2E público: 61 (Chrome desktop + Pixel 7)
18 páginas com 1 `h1`, `lang=pt-BR` e sem rolagem horizontal · home sem números inventados · filtros na URL · 404 com `noindex` · áreas privadas → login · minuta jurídica · "pular para o conteúdo" · todos os campos com rótulo · imagens com `alt` · menu móvel (Esc, navegação) · robots/sitemap · cabeçalhos de segurança · webhook sem autenticação recusado · cron exige segredo.

**Achado durante os testes:** com streaming (Cache Components), uma campanha inexistente pode responder HTTP 200 em vez de 404. O Next injeta `<meta name="robots" content="noindex">` e mostra a tela correta, então não há impacto de SEO. O teste verifica exatamente isso.

## Não executado aqui
- **E2E fluxo completo** (`tests/e2e/full-flow.spec.ts`): exige Supabase Auth + PostgREST + Storage. Este ambiente não tem Docker, e o download do binário do PostgREST foi bloqueado. Para rodar na sua máquina: `supabase start`, `supabase db reset`, aplicar `supabase/tests/e2e-seed.sql`, configurar `.env.local` (sandbox, `donations.guest_enabled` não é necessário porque o teste faz login), `npm run build` e `npm run test:e2e:full`.
- Consequência: as **consultas do app ao Supabase** (embeds, RPCs, permissões por coluna vistas pelo PostgREST) foram verificadas por tipo e pelos testes de banco, mas **não** contra uma instância real do Supabase. É o primeiro teste a rodar.
- Homologação no sandbox do Asaas (ver checklist em `docs/GATEWAY.md`).
- Auditoria automatizada de acessibilidade (axe) e Lighthouse/Core Web Vitals com dados reais.
- Teste de carga e teste de invasão.

## Como reproduzir
```bash
# Postgres 16 acessível (o Supabase local já expõe na porta 54322)
export TEST_DATABASE_ADMIN_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres
npm run check
npm run test:e2e
```
