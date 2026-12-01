# Etapa 4 — contrato inicial de extração INMETRO

2026-11-03. Recorte executável: documento local → extração bruta isolada → candidato à revisão. Não encerra a etapa 4: normalizador, consolidação, resolução de identidades, HTML/PDF/OCR e fixtures reais representativas continuam pendentes. Firecrawl pago permanece suspenso. Sem novas pesquisas de fontes.

## Entrada e saída

O coordenador recebe caminho explícito e manifesto; calcula SHA-256 dos bytes efetivamente entregues ao parser e verifica o tamanho. Não importa `config`, `logger`, `.env`, clientes de rede ou banco. O parser usa exclusivamente SheetJS **0.20.3** em container sem rede, credenciais ou montagem do workspace, entrada somente leitura, root somente leitura, capabilities removidas, 512 MiB, 1 CPU e prazo de 120 segundos. Documento: máximo 50 MiB. Limites iniciais adicionais: 100 abas, 1.000.000 posições/células examinadas no total e saída UTF-8 de 16 MiB; excesso produz diagnóstico, nunca sucesso truncado. Esses limites são locais, não características do INMETRO.

Interface lógica mínima (nomes podem acompanhar o adaptador):

```text
artifact: { sha256, byteLength, originalFilename, sourceKey,
            kind, provenanceStatus, parentArtifactId,
            sourceUrl?, edition?, documentDate?, publishedAt? }
extraction: { schemaVersion, parser: { name, version },
              status: complete | rejected, sheets[], diagnostics[] }
sheet: { sheetIndex, name, hidden, declaredRange, merges[], cells[] }
cell: { sheetIndex, sheet, row, column, address, type, value,
        formula?, formatted?, numberFormat? }
diagnostic: { code, message, sheetIndex?, address? }
```

`sheetIndex` começa em zero; linha/coluna começam em um; `address` é A1; `sheet` conserva nome exato. Preservar ordem e todas as abas, inclusive ocultas/vazias; intervalos declarados e mesclados não autorizam preencher células por propagação. Enumerar células presentes sem fabricar milhões de vazios. Ausência de célula difere de célula existente sem valor; serializar esta última com `value: null` e tipo original. Conservar texto literal, número, booleano, erro e fórmulas com seus valores em cache quando presentes; não avaliar fórmulas nem buscar vínculos externos. Datas numéricas permanecem números com formato preservado. O arquivo integral é a referência para propriedades não representadas no JSON.

O envelope é candidato à revisão, não ficha de veículo. Identificação estável da extração: hash do documento + versões do parser/contrato; da célula: hash + índice da aba + endereço. Mesmos bytes sob aquisições diferentes conservam seus manifestos. Metadados de execução ficam separados do conteúdo determinístico; falha não substitui uma extração anterior válida.

## Procedência e interpretação

Os arquivos `Tabela_PBEV_2023_convertida.xlsx` até `Tabela_PBEV_2026_convertida.xlsx` são **derivados locais**, `provenanceStatus: incomplete`, com origem oficial ainda não vinculada. Nome/ano do arquivo não comprovam edição nem ano-modelo. Não inventar URL, datas ou pai. Guardar rótulos declarados separadamente de metadados confirmados.

O DDL vigente exige `parent_id` para `derived`/`extraction`/`ocr`. Portanto um derivado sem pai permanece no envelope local, pendente de vinculação; não o reclassificar como original, criar autorreferência ou alterar o schema para esta primeira entrega. Após vínculo documentado, a extração referencia seu workbook pai. Evidência futura aponta ao artefato do workbook, `locator_kind: cell`, localizador JSON textual com índice/nome da aba, linha, coluna e endereço. Cabeçalhos/legendas usados na interpretação precisam dos próprios localizadores.

O adaptador inicial não atribui `subject_id`, ano-modelo, combustível, motorização, unidade normalizada ou estado confirmado. Campos desconhecidos permanecem pendentes. O normalizador posterior preservará original/unidade/ciclo/combustível/modo/cenário, cada um com evidência; `km/le` nunca vira `km/kWh`; `MJ/km` não implica consumo elétrico, especialmente em híbridos. Colunas repetidas de `km/l` não podem ser escolhidas por preferência/posição sem cabeçalho contextual. Ausente, zero, erro e não aplicável não são equivalentes. Sem fusão por nome semelhante, deduplicação de versões/linhas, fallback entre edições ou publicação automática. Extração parcial não apaga confirmado.

## Aceitação verificável

| Fixture/estímulo | Resultado obrigatório |
|---|---|
| Sintética com abas `Dados`, `Notas` oculta e `Vazia`; dados iniciam em C4, cabeçalho mesclado C2:D2 | Três abas na ordem; célula C4 permanece linha 4/coluna 3; mescla preservada sem cópia do conteúdo; aba vazia presente. |
| C4 contém texto `12,3 km/le`; D4 número zero; E4 ausente; F4 fórmula com cache; G4 erro; H4 data serial formatada | Texto literal, zero, ausência, fórmula/cache, erro e serial/formato distintos; nenhuma avaliação/conversão. |
| Duas linhas com modelo/versão iguais e transmissão diferente; arquivo chamado `Tabela_PBEV_2026_convertida.xlsx`, sem coluna ano-modelo | Ambas preservadas com localizadores diferentes; nenhum UUID/fusão/ano-modelo inferido; procedência incompleta. |
| Cabeçalhos em várias linhas, repetidos no meio da aba; `km/l`, `km/le`, `MJ/km`, gasolina/etanol e nota de híbrido | Todas as células preservadas; nenhum combustível escolhido, valor convertido ou híbrido classificado por disponibilidade de colunas. |
| Reexecução dos mesmos bytes; cópia com uma célula alterada | Conteúdo determinístico igual na primeira; hash e identidade de extração diferentes na segunda; anterior preservada. |
| Hash/tamanho divergente, arquivo inválido, teto excedido, timeout ou saída inválida/excessiva | Rejeição identificável; nenhum candidato de sucesso parcial, escrita silver/gold ou alteração do ativo. |

Fixtures sintéticas não comprovam fidelidade das quatro planilhas reais. Layout, contagens e células sentinela reais estão **pendentes de inspeção com SheetJS 0.20.3 no parser isolado**. Registrar depois hashes, todas as abas/contagens e sentinelas verificadas contra cada workbook; sem declarar essa validação por nomes de arquivos ou pelo carregador legado.

Base: [plano aprovado](plano-oficial.md), [contrato de dados](etapa2-contrato-dados.md), [fontes](etapa3-fontes.md), `src/inmetro/xlsxLoader.js` e migration `20261028025147_catalogo_foundation.sql` (bronze/silver). Esta revisão não executou workbook, parser, banco ou configuração da aplicação.
