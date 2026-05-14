import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../logger.js';

const REPORTS_DIR = fileURLToPath(new URL('../../reports/', import.meta.url));

/**
 * Códigos de motivo padronizados. Use estas constantes em vez de strings livres
 * para que o relatório e o filtro por categoria sejam confiáveis.
 */
export const MOTIVOS = Object.freeze({
  SEM_PLANILHA_PARA_ANO: 'sem_planilha_para_ano',
  SEM_ALIAS: 'sem_alias',
  ALIAS_SEM_ENTRADA_PARA_ANO: 'alias_sem_entrada_para_ano',
  VERSAO_NAO_ENCONTRADA_NO_XLSX: 'versao_nao_encontrada_no_xlsx',
  HERDADO_DE_ANO_ANTERIOR: 'herdado_de_ano_anterior',
});

/**
 * Grava `reports/unmatched-{brand}-YYYY-MM-DD.json` com os itens não casados
 * (e os herdados, que viram avisos de revisão). Retorna o path gravado.
 *
 * `items` deve ser um array de objetos como:
 *   { modelo, ano, motivo, alias?, herdadoDe?, key? }
 *
 * Se `items` estiver vazio, ainda grava o arquivo com `items: []` e `summary`
 * zerado — útil para CI confirmar que o último run rodou e está limpo.
 */
export async function writeUnmatchedReport({ brand, items, origem }) {
  await mkdir(REPORTS_DIR, { recursive: true });

  const today = new Date().toISOString().slice(0, 10);
  const slug = String(brand ?? 'todos').toLowerCase().trim().replace(/\s+/g, '-');
  const path = join(REPORTS_DIR, `unmatched-${slug}-${today}.json`);

  const summary = {};
  for (const it of items) {
    summary[it.motivo] = (summary[it.motivo] ?? 0) + 1;
  }

  const payload = {
    geradoEm: new Date().toISOString(),
    brand: brand ?? null,
    origem: origem ?? null,
    total: items.length,
    summary,
    items,
  };

  await writeFile(path, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  logger.info({ path, total: items.length, summary }, 'Relatório de unmatched gravado');
  return path;
}
