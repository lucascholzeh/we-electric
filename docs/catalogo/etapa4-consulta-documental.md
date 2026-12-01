# Consulta privada de ocorrências documentais

Na pasta `we-electric-data`, localizar uma ficha sem conhecer lote ou UUID:

```powershell
node scripts/catalogo-local.mjs documentary-search Fox volkswagen
node scripts/catalogo-local.mjs documentary-search Pulse fiat_stellantis
node scripts/catalogo-local.mjs documentary-search Fox - <nextAfterId>
node scripts/catalogo-local.mjs candidate-show <candidateId>
```

A busca lê literalmente `text` e `value` dos campos, sem distinguir maiúsculas. Aspas, `%` e `_` continuam caracteres literais. O filtro opcional `sourceKey` identifica a origem Bronze; ele não comprova uma marca canônica. Cada página contém até 50 ocorrências, ordenadas pelo UUID do candidato. Para continuar, repetir texto e fonte e informar `nextAfterId`. Cursor nulo encerra a paginação.

Antes de retornar rótulos, cada resultado passa pela inspeção e pelos controles atuais de `candidate-show`. Falha de autorização, aprovação ou execução bloqueia a resposta. São usados somente banco e Storage privados locais, com a configuração existente. A busca não altera candidatos, revisões ou dados canônicos.

`modelLabel` e `versionLabel` conservam texto, valor e estado de leitura quando esses campos documentam o rótulo. Rótulos ausentes, ano-modelo e mercado desconhecidos permanecem nulos. Versões próximas conservam UUIDs distintos. A inspeção por `candidate-show` mostra os campos completos: `text`, `value`, `context.unit`, `header`, `evidence` e `locator`; `latestReview` e `reviewFields` identificam as decisões registradas. Uma ocorrência documental continua sujeita à sua política de revisão; a consulta não promove fatos nem atribui identidade ao veículo.
## Revisão funcional e de segurança

**PASS funcional e de segurança na revisão estática.** A consulta usa parâmetros SQL vinculados, pesquisa literal em `text` e `value`, filtro de fonte e paginação de até 50 resultados por UUID.

**Achado corrigido.** A inspeção verifica os runs de criação de todos os fabricantes antes de expor rótulos, incluindo Chevrolet e BYD. Exige aquisição `acquire` para original nativo, `extract` para PDF derivado, `extract` para o envelope e `normalize` para o lote. Run ausente, cancelado ou com operação incompatível bloqueia inspeção e busca. Um run parcialmente falho pode conservar um artefato válido; a consulta não altera essa semântica. A checagem usa apenas leitura, sem novos privilégios ou bloqueios diretos. [Consulta](../../we-electric-data/src/catalogo/candidateRepository.js#L99) · [Inspeção](../../we-electric-data/src/catalogo/candidates/runtime.js#L104)
 
**Revisão estática dos testes — PASS.** O localizador da fixture permite concluir a inspeção positiva. Os 32 casos de Chevrolet/BYD distinguem UUID inválido, execução ausente, operação incorreta e cancelamento nas três etapas. Na regressão Fiat, 48 mutações exercitam as seis coordenadas do primeiro e do último item em branco de cada página. Os testes positivos continuam a percorrer e conferir todos os itens das duas fichas, incluindo 175 em branco. [Execuções](../../we-electric-data/src/catalogo/candidates/creationRuns.test.js) · [Fiat](../../we-electric-data/src/catalogo/extraction/fiatPdf.test.js)
