# Firecrawl hospedado — primeiro teste operacional local

Conclusão **PASS**, `2026-11-16T18:19:46.365Z`. Teto autorizado pelo usuário:
1.000 créditos no piloto, sem compras/recargas. Navegação remota pelo fornecedor
expressamente aceita; validação local de URL/domínio/IP público preservada.

## Preparação e execução

Baseline local em18:13:08.075Z: sete migrations,17artefatos/objetosStorage,
5.215 candidatos documentais e zero veículos/observações/gold/usuários.
Aplicadas somente localmente as migrations B `20261116131915` e C `20261116174920`
pelo wrapper `scripts/supabase-local.mjs migrate`; principal agora nove migrations.
Nenhum acesso ao Supabase remoto ou carregamento do ambiente de produção.

Reviewer dedicado registrou fornecedor, autorização conjunta INMETRO/Firecrawl e
política de orçamento. Saldo revalidado por GET sem custo:1.028; limite aprovado
permanece1.000. Credencial existente lida somente em memória e passada ao processo
CLI da operação, sem copiar para CLI global, relatório ou novo arquivo de segredo.

Uma única requisição `paid-acquire`, limite1, foi emitida no perfil v2 fechado:
rawHtml, parsers vazios, proxy basic, sem extras. URL oficial:
https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular

| Registro | Identificador |
|---|---|
| Política | `a7e117fb-b15e-4dda-b025-9fa7fb7343a9` |
| Autorização conjunta | `7e0c8357-f4c7-4e4a-a0ab-3f889a544d45` |
| Execução | `fe65c6a2-685f-4898-81c9-f2e257f97f42` |
| Tarefa | `308015fe-31dc-4680-a410-c9e53bdcc518` |
| Reserva | `2b195b99-f5f6-4ba9-aa81-b0add34249b2` |
| Resposta bronze | `4c321c3c-0109-4fe1-9fa2-dff3929f5ffa` |
| scrapeId do fornecedor | `01a1e591-83f9-76a8-b3ed-b213515635a1` |
| Revisão de cobrança | `5ff6d0f3-5d71-4944-8af7-4dbd87794697` |

## Evidência e cobrança

HTTP200, success=true, HTML com349.525 caracteres; envelope372.383bytes.
SHA256 `c0b1d4084d8a7006b029f5cd664830d1638ec9a48f613bcec5ab37e72bc33d33`.
Resposta privada com `kind=response`, `provenance_status=incomplete`; não é
um original direto do fabricante nem ficha confirmada. Replay realizado pelo
login reviewer real, com verificação de Storage/bytes/hash/autorização antes do JSON.

`data.metadata.creditsUsed=1`, scrapeId, URL, proxy e envelope completo foram
avaliados como declaração individual do fornecedor. Revisão independente Astra
High em `etapa3-canario-cobranca-review.md`, seguida de aprovação operacional
reviewer viaCLI; não houve inferência por diferença de saldo nem parser universal.
O campo não foi documentado nas duas páginas oficiais consultadas; a conclusão
é específica para esta captura íntegra, com essa limitação explícita.

Reserva reconciled/charged1; tarefa succeeded, tentativa única. Finalização
repetida devolveu o mesmo resultado. Nova execução do comando sobre o mesmo run
retornou processed0, sem nova chamada. **Comprometido1, disponível no teto999**.

## Preservação e limites

Após execução: nove migrations,18artefatos/objetosStorage e os mesmos5.215
candidatos; veículos/observações/gold/usuários continuam0. Não houve nova ficha,
publicação gold, extração semântica do HTML ou entrega do piloto50.

Provas privadas: `.catalogo-local/firecrawl-canary/verification.json` e arquivos
adjacentes. Operação em `.catalogo-local/firecrawl-canary.mjs`, ações separadas
baseline/authorize/prepare/enqueue/acquire/replay/review/finish/final; acquire
possui marcador exclusivo e não se repete após tentativa. Não executar esses
passos cegamente: o checkpoint atual já está concluído e reconciliado.

Gates técnicos C: full18:08:50.099Z895/8skip,81,56,243; dois testes A acrescentados
depois, focais364/lint/sintaxe PASS sem mudança de produto; SQL/Storage C44+B38+
originais27 e duas revisões independentes PASS. Auditoria coletor0; advisories
backend7/frontend8 preexistentes. Detalhes em `etapa3-coordenador-implementacao.md`.

Próximo trabalho: retomar etapa4 com essa via operacional, preservar evidências e
resolver documentos técnicos representativos/autorização de cada fonte. A ponte
rawHtml→parser e os demais conectores não foram implicitamente entregues por C.
