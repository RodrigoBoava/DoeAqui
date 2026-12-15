# Melhorias futuras

## Produto
- Ordenação por proximidade (geolocalização autorizada + `latitude`/`longitude`, que já existem nas campanhas).
- Doação recorrente e cartão (após aprovação do gateway).
- Página pública da organização com todas as campanhas e prestação de contas consolidada.
- Relatórios PDF de prestação de contas gerados automaticamente.
- E-mails transacionais (recibo, atualizações das campanhas apoiadas).
- Galeria com vídeos.
- Abertura de novas causas (categorias já cadastradas como inativas).
- Gestão de membros da organização pelo painel (a tabela e as políticas já existem).
- Edição de configurações (`platform_settings`) pelo painel admin.

## Financeiro
- Importação de extrato bancário (OFX/CSV) e conciliação semiautomática.
- Integração de repasses via gateway (após aprovação).
- Relatório contábil mensal exportável.
- Reversão de chargeback ganho como fluxo próprio.

## Técnico
- Tipos gerados do banco no cliente Supabase.
- Rate limit compartilhado e CSP com nonce.
- Upload direto ao Storage por URL assinada (arquivos > 4 MB, compressão de imagens).
- Observabilidade (Sentry/OpenTelemetry) e alertas financeiros.
- Testes de carga no fluxo de doação.
- Fila para processamento assíncrono de webhooks.
