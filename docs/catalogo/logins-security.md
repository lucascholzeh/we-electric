# Revisão de segurança dos logins locais

Status: PASS no escopo aprovado — 2026-11-04. Nenhum achado bloqueante.

Escopo congelado: `we-electric-data/scripts/provision-catalogo-local.mjs`,
`we-electric-data/src/catalogo/localRoles.js`,
`we-electric-data/scripts/catalogo-local.mjs` e
`we-electric-data/scripts/verify-catalogo-local-roles.mjs`.

Revisão estática de permissões, isolamento dos logins, persistência e exposição
de segredos, composição SQL e proteções de caminhos. Não inclui produção,
conteúdo de credenciais, futuras funções de API/publicação ou mudanças no
contrato aprovado. Evidências de execução já registradas em
`correcao-logins-locais.md`; não serão repetidas suítes completas ou integrações.

## Resultado

- O bootstrap limita o destino a loopback literal, porta `15422`, banco
  `postgres`, usuário e identidade administrativa esperados e quatro migrations
  exatas. Parâmetros de URL, fragmentos e hosts remotos são rejeitados pelo
  validador compartilhado inspecionado como dependência.
- Os dois logins têm atributos restritos e somente a própria membership
  funcional, com `SET TRUE`, `ADMIN FALSE`, `INHERIT FALSE`. A validação rejeita
  atributos, memberships adicionais, caminhos transitivos, ownership, ACLs
  diretas e configurações divergentes. A membership administrativa de `postgres`
  aponta para os logins; não autoriza a direção inversa.
- O CLI constrói o pool exclusivamente com `loadLocalRoleOptions('ingest')`.
  Credenciais ausentes ou inválidas interrompem o comando sem fallback para
  `postgres`. As opções de conexão fixam a role funcional.
- Identificadores interpolados no DDL são constantes; senhas são validadas como
  64 caracteres hexadecimais antes de interpolação. Consultas com listas de
  roles usam parâmetros. O verificador usa parâmetros para fixtures e somente
  nomes fixos nas instruções `SET ROLE`.
- As senhas distintas usam `randomBytes(32)`. A criação exclusiva `wx`, o
  `fsync` antes do DDL e a transação com advisory lock evitam sobrescrever o
  arquivo existente e permitem repetir um bootstrap interrompido. Estados
  parciais ou inconsistentes falham sem reparo automático.
- Os caminhos padrão de credenciais e settings são relativos ao módulo e não
  são derivados de argumentos do CLI. A injeção de caminhos/dependências ocorre
  na API interna de teste, dentro do operador confiável. Não há carregamento de
  `.env` legado nesses caminhos.
- Saídas dos CLIs de bootstrap e aquisição usam códigos de erro controlados;
  o resultado do bootstrap contém apenas destino, indicador de criação e nomes
  dos logins. O verificador não imprime credenciais nem o fingerprint usado
  para comparação. `git check-ignore` confirmou a exclusão do arquivo, e
  `git ls-files` confirmou que não está rastreado.

## Evidência e limites

Foram revisados os quatro arquivos acima, o validador de URLs e o `.gitignore`.
Nenhum conteúdo de credencial, `.env` legado ou ambiente de produção foi lido.
Nenhum código ou banco foi alterado nesta revisão.

A evidência de execução registrada em [correcao-logins-locais.md](correcao-logins-locais.md)
cobre 71 testes unitários, autenticação real dos dois logins, negativas `42501`
entre roles, ausência de privilégios herdados com `SET ROLE NONE`, idempotência
e preservação de ACL/RLS/roles/migrations. A execução completa informada pelo
responsável em `2026-11-04T12:34:13.004Z` passou com 521 testes do coletor
(8 ignorados), 81 backend, 56 frontend e 243 harness, sem mudança de código
posterior. Essas execuções não foram repetidas nesta revisão estática.

Metadados da ACL do arquivo local foram consultados: no Windows, há permissões
herdadas de modificação para `BUILTIN\Usuários` e `CodexSandboxUsers`, além do
operador e administradores. Portanto, `0600` não estabelece isolamento entre
usuários do Windows neste workspace. O PASS considera o host/operador local
confiável, conforme o escopo aprovado; o arquivo compartilhado com as duas
credenciais não representa uma barreira contra leitura por processos desse
host. Essa limitação não altera o isolamento comprovado entre sessões SQL dos
logins. Isolamento entre contas do sistema operacional e futuros logins de
API/publicação estão fora desta revisão.
