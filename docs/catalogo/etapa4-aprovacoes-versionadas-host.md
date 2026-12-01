# Host das aprovações documentais versionadas

Implementação do [contrato aprovado da 17](etapa4-aprovacoes-versionadas-contrato.md), restrita ao coletor local. As três entradas de produção da 15/16 continuam idênticas: Fiat Pulse, Fiat Fastback e VW Fox. Nenhuma correção documental real foi inventada para demonstrar o mecanismo.

O catálogo confiável em `src/catalogo/candidates/contract.js` seleciona uma entrada pela extração, nome e versão do adaptador e SHA-256 do mapa canônico. Cada carga devolve uma cópia. A seleção não aceita caminhos de arquivos nem descritores fornecidos pelo operador. Ao incluir uma correção real, conservar a entrada anterior e seu código de reprodução no repositório.

Comandos em `we-electric-data`:

```text
node scripts/catalogo-local.mjs documentary-prepare <extractionId>
node scripts/catalogo-local.mjs documentary-prepare <extractionId> <name>@<version>:<mapSha256>
node scripts/catalogo-local.mjs documentary-register <registration.json>
node scripts/catalogo-local.mjs documentary-supersede <supersession.json>
```

O arquivo de sucessão contém somente `manifest`, `reviewReference` e `expectedManifestSha256`. A preparação usa ingestão e permanece somente leitura; cadastro e sucessão usam o reviewer. Ambos reproduzem o manifesto com um descritor conhecido antes do RPC. O servidor decide o predecessor e o replay transacionais.

`getApprovedDocumentaryManifest(extractionArtifactId)` lê a ponta em `documentary_active_manifests`. `getDocumentaryManifestForBatch(batchId)` lê o vínculo em `documentary_batch_manifests`, incluindo `isActive`. Uma nova normalização reproduz a ponta; o replay de tarefa procura primeiro a chave do lote no payload e reproduz a aprovação vinculada ao lote persistido. Uma tarefa antiga sem lote não consegue reproduzir a nova identidade.

A inspeção e a conferência de revisão por candidato reproduzem o vínculo histórico e retornam `documentaryApproval: { manifestSha256, superseded }`. Uma nova revisão de aprovação substituída falha; o replay exato conserva a aprovação histórica e revalida a autoridade Bronze atual. A busca exige aprovação ativa para as políticas documentais e também descarta resultados substituídos entre a consulta e a inspeção. Os lotes de fabricantes das rotas anteriores permanecem pesquisáveis.

O ensaio isolado `scripts/fixtures/documentaryVersions.mjs` possui duas versões conhecidas, bytes e extração iguais e interpretações diferentes. Ele não entra no catálogo de produção. `documentaryVersions.test.js` cobre seleção desconhecida, trabalho novo, tarefa histórica, tarefa antiga sem lote, inspeção histórica, busca durante sucessão, revisão antiga, revogação e chamada do reviewer. Os testes do CLI cobrem o seletor fechado e a sucessão com credenciais do reviewer.

Validação focal: **184 testes em oito arquivos aprovados**, incluindo os fluxos documentais anteriores, candidatos legados, busca, runtime e CLI; ESLint dos arquivos Node alterados aprovado. A evidência PostgreSQL da migração 17 é registrada separadamente pelo verificador do banco.
