# Etapa 4 — lacuna e próximo bloco concreto

12/11/2026. Análise de contrato, sem pesquisa, testes, parser, banco ou alteração de produto.
Base: plano-oficial, retomada vigente, matriz-requisitos, contratos silver/PDF e código atual.
Os seis incrementos SQL instalados e seus gates permanecem aprovados; não serão reabertos.

## Decisão de avanço

**A etapa 4 integral ainda não pode ser aprovada.** O plano exige normalização/revisão
representativas e conectores com interpretação própria; não basta demonstrar o fluxo com PDF.
Também não exige completar o manifesto real50 antes da etapa5: essa quantidade pertence à8.
Separar essas duas afirmações evita tanto antecipar o piloto quanto dispensar implementação.

| Obrigação | Evidência existente | Lacuna que permanece |
|---|---|---|
| R08, extração isolada | XLSX/PDF/HTML bruto aprovados | OCR somente quando um documento necessário o exigir; não criar OCR preventivo |
| R09, INMETRO reproduzível | 3.799 candidatos XLSX puros; 1.416 PDF duráveis | XLSX ainda depende de caches locais e não integra depósito/staging/revisão operacional |
| R10, identidade | Revisão evidenciada existente; versões semelhantes separadas; promoção sintética testada | Falta evidência real versão+ano-modelo; mais uma interface de matching não cria essa evidência |
| R11, normalização | Política factual dos29 campos PDF, contextos e unidades separados | HTML é bruto; fabricantes não têm adaptadores semânticos representativos; atributos técnicos restantes não estão cobertos |
| R12, revisão | Defer/replay/conflito/correção SQL aprovados | Revisão de outros formatos pendente; integração com publicação pertence à5 |
| R22–R24, piloto | Nenhum veículo real promovido; gold0 | Cobertura50, amostra20, coleta autorizada e transferência pertencem à8; não contar ocorrências documentais como veículos |

FIPE e condições de retenção dos fabricantes continuam obrigações externas; não são
autorização para eliminar preços, fontes ou critérios do piloto. A evidência faltante também
impede validar os adaptadores representativos dessas fontes; esse ponto não migra todo para8.

## Bloco recomendado: entrada local XLSX até revisão privada

Entregar **os quatro XLSX já recebidos + seus brutos aprovados → depósito privado íntegro →
3.799 candidatos duráveis consultáveis e adiáveis**, preservando a falta do original oficial.
É trabalho previsto pelo plano (aceita planilhas locais), antecipado expressamente no contrato
silver em “O que entra depois”; resolve uma lacuna operacional, sem procurar nova fonte.
Não é nova normalização numérica: `adaptInmetroWorkbook` já faz a leitura lexical aprovada.

Alternativas: ampliar só rótulos PDF acrescentaria pouco ao acervo já consultável; criar
conectores fabricantes sem documentos utilizáveis não produziria a evidência real exigida.
Depósito e staging XLSX formam um único incremento, com um único gate integrado.

## Contrato fechado do incremento proposto

1. Acrescentar um tipo explícito de artefato `local_submission`: representa os bytes recebidos,
   **não um original oficial**. Registro imutável associado conserva `declaredKind=derived`,
   `officialParentArtifactId=null`, `provenanceStatus=incomplete`, nome recebido e hash.
   Não mudar os checks existentes de `derived/extraction/ocr`, nem fabricar um pai oficial.
   A extração aponta ao depósito recebido; o manifesto do candidato continua derivado incompleto.
   Usar `bronze.local_submission_manifests(artifact_id PK/FK, manifest jsonb)` append-only,
   com schema fechado, sem duplicar bytes. Manifesto e artefato são registrados na mesma
   transação. Trigger de integridade diferido exige manifesto para esse tipo, fonte local,
   pai null e procedência incompleta; descendentes também conservam procedência incompleta.
2. Fonte `kind=local`, separada da fonte INMETRO oficial. Retenção fica limitada aos quatro
   arquivos locais aceitos no plano e aos seus resultados; registrar essa base operacional
   literalmente, sem apresentá-la como licença do fabricante/INMETRO ou de redistribuição.
   O reviewer autoriza esse escopo pelo mecanismo existente; ingest não autoriza fontes.
   Recebimentos arbitrários e ampliação de direitos permanecem fora deste incremento.
3. Descritor confiável no código contém os quatro hashes/tamanhos XLSX, hashes dos JSONs
   aprovados, versão/imagem histórica do parser e hash do layout existente. A CLI recebe
   somente o hash aprovado: caminhos vêm do descritor host, sob `we-electric-data/inmetro`
   e `.catalogo-local/raw-review`; nenhuma opção de path/URL/import arbitrário. Recusa
   URLs, traversal e redirecionamento por links, e confere bytes antes de qualquer escrita.
   Não executar o parser novamente; não atribuir a imagem PDF atual ao bruto XLSX antigo.
4. Importar somente os brutos aprovados de `.catalogo-local/raw-review`: validar schema,
   `workbook.input`, hash/tamanho do XLSX e hash integral do JSON conhecido. Envelopar de
   modo determinístico e preservar bytes históricos separadamente da serialização canônica.
   Isso é uma importação verificada de resultados existentes, não um importador genérico.
5. Chaves determinísticas independem de caminho, run e relógio: depósito por fonte+hash;
   extração por depósito+descritor+hash bruto; lote pela identidade versionada do adaptador.
   Usar Storage privado imutável, fila/lease/locks existentes e revalidação de fonte antes
   do commit. Retomar upload/SQL/task interrompidos sem sobrescrever ou duplicar dados.
