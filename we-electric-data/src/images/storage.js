import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';
import { logger } from '../logger.js';

let supabase = null;

function getClient() {
  if (!supabase) {
    supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY);
  }
  return supabase;
}

function slugify(text) {
  return text
    .toString()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildFileName(brand, modelo, ano) {
  return `${slugify(brand)}-${slugify(modelo)}-${ano}.png`;
}

export async function ensureBucketExists() {
  const client = getClient();
  const { data: buckets } = await client.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === config.IMAGE_BUCKET);
  if (!exists) {
    const { error } = await client.storage.createBucket(config.IMAGE_BUCKET, { public: true });
    if (error) {
      logger.error({ error }, `Não foi possível criar o bucket "${config.IMAGE_BUCKET}"`);
      throw new Error(`Bucket creation failed: ${error.message}`);
    }
    logger.info(`Bucket "${config.IMAGE_BUCKET}" criado com sucesso`);
  }
}

export async function uploadImage(pngBuffer, fileName) {
  const client = getClient();
  const { error } = await client.storage
    .from(config.IMAGE_BUCKET)
    .upload(fileName, pngBuffer, { contentType: 'image/png', upsert: true });

  if (error) throw new Error(`Upload falhou: ${error.message}`);

  const { data } = client.storage.from(config.IMAGE_BUCKET).getPublicUrl(fileName);
  return data.publicUrl;
}
