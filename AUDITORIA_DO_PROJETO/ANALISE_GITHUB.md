# Análise do GitHub

> Linhas referentes ao commit `f26dde9` (antes das correções). Prioridade: 1 = primeiro.

Repositório público, 4 commits, 1 branch, 0 pull requests, 0 issues, 0 tags, nenhum workflow. **Não verificado** (exige acesso de dono): proteção de branch, alertas do Dependabot, secrets e colaboradores.

## O que está correto (preservado)

- `.gitignore` protege `.env*`.
- README e documentação completos.
- `package-lock.json` consistente com o `package.json`.

## Problemas (5)

### GH-01 · Nenhuma verificação automática ao enviar código

| | |
|---|---|
| **Gravidade / prioridade** | MÉDIO / 2 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `.github/ (ausente)` |
| **Descrição** | Sem GitHub Actions nem Dependabot. |
| **Causa** | Não configurado. |
| **Consequência** | Erro vai direto para a produção. |
| **Como reproduzir** | — |
| **Solução** | Criados `ci.yml` e `dependabot.yml`. **Só passam a valer após o push**, e a primeira execução precisa ser conferida. |
| **Evidência** | Mesmos comandos executados aqui; workflow não executado |

### GH-02 · Tudo é enviado direto para a `main`

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 3 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `—` |
| **Descrição** | 1 branch, 4 commits, 0 PRs, 0 issues, 0 tags; os commits têm até 85 arquivos. |
| **Causa** | Projeto individual. |
| **Consequência** | Difícil revisar e voltar atrás. |
| **Como reproduzir** | — |
| **Solução** | Uma branch por mudança, PR e proteção da `main` exigindo o CI. |
| **Evidência** | Clone + páginas públicas do GitHub |

### GH-03 · Repositório público com e-mail pessoal nos commits

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ❓ Decisão sua |
| **Arquivo e linha** | `histórico` |
| **Descrição** | Código, regras antifraude e pendências visíveis a todos. |
| **Causa** | Configuração do repositório. |
| **Consequência** | Não há segredo exposto, mas facilita o estudo do sistema. |
| **Como reproduzir** | — |
| **Solução** | Avaliar torná-lo privado e usar o e-mail `noreply` do GitHub. |
| **Evidência** | Leitura do histórico |

### GH-04 · 11 dependências com versão nova

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ⏳ Pendente |
| **Arquivo e linha** | `package.json` |
| **Descrição** | 0 vulnerabilidades conhecidas. Next 16.5.1 → 16.5.3 é a principal. |
| **Causa** | — |
| **Consequência** | — |
| **Como reproduzir** | `npm outdated` |
| **Solução** | Deixar o Dependabot propor e o CI testar. Não atualizei para não misturar com as correções. |
| **Evidência** | `npm audit` e `npm outdated` |

### GH-05 · E2E completo não rodava no Windows e podia atingir produção

| | |
|---|---|
| **Gravidade / prioridade** | BAIXO / 4 |
| **Situação** | ✅ Corrigido |
| **Arquivo e linha** | `package.json:15` |
| **Descrição** | `E2E_FULL=1 comando` não funciona no Windows; o teste cria usuários em qualquer Supabase configurado. |
| **Causa** | Script só para Linux. |
| **Consequência** | Dados de teste em produção. |
| **Como reproduzir** | — |
| **Solução** | Só roda contra Supabase na própria máquina. Documentos desatualizados também corrigidos. |
| **Evidência** | Leitura do código |