6. Reusar `silver.candidate_batches/candidates`, paginação e inspeção existentes. O dispatch
   explícito XLSX valida todos os localizadores de célula/cabeçalho contra o bruto persistido.
   Preservar os28 campos, diagnósticos, ordem e separação de linhas; nenhuma deduplicação.
   Adaptador/layout/manifesto são selecionados pelo host, nunca liberados pelo payload.
7. Política nova `inmetro-local-xlsx-review-v1`: somente `defer/reject`, identidade null,
   no máximo28 decisões distintas e request≤1MiB. SQL direto também recusa aprovação,
   correção, conflito ou evidência de identidade/contexto/valor apoiada nesse depósito.
   A vedação vale inclusive se o depósito for usado como complemento de candidato PDF.
   Não há promoção até vínculo oficial e política posterior revisados; não preencher unidades,
   combustíveis, ano-modelo ou subtipos que o contrato lexical deixou desconhecidos.
8. Uma migration nova amplia só esse caminho e suas permissões. Preservar replay/hash/regras
   das duas políticas PDF, RLS, append-only, papéis e seis migrations anteriores intactas.
   Rejeição integral não deixa lote parcialmente gravado; objetos órfãos continuam privados
   e recuperáveis pelo caminho determinístico. Gold/identidades/observações ficam inalterados.
   Registro de depósito/extração por função SD privada, `search_path=''`, owner confiável,
   argumentos estritos, source lock, lease e descritor aprovado também conferidos no SQL.
   Ingest só executa depósito/staging; reviewer só autoriza fonte e aplica defer/reject;
   sem INSERT direto no manifesto, sem função helper executável por papéis operacionais,
   sem acesso anon/authenticated/service_role/API/publisher. Revogar PUBLIC explicitamente.
   Reusar persistência de lote/revisão com despacho por formato; novo ramo não enfraquece
   verificação de origem documentada dos PDFs. Request de política errada falha no SQL.

CLI: `workbook-enqueue <approvedSha256> <runKey>` + `workbooks <runId> [limit]`, operação
`extract` existente; depósito importa os bytes/bruto aprovados. `candidates-enqueue`,
`candidates`, `candidates-list`, `candidate-show`, `review-check/apply` seguem existentes.
Diagnósticos estáveis: `LOCAL_WORKBOOK_NOT_APPROVED`, `LOCAL_WORKBOOK_INTEGRITY`,
`LOCAL_WORKBOOK_PROVENANCE_PENDING`; reutilizar erros de fonte/lease/stale/replay existentes.
Status técnico concluído não significa procedência resolvida; operação não publica nada.

## Arquivos e aceite único

Raiz de código: `we-electric-data/`. Criar `src/catalogo/localWorkbookDeposit.js` e
`localWorkbookRepository.js`, seus testes e descritor em `docs/catalogo/fixtures/`;
estender `candidates/{contract,persist,review,runtime}.js`, repositórios existentes somente
no dispatch necessário, `scripts/catalogo-local.mjs` e testes. Acrescentar uma migration
gerada pela CLI e `scripts/verify-catalogo-local-workbooks.mjs`. Não alterar parsers,
layouts semânticos aprovados, dependências, Harness, fontes remotas ou apps.

- Reconstrução a partir de Storage/SQL, com cache de entrada indisponível depois da importação:
  quatro lotes, contagens952/1193/893/761, total3.799 e os28 campos idênticos ao adaptador.
- Inspeção/revisão de casos reais: versões semelhantes HB20, célula ausente/stub, marcador,
  zero e `#VALUE!`; defer/replay conservam o diagnóstico e não criam observações.
- SQL descartável vazio e upgrade6: negação de promoção/complemento por papéis reais;
  versões PDF antigas continuam válidas e replay não muda IDs. Não repetir o gate PDF inteiro.
- Integridade/limites/path inválido/fonte revogada/lease expirada falham sem lote parcial;
  concorrência e interrupção nas fronteiras upload/SQL/task retomam sem duplicação.
- Check sem escrita e apply idempotente; zero novos veículos/observações/gold, zero rede
  externa/paga/parser. Contagens, hashes, permissões e limpeza comprovados no verificador.
- Harness full e reviews independentes do delta uma vez; até três ciclos de correção.
  Operação principal somente após esse gate, no mesmo incremento, sem novo minigate.

## Limite e condição externa restante

Este desenho altera explicitamente o contrato de depósito, antes restrito a originais;
é contrato delimitado para revisão técnica do coordenador, **não código já implementado**.
Sua aceitação não fecha R09 integral, etapa4 ou piloto. Não há necessidade demonstrada de
outra decisão de produto; aceitar planilhas locais já consta do plano. Se a autorização
local registrada não abranger retenção privada desses quatro arquivos, bloquear a operação
de depósito e expor a lacuna exata; nunca fabricar termos para satisfazer o SQL.

Depois, uma investigação primária diferente das buscas esgotadas poderia verificar o PDA
2022/2023 já identificado em `etapa4-identidade-dados-abertos.md`, apenas a indicação SISCAT
e eventual recurso diretamente vinculado: máximo duas aberturas, sem consultas de veículos.
Só prosseguir se houver chave conjunta versão+ano-modelo e condições demonstráveis; inventário
histórico/agregado/inacessível encerra essa via. Não executar essa pesquisa neste bloco.
