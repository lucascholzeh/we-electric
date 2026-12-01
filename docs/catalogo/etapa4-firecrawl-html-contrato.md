# Etapa 4 — ponte offline Firecrawl → HTML derivado → extração

Contrato HIGH, 2026-11-16. Próxima implementação delimitada; nenhuma rede externa,
chave Firecrawl, banco ou parser foi executado nesta análise. O canário C está fechado
com 1 crédito reconciliado. Este bloco não chama aquisição, reserva ou reconciliação.
Nove migrations imutáveis; revalidar autorizações INMETRO/fornecedor existentes, sem nova pesquisa de licença.

## Lacuna comprovada e arquitetura

`extraction/persist.js` e `ExtractionRepository` aceitam apenas original application/pdf;
`extractHtmlIsolated` está aprovado, mas não há persistência HTML. Não alargar o ramo PDF.
Criar módulo/repository específicos e ramo `format:'firecrawl_html'` em tarefas `extract`.
Reusar fila/lease, Storage privado imutável, replay B, validador e runner HTML existentes.
Uma tarefa produz dois artefatos: response → derived HTML → extraction JSON. Manifesto
relacional pequeno fixa a transformação; não criar biblioteca genérica de transformações.

## Entrada e identidade

CLI nova `firecrawl-html-enqueue <responseArtifactId> <runKey>`; execução pelo `extract`
existente. Não aceitar arquivo, URL, JSONPath, código, imagem, opções ou credencial livres.
Payload fechado: format, contractVersion=1, responseArtifactId, responseSha256,
bridgeKey, extractorDescriptor, options={} e extractionKey. O enqueue deriva tudo do
artefato/intent e manifesto aprovado; mesmos IDs/chaves com conteúdo diferente recusam.
bridgeKey=SHA256(canonical({version:1,responseArtifactId,responseSha256,field:'$.data.rawHtml'}));
extractionKey=SHA256(canonical({bridgeKey,extractorDescriptor,options:{}})). Não inclui run;
reuso entre runs preserva run_id do primeiro artefato, sem duplicação nem nova aquisição.
Obter contexto alvo/fornecedor do intent B; metadata sozinha não autoriza nem substitui
esse contexto. Identidade da resposta, versão2, intent completed e vínculos são obrigatórios.

## Leitura, validação e derivação

Antes de acessar corpo: replay B autorizado verifica Storage/bytes/SHA256/comprimento,
versão e vínculos, com as duas fontes e grant vigentes. Nenhum download de recuperação.
Exigir HTTP200, success=true, data objeto, metadata.statusCode 2xx/304 e contentType
text/html (parâmetros permitidos). sourceURL/url normalizadas devem coincidir com
context.target.url e allowlist local de host/caminho; esta checagem offline não faz DNS.
Selecionar exclusivamente `$.data.rawHtml`: string não vazia/não só whitespace,
sem surrogate UTF-16 isolado; codificar UTF-8 sem trim, normalização ou reparo adicional.
Limitar bytes UTF-8 a 50 MiB. Não passar envelope JSON, markdown, URL ou base64 ao parser.
Charset conflitante continua erro do parser HTML aprovado; nenhum conteúdo é executado.
Derivado: kind=derived, parent_id=response.id, source_id=target.sourceId,
source_url=target.url, usage_terms=target.usageTerms, provenance_status=incomplete,
media_type=text/html; edition/document_date/published_at nulos e acquired_at da resposta.
Manifesto guarda provider/source IDs/termos, grant, endpoint API, URL alvo, responseSHA,
JSONPath fixo, versão da receita, htmlSHA/byteLength/textLength. Assim a atribuição
ao alvo permanece distinta do fornecedor e não transforma derivado em original oficial.
Storage: `firecrawl-html/<bridgeKey>/<htmlSHA>.html`; bytes e caminho são imutáveis.

## Parser e extração durável

Descriptor HTML fechado usa imagem `sha256:4a6d56589a6ee2ea2b135f5cc5c6b942fa77f63dfb393cbef2c169a43f088a78`
e build `59556aef6f0cf4f643dc9c6f3ad98fbe08afb961be81be1576696720ad54d157`.
Verificar `validateHtmlManifest`, identidade fixa e descriptor antes/depois do runner.
Reusar `extractHtmlIsolated({bytes})`, sem build/pull, Cheerio/adapter/opções novos.
Saída é envelope canônico `{contractVersion:1,format:'firecrawl_html',extractionKey,
bridgeKey,responseArtifactId,responseSha256,derivedArtifactId,extractorDescriptor,result}`;
validar result por `validateHtmlResult` contra hash/bytes/textLength do derivado.
Envelope completo <=16 MiB; limite inclui o wrapper. Preservar 120s, 512MiB, 1CPU,
rede none e limites DOM existentes. Localizadores UTF-16 referem-se ao HTML derivado,
não aos offsets do JSON da resposta. Nenhuma URL extraída é resolvida ou acessada.
Artefato extraction: parent_id=derived.id, source/terms/url/provenance herdados dele,
JSON em `extractions/<derivedId>/<extractionKey>.json`; não criar candidatos/silver/gold.

