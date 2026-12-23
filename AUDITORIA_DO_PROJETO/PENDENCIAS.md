# Pendências

## Decisões suas

| ID | Pergunta | Minha sugestão |
|---|---|---|
| BD-04 | Repasse e despesa paga com o repasse descontam o saldo duas vezes | Definir com o contador. Sugestão: vincular a despesa ao repasse e, nesse caso, só comprovar, sem novo débito. |
| SEG-01 | Equipe pode aprovar a si mesma | Bloquear no banco. **Não apliquei** porque, enquanto você for a única pessoa da equipe, isso impediria testar com uma conta só. |
| GH-03 | Repositório público com e-mail pessoal nos commits | Avaliar torná-lo privado e usar o e-mail `noreply` do GitHub. |

## Técnicas

| Prioridade | ID | Gravidade | Pendência | O que fazer |
|---|---|---|---|---|
| 1 | API-03 | ALTO | Asaas nunca foi testado de verdade | Homologar no sandbox com a lista de `docs/GATEWAY.md`. |
| 1 | INF-01 | ALTO | Site publicado sem banco de dados | Criar o projeto Supabase (São Paulo), aplicar as migrations 0001 a 0010 e configurar as variáveis. |
| 1 | INF-02 | ALTO | Sem identificação da associação, contato ou encarregado (DPO) | Itens J1 a J13 de `PENDENCIAS.md`. |
| 2 | BD-08 | MÉDIO | Não é possível eliminar a conta de um beneficiário (LGPD) | Criar função de anonimização (não exclusão), com prazos de retenção definidos pelo jurídico (J9). |
| 3 | BD-09 | MÉDIO | Contestação ganha não devolve o valor ao livro | Hoje: aparece em “Avisos do gateway não aplicados” e pede ajuste manual. Depois: transição própria com lançamento de reversão. |
| 3 | BD-10 | MÉDIO | Verificação vence em 1 ano, mas nada aplica o vencimento | Rotina diária que passa para `expired`, com aviso prévio. Atenção: com a 0010, isso também pausa doações. |
| 3 | SEG-04 | MÉDIO | Denúncias e pedidos LGPD podem ser enviados em massa pela API | Gravar pelo servidor e retirar o `INSERT` público, ou adicionar CAPTCHA. |
| 3 | SEG-05 | MÉDIO | Mensagem de doador é publicada sem moderação | Ocultação pela equipe, com motivo registrado. |
| 3 | SEG-06 | MÉDIO | Dados bancários sem criptografia própria | Supabase Vault. |
| 3 | BE-08 | MÉDIO | Aceite da Política de Doações não é guardado | Gravar consentimento com a versão do documento, quando os textos forem definitivos. |
| 3 | BE-09 | MÉDIO | Notificações são gravadas e nunca exibidas | Lista no painel e e-mail transacional (O9). |
| 3 | API-02 | MÉDIO | PIX não pago vira “divergência” permanente | Parcial: divergências reais agora vêm primeiro. Falta encerrar cobranças antigas; definir na homologação. |
| 3 | FE-03 | MÉDIO | Atualizar a página perde o código PIX | Link “Continuar pagamento” em Minha conta. |
| 3 | FE-04 | MÉDIO | Erros nos painéis apagam o texto digitado; não há como remover foto ou documento | Usar o mesmo padrão do login (`useActionState`). |
| 3 | GH-02 | BAIXO | Tudo é enviado direto para a `main` | Uma branch por mudança, PR e proteção da `main` exigindo o CI. |
| 4 | BD-12 | BAIXO | Data da despesa vai para o livro à meia-noite UTC | Converter com `at time zone 'America/Sao_Paulo'` quando houver relatório por período. |
| 4 | SEG-07 | BAIXO | CSP não restringe scripts | Avaliar `script-src` por hash ou nonce. |
| 4 | SEG-08 | BAIXO | Troca de senha não pede a senha atual | Ativar “Secure password change” e “Leaked password protection” no Supabase. |
| 4 | SEG-09 | BAIXO | Usuário logado lê colunas internas de registros públicos | `GRANT` por coluna e trocar `select("*")` nas telas da equipe. |
| 4 | PERF-02 | BAIXO | Páginas públicas consultam o banco a cada visita | Cache curto (30 a 60 s) quando houver volume medido. |
| 4 | GH-04 | BAIXO | 11 dependências com versão nova | Deixar o Dependabot propor e o CI testar. Não atualizei para não misturar com as correções. |

Itens jurídicos, financeiros e operacionais continuam no `PENDENCIAS.md` da raiz.
