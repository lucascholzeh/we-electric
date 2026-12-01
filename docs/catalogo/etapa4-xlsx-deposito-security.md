# Etapa 4 — revisão de segurança do depósito local XLSX

12/11/2026. Revisão independente do delta host e da migration
`20261112180117_catalogo_local_workbooks.sql`, sem executar SQL, alterar papéis,
acessar rede ou repetir os gates de integração. Os seis incrementos anteriores
foram consultados apenas para identificar permissões e helpers herdados.

**Veredito de segurança: PASS. Finding MEDIUM fechado na rechecagem C2.** Nenhum
vetor CRITICAL/HIGH identificado. O resultado de segurança não substitui o gate
integral: Harness full final segue sob responsabilidade da sessão principal.
Os testes SQL e de integração citados abaixo foram executados pela sessão
principal; esta revisão leu os artefatos e conferiu o hash do SQL atual.

| Severidade | Classe | Local | Vetor concreto e efeito | Correção sugerida |
|---|---|---|---|---|
| MEDIUM — fechado C2 | CWE-20, integridade de proveniência | `we-electric-data/supabase/migrations/20261112180117_catalogo_local_workbooks.sql:211`–220, versão anterior a C2 | `catalogo_ingest` conservava INSERT em `bronze.artifacts`. Após um depósito válido, podia registrar um filho `extraction` com hash, tamanho, caminho, tipo de mídia e contexto arbitrários, conservando fonte/termos e procedência incompleta. Com lease normalize válido e o output aprovado exato, a persistência aceitava o lote associado ao filho falsificado. O output fixado e a política defer/reject limitavam o impacto; não permitia promoção de valores. | C2 impede INSERT operacional direto nesse tipo de descendente e confere metadados determinísticos na persistência e no reuso; negação por papel real e quatro fluxos legítimos comprovados abaixo. |

Finding originalmente estabelecido por leitura do fluxo e das permissões: o grant herdado está em
`20261028025147_catalogo_foundation.sql:534`; o trigger de integridade atual está
em `20261112180117_catalogo_local_workbooks.sql:76`; o host confere os metadados
ausentes em `src/catalogo/candidates/persist.js:22`–27.

**Rechecagem C2 — evidência confirmada:** o artefato
`.catalogo-local/local-workbooks/finding-before-c2.json` registra o vetor anterior
com 952 candidatos aceitos, SQL SHA256
`ac4a1ed9eab24fc5e79db040649154bb9c49ead7f776d75f1d6e729859f65edb`,
zero requisições Storage, principal preservado e limpeza concluída. O código
atual tem SHA256
`47ea34dc56ff1f6699973906ec8374d7e19d3f8293948a6b96443d45e0055f65`,
conferido nesta revisão e idêntico ao registrado em
`.catalogo-local/local-workbooks/verification.json`, de
`2026-11-12T18:35:58.497Z`.

O trigger `local_workbook_registration_guard` é `SECURITY INVOKER` e exige
`current_user` igual ao owner confiável de `bronze.artifacts` para registrar uma
extração com pai `local_submission`. No ambiente local, owner da tabela e do
registrador SD é `postgres`, compatibilidade conferida pelo verificador. O
registrador valida o envelope canônico e o hash do resultado aprovado antes de
derivar hash/tamanho da extração. Reuso e staging agora conferem caminho,
bucket, mídia JSON, limites e contexto documental; o host conserva a paridade de
URL/datas nulas e edição. Não há GUC de autorização, novo grant ou atestado de
existência física no Storage: leitura e verificação dos objetos seguem no host.

A prova final contém oito checks PASS: INSERT operacional do vetor rejeitado
com `23514/LOCAL_WORKBOOK_INTEGRITY` e sem linha parcial; pai intermediário e
falso original impedidos de chegar ao staging; recovery nas fronteiras
upload/SQL/task; quatro lotes legítimos reconstruídos somente de Storage com
952/1193/893/761 candidatos (3.799 no total); replay PDF, isolamento de revisão,
revogação de fonte, leases e concorrência preservados. O artefato confirma
`principalUnchanged=true`, `cleanup=true`, zero parser/rede externa/pagamentos.
Rechecagem limitada ao finding e delta C2: nenhum vetor remanescente encontrado.

**Checado e limpo:** descritor e hashes fechados para os quatro recebimentos;
leitura limitada e rejeição de traversal, URL, symlink/junction; três camadas
distintas de bytes; manifesto atômico, append-only e sem INSERT operacional;
procedência incompleta nos descendentes; fonte local e termos explícitos;
revalidação de autorização sob lock; lease/task/attempt/run e cancelamento;
chaves determinísticas e recuperação privada sem upsert; SQL parametrizado;
`SECURITY DEFINER` com `search_path=''` e autorização por `session_user`;
revogação explícita de PUBLIC e dos papéis operacionais nas aliases PDF e nos
helpers novos; execução dos pontos públicos privados limitada a ingest/reviewer;
limites de request e 28 decisões distintas; política XLSX sem identidade,
aprovação, correção ou conflito; ambos os caminhos PDF rejeitam evidência de
qualquer ancestral em quarentena e de qualquer artefato da fonte de quarentena,
inclusive falso `original`, nos slots de identidade, contexto e valor. Os
complementos locais legítimos de outras fontes não são bloqueados por essa regra.

Storage mantém chave em campo privado e não a exporta pelos resultados da CLI.
O verificador usa somente fixture copiada para simular cache indisponível e
identificadores/prefixos limitados para sua limpeza. Não houve dependência nova
no incremento. XSS/CSRF não se aplicam: o delta não acrescenta interface web nem
autenticação por cookie. Não houve finding pré-existente levantado nesta revisão.

**Verificação executada:** `node .claude/tools/secret-scan.mjs` nos 15 arquivos
do escopo (host, scripts, migration e descritor): PASS, sem credenciais. Gates
funcionais/SQL relatados pela sessão principal não são apresentados aqui como
execução própria.