## Autorização, SQL e recuperação

Gerar décima migration futura pelo CLI/helper aprovado: tabela append-only
`bronze.firecrawl_html_derivations` com bridge_key PK, response_artifact_id FK,
derived_artifact_id UNIQUE/FK, manifest JSONB fechado e creation_run_id FK.
Função privada `catalogo_ops.record_firecrawl_html(task,attempt,token,payload,mode,record)`
com modes check/derive/extract; SECURITY DEFINER, search_path vazio, EXECUTE só ingest.
RLS/SELECT ingest+reviewer; escrita da tabela somente pela função, nunca pública/API.
Validar parent/kinds, fontes/termos/grant/contexto/paths/provenance, chaves e lease/token;
derive grava artefato+manifesto atomicamente; extract grava filho correspondente.
SQL garante vínculos; host garante que bytes correspondem ao campo extraído e ao parser.
Não afirmar que SQL lê Storage nem ampliar grants existentes ou aceitar derived genérico.
Lock advisory exclusivo de extractionKey envolve retomada; transações de autorização
obtêm primeiro a cadeia original de B via lock_response_authorization, depois task/run/
attempt da extração. Não adquirir locks da tarefa de extração antes dos locks B.
Revalidar lease antes do commit; upload/finalização mantêm fontes/grant bloqueados.
Parser roda fora da transação; revogação/cancelamento durante parsing impede gravação.
Checar cadeia B e tarefa atual também para reuso; cancelamento de qualquer run bloqueia.
Após upload sem linha SQL, recomputar determinísticamente do raw/reexecutar parser local
e usar putImmutable; conflito de bytes nunca sobrescreve. Child completo íntegro retorna
reused sem runner. Objeto ausente pode ser refeito somente da resposta B ainda íntegra
e autorizada; raw ausente/corrompido recusa. Nenhuma recuperação chama o fornecedor.
Finalizar via finishTask com requiredRunOperation='extract'; retry local mantém identidade.
Contagem/estado da reserva paga e tentativa C não mudam durante toda a ponte.

## Evidência real, arquivos e aceites

Donor privado: `.catalogo-local/firecrawl-canary/replay.json`; execução lê o artefato
`4c321c3c-0109-4fe1-9fa2-dff3929f5ffa` no Storage, não confia nesse arquivo como autorização.
Envelope: 372383 bytes, SHA `c0b1d4084d8a7006b029f5cd664830d1638ec9a48f613bcec5ab37e72bc33d33`.
Campo local conferido: 349525 unidades UTF-16, 350684 bytes UTF-8,
SHA `2aea702eb7a9f19767b70b467e861f1c93242ce703de33715b92b4f88c8fb5e8`.
Criar `src/catalogo/extraction/firecrawlHtml.js`, testes e `src/catalogo/firecrawlHtmlRepository.js`;
ajustar somente integração em runtime/CLI e novo verificador `scripts/verify-catalogo-firecrawl-html.mjs`.
AC1: unitários validam tipos/status/URL/contentType, vazio/surrogates/limites e JSON não tratado como HTML.
AC2: integração SQL/Storage real sob ingest restrito prova FKs/grants, lease expirado,
concorrência, cancelamento e revogação de alvo/fornecedor/grant antes e durante gravação.
AC3: quedas em upload/SQL, bytes ausentes/corrompidos e repetição preservam identidade;
rede externa/paid adapters têm spies que falham se chamados: **zero POST externo**.
AC4: captura real no container aprovado produz extração durável determinística com
textos/links/localizadores conferidos; segundo uso íntegro reused, sem runner/cobrança.
AC5: snapshots preservam nove migrations/imagens, reserva charged1, 5215 candidatos e
zero veículos/observações/gold; em execução real, apenas dois artefatos/objetos novos.
Comandos em we-electric-data: `node node_modules/vitest/vitest.mjs run src/catalogo/extraction/firecrawlHtml.test.js`;
`node scripts/verify-catalogo-firecrawl-html.mjs`, regressões B/C/PDF/HTML, Harness full e reviews independentes.
Primeira ação: módulos/fixtures e migration posterior; depois teste descartável e canário offline autorizado.
Entrega: índice HTML extraído com procedência incompleta; não fecha R09–R12, fabricante semântico ou piloto50.
