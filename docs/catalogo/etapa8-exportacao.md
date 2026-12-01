# Etapa 8 — exportação local

Implementação restrita à produção de um pacote privado do principal local.
Não cria destino, não importa registros, não aplica migrations e não altera a
origem. O ensaio não constitui aceitação da Etapa 8 nem autorização de migração
remota. A execução real fica pendente da revisão de segurança do exportador.

O comando, executado em `we-electric-data`, é:

```powershell
node scripts/export-catalogo-local.mjs
# Retomada do mesmo UUID informado pelo diretório de um pacote interrompido:
node scripts/export-catalogo-local.mjs --resume <uuid-v4>
```

O programa escolhe `WE_ENV=local` antes de importar a configuração existente;
usa `databaseOptions`, `storageOptions` e `PrivateLocalStorage`. A configuração
legada `.env` não é carregada. Somente o DB literal `127.0.0.1:15422/postgres`
e Storage `http://127.0.0.1:15421` são aceitos antes de conectar. Credenciais
permanecem em memória e não são incluídas no pacote ou nos diagnósticos.

A allowlist versionada em `src/catalogo/transfer/allowlist.json` contém os
47 objetos do inventário inicial: 45 tabelas e as duas views documentais
`documentary_active_manifests` e `documentary_batch_manifests`. Nomes, tipos e
ordem das colunas, relações adicionais e `relkind` divergentes interrompem o
processo. Views entram somente na conferência de estrutura. As consultas de
metadados são limitadas aos quatro schemas; nenhuma linha de auth, public,
vault, usuários, perfis, catálogos de senhas/papéis ou Storage é consultada.

As 45 tabelas, inclusive histórico operacional necessário à publicação, são
lidas na mesma transação `REPEATABLE READ READ ONLY`, timezone UTC. Cada linha
é o texto `to_jsonb(row)::text` do PostgreSQL, ordenado por esse texto com
collation C. Não há parse/regravação de linhas pelo JavaScript: números grandes,
decimais e microssegundos permanecem intactos. O limite defensivo é 256 MiB por
tabela. Ponteiro ativo e manifests de revisão fazem parte do mesmo snapshot;
cada arquivo tem contagem, tamanho e SHA-256.

Todos os artefatos do mesmo snapshot são obtidos pelo cliente Storage privado existente;
a contagem é registrada no manifesto, sem fixar os 37 do inventário histórico.
sem aquisição externa. Bucket público, tamanho acima de 50 MiB, caminho de
objeto inválido e hash/tamanho divergentes são recusados. Arquivos locais
usam somente `assets/<sha256>`; documentos iguais compartilham o mesmo blob.
Não se exportam a tabela storage.objects, configurações ou chaves de acesso.

Os 19 arquivos SQL versionados são copiados exatamente, com nomes e hashes
fixados em `src/catalogo/transfer/migrations.json`. As instruções estruturais
de papéis NOLOGIN, grants e RLS presentes nessas migrations são parte do código
de instalação; não se faz dump de papéis, senhas, memberships ou ACLs da instância.
Não se copiam arquivos de ambiente nem outros diretórios da máquina.

Antes de qualquer gravação de dados, a triagem verifica strings operacionais,
JSON embutido/escapado, credenciais conhecidas do ambiente, assinaturas de
segredos, e-mail, CPF e chaves de dados de clientes. Nenhum PDF, XLSX ou HTML é
interpretado por parser no processo privilegiado de exportação; ele também não
inicia novas extrações. Para documentos binários e HTML exige-se a extração
isolada JSON já preservada, com hash/tamanho verificados pelo Storage e vínculos
exatos de parent, fonte, hash/tamanho da entrada e descritor aprovado. Reutiliza
os validadores JSON existentes do catálogo, sem importar PDF.js ou SheetJS.
O parser aprovado original tem limite de 500 páginas PDF, 120 segundos,
512 MiB, uma CPU e entrada de até 50 MiB, em container sem rede, credenciais
ou montagem do workspace; a exportação apenas confere sua evidência preservada.
Respostas que embutem rawHtml também exigem derivado/extração preservados,
ligados ao hash da resposta e aos bytes do campo original. Ausência ou
divergência interrompe com `TRANSFER_DOCUMENT_REVIEW_REQUIRED`; não se aprova
conteúdo ainda não extraído e não se descarta o artefato.

