# Implementação da ponte offline Firecrawl para PDF

Implementação preparada em 19/11/2026 conforme o [contrato fechado](etapa4-firecrawl-pdf-contrato.md). Este registro descreve código e testes unitários executados; a integração descartável, as revisões independentes, o Harness completo e a operação no principal continuam pendentes nesta entrega do implementador.

## Fluxo implementado

`firecrawl-pdf-enqueue <responseArtifactId> <runKey>` prepara somente uma resposta B concluída, vinculada ao contexto imutável de um pedido C v2, e enfileira uma tarefa `extract` com `format=firecrawl_pdf`. O comando `extract <runId> 1` existente despacha a ponte PDF e termina a tarefa com operação exigida `extract`. O descriptor vem de `loadApprovedExtractor`, com PDF.js 6.5.438, imagem e build aprovados no contrato; as opções são vazias no payload.

O host lê o objeto privado B sob autorização, confere tamanho/SHA, endpoint e pedido fechado, HTTP 200, envelope JSON, MIME PDF, ambas as URLs e a ficha PDF no inventário local. Somente `$.data.rawHtml` fornece bytes. O decoder verifica o base64 canônico linearmente antes de alocar o binário, calcula o tamanho, decodifica uma vez, confere recodificação e exige os cinco bytes ASCII exatos `%PDF-` no offset zero. Não há navegação, download de URL contida no campo, reparo do campo ou parser remoto.

O parser isolado executa fora de transação e antes da primeira gravação de derivação. Seu resultado e o envelope completo são validados antes de registrar o PDF. Depois, uma fase autorizada grava o objeto PDF com `putImmutable` e registra derivado/manifesto atomicamente. Outra fase autorizada grava a extração. Essa separação conserva o ID do derivado e o caminho da extração se houver queda após o upload do filho.

Todas as fases, inclusive reuso, leem novamente a resposta B íntegra e autorizada. O SQL adquire os locks B originais antes dos locks da extração; revalida lease, token, grants, fontes, termos e cancelamentos antes de cada commit. A reserva deve ser `unit_kind=request`, `request_contract_version=2` e ter `paid_requests.context` idêntico ao contexto B. Cobrança e saldo não determinam a validade documental. O reuso verifica manifesto, hashes, tamanhos, descriptor, envelope e resultado sem executar o parser. Na reconstrução de objeto ausente, um resultado diferente do filho registrado falha antes de qualquer upload.

## Arquivos

- `we-electric-data/src/catalogo/extraction/firecrawlPdf.js`: receita, identidades, envelope, persistência e recuperação.
- `we-electric-data/src/catalogo/firecrawlPdfRepository.js`: login ingest restrito, lock da extração e fases transacionais autorizadas.
- `we-electric-data/src/catalogo/runtime.js` e `we-electric-data/scripts/catalogo-local.mjs`: novo comando e dispatch no worker existente.
- `we-electric-data/supabase/migrations/20261119132343_catalogo_firecrawl_pdf.sql`: migration aditiva 12, tabela append-only/RLS, guards de parent/caminhos e registrar privado `SECURITY DEFINER` com `search_path` vazio e EXECUTE somente ingest.
- `we-electric-data/scripts/verify-catalogo-firecrawl-pdf.mjs`: integração descartável preparada, com fixture C v2, Storage privado local, PDF sintético e resposta Toyota lida por replay autorizado.
- `firecrawlPdf.test.js`, `firecrawlPdfRepository.test.js` e testes CLI: cobertura da receita e das autorizações do host.

As onze migrations anteriores não foram editadas. Não foram alterados imagem, dependências, configuração legada, ponte HTML ou persistidor de PDF original.

## Evidência executada pelo implementador

No diretório `we-electric-data`:

```text
.\node_modules\.bin\supabase.cmd migration new --help
node scripts/create-local-migration.mjs catalogo_firecrawl_pdf
```

A CLI instalada 2.75.0 gerou `20261119132343_catalogo_firecrawl_pdf.sql`. Nenhuma migration foi aplicada pelo implementador.

```text
node --check scripts/verify-catalogo-firecrawl-pdf.mjs
node node_modules/eslint/bin/eslint.js src/catalogo/extraction/firecrawlPdf.js src/catalogo/extraction/firecrawlPdf.test.js src/catalogo/firecrawlPdfRepository.js src/catalogo/firecrawlPdfRepository.test.js src/catalogo/runtime.js scripts/catalogo-local.mjs scripts/catalogo-local.test.js scripts/verify-catalogo-firecrawl-pdf.mjs
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/firecrawlPdf.test.js src/catalogo/firecrawlPdfRepository.test.js src/catalogo/extraction/firecrawlHtml.test.js src/catalogo/extraction/persist.test.js src/catalogo/runtime.test.js scripts/catalogo-local.test.js
```

Resultado mais recente: sintaxe e ESLint sem erros; **6 arquivos, 273 testes PASS**. Os testes cobrem base64 canônico e rejeições de padding/bits/alfabeto/espaços/data URI, assinatura com high bits, limites, status, MIME, URLs/inventário, isolamento de identidade entre pontes, resultado/envelope, parser recusado antes da primeira derivação, reuso, resposta ausente/corrompida, objetos filhos ausentes/corrompidos, quedas, resultado divergente na recuperação, revogação durante o parser, controle transacional do repositório, diagnósticos no dispatch e CLI fechada. Houve uma primeira falha em cinco testes por URL dummy malformada; a fixture foi corrigida e as seis suítes foram reexecutadas com sucesso.

## Gates preparados e pendências

O verificador ainda **não foi executado** pelo implementador:

```text
node scripts/verify-catalogo-firecrawl-pdf.mjs
```

Ele cria um banco aleatório descartável, aplica as doze migrations somente ali, usa logins reais restritos e Storage loopback. Lê a resposta Toyota `db012e77-0b76-4eda-b473-e0233750b0b1` exclusivamente por B autorizado, confere os controles de resposta/campo do contrato e mede SHA/tamanho do PDF, páginas, itens e amostras com localizadores. Os valores binários e documentais medidos só devem ser registrados após a execução real.

Os cenários preparados incluem PDF sintético válido/inválido/truncado/encriptado/acima de 500 páginas; recusa de B v2 sustentado por reserva legada de páginas; RLS/grants/registro direto; identidade SQL; concorrência entre runs; falhas antes/depois de uploads; reconstrução preservando IDs; ausência/corrupção; lease expirado antes/durante parser e upload; grant/fontes/termos revogados; cancelamentos antes/durante parser e bloqueados pelos locks nos uploads; runs de criação cancelados; reuso em outro run; e comparação dos registros de crédito/C e estado semântico. O script bloqueia fetch externo e remove somente objetos de fixture que ele próprio acompanhou, preservando o principal, as migrations e os manifestos de imagem. Gera evidência privada em `.catalogo-local/firecrawl-pdf/verification.json` quando executado.

Permanecem pendentes: execução e eventual correção do verificador, Harness completo em checkpoint estável, review independente de código/segurança, regressões de integração B/C/HTML/PDF original e operação principal com baseline atualizado. Essa operação deve aplicar somente a migration 12, produzir dois artefatos/objetos novos, repetir em outro run como `reused` e demonstrar preservação de candidatos, veículos, observações, gold e contabilidade. O implementador não executou chamadas pagas nem mutações no principal.

Referências de segurança consultadas: [Supabase Database Functions](https://supabase.com/docs/guides/database/functions) e [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).
