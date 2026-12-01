# Contratos legados — baseline b6e85f3

Inspeção independente pelo task-analyzer em 2026-10-27, antes de alterações de produto. Referências apontam ao código dessa baseline.

| Área | Contrato e integração |
|---|---|
| Backend config/startup | `src/config/env.js` carrega dotenv implicitamente; `database/connection.js` cria Pool; `server.js` chama `initializeDatabase`, que executa `init.sql`. |
| Banco | Usuários/perfis e catálogo convivem em public. `cars` usa `(brand_id,modelo,ano)`; `combustion_vehicles` possui sequência independente. Preservar auth/perfis. |
| API modelos | `/api/v1/marcas`, `/modelos`, `/modelos/com-specs`, `/modelos/:id`, `/modelos/:id/historico-precos`, `/veiculos`. |
| API combustão | `/api/v1/combustion/buscar`, `/marcas`, `/modelos`, `/modelos-banco`, `/selecionar`, `/seed-marcas`; documentação antiga em inglês não reflete rotas reais. |
| Calculadora | `services/veiculosService.js` retorna `data.data`; `useCalculadora.js` espera `{id,nome,marca,combustivel,consumo,consumoKwh,consumoL}` flat; seleção por ID. |
| Match | Lista com `specs` aninhadas; formulário/ranking local em `useMatch.js` e `matchScoring.js`. |
| Comparação | `modelosService.js` retorna envelope; store lê `resp.data`; cache por ID e namespace `combustion_<id>`. |
| HTTP frontend | `services/api.js` mantém auth/interceptors; base atual `/api`, chamadas explícitas `/v1/...`. |
| Coletor | `index.js` mistura rede, extração, aliases, merge e gravação; config exige Firecrawl/banco globalmente; `logger.js` importa config. |

Problemas confirmados que o catálogo deve substituir:

- GET marcas/busca de combustão pode chamar serviço externo e gravar cache (`combustionService.js`).
- `/veiculos` concatena IDs de duas tabelas; combustão entrega `consumoL = NULL` (`modeloRepository.js:166–180`).
- Listas escondem consumo ausente; projeção Match não inclui lugares (`modeloRepository.js:55–58`, `83–97`, `106`).
- INMETRO usa primeira aba/cabeçalho; mistura `km/le` com consumo elétrico; documentos de mesmo ano substituem mapa (`xlsxLoader.js`).
- `schema.js` rejeita pré2015; parser presume ano atual; alias por similaridade vira aprovado; seed pode apagar com null, presumir cinco lugares e duplicar preços.
- Firecrawl legado repete qualquer erro até três vezes sem orçamento.
- `custos.js` usa média aritmética de km/L. Calculadora presume participação elétrica de híbridos (50%/70%).
- Match atribui scores para campos ausentes e deduplica pela primeira palavra. Comparação só filtra null, sem contexto de unidade/ciclo.

Testes existentes: backend schemas/middlewares; coletor parsers/aliases; frontend custos/Match/vencedores. Testes de média aritmética, família textual e tolerância a specs ausentes deverão mudar com o requisito, sem suppressions novas.
