import { logger } from './logger.js';

/**
 * Aplica dados do InMetro sobre os registros vindos do fichacompleta.
 *
 * - O nome do modelo (chave em aliases.json) é o que aparece no app.
 * - O alias é `{ modelo, versao }` — usado só para localizar a linha exata na planilha
 *   (que indexa por "MODELO||VERSAO").
 * - Sem alias OU sem match na planilha → registro entra sem dados InMetro.
 */
export function mergeWithInmetro(records, aliases, inmetroByKey) {
  const unmatched = [];
  let matched = 0;

  const merged = records.map((record) => {
    const alias = aliases[record.modelo];
    if (!alias) {
      unmatched.push({ modelo: record.modelo, motivo: 'sem alias em aliases.json' });
      return record;
    }

    const key = `${alias.modelo.toUpperCase().trim()}||${(alias.versao ?? '').toUpperCase().trim()}`;
    const inmetroRow = inmetroByKey.get(key);
    if (!inmetroRow) {
      unmatched.push({ modelo: record.modelo, alias, motivo: 'alias não encontrado na planilha' });
      return record;
    }

    matched++;
    return {
      ...record,
      consumo_cidade: inmetroRow.consumo_cidade ?? record.consumo_cidade ?? null,
      consumo_estrada: inmetroRow.consumo_estrada ?? record.consumo_estrada ?? null,
      consumo_eletrico: inmetroRow.consumo_eletrico ?? record.consumo_eletrico ?? null,
      classificacao_inmetro:
        inmetroRow.classificacao_inmetro ?? record.classificacao_inmetro ?? null,
    };
  });

  logger.info({ total: records.length, matched, unmatched: unmatched.length }, 'Merge InMetro concluído');
  if (unmatched.length > 0) {
    for (const u of unmatched) logger.warn(u, 'Variante sem dados InMetro');
  }

  return { merged, matched, unmatched };
}
