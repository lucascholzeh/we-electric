# Production Guardrail

**Fato do ambiente:** todos os `DATABASE_URL` deste repositório apontam para o **Supabase de produção** (KI-001).
Portanto, neste projeto "comando de banco" = "comando em produção".

| Operação | Regra (policy.json) | Decisão |
|---|---|---|
| `DROP`, `TRUNCATE`, `ALTER`, `CREATE TABLE/INDEX`, `GRANT/REVOKE` em comando | `prod-sql-ddl` | ask |
| `DELETE FROM`, `UPDATE … SET`, `INSERT INTO` em comando | `prod-sql-dml` | ask |
| `psql`, `pg_dump`, `pg_restore`, `supabase db reset/push/dump/link` | `prod-db-cli` | ask |
| `scripts/reset-cars.js`, `scripts/seed-supabase.js` | `prod-db-scripts` | ask |
| Pipeline (`npm start`/`ingest`/`remerge` em `we-electric-data`; `node`/`nodemon` com `src/index.js`, `src/remergeInmetro.js` ou `scripts/applyInmetro` em qualquer cwd, também sem extensão ou pela pasta — `node src`; `--profile scrape`) | `prod-pipeline-run`, `prod-pipeline-cwd` | ask |
| Escrita via API local (`curl`/`wget`/`Invoke-*` com host local em qualquer ponto do comando — ex.: `URL=http://localhost…; curl -X POST "$URL"` — ou URL base em variável, `"$API/…"`, `$env:API/…`; com POST/PUT/PATCH/DELETE, `-Method:Post` ou corpo; GET `/combustion/buscar` e `/combustion/marcas`, que gravam cache/seed) | `prod-api-write`, `prod-api-write-ps` | ask |
| `docker compose down -v`, `volume rm/prune`, `system prune` | `docker-destructive` | ask |
| Editar `BackEnd-WEElectric/src/database/*.sql` (roda no boot do backend) | `prod-schema-edit` | ask |

**Antes de pedir confirmação**, o agente informa ao usuário: o que será alterado, quantos registros/tabelas
(estimativa via `SELECT count(*)` quando possível), se é reversível e qual o plano de rollback.

**Permitido sem confirmação:** leitura (`SELECT`) via código da aplicação, `npm run dev` do backend
(`init.sql` é idempotente), testes unitários (não acessam banco).

**Nunca:** deploy destrutivo, reset de dados ou migração estrutural "para testar". Teste de integração com escrita
exige banco local (não existe hoje — ver KI-001).
