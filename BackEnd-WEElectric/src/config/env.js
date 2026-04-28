import dotenv from 'dotenv'

dotenv.config()

export const env = {
  PORT: process.env.PORT || 3000,
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/we_electric',
  JWT_SECRET: process.env.JWT_SECRET || 'troque-para-um-segredo-seguro',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  AUTODATA_PUBLIC_KEY: process.env.AUTODATA_PUBLIC_KEY || '',
  AUTODATA_SECRET_KEY: process.env.AUTODATA_SECRET_KEY || '',
}
