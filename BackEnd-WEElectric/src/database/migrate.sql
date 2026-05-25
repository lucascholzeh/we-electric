-- Migração para instâncias existentes do banco we_electric.
-- Idempotente: usar ADD COLUMN IF NOT EXISTS / CREATE TABLE IF NOT EXISTS.
-- Executar uma vez contra o banco existente antes de rodar o pipeline de scraping.

-- 1. Novos campos em car_specs
ALTER TABLE car_specs
  ADD COLUMN IF NOT EXISTS velocidade_maxima_kmh  INTEGER,
  ADD COLUMN IF NOT EXISTS numero_lugares          SMALLINT DEFAULT 5,
  ADD COLUMN IF NOT EXISTS classificacao_inmetro   VARCHAR(10),
  ADD COLUMN IF NOT EXISTS fonte_dados             VARCHAR(50),
  ADD COLUMN IF NOT EXISTS confiabilidade          SMALLINT
    CHECK (confiabilidade BETWEEN 0 AND 100);

-- Substituição de potencia_cv por 3 colunas separadas por tipo de motor
ALTER TABLE car_specs
  ADD COLUMN IF NOT EXISTS potencia_eletrica_cv   INTEGER,
  ADD COLUMN IF NOT EXISTS potencia_combustao_cv  INTEGER,
  ADD COLUMN IF NOT EXISTS potencia_combinada_cv  INTEGER;

-- Remove coluna genérica (após migração dos dados se necessário)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'car_specs' AND column_name = 'potencia_cv'
  ) THEN
    ALTER TABLE car_specs DROP COLUMN potencia_cv;
  END IF;
END
$$;

-- 2. Histórico de preços (para rastrear variação ao longo do tempo)
CREATE TABLE IF NOT EXISTS price_history (
  id            SERIAL PRIMARY KEY,
  car_id        INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  preco         NUMERIC(12,2) NOT NULL,
  registrado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_price_history_car  ON price_history(car_id);
CREATE INDEX IF NOT EXISTS idx_price_history_data ON price_history(registrado_em DESC);

-- 3. Metadados de scraping (rastreabilidade por fonte e status)
-- UNIQUE(car_id, fonte): mantém 1 linha por fonte por veículo — reruns fazem UPDATE
CREATE TABLE IF NOT EXISTS scraping_metadata (
  id         SERIAL PRIMARY KEY,
  car_id     INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  fonte      VARCHAR(50) NOT NULL,
  url        TEXT,
  scraped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status     VARCHAR(20) NOT NULL DEFAULT 'ok'
    CHECK (status IN ('ok', 'error', 'partial', 'stale')),
  UNIQUE (car_id, fonte)
);
CREATE INDEX IF NOT EXISTS idx_scraping_meta_car   ON scraping_metadata(car_id);
CREATE INDEX IF NOT EXISTS idx_scraping_meta_fonte ON scraping_metadata(fonte);

-- Índice composto para consulta "último preço do veículo X"
CREATE INDEX IF NOT EXISTS idx_price_history_car_data
  ON price_history(car_id, registrado_em DESC);

-- 4. Veículos a combustão (Calculadora: "carro atual" do usuário)
-- Dados simples: nome, marca, consumo médio em km/L.
-- Populado on-demand via API AutoData quando o usuário busca um veículo.
CREATE TABLE IF NOT EXISTS combustion_vehicles (
  id            SERIAL PRIMARY KEY,
  nome          VARCHAR(150) NOT NULL,
  marca         VARCHAR(100) NOT NULL,
  consumo       NUMERIC(5,2) NOT NULL,
  ano           SMALLINT,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (marca, nome, ano)
);
CREATE INDEX IF NOT EXISTS idx_combustion_marca ON combustion_vehicles(marca);

-- 5. Extensão pg_trgm para busca fuzzy em combustion_vehicles
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 6. Novas colunas em combustion_vehicles (busca on-demand AutoData)
ALTER TABLE combustion_vehicles
  ADD COLUMN IF NOT EXISTS consumo_cidade          NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS consumo_estrada         NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS autodata_id             VARCHAR(100),
  ADD COLUMN IF NOT EXISTS classificacao_inmetro   VARCHAR(10);

-- UNIQUE por autodata_id para evitar duplicatas ao fazer upsert por ID externo
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_combustion_autodata_id'
  ) THEN
    ALTER TABLE combustion_vehicles
      ADD CONSTRAINT uq_combustion_autodata_id UNIQUE (autodata_id);
  END IF;
END
$$;

-- Índice trigram para busca fuzzy rápida por marca + nome
CREATE INDEX IF NOT EXISTS idx_combustion_trgm
  ON combustion_vehicles USING gin(
    (lower(marca || ' ' || nome)) gin_trgm_ops
  );

-- 7. Renomear consumo_eletrico → consumo_cidade_eletrico e adicionar consumo_estrada_eletrico
-- (refactor e657d31: consumo_eletrico foi dividido em duas colunas distintas)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'car_specs' AND column_name = 'consumo_eletrico'
  ) THEN
    ALTER TABLE car_specs RENAME COLUMN consumo_eletrico TO consumo_cidade_eletrico;
  END IF;
END
$$;
ALTER TABLE car_specs
  ADD COLUMN IF NOT EXISTS consumo_cidade_eletrico  NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS consumo_estrada_eletrico NUMERIC(5,2);

-- 8. Tabela de marcas a combustão (populada via seed da API AutoData)
CREATE TABLE IF NOT EXISTS combustion_brands (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(100) NOT NULL UNIQUE,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_combustion_brands_nome ON combustion_brands(lower(nome));

-- 9. foco_viagem em perfis_condutor (condicional: só preenchido quando o cliente
-- faz 3+ viagens longas por mês). NULL para perfis antigos e para quem não viaja.
ALTER TABLE perfis_condutor
  ADD COLUMN IF NOT EXISTS foco_viagem VARCHAR(20)
    CHECK (foco_viagem IN ('conforto_economia','performance','equilibrado'));
