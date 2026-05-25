CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS usuarios (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_completo   VARCHAR(255) NOT NULL,
  sexo            VARCHAR(20)  NOT NULL,
  data_nascimento DATE         NOT NULL,
  email           VARCHAR(255) NOT NULL UNIQUE,
  senha_hash      VARCHAR(255) NOT NULL,
  rua             VARCHAR(255) NOT NULL,
  numero          VARCHAR(20)  NOT NULL,
  bairro          VARCHAR(255) NOT NULL,
  cidade          VARCHAR(255) NOT NULL,
  estado          VARCHAR(2)   NOT NULL,
  cep             VARCHAR(10)  NOT NULL,
  criado_em       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usuario_tipos_veiculo (
  id         SERIAL PRIMARY KEY,
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo       VARCHAR(20) NOT NULL CHECK (tipo IN ('combustao', 'eletrico', 'hibrido'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_usuario_tipo_unico
  ON usuario_tipos_veiculo(usuario_id, tipo);

CREATE TABLE IF NOT EXISTS perfis_condutor (
  usuario_id                UUID PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  possui_carro              VARCHAR(10) NOT NULL CHECK (possui_carro IN ('sim','nao')),
  perfil_deslocamento       VARCHAR(20) NOT NULL
    CHECK (perfil_deslocamento IN ('cidade_curta','cidade_longa','estrada_curta','estrada_longa')),
  km_mensal_medio           INTEGER     NOT NULL CHECK (km_mensal_medio >= 0),
  frequencia_viagens_longas VARCHAR(20) NOT NULL
    CHECK (frequencia_viagens_longas IN ('nunca','ate_3_mes','ate_10_mes','mais_10_mes')),
  faixa_investimento        VARCHAR(20) NOT NULL
    CHECK (faixa_investimento IN ('nao_definido','ate_80k','80k_150k','150k_250k','250k_mais')),
  passageiros_frequentes    SMALLINT    NOT NULL CHECK (passageiros_frequentes BETWEEN 1 AND 7),
  prioridade                VARCHAR(20) NOT NULL
    CHECK (prioridade IN ('economia','conforto','performance','sustentabilidade')),
  uso_principal             VARCHAR(20) NOT NULL
    CHECK (uso_principal IN ('trabalho','lazer','familia','misto')),
  foco_viagem               VARCHAR(20)
    CHECK (foco_viagem IN ('conforto_economia','performance','equilibrado')),
  criado_em                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_perfis_condutor_atualizado
  ON perfis_condutor(atualizado_em);

CREATE TABLE IF NOT EXISTS brands (
  id    SERIAL PRIMARY KEY,
  nome  VARCHAR(100) NOT NULL UNIQUE,
  slug  VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cars (
  id             SERIAL PRIMARY KEY,
  brand_id       INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  modelo         VARCHAR(150) NOT NULL,
  ano            SMALLINT NOT NULL,
  combustivel    VARCHAR(20) NOT NULL
    CHECK (combustivel IN ('eletrico','combustao','hibrido')),
  imagem_url     TEXT,
  descricao      TEXT,
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (brand_id, modelo, ano)
);

CREATE TABLE IF NOT EXISTS car_specs (
  car_id                   INTEGER PRIMARY KEY REFERENCES cars(id) ON DELETE CASCADE,
  consumo_cidade           NUMERIC(5,2),
  consumo_estrada          NUMERIC(5,2),
  consumo_cidade_eletrico  NUMERIC(5,2),
  consumo_estrada_eletrico NUMERIC(5,2),
  autonomia_km             INTEGER,
  potencia_eletrica_cv   INTEGER,
  potencia_combustao_cv  INTEGER,
  potencia_combinada_cv  INTEGER,
  porta_malas_l          INTEGER,
  preco_base             NUMERIC(12,2),
  capacidade_tanque_l    NUMERIC(5,1),
  capacidade_bateria_kwh NUMERIC(5,1),
  tempo_0_100            NUMERIC(4,1),
  velocidade_maxima_kmh  INTEGER,
  numero_lugares         SMALLINT DEFAULT 5,
  classificacao_inmetro  VARCHAR(10),
  fonte_dados            VARCHAR(50),
  confiabilidade         SMALLINT CHECK (confiabilidade BETWEEN 0 AND 100)
);

CREATE INDEX IF NOT EXISTS idx_cars_brand ON cars(brand_id);
CREATE INDEX IF NOT EXISTS idx_cars_combustivel ON cars(combustivel);

CREATE TABLE IF NOT EXISTS price_history (
  id            SERIAL PRIMARY KEY,
  car_id        INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  preco         NUMERIC(12,2) NOT NULL,
  registrado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_price_history_car  ON price_history(car_id);
CREATE INDEX IF NOT EXISTS idx_price_history_data ON price_history(registrado_em DESC);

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
CREATE INDEX IF NOT EXISTS idx_price_history_car_data
  ON price_history(car_id, registrado_em DESC);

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
