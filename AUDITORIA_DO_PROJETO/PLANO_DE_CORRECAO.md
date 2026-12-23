# Plano de correção

## Etapa 1 — Aplicar o que já está pronto
1. Copiar as correções para o projeto e rodar `npm install` e `npm run typecheck`.
2. Enviar numa branch própria e abrir um pull request; conferir a primeira execução do CI.
3. A migration `0010` só será usada quando o Supabase do DoeAqui existir. **Site e migration devem ir juntos**: sem ela, cancelar repasse falha e o limite de tentativas volta para a memória.

## Etapa 2 — Ligar o ambiente (sem dinheiro real)
1. Criar o Supabase em São Paulo e aplicar as migrations 0001 a 0010, em ordem.
2. Configurar as variáveis na Vercel, primeiro em *Preview*.
3. Ativar MFA, proteção contra senhas vazadas e troca segura de senha.
4. Testar cadastro, e-mail, recuperação de senha, MFA e upload.

## Etapa 3 — Antes de receber dinheiro
1. BD-04 (regra contábil) e SEG-01 (segregação, assim que houver uma segunda pessoa na equipe).
2. API-03 e API-02 (homologação do Asaas).
3. BD-08 e BE-08 (anonimização e registro de aceite), com o jurídico.
4. SEG-04, SEG-05 e SEG-06.
5. Plano pago do Supabase com backup e teste de restauração.

## Etapa 4 — Primeiros meses
BD-09, BD-10, BE-09, FE-03, FE-04 e, com volume medido, PERF-02.

## Testes que ainda faltam
| Tipo | Situação |
|---|---|
| Unitários e banco | Boa cobertura |
| E2E das áreas logadas | **Lacuna principal:** `full-flow.spec.ts` nunca rodou com Supabase de verdade |
| Contrato com o Asaas | Falta gravar respostas do sandbox |
| Carga | Falta |
