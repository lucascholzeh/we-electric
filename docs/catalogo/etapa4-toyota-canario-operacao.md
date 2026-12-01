# Canário Toyota — operação local concluída

Conferência de retomada em19/11/2026. O POST único ocorreu em18/11; nesta
retomada só houve replay do Storage privado e comandos locais de revisão,
finalização e verificação. Não foi repetida a aquisição.

- Resposta: `db012e77-0b76-4eda-b473-e0233750b0b1`,2.222.525bytes,
  SHA256 `84a185684e973931c72b1d12a7c20ae88970aed3cf5c609ac8922e06ec93d70e`.
- Reserva: `856f4559-4aff-49fc-a91f-89cfca324689`,charged1,reconciled.
- Revisão: `4347f285-7633-4009-a786-96ab2d3fda5a`,confirmed1,succeeded.
- Finalização repetida devolveu o mesmo resultado; fila posterior processou0.
- Total do piloto:2créditos comprometidos/reconciliados;998restantes no teto1000.
- Principal:11migrations,23artefatos/objetosStorage,5217candidatos,
  zero veículos/observações/gold/usuários. Evidências anteriores preservadas.

Evidência operacional privada:
`.catalogo-local/toyota-firecrawl-canary/verification.json`. A
[revisão independente](etapa4-toyota-canario-qualidade.md) conferiu resposta,
hash/contexto/URL/scrapeId e declaração individual de custo. O root recalculou
SHA e comprimento do payload e autorizou a revisão. Não se inferiu cobrança
pela diferença de saldo.

## Falha localizada e correção

O extrato inicialmente repetia o JSON completo da aprovação. O UUID da reserva
contém `49fc-a91f-89cfca324689`, reconhecido como possível credencial pelo filtro
SQL de texto livre. A transação de revisão foi recusada e revertida antes de
gravar. O helper passou a informar no extrato apenas o SHA da resposta/contexto,
scrapeId, URL, proxy e custo. IDs continuam nos campos estruturados validados.
O modelo recusado foi preservado como `charge-review-rejected-template.json`.
Nenhum filtro, papel, função SQL ou migration foi alterado. Sintaxe do helper e
revisão/finalização reais passaram após a correção.

## Próxima operação independente

O contrato C2 foi satisfeito, mas seu sucesso não confirma dados do veículo.
O campo rawHtml contém base64 com MIME PDF; a recuperação, validação estrutural
e extração dependem da [ponte PDF offline](etapa4-firecrawl-pdf-contrato.md).
Nenhum PDF derivado foi criado por esta operação. O nome MY26 da descoberta
não será usado sozinho para confirmar ano-modelo.
