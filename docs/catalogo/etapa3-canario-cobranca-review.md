# Canário Firecrawl — revisão independente da evidência de cobrança

2026-11-16; análise HIGH delimitada, sem API autenticada, CLI, chaves ou banco.
**Decisão: admissível confirmar `actualCredits=1` para esta requisição.** O coordenador
informou conferência do artefato no banco e replay B com validação de bytes/Storage.
Esta nota não executa reconciliação nem declara a reserva já reconciliada.

## Evidência inspecionada

- `acquire.json` e `replay-summary.json`, em `.catalogo-local/firecrawl-canary/`;
  de `replay.json`, somente envelope/status e metadata, sem imprimir rawHtml.
- Run: `fe65c6a2-685f-4898-81c9-f2e257f97f42`.
- Reserva: `2b195b99-f5f6-4ba9-aa81-b0add34249b2`.
- Artefato: `4c321c3c-0109-4fe1-9fa2-dff3929f5ffa`; contrato v2, HTTP200,
  `success=true`, metadata.statusCode=200, HTML não vazio no resumo do replay.
- SHA256 conferido pelo coordenador: `c0b1d4084d8a7006b029f5cd664830d1638ec9a48f613bcec5ab37e72bc33d33`;
  372383 bytes, kind=response, provenance=incomplete; intent completed.
- Declaração recebida: `metadata.creditsUsed=1`, `proxyUsed='basic'` e
  `scrapeId='01a1e591-83f9-76a8-b3ed-b213515635a1'`.
- `sourceURL` e `url` coincidem com a página oficial INMETRO do PBE veicular;
  o objeto `metadata.provider` não aparece neste registro.

## Fundamentação e limite

É uma indicação individual de consumo no envelope completo retornado pelo fornecedor,
associada a scrapeId, alvo e captura preservada. Não é preço estimado, diferença
de saldo, ausência de erro nem `metadata.provider.creditsCost` de outro provedor.
A interpretação de `creditsUsed` como consumo deste scrape é uma inferência
contextual explícita do reviewer, apoiada nesse conjunto e no request v2 sem extras.
Não é afirmação de garantia universal do campo, nem auditoria independente da fatura.

Em 2026-11-16, duas leituras oficiais gratuitas:
[Node SDK](https://docs.firecrawl.dev/sdks/node) e
[Scrape API](https://docs.firecrawl.dev/api-reference/endpoint/scrape).
Nas páginas retornadas não foram encontrados `creditsUsed` ou `getScrapeCreditUsage`;
não atribuir documentação, comportamento ou existência desse helper a essas fontes.
Essa limitação documental deve permanecer no registro da revisão.

No contrato C, “metadata isolada” significa valor sem contexto/procedência suficiente;
a decisão presente usa o conjunto íntegro e identificado, sujeito aos fences de C.
É esclarecimento específico da evidência admissível, sem dispensar vínculo ou hash,
sem promover `provenance_status` do raw e sem criar reconciliação automática.

## Aplicação delimitada

Manter os fences de SHA256/comprimento/Storage/intent/artifact, request v2 exato e
cadeia run/task/attempt/reserva ao inserir a revisão append-only pelo helper existente.
`evidence_reference` deve identificar esta nota, o artefato e o scrapeId; o excerpt
deve transcrever os campos acima e registrar a limitação documental. Usar o helper
reviewer existente para `confirmed`, `actualCredits=1` e fechamento correspondente.
Se houver divergência de bytes, URL, contexto ou identidade, manter `unresolved` e a
reserva comprometida. Nenhum novo POST, redução presumida a zero ou consulta de saldo
é necessário para esta decisão. Esta revisão não comprova fatos técnicos de veículos.
