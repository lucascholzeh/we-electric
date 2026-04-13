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
