# Revisão de segurança — ponte offline Firecrawl HTML

Data: 2026-11-17. Estado: **PASS da revisão de segurança delimitada**, após
conferência do delta final e evidência real. Nenhum achado CRITICAL/HIGH aberto
no escopo revisado. Este parecer não atesta aplicação no principal nem substitui
o Harness full e fechamento integrado pelo root.

Revisão independente, sem editar implementação, com contrato
`etapa4-firecrawl-html-contrato.md` e skills Security, Supabase e Postgres.
Escopo: `firecrawlHtml.js`, `firecrawlHtmlRepository.js`, décima migration
`20261117124303_catalogo_firecrawl_html.sql`, integração runtime/CLI e verificador.
Não refaz pesquisa de licença nem reviews B/C. Não houve acesso a produção,
POST externo, uso de credencial Firecrawl, aquisição ou consumo de créditos.

## Controles conferidos

- A entrada CLI recebe somente UUID da resposta e runKey. Payload, JSONPath,
  receita, options e identidades são fechados; SQL recompõe ambos os hashes e o
  descriptor fixo. A allowlist de URL é offline e não resolve DNS.
- Antes da leitura do corpo, replay B no enqueue e função SQL na execução
  revalidam a cadeia de fontes, termos, grant, resposta/intent/acquisition e
  versão 2. `lock_response_authorization` precede locks da tarefa/run/attempt
  de extração. Dados de metadata não concedem autorização.
- O parser recebe somente bytes UTF-8 de `$.data.rawHtml`, sem trim/reparo;
  tipos, status HTTP/upstream, contentType, URLs, vazio/surrogates e limite de
  50 MiB são validados. O envelope completo tem teto de 16 MiB.
- Derivado e extraction mantêm alvo/fornecedor distintos, parent correto,
  provenance incompleta, termos herdados, datas editoriais nulas e acquired_at
  da resposta. Não há escrita em candidatos, silver ou gold.
- A função de registro fica em schema privado, SECURITY DEFINER, search_path
  vazio e EXECUTE somente ingest. Tabela com RLS, SELECT ingest/reviewer,
  escrita revogada e trigger append-only. Triggers invoker impedem inherited
  INSERT em artefatos protegidos fora do registrador.
- O host usa advisory lock por extractionKey e Storage imutável. O parser roda
  fora da transação; nova autorização e lease válidos são exigidos antes de
  upload/registro e novamente antes do COMMIT. Reuso também lê raw autorizado;
  raw ausente/corrompido não produz recuperação por rede.
- Identidade de imagem/build é fixa e conferida antes/depois do runner;
  runner existente usa `--pull never`, rede none, filesystem somente leitura,
  usuário sem privilégios, 512 MiB, 1 CPU e deadline de 120 segundos.

## Evidência independente já executada

`node node_modules/vitest/vitest.mjs run src/catalogo/extraction/firecrawlHtml.test.js`:
**46/46 PASS** em 2026-11-17.

Após o delta final, nova execução independente de ponte + runtime: **125/125
PASS**, e CLI: **16/16 PASS**. A expansão de SAFE_CODES mantém somente os códigos
fechados HTML_ENCODING/HTML_LIMIT/HTML_INVALID, sem expor mensagens do runner.

Teste SQL próprio aplicou as dez migrations em banco descartável de nome aleatório,
reutilizando somente os roles já instalados. Conectou com login ingest restrito e
role operacional; não leu nem escreveu corpos no Storage. Resultado:

- INSERT direto com pai response: recusado com SQLSTATE 23514.
- INSERT direto com pai derived presente no manifesto: recusado com 23514.
- INSERT direto sob prefixo firecrawl-html: recusado com 23514.
- RLS ativa; ingest/reviewer sem INSERT no manifesto; anon sem EXECUTE no
  registrador: PASS.
