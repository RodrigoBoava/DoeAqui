# Análise de segurança

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

Referência: OWASP Top 10. Testes locais, sem ataque a sistemas externos.

| Item | Resultado |
|---|---|
| SQL Injection | Não encontrado (consultas parametrizadas, `search_path` vazio) |
| XSS | Não encontrado (nenhum HTML bruto); ver SEG-07 |
| CSRF | Coberto pelo Next (confere a origem) |
| IDOR | Entre usuários comuns, não encontrado. Ver BE-01 (equipe) e BD-06 |
| SSRF | Não encontrado (o servidor só chama endereços fixos) |
| Autenticação e MFA | MFA exigido no próprio banco para a equipe |
| Escalada de privilégio | Usuário comum: bloqueada. Equipe: ver SEG-01 |
| Segredos no Git | **Nenhum** nos 4 commits da única branch |
| Dependências | 0 vulnerabilidades conhecidas |
| Redirecionamento aberto | Já corrigido na auditoria anterior; conferido |

## O que está correto (preservado)

- Webhooks com comparação em tempo constante e reconsulta ao gateway.
- Sandbox de pagamento bloqueado em produção.
- Buckets privados com links de curta duração.
- CPF do doador não é armazenado.

## Problemas (9)

### SEG-01 · Equipe pode aprovar a si mesma

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 1 |
| **Situação** | ❓ Decisão sua |
| **Arquivo e linha** | `supabase/migrations/20261215000002_organizations.sql:278; supabase/migrations/20261215000003_campaigns.sql:281; supabase/migrations/20261215000001_foundation.sql:379` |
| **Descrição** | Analista aprova a própria organização e campanha; admin concede a si o papel financeiro. |
| **Causa** | Segregação existe só em despesas e repasses. |
| **Consequência** | Uma única conta de equipe mal-intencionada ou invadida publica campanha falsa. |
| **Como reproduzir** | Analista membro da organização publicou a própria campanha no teste. |
| **Solução** | Bloquear no banco. **Não apliquei** porque, enquanto você for a única pessoa da equipe, isso impediria testar com uma conta só. |
| **Evidência** | Reproduzido no banco local |

### SEG-02 · Link podia exibir aviso falso dentro do site

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/components/ui/flash-message.tsx:8` |
| **Descrição** | `?ok=` e `?erro=` eram exibidos sem conferir a origem. |
| **Causa** | Mensagem confiada à URL. |
| **Consequência** | Golpe com o domínio e a aparência do DoeAqui: “Conta bloqueada, faça um PIX para…”. |
| **Como reproduzir** | Abrir `/minha-conta?ok=Faça um PIX para golpista`. |
| **Solução** | Mensagens assinadas (HMAC); sem assinatura, nada aparece. |
| **Evidência** | Navegador, antes e depois |

### SEG-03 · Limite de tentativas valia por servidor

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `src/server/security/rate-limit.ts:11` |
| **Descrição** | Contagem em memória; a Vercel usa várias instâncias. |
| **Causa** | Pendência O2 conhecida. |
| **Consequência** | Limites de login, doação e MFA facilmente contornados. |
| **Como reproduzir** | — |
| **Solução** | Contagem no Postgres, atômica e só para o servidor. Se o banco falhar, volta para a memória. |
| **Evidência** | Teste automatizado + navegador |

### SEG-04 · Denúncias e pedidos LGPD podem ser enviados em massa pela API

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000007_grants_and_seed.sql:52-54` |
| **Descrição** | Visitantes têm `INSERT` direto; o limite só existe no formulário. |
| **Causa** | Permissão pública na tabela. |
| **Consequência** | Fila da equipe inundada. |
| **Como reproduzir** | — |
| **Solução** | Gravar pelo servidor e retirar o `INSERT` público, ou adicionar CAPTCHA. |
| **Evidência** | Leitura do código |

### SEG-05 · Mensagem de doador é publicada sem moderação

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000005_expenses_payouts_transparency.sql:522` |
| **Descrição** | O texto vai direto para a página e não há como ocultá-lo. |
| **Causa** | Funcionalidade ausente. |
| **Consequência** | Ofensa, golpe ou dado pessoal na página de uma campanha. |
| **Como reproduzir** | Doar R$ 5 com qualquer mensagem. |
| **Solução** | Ocultação pela equipe, com motivo registrado. |
| **Evidência** | Leitura do código |

### SEG-06 · Dados bancários sem criptografia própria

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000002_organizations.sql:48` |
| **Descrição** | Texto legível para quem tem acesso ao banco. |
| **Causa** | Pendência O3 conhecida. |
| **Consequência** | Vazamento maior em caso de invasão do banco. |
| **Como reproduzir** | — |
| **Solução** | Supabase Vault. |
| **Evidência** | Leitura do código |

### SEG-07 · CSP não restringe scripts

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `next.config.ts:12` |
| **Descrição** | Faltam `script-src` e afins. |
| **Causa** | Exige nonce, que conflita com o pré-carregamento parcial do Next 16. |
| **Consequência** | Segunda barreira contra XSS ausente. Não encontrei XSS: não há HTML bruto no código. |
| **Como reproduzir** | — |
| **Solução** | Avaliar `script-src` por hash ou nonce. |
| **Evidência** | Leitura do código |

### SEG-08 · Troca de senha não pede a senha atual

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `src/app/(auth)/actions.ts:133` |
| **Descrição** | Qualquer sessão aberta pode abrir `/redefinir-senha`. |
| **Causa** | Depende de configuração do Supabase. |
| **Consequência** | Computador destravado permite tomar a conta. |
| **Como reproduzir** | — |
| **Solução** | Ativar “Secure password change” e “Leaked password protection” no Supabase. |
| **Evidência** | Leitura do código |

### SEG-09 · Usuário logado lê colunas internas de registros públicos

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `supabase/migrations/20261215000007_grants_and_seed.sql:59` |
| **Descrição** | `created_by`, `author_id` e `receipt_path` são visíveis pela API. |
| **Causa** | `SELECT` por tabela, não por coluna. |
| **Consequência** | Expõe só identificadores; os arquivos seguem protegidos. |
| **Como reproduzir** | `select created_by from campaigns` como doador. |
| **Solução** | `GRANT` por coluna e trocar `select("*")` nas telas da equipe. |
| **Evidência** | Reproduzido no banco local |