`src/catalogo/transfer/contact-reviews.json` começa com allowlist vazia. Contato
institucional público necessário pode ser retido somente por decisão explícita
versionada: `artifactId`, `artifactSha256`, `sourceId`, `contact` exato em
minúsculas, `decision=retain_public_institutional_contact`,
`purpose=manufacturer_support_contact`, `reviewedBy`, `decisionReference`
em `docs/catalogo/*.md` e `decisionSha256` do documento de revisão. O exportador
confere esse hash. A decisão não é inferida pelo domínio do e-mail nem por
uma palavra como SAC. Ela só vale para aquele artefato/hash/fonte; sua extração
validada pode conservar o mesmo contato. Uma resposta bruta que também o
contenha precisa de decisão própria. Segredos conhecidos, credenciais, CPF e
campos pessoais de clientes continuam bloqueados, mesmo junto de um contato
institucional aprovado. Os bytes originais e as linhas permanecem íntegros.

Sem essa revisão, a exceção não é aplicada: o diagnóstico seguro inclui apenas
`artifactId`, `mediaType` e `patternClass=email_contact`, sem o contato ou trecho
livre. Outros problemas de linhagem usam classes igualmente fixas. A detecção
é conservadora e pode recusar dados legítimos; não apaga campos nem omite
registros silenciosamente. Decisões e provas de linhagem entram no manifesto.

Essa triagem é heurística: não certifica ausência de dados pessoais em imagens
embutidas, metadados não representados nas extrações existentes, textos
deliberadamente ofuscados ou recursos binários não extraídos.
O pacote permanece privado e requer revisão independente antes de qualquer
transferência. Conteúdo sem prova de extração isolada ou revisão institucional
permanece bloqueado até a revisão específica; nenhum formato desconhecido é
automaticamente liberado.

A saída única é `.catalogo-local/transfer/<uuid-v4>/`, ignorada pelo Git. No
Windows, a pasta remove herança e concede acesso ao SID do usuário atual;
grants explícitos de outros usuários são recusados. Em sistemas POSIX, usa
pastas 0700 e arquivos 0600. Links simbólicos, hardlinks em arquivos, caminhos
fora da allowlist e arquivos extras são recusados.

`state.json` fixa o conteúdo pretendido. A conclusão `manifest.json` só é
publicada após validar todos os arquivos. Sem manifesto íntegro e status
`complete`, o pacote está incompleto. Retomada relê o principal em novo snapshot
e baixa apenas originais já existentes no Storage local: compara o estado e
todos os bytes existentes, não sobrescreve divergências. Mudança da origem
exige novo UUID; corrupção parcial de um arquivo exige investigação e novo
pacote. A retomada não recupera um snapshot PostgreSQL encerrado e não promete
continuar uma origem que mudou.

O arquivo `pilot/manifest.json` é copiado como `pilot.json`, validado e tem sua
cobertura registrada. O pacote atual declara três entradas Toyota ICE com
classificação documental proposta e composição incompleta. Não declara 50
veículos, aceitação das classificações em Silver/Gold ou revisão estratificada
de 20 concluída.

Provas focais: fonte/portas recusadas, 47 relações/45 tabelas, views não
exportadas, mudança de schema/coluna/relkind, transação read-only/UTC e rollback,
preservação de inteiros/decimais/microssegundos, bucket público, traversal,
arquivo ausente/corrompido/extra, retomada igual/divergente e conteúdo sensível
inclusive JSON escapado; recusa de PDF/XLSX sem extração preservada; nenhuma
carga de parser host; hash/parent/fonte/descritor divergentes; contatos públicos
revisados por artefato exato sem isentar segredos/CPF/clientes; rawHtml sem
linhagem isolada; contagem atual de artefatos. Comando de verificação:

```powershell
node node_modules/vitest/vitest.mjs run src/catalogo/transfer
node node_modules/eslint/bin/eslint.js src/catalogo/transfer scripts/export-catalogo-local.mjs
```

Ensaio real em30/11 recusou `silver.candidates` no limite inicial de128MiB.
Medição read-only:5.229linhas,182.930.728bytes JSONL, maior linha133.517bytes;
45tabelas somam199.459.640bytes. O limite de arquivo por tabela passou a256MiB
com base nessa medição; o limite de50MiB de documentos/parsers permanece igual.
Isso não comprova exportação concluída: contatos e linhagem ainda são verificados.
