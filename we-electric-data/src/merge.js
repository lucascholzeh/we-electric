import { logger } from './logger.js';
import { MOTIVOS } from './inmetro/unmatchedReport.js';

/**
 * Aplica dados do InMetro sobre os registros vindos do fichacompleta.
 *
 * - O nome do modelo (chave em aliases/{marca}.json) é o que aparece no app.
 * - O alias é por ano. Quando não há entrada para o ano alvo, tenta o ano anterior
 *   imediatamente abaixo (fallback "herdado"): cobre o caso comum da versão
 *   INMETRO se manter igual entre anos consecutivos. O record entra com merge
 *   e fica registrado em `unmatched` com motivo `herdado_de_ano_anterior` para
 *   revisão manual no próximo PR de aliases.
 */
export function mergeWithInmetro(records, aliases, inmetroByYear) {
  const unmatched = [];
  let matched = 0;

  // Índice case-insensitive: chave normalizada → chave original no objeto aliases
  const aliasesIndex = new Map(
    Object.keys(aliases).map((k) => [k.toUpperCase().trim(), k]),
  );

  const merged = records.map((record) => {
    const yearMap = inmetroByYear.get(record.ano);
    if (!yearMap) {
      unmatched.push({ modelo: record.modelo, ano: record.ano, motivo: MOTIVOS.SEM_PLANILHA_PARA_ANO });
      return record;
    }

    const aliasKey = aliasesIndex.get(record.modelo.toUpperCase().trim());
    const aliasEntry = aliasKey != null ? aliases[aliasKey] : undefined;
    if (!aliasEntry) {
      unmatched.push({ modelo: record.modelo, ano: record.ano, motivo: MOTIVOS.SEM_ALIAS });
      return record;
    }

    const { alias, herdadoDe } = resolveAlias(aliasEntry, record.ano);
    if (!alias) {
      unmatched.push({
        modelo: record.modelo,
        ano: record.ano,
        motivo: MOTIVOS.ALIAS_SEM_ENTRADA_PARA_ANO,
      });
      return record;
    }

    const key = `${String(alias.modelo).toUpperCase().trim()}||${String(alias.versao ?? '').toUpperCase().trim()}`;
    const inmetroRow = yearMap.get(key);
    if (!inmetroRow) {
      unmatched.push({
        modelo: record.modelo,
        ano: record.ano,
        alias,
        key,
        motivo: MOTIVOS.VERSAO_NAO_ENCONTRADA_NO_XLSX,
        ...(herdadoDe ? { herdadoDe } : {}),
      });
      return record;
    }

    matched++;
    if (herdadoDe) {
      unmatched.push({
        modelo: record.modelo,
        ano: record.ano,
        alias,
        key,
        motivo: MOTIVOS.HERDADO_DE_ANO_ANTERIOR,
        herdadoDe,
      });
    }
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

  logger.info(
    { total: records.length, matched, unmatched: unmatched.length, anos: [...inmetroByYear.keys()].sort() },
    'Merge InMetro concluído',
  );
  if (unmatched.length > 0) {
    for (const u of unmatched) logger.warn(u, 'Variante sem dados InMetro');
  }

  return { merged, matched, unmatched };
}

/**
 * Procura entrada de alias para `ano`. Se não existir, tenta o maior ano disponível
 * abaixo dele (fallback "herdado"). Retorna `{ alias, herdadoDe }`, onde `herdadoDe`
 * é o ano de onde o alias veio (ou null se foi match direto).
 */
export function resolveAlias(aliasEntry, ano) {
  const direct = aliasEntry[String(ano)];
  if (direct) return { alias: direct, herdadoDe: null };

  const candidatos = Object.keys(aliasEntry)
    .map((y) => parseInt(y, 10))
    .filter((y) => Number.isFinite(y) && y < ano)
    .sort((a, b) => b - a);

  for (const y of candidatos) {
    const a = aliasEntry[String(y)];
    if (a) return { alias: a, herdadoDe: y };
  }
  return { alias: null, herdadoDe: null };
}
