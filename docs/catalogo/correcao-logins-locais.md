# Logins locais de ingestão e revisão

O operador local `postgres` tem `CREATEROLE`, mas a membership administrativa automática criada pelo PostgreSQL 17 usa `ADMIN TRUE`, `INHERIT FALSE`, `SET FALSE`. Por isso, conectar como `postgres` com `options: '-c role=catalogo_reviewer'` podia falhar com `42501` antes de qualquer escrita. As fixtures que concediam `SET TRUE` temporariamente não validavam o caminho real do CLI.

O bootstrap explícito cria `catalogo_ingest_local` e `catalogo_reviewer_local`, ambos `LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`. Cada login recebe somente sua role funcional:

```sql
GRANT catalogo_ingest TO catalogo_ingest_local
  WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
GRANT catalogo_reviewer TO catalogo_reviewer_local
  WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
```

O CLI de aquisição usa sempre o login dedicado de ingestão e seleciona `catalogo_ingest` em cada conexão. Não há fallback administrativo. `loadLocalRoleOptions('reviewer')`, de `we-electric-data/src/catalogo/localRoles.js`, fornece a configuração correspondente para autorização de fontes. A membership automática de `postgres` nos novos logins permanece administrativa e sem `SET`/`INHERIT`: sua direção é do operador para o login; ela não permite ao login assumir `postgres`. O bootstrap rejeita outras memberships, cadeias adicionais com `SET` ou `INHERIT`, privilégios diretos, ownership e configurações de role.

As duas senhas aleatórias distintas de 32 bytes são persistidas uma única vez em `we-electric-data/.env.catalogo.roles.local`, coberto por `.env.*.local` no `.gitignore`. O arquivo usa criação exclusiva `wx`, permissões `0600` quando suportadas pelo sistema e `fsync` antes de criar roles no banco. Ele fica separado de `.env.catalogo.local`, regravado pelo wrapper. O bootstrap reutiliza o arquivo em novas tentativas, inclusive se uma transação anterior falhou. Roles parciais, arquivo ausente com roles existentes, credenciais inválidas ou privilégios divergentes interrompem a execução; nada é reparado ou rotacionado automaticamente. Nenhum `.env` legado é carregado.

Execute a partir de `we-electric-data/`, com o ambiente local ativo e as quatro migrations instaladas:

```powershell
node scripts/provision-catalogo-local.mjs
node scripts/verify-catalogo-local-roles.mjs
node scripts/catalogo-local.mjs credits
```

O bootstrap valida loopback literal, porta `15422`, banco e usuário `postgres`, identidade da sessão e as quatro versões de migration antes de criar credenciais ou roles. A API local usa `15421` e o shadow database usa `15420`. Essa faixa substitui as portas `5432x`, incluídas numa reserva dinâmica do Windows que impedia o Docker de fazer bind. Não aplica DDL de tabelas, não altera migrations instaladas, não modifica grants/ownership/RLS nem memberships preexistentes do operador.

O verificador abre conexões autenticadas com os dois logins, confere `session_user/current_user`, permite ao reviewer inserir/autorizar uma fonte sintética e exige `42501` para ingest inserir fonte ou alterar termos/retenção. Depois de `RESET ROLE`, exige que ingest não assuma reviewer/publisher/postgres e reviewer não assuma ingest/publisher/postgres. Como a role funcional foi definida nas opções de conexão, `RESET ROLE` restaura essa role inicial; `SET ROLE NONE` seleciona o login e permite comprovar que ele não herda privilégios de leitura. Cada fixture usa sua própria transação com `ROLLBACK`; conexões independentes não dependem de dados ainda não confirmados. Uma segunda execução deve preservar bytes do arquivo e memberships. O verificador compara ACL, RLS, roles de aplicação e migrations antes/depois.

Validação nesta sessão: 71 testes unitários passaram nos três arquivos `localRoles.test.js`, `provision-catalogo-local.test.js` e `runtime.test.js`; lint dos sete arquivos JavaScript envolvidos passou. Com DB/API locais em `127.0.0.1:15422/15421`, `node scripts/verify-catalogo-local-roles.mjs` passou os quatro grupos: identidades/permissões/bloqueios do reviewer; identidades/permissões/bloqueios do ingest; segunda execução com arquivo e memberships estáveis; ACL/RLS/roles/migrations inalterados. As fixtures foram revertidas. `node scripts/catalogo-local.mjs credits` também passou usando o login dedicado, com conector pago desativado.

Contrato de memberships: [PostgreSQL 17 — Role Membership](https://www.postgresql.org/docs/17/role-membership.html).
