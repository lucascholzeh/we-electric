# Etapa 6 — contrato da API

Implementa o desenho aprovado em `plano-oficial.md`, seção API e temporalidade.

A migration19 reutiliza cada autorização de evidência uma vez por statement
mediante CTE materializada privada. Isso não cria cache entre requisições:
identidade e todos os participantes de cada histórico continuam autorizados
separadamente no snapshot da transação. O verificador compara os valores
antes/depois da instalação e testa a revogação depois da leitura.

`GET /api/v2/catalogo/veiculos`, `/veiculos/:id`, `/veiculos/:id/precos`, `/filtros` e `/revisao` retornam `{success:true,data,meta:{revision,evaluatedAt,expiresAt,cursor}}`. IDs v2 são UUID. Os cinco endpoints aceitam `revisao` UUID; revisão indisponível retorna 409 `REVISION_UNAVAILABLE`, com `restart:true`. Ausência de veículo retorna 404 `VEHICLE_NOT_FOUND`.

Listagem aceita somente `marca`, `nome`, `anoMin`, `anoMax`, `motorizacao` (BEV, HEV, PHEV, MHEV, combustion), `combustivel` (gasoline, ethanol, diesel, electricity, flex), `compra` (new, used), `linha` (current, history), `revisao`, `limit` (padrão 50, máximo 100) e `cursor`. Filtros são estritos, intervalos inclusivos. `linha=history` e o padrão incluem todas as identidades conhecidas, inclusive linha desconhecida; `current` exige confirmação Gold vigente. `compra` seleciona contexto de preço, mantendo fichas incompletas pesquisáveis com preço nulo e motivo de inelegibilidade, sem emprestar preço de outro contexto. Cursor opaco autenticado contém revisão, UUID final, impressão dos filtros e expiração; ordem UUID ascendente. Cursor inválido retorna 400 `INVALID_CURSOR`; expirado retorna 410 `CURSOR_EXPIRED`, com `restart:true`. Expiração limita-se a 15 minutos e à próxima transição temporal Gold. Filtros/facetas não incluem valores desconhecidos.

Cada requisição abre transação `REPEATABLE READ READ ONLY`, ativa `catalogo_api`, resolve revisão e consulta somente `gold.read_revision`, `gold.read_vehicles`, `gold.read_values`, `gold.read_identifiers`, sempre passando a revisão resolvida. Não há cache entre requisições. Valores e estados Gold são preservados com contexto e procedência; dados desconhecidos (inclusive motorização, combustível, linha e preço) são `null` com estado `missing`. Não se deduz motorização de consumo/potência nem combustível de texto.

A taxonomia canônica Gold usa `ICE` para combustão: o filtro aceita `ICE` e o alias `combustion`, normalizado antes de assinar o cursor. Combustível medido permanece no contexto de cada métrica e não declara sozinho todos os combustíveis compatíveis do veículo. Todos os endpoints de catálogo v1/v2 enviam `Cache-Control: no-store`, inclusive em erros. A sessão SQL também valida login sem privilégios elevados, `NOINHERIT`, associação exclusiva a `catalogo_api` com SET permitido e ADMIN/INHERIT desativados, sem propriedade de objetos ou ACL direta. IDs de marca sem mapa documental ficam nulos.

V1 mantém envelopes e campos legados via adaptadores do mesmo snapshot completo, sem LIMIT oculto. `/modelos/:id` aceita UUID ou ID cars conhecido; listas unificadas usam UUID com `legacyIds`/`sourceIdentifiers` para separar namespaces. Seleção por alias exige correspondência única; ID externo desconhecido retorna 404 `UNKNOWN_EXTERNAL_ID`; ambiguidade retorna 409 `AMBIGUOUS_IDENTIFIER`. Histórico mantém valor histórico, estado e contexto, sem apresentá-lo como preço vigente. Busca/listagem/seleção combustion não consultam fornecedores nem escrevem. Seed externo retorna 410 `EXTERNAL_COLLECTION_DISABLED`.

A conexão do catálogo é independente da autenticação existente. Em modo local lê explicitamente somente `we-electric-data/.env.catalogo.api.local`, exige loopback e login `catalogo_api_local`; nunca usa `.env` legado como fallback. Fora do modo local exige `CATALOGO_API_DATABASE_URL` explícita. A implementação desta etapa não conecta a destinos remotos.

Validação: unitários de contrato/cursor/filtros/adaptação e HTTP com DAL falso, paginação sintética maior que o piloto; verificador HTTP real executado pelo responsável após provisionamento local, incluindo privilégios sem escrita e revisão fixada entre requisições. Publicação concorrente usa destino descartável.

Implementação e testes focais: `node node_modules/vitest/vitest.mjs run src/services/catalogoService.test.js` passou 13 casos novos, incluindo 2.201 identidades paginadas sem perda/duplicação e 1.201 fichas v1 sem truncamento. Lint dos arquivos alterados passou. O verificador `BackEnd-WEElectric/scripts/verify-catalogo-api.mjs` exporta o ensaio HTTP para o verificador descartável do coletor; os fingerprints de tabelas são comparados antes/depois dos GETs e novamente após publicação entre requisições. O baseline anterior de 81 testes não foi alterado. UUIDs aceitos são normalizados para minúsculas; identificadores externos preservam distinção entre maiúsculas/minúsculas. Estes testes focais não substituem integração real, revisão independente e gate full.
