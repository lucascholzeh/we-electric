# Etapa 4 — revisão independente da extração bruta

2026-11-03. **PASS no recorte de estrutura e preservação bruta revisado**, sem bloqueador identificado. Não é gate da etapa 4, certificação do conteúdo automotivo ou aprovação de publicação. Harness, segurança do isolamento e execução dos testes têm evidências próprias.

Revisão por leitura de `workbook.js`, `worker.mjs`, `isolatedRunner.js`, `workbook.test.js`, `verify-catalogo-parser.mjs` e do JSON `.catalogo-local/evidence/etapa4-workbooks.json`. Nenhuma planilha foi interpretada no host por esta revisão; nenhum teste foi repetido, fonte externa consultada ou configuração/banco acessado. Referência: [contrato inicial](etapa4-extracao.md).

## Resultado observado

O JSON identifica SheetJS **0.20.3**, hash SHA-256 e tamanho de cada entrada, hash da saída e procedência incompleta. Os números abaixo são os reportados pelo parser isolado, não uma contagem independente dos XMLs internos ou dos documentos oficiais.

| Arquivo local | Bytes | Abas reportadas | Intervalo | Células |
|---|---:|---|---|---:|
| `Tabela_PBEV_2023_convertida.xlsx` | 106.979 | 1: `Sheet1` | A1:AB953 | 26.655 |
| `Tabela_PBEV_2024_convertida.xlsx` | 140.825 | 1: `Sheet1` | A1:AB1194 | 33.432 |
| `Tabela_PBEV_2025_convertida.xlsx` | 107.509 | 1: `Sheet1` | A1:AB894 | 25.032 |
| `Tabela_PBEV_2026_convertida.xlsx` | 107.992 | 1: `Tabela` | A1:AB762 | 21.313 |

Total: **106.432 células**. Todos os índices de aba são zero. As doze primeiras células de cada arquivo estão na linha 1, colunas 1–12, endereços A1:L1, tipo texto e formato `General`: `Categoria`, `Marca`, `Modelo`, `Versão`, `Motor`, `Tipo Propulsão`, `Transmissão`, `Ar Cond.`, `Direção`, `Combustível`, `NMOG+NOx`, `CO`. Nomes e acentos estão preservados; nenhuma coluna foi promovida a classificação normalizada.

O registro de repetição corresponde ao arquivo 2023: hash de entrada `584ce92296f5650409dc6225af0d48b11130da7ffcb06a5f3faddee41db8ff3c`, saída `91219289fdd717505dbad26fb3baca64779543868e9a9812bda66d378c690c47`, `repeated: true`. Não extrapolar determinismo executado para quatro repetições independentes.

## Conformidade e limites

- O código percorre `SheetNames`, preserva abas vazias/ocultas, mesclas e offsets; ordena células por linha/coluna. Não filtra marca, elimina linhas repetidas, preenche mesclas ou escolhe somente a primeira aba. Há fixtures sintéticas específicas para esses comportamentos.
- `cellFormula`, `cellText`, `cellNF` e `sheetStubs` estão habilitados; `cellDates` está desabilitado. A saída separa valor, fórmula, apresentação e formato numérico. As fixtures verificam cache `84`/fórmula `D3*2`, booleano falso, serial `45000`/`yyyy-mm-dd`, zero, erro, stub e ausência. Isto descreve código e testes revisados; o JSON real amostrado não contém fórmulas/datas que permitam essa confirmação nos quatro arquivos.
- Não há inferência de ano-modelo, resolução de identidade, conversão de `km/le`/`MJ/km` ou classificação de híbrido. O resultado contém células, não observações silver. O runner confere hash/tamanho e estrutura antes de devolver sucesso; falhas são exceções/códigos, equivalentes à rejeição prevista no contrato.
- O relatório usa `artifactKind: derived_workbook` como rótulo local e `provenanceStatus: incomplete`; não é valor para inserir diretamente em `bronze.artifacts.kind`. Um futuro adaptador usará `derived` e pai documentado conforme o contrato. Não existe escrita no banco neste recorte.

A evidência retém **somente as primeiras doze células por aba**, além de contagens/hashes. Portanto não sustenta revisão dos cabeçalhos M1:AB1, valores de veículos, notas internas, combustível/ciclo/unidades ou perdas ocorridas na conversão anterior para XLSX. Originais oficiais, vínculo de derivação e cotejo independente continuam pendentes. Leitura real pelo parser já ocorreu; a validação de fidelidade por sentinelas internas ainda não.

Antes da normalização, selecionar células de dados/legendas e seus localizadores na saída isolada, documentar os contextos e revisar os vínculos de origem. Normalização, consolidação, comparação entre edições e aprovação da etapa 4 permanecem pendentes.