- UPDATE do manifesto pelo owner: recusado pelo trigger append-only, 23514.
- Banco descartável removido no finally; nenhuma alteração de dados/esquema no
  principal foi realizada por esta revisão.

Consulta independente somente leitura no principal confirmou: 9 migrations,
18 artifacts, 5.215 candidates, 0 vehicles, 0 observations, 0 gold e 0 bancos
descartáveis remanescentes desta revisão.

## Limites explícitos

SQL garante vínculos e autorização; não lê Storage nem prova que HTML/resultado
correspondem aos bytes. Essas verificações permanecem no host sob transação.

O INSERT operacional genérico pré-existente continua permitindo um descendente
genérico após o filho extraction, inclusive declaração própria de provenance.
O trigger novo fecha response → derived e derived → extraction registrados;
não implementa política geral de descendência. Teste próprio confirmou esse
limite. Não foi identificado consumidor novo que aceite tal descendente como
autorização ou evidência oficial; portanto é limite pré-existente fora do escopo,
sem achado bloqueante desta ponte.

## Delta final e evidência integrada conferidos

A falha funcional comunicada ao root no verificador novo (nomes de tabelas
semânticas inexistentes, 42P01) foi corrigida para silver.candidates,
silver.vehicles e gold.vehicles. O núcleo JS/repository/migration e CLI permaneceram
com os hashes revisados; runtime acrescentou somente os três códigos HTML
fechados e testes correspondentes.

Foi lida e conferida `.catalogo-local/firecrawl-html/verification.json`, emitida
pelo executor em **2026-11-17T13:10:31.013Z**, com **18 checks PASS**. Não é uma
segunda execução independente do verificador: esta revisão conferiu o script,
o resultado, todos os dez hashes de migration e os dois hashes de manifestos de
imagem contra os arquivos atuais. A evidência cobre:

- Dez migrations no banco descartável, logins restritos, grants/RLS e guardas.
- Container aprovado em duas execuções determinísticas; HTML de 350.684 bytes,
  349.525 unidades UTF-16, SHA-256
  `2aea702eb7a9f19767b70b467e861f1c93242ce703de33715b92b4f88c8fb5e8`,
  10.197 nós e 482 links, com localizadores conferidos no derivado.
- Concorrência, reuso entre runs sem novo parser, quedas em upload/SQL,
  recuperação de objetos ausentes e recusa de raw/derived/child corrompidos.
- Lease expirado antes do acesso e durante upload; revogação de alvo,
  fornecedor e grant antes/durante parsing; locks impedem revogação durante
  upload; cancelamentos de capture run, extract run e tarefa impedem o filho.
- Finalização extract sem aquisição/efeito semântico/contábil, zero chamadas
  externas e zero chamadas pagas. Principal permaneceu com nove migrations;
  snapshot principal inalterado. Banco descartável e 49 paths próprios foram
  limpos; históricos e imagens preservados.

## Hashes finais abrangidos

| Arquivo | SHA-256 |
| --- | --- |
| `extraction/firecrawlHtml.js` | `fbfd9dd51743bbb3a4b05337897eb2cdf96b1fa6c25df40c0a7c4c45fa307004` |
| `firecrawlHtmlRepository.js` | `4c4eefe0d4fac1ddfdf5cfcf9934f3d48ee044b0ebdfc2caa264fa329814287e` |
| `20261117124303_catalogo_firecrawl_html.sql` | `857a178c65c3ae17f0458349a19728d5b66759b72d0d0b88f15be9494377172d` |
| `runtime.js` | `60091686169bab500a1bf8d295db52cf8f4ac173a98216613c017095ac6b5139` |
| `scripts/catalogo-local.mjs` | `e7b17766e507d38dcb019fd3406d7fcd9452ad42a1488c8ae01f08a94734f162` |
| `scripts/verify-catalogo-firecrawl-html.mjs` | `9a3bc5d9bb493d4c343caace2b82a08f16627b042ab8f051f1a42fb5b3a78b59` |
