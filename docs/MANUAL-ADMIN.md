# Manual administrativo

## Acesso

1. Um admin concede seu papel (`reviewer`, `finance` ou `admin`).
2. Em `/admin`, configure o app autenticador (MFA). Sem MFA, o banco ignora seus papéis.

| Papel | Pode |
|---|---|
| reviewer | Analisar beneficiários e campanhas, publicar relatórios, tratar denúncias |
| finance | Aprovar despesas, aprovar e registrar repasses, estornos, ajustes e reversões, conciliação |
| admin | Conceder papéis, auditoria, configurações; também analisa (não aprova finanças) |

Recomendação: pelo menos duas pessoas com `finance`, porque quem registra ou pede não pode aprovar.

## Verificar um beneficiário (`/admin/organizacoes`)

1. Abra o cadastro na **Fila de análise** → "Iniciar análise".
2. Abra cada documento (link válido por 5 minutos). Marque como aceito ou recusado.
3. Confira: CNPJ ativo (consulta pública da Receita), estatuto e diretoria vigente; para protetores, documento, declaração e evidências (fotos com data, notas de clínicas, referências).
4. Decida: **Aprovar**, **Solicitar documentos** (mensagem obrigatória), **Reprovar** (mensagem obrigatória).
5. Use "Observação interna" para notas que o beneficiário não deve ver.

Nunca aprove só porque os arquivos foram enviados. A aprovação vale 1 ano (`verification_expires_at`).

## Analisar campanha (`/admin/campanhas`)

Confira: necessidade real e específica, meta compatível com o orçamento detalhado (o sistema avisa se diferem), fotos reais, ausência de dados pessoais, política de excedentes. "Solicitar alterações" devolve para rascunho com sua justificativa. Depois de aprovada, "Publicar".

## Financeiro (`/admin/financeiro`)

- **Despesas:** abra o comprovante, confira valor, data, fornecedor e pertinência ao orçamento. Aprovar lança no livro.
- **Repasses:** aprove (digite CONFIRMO) → transfira pela conta institucional → "Registrar pagamento" com a referência (E2E/TED) e o comprovante.
- **Estornos:** informe o ID da doação (aparece no recibo), valor e motivo. O lançamento só ocorre quando o gateway confirmar.
- **Conciliação:** a lista deve ficar vazia. Investigue cada item.

## Denúncias (`/admin/denuncias`)

Mude para "Em apuração". Se grave, **suspenda** a campanha e/ou a organização (as doações param imediatamente). Registre a resolução.

## Auditoria (`/admin/auditoria`)

Registros imutáveis de concessões de papéis, decisões, pagamentos, despesas, repasses e reversões.
