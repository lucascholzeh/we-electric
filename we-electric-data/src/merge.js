import { logger } from './logger.js';

/**
 * Aplica dados do InMetro sobre os registros vindos do fichacompleta.
 *
 * - O nome do modelo (chave em aliases.json) é o que aparece no app.
 * - O alias é `{ modelo, versao }` — usado só para localizar a linha exata na planilha
 *   (que indexa por "MODELO||VERSAO").
 * - Só aplica InMetro a registros cujo `ano` bate com o ano da planilha (`inmetroYear`).
 *   Os outros anos passam sem merge — quando outras planilhas forem adicionadas,
 *   a chamada será feita com o ano correspondente.
 * - Sem alias OU sem match na planilha → registro entra sem dados InMetro.
 */
export function mergeWithInmetro(records, aliases, inmetroByKey, inmetroYear) {
  const unmatched = [];
  let matched = 0;

  const merged = records.map((record) => {
    if (inmetroYear == null || record.ano !== inmetroYear) {
      unmatched.push({ modelo: record.modelo, ano: record.ano, motivo: `ano ≠ ${inmetroYear}` });
      return record;
    }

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
      consumo_cidade_eletrico:
        inmetroRow.consumo_cidade_eletrico ?? record.consumo_cidade_eletrico ?? null,
      consumo_estrada_eletrico:
        inmetroRow.consumo_estrada_eletrico ?? record.consumo_estrada_eletrico ?? null,
      classificacao_inmetro:
        inmetroRow.classificacao_inmetro ?? record.classificacao_inmetro ?? null,
      // Reclassifica o combustível pelo INMETRO quando há match — autoridade
      // mais confiável que a heurística do scraper.
      combustivel: inmetroRow.combustivel ?? record.combustivel,
    };
  });

  logger.info({ total: records.length, matched, unmatched: unmatched.length }, 'Merge InMetro concluído');
  if (unmatched.length > 0) {
    for (const u of unmatched) logger.warn(u, 'Variante sem dados InMetro');
  }

  return { merged, matched, unmatched };
}
