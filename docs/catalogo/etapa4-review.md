# Etapa 4 — revisão independente do recorte XLSX bruto

2026-11-03. **Veredito: APPROVE no recorte revisado.** Zero findings CRITICAL ou IMPORTANT. A aprovação cobre extração estrutural bruta, coordenação do parser isolado e compatibilidade da troca de SheetJS; não encerra a etapa 4 nem aprova normalização, procedência, conteúdo automotivo ou publicação.

Revisão independente por leitura, seguindo `.claude/agents/reviewer.md`, `.claude/agents/tester.md`, as skills locais `pr-review`/`testing` e `.claude/memory/patterns.md`. Nenhum código de implementação ou teste foi alterado. Sem chamadas externas, coleta paga, `.env`, banco ou execução do loader legado.

## Escopo e arquivos lidos

Árvore de trabalho atual: arquivos novos do parser e trecho SheetJS de `git diff -- we-electric-data/package.json we-electric-data/package-lock.json`. O diff agregado contém mudanças anteriores de outras etapas; elas não são aprovadas por este parecer.

Onze arquivos lidos integralmente:

- `we-electric-data/src/catalogo/extraction/workbook.js`
- `we-electric-data/src/catalogo/extraction/worker.mjs`
- `we-electric-data/src/catalogo/extraction/isolatedRunner.js`
- `we-electric-data/src/catalogo/extraction/workbook.test.js`
- `we-electric-data/src/catalogo/extraction/isolatedRunner.test.js`
- `we-electric-data/scripts/build-catalogo-parser.mjs`
- `we-electric-data/scripts/verify-catalogo-parser.mjs`
- `we-electric-data/containers/catalogo-parser/Dockerfile`
- `we-electric-data/src/inmetro/sheetjsCompatibility.test.js`
- `we-electric-data/package.json`
- `we-electric-data/src/inmetro/xlsxLoader.js` — consumidor direto existente, somente leitura.

No lockfile, revisados o diff e o registro de `xlsx`, sua URL, versão e integridade; não foi feita revisão integral de todas as dependências. Critérios comparados com `etapa4-extracao.md` e `etapa4-isolamento.md`. Consultados `etapa4-sheetjs.md`, `etapa4-qualidade-bruta.md`, manifesto da imagem e as duas evidências locais de integração.

## Findings

| Severidade | Arquivo:linha | Problema | Cenário concreto | Sugestão |
|---|---|---|---|---|
| — | — | Nenhum bloqueador concreto identificado no recorte. | — | — |

## Avaliação dos critérios

- **Corretude:** percorre todas as abas em ordem; preserva nomes, ocultação, mesclas, coordenadas e células presentes. Diferencia zero, falso, texto, erro, stub, ausência, fórmula/cache e serial de data/formato. Não há preenchimento de mesclas, avaliação de fórmulas, fusão de linhas ou conversão de unidades. Limites excedidos lançam erro em vez de retornar extração truncada.
- **Arquitetura:** o coordenador não importa SheetJS, configuração, logger, rede ou banco. Copia o Buffer antes do primeiro `await`, identifica os bytes entregues e valida versão, hash, tamanho e coordenadas no retorno. A API deste bloco devolve extração bruta; manifesto de procedência e persistência bronze continuam responsabilidade da integração posterior.
- **Qualidade e manutenção:** códigos de diagnóstico permitidos são explícitos; stderr arbitrário não é devolvido. Construção e verificação usam os mesmos argumentos de execução. Limpeza tenta remover o container exato e o diretório temporário verificado, propagando falha de limpeza.
- **Desempenho:** entrada, recursos do container, prazo e streams de saída têm limites explícitos. Enumeração não fabrica posições vazias. A área declarada também é limitada, portanto planilha muito esparsa com intervalo amplo pode ser recusada por política, sem ser apresentada como extração completa.
- **Compatibilidade:** pacote e lock fixam a distribuição 0.20.3 e a integridade esperada. O teste sintético usa o import ESM e as APIs `read`/`sheet_to_json` utilizadas pelo consumidor legado, sem carregar o logger/configuração deste. O legado não foi convertido para usar o novo runner por esta mudança.
- **Cobertura proporcional:** os 20 casos dos três arquivos de teste cobrem preservação bruta, tipos, hash/determinismo, rejeições, limites de streams/prazo, argumentos fixos, ambiente e contrato de retorno. As asserções centrais de versão/distribuição e de extração falhariam sem a mudança. As evidências reais complementam os mocks do processo Docker.

**Checklist:** Correctness ☑ · Architecture ☑ · Quality ☑ · Performance ☑ · Compatibility ☑ · Maintainability ☑ · Testes cobrem os critérios do recorte ☑.

## Evidência de testes inspecionada

Não foram escritos novos testes nem repetidos Harness full ou integração: nenhum finding concreto justificou repetir as execuções já concluídas. Os resultados abaixo foram lidos dos registros persistidos; não são execuções próprias desta revisão.

`.claude/observability/state/last-validation.json`, `2026-11-03T18:49:57.553Z`, comando informado `node .claude/tools/validate.mjs --level full`, registra `status: pass`:

```text
PASS backend: 7 arquivos / 81 testes
PASS frontend: 4 arquivos / 56 testes; vite build OK
PASS coletor: 18 arquivos / 436 testes; 8 skipped
PASS Harness: 243 testes; 0 falhas
PASS secrets, syntax e lint dos três apps
PASS audit do coletor: found 0 vulnerabilities
WARN audit backend: 7 vulnerabilities (1 moderate, 5 high, 1 critical)
WARN audit frontend: 8 vulnerabilities (1 moderate, 7 high)
```

Os WARN de auditoria dos outros apps permanecem visíveis; o PASS do Harness não os transforma em ausência de vulnerabilidades. Os oito skips também permanecem skips.

`.catalogo-local/evidence/etapa4-isolamento.json` referencia a imagem principal `sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce`, igual ao manifesto atual. Registra três probes reais: controles, timeout reduzido de 2 segundos pelo mesmo executor e saída acima de 16 MiB; também rejeição de entrada excessiva e documento inválido. A revisão específica de segurança tem parecer separado.

`.catalogo-local/evidence/etapa4-workbooks.json` registra quatro XLSX derivados, 106.432 células no total e repetição idêntica do primeiro workbook com mutação posterior do Buffer do chamador ignorada. Essa evidência sustenta leitura estrutural no isolamento e determinismo executado para o primeiro arquivo. As amostras são somente as primeiras doze células por aba; não demonstram fidelidade integral do conteúdo nem quatro repetições independentes.

## Limites e fora do escopo

API/DB, SQL e pipeline completo continuam NOT VERIFIED por esta revisão. O aviso genérico do Harness sobre Docker não cobre a integração registrada separadamente nos dois JSONs locais. Não houve execução independente dos probes aqui.

A inspeção de fidelidade dos dados reais e vínculos de origem está detalhada em `etapa4-qualidade-bruta.md`. O contrato inicial ainda contém a nota histórica de inspeção real pendente; os registros posteriores comprovam leitura estrutural, enquanto cotejo por sentinelas internas continua pendente. Não interpretar aquela leitura como aprovação dos valores.

Normalização, identidade, manifesto de aquisição completo, vínculo do derivado ao pai oficial, persistência bronze/silver, PDF/HTML/OCR, consolidação e publicação permanecem pendentes. Nenhuma ausência desses blocos é tratada como implementação concluída neste APPROVE limitado.
