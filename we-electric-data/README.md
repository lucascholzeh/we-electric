# we-electric-data

Pipeline de ingestão de dados de veículos elétricos/híbridos para o projeto WE Electric.

Funciona em duas etapas:

1. **Firecrawl** percorre o site da BYD (`https://www.byd.com/br`), encontra cada modelo, abre a ficha técnica em PDF e extrai os campos da variante (autonomia, potência, bateria, etc.).
2. **Planilha InMetro** (XLSX colocada manualmente em `inmetro/`) é cruzada com cada variante via `src/inmetro/aliases/{marca}.json`, complementando consumo oficial e classificação A/B/C.

Os dados são gravados em `cars` + `car_specs` no Postgres do projeto.

## Pré-requisitos

- Postgres do projeto rodando (`docker compose up -d postgres`).
- Variável `FIRECRAWL_API_KEY` no `.env` da raiz do monorepo.
- Planilha do InMetro em `we-electric-data/inmetro/<arquivo>.xlsx` (gitignored).
- Aliases preenchidos em `src/inmetro/aliases/{marca}.json` (um arquivo por marca: `byd.json`, `gwm.json`, …) para cada variante que tiver linha correspondente no InMetro.

## Como rodar

```bash
# A partir da raiz do monorepo
docker compose --profile scrape run --rm scraper
```

O serviço sobe, ingere todos os modelos da BYD, mescla com o InMetro, faz `TRUNCATE cars, car_specs RESTART IDENTITY CASCADE` e insere as variantes novas. No final imprime um relatório com:

- variantes inseridas
- variantes que casaram com o InMetro
- variantes sem alias (para você adicionar no `aliases/{marca}.json` correspondente)

## Estrutura

```
src/
├── index.js              # entrypoint
├── config.js             # lê e valida env
├── logger.js             # pino
├── schema.js             # EVRecord (zod)
├── merge.js              # aplica InMetro sobre o EVRecord BYD
├── firecrawl/client.js   # wrapper do firecrawl-js
├── byd/
│   ├── catalog.js        # /br → URLs de modelos
│   ├── modelPage.js      # /br/car/<slug> → links de FICHA TÉCNICA
│   └── pdfParser.js      # markdown do PDF → EVRecord
├── inmetro/
│   ├── xlsxLoader.js     # lê inmetro/*.xlsx
│   ├── aliasesLoader.js  # lê aliases/{marca}.json (um por marca)
│   └── aliases/
│       ├── byd.json
│       └── gwm.json
└── db/
    ├── pool.js           # pg.Pool
    └── seed.js           # TRUNCATE + INSERT em transação
```
