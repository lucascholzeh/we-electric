# Revisão funcional independente da ponte PDF

Data: 19/11/2026. Resultado da revisão estática: **PASS**, sem findings CRITICAL/IMPORTANT no escopo delimitado.

Escopo: contrato fechado `etapa4-firecrawl-pdf-contrato.md`, `src/catalogo/extraction/firecrawlPdf.js`, `src/catalogo/firecrawlPdfRepository.js`, migration aditiva `20261119132343_catalogo_firecrawl_pdf.sql`, integração em `src/catalogo/runtime.js`/`scripts/catalogo-local.mjs` e testes unitários da ponte. Dependências existentes foram lidas para conferir contratos, sem alterações. Aplicadas as checklists locais `orchestrator` e `pr-review`; a revisão de segurança é independente.

## Evidência de leitura

- A entrada recupera exclusivamente `$.data.rawHtml` de resposta C v2, após replay autorizado no enqueue e leitura protegida no worker. A receita confere o endpoint, pedido fechado, status exatos, MIME, URLs normalizadas, inventário de fichas, caminho B, tamanho e hash. Base64 é validado linearmente antes da alocação binária e recodificado para conferir representação canônica. A assinatura usa comparação de bytes `Buffer.equals` com `%PDF-`, incluindo rejeição de bytes com bit alto.
- As chaves canônicas incluem formato e encoding, distinguindo a ponte HTML. O manifesto atribui fonte/URL/termos ao fabricante e conserva fornecedor, endpoint e grant; os registros preservam aquisição original, proveniência incompleta e metadados documentais nulos.
- O runner padrão reutiliza o parser isolado aprovado e confere o descriptor antes e depois. O resultado e o envelope completo são validados antes do primeiro registro de derivação; o parser executa fora de transação. O envelope persistido vincula resposta, derivado, chave e descriptor ao resultado PDF, sob limite integral de 16 MiB.
- O repository serializa a mesma extração por advisory lock. Cada fase autorizada abre sua própria transação, chama o registrar antes e depois da operação e mantém a autorização durante Storage/registro. O SQL chama `lock_response_authorization` antes dos locks da tarefa/run/tentativa de extração e revalida lease, cadeia B, fontes, termos, grant e runs de criação.
- A derivação e o manifesto são registrados atomicamente. Uploads usam `putImmutable`. Reexecução após upload sem commit recalcula os mesmos bytes e caminhos; reconstituição de objetos ausentes conserva IDs existentes. Ausência/corrupção da resposta bloqueia inclusive reuso. Reuso íntegro confere manifesto, hashes/tamanhos dos objetos, envelope canônico, descriptor e resultado sem executar novo parser. Conflitos não são sobrescritos.
- A migration é aditiva, inclui FKs, unicidade do derivado, RLS, proteção append-only e registrar próprio. As guardas existentes da ponte HTML e do PDF original não são substituídas. O fluxo não grava candidatos, identidades, observações ou gold.
- A CLI carrega o repository PDF para enqueue/extração, o Storage privado local e o runtime correspondente. O dispatch seleciona `firecrawl_pdf`, preserva códigos PDF/limites/imagem aprovados e encerra a tentativa com operação exigida `extract`. O teste de dispatch exercita esse contrato com erros do runner.

## Validação e limites

O revisor leu os testes de receita, rejeições, resultado/envelope, parser antes de derivação, reuso, recuperação e dispatch. Não executou testes, consultas, migrations, parser, acesso à rede, chamadas pagas ou operação principal. Nenhuma execução informada por outro agente foi tratada como medição própria.

**NOT VERIFIED nesta revisão:** aplicação e regressões da migration no banco descartável, permissões efetivas, concorrência real, revogação/expiração/cancelamento durante I/O/parser, recuperação real em Storage, envelope Toyota com parser isolado e reuso em outro run. Esses itens exigem as evidências do verificador antes da operação principal. Este PASS é de revisão funcional estática, não substitui os critérios operacionais do contrato nem a revisão de segurança.

## Findings

Nenhum finding acionável no escopo revisado.

## Rechecagem limitada antes da operação principal

Em 19/11/2026, resultado **PASS**, sem novo finding CRITICAL/IMPORTANT. Foram lidos somente os deltas de correção, seus testes, a evidência real do verificador e o operador `.catalogo-local/firecrawl-pdf-operation.mjs`. Não foram repetidos testes, parser, consultas, chamadas de rede ou aplicação de migration pelo revisor.

- O SQL exige agora reserva C2 com `unit_kind=request`, versão 2 e `paid_requests.context` igual ao contexto capturado. Isso rejeita um envelope B com forma v2 sustentado apenas por reserva legada de página, sem consultar cobrança/saldo para validar conteúdo.
- A recuperação confere SHA/tamanho do envelope reconstruído contra o filho registrado antes de qualquer upload, novamente dentro de cada fase autorizada. O teste novo usa resultado diferente, estruturalmente válido, e exige `EXTRACTION_CONFLICT` sem novas gravações. Os caminhos de primeira extração e reuso íntegro conservam seus contratos.
- O arquivo `.catalogo-local/firecrawl-pdf/verification.json`, lido pelo revisor, registra **PASS** em `2026-11-19T13:38:32.720Z`, 31 verificações, `principalUnchanged=true`, limpeza do banco/objetos de fixture e zero chamadas externas/pagas. Os valores medidos são PDF de 1.666.612 bytes, SHA `4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9`, 12 páginas e 4.121 itens. A evidência inclui parser isolado real, concorrência, recuperação, cancelamento/revogação e uso de logins restritos com Storage privado; os rótulos de verificações foram conferidos no JSON, sem nova execução pelo revisor.
- O SHA-256 da migration 12 foi calculado por leitura local e coincide com a evidência: `152829e13901b07605331fe55b55f43f25b77f2d1f8ede3774060884d2334275`. As onze migrations anteriores não são alteradas pelo delta.
- O operador principal aceita somente `baseline`/`run` e chama a CLI somente para enqueue PDF e extração. Confere baseline de onze migrations instaladas, doze arquivos SQL, 27 artefatos/objetos, 5.217 candidatos e duas reservas reconciliadas de um crédito. O owner permanece somente leitura; os arquivos locais de credenciais e destinos são validados. Após a aplicação separada da migration aditiva, confere preservação do histórico anterior, arquivos, tabelas protegidas, estado pago, artefatos/objetos antigos e acréscimo exato de dois artefatos/objetos. A segunda extração usa outro run, exige `reused=true`, conserva IDs/hashes e não acrescenta objetos.

O revisor libera o gate **funcional deste escopo** para a aplicação da migration 12 e operação principal sequencial. A execução principal e seus resultados continuam NOT VERIFIED neste ponto. Os 273 testes aprovados foram informados pela sessão principal; o full estava em andamento e não é declarado PASS por este relatório. A revisão de segurança e o quality gate final continuam independentes.
