import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../logger.js';

const ALIASES_DIR = fileURLToPath(new URL('./aliases/', import.meta.url));

/**
 * Normaliza um nome para comparação:
 * - Lowercase, sem acentos, sem parênteses/colchetes
 * - Hífens internos de termos compostos são removidos (dm-i → dmi)
 * - Cilindradas decimais (1.5, 2.0, etc.) são normalizadas para o formato "X.Y"
 * - Tokeniza por espaço
 */
function tokenize(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[()[\]]/g, '')
    .replace(/(\d+)[.,](\d+)/g, '$1.$2')  // normaliza separador decimal (1,5 → 1.5)
    .replace(/-/g, ' ')                    // "1.5-16v" → "1.5 16v" (cilindrada vira token separado)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Score Jaccard entre dois conjuntos de tokens.
 * intersecção / união
 */
function jaccardScore(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  const intersection = [...setA].filter((t) => setB.has(t)).length;
  const union = new Set([...setA, ...setB]).size;
  if (union === 0) return 0;
  return intersection / union;
}

/**
 * Para cada record sem alias (ou sem entrada para o ano), tenta fazer match
 * com as entradas da planilha INMETRO usando similaridade de tokens.
 *
 * - Respeita entradas manuais já existentes (não sobrescreve)
 * - Salva aliases/{marca}.json atualizado (cria se não existia)
 * - Loga avisos para matches abaixo do threshold
 */
export async function autoGenerateAliases(records, inmetroByYear, brandName) {
  const slug = String(brandName).toLowerCase().trim();
  const aliasPath = join(ALIASES_DIR, `${slug}.json`);

  // Carrega aliases existentes (ou começa vazio para marca nova)
  let aliases = {};
  try {
    const raw = await readFile(aliasPath, 'utf8');
    const parsed = JSON.parse(raw);
    // Remove chaves internas (_doc, etc.)
    for (const [k, v] of Object.entries(parsed)) {
      if (!k.startsWith('_')) aliases[k] = v;
    }
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    logger.info({ brandName, aliasPath }, 'Auto-alias: arquivo não existe — será criado');
  }

  let added = 0;
  let skipped = 0;
  let lowScore = 0;

  for (const record of records) {
    const { modelo, ano } = record;

    // Já tem alias manual para este (modelo, ano) → respeita
    if (aliases[modelo]?.[String(ano)]?.modelo) {
      skipped++;
      continue;
    }

    const yearMap = inmetroByYear.get(ano);
    if (!yearMap || yearMap.size === 0) continue;

    // Gera candidatos: cada chave da planilha é "MODELO||VERSAO"
    const modeloTokens = tokenize(modelo);
    let bestScore = 0;
    let bestModelo = null;
    let bestVersao = null;

    for (const [key, dados] of yearMap.entries()) {
      const [inModel, inVersao] = key.split('||');
      // Inclui a cilindrada do motor INMETRO (ex: "1.5") nos tokens do candidato
      const cilindradaExtra = dados.cilindrada ?? '';
      const candidateTokens = tokenize(`${inModel} ${inVersao} ${cilindradaExtra}`);
      const score = jaccardScore(modeloTokens, candidateTokens);
      if (score > bestScore) {
        bestScore = score;
        bestModelo = inModel.trim();
        bestVersao = (inVersao ?? '').trim();
      }
    }

    if (bestScore >= 0.55 && bestModelo) {
      if (!aliases[modelo]) aliases[modelo] = {};
      aliases[modelo][String(ano)] = { modelo: bestModelo, versao: bestVersao };
      added++;
      logger.info(
        { modelo, ano, bestModelo, bestVersao, score: bestScore.toFixed(2) },
        'Auto-alias: match encontrado',
      );
    } else {
      lowScore++;
      // Loga os 3 melhores candidatos para inspeção manual
      const top3 = [...yearMap.keys()]
        .map((key) => {
          const [m, v] = key.split('||');
          return { key, score: jaccardScore(modeloTokens, tokenize(`${m} ${v}`)) };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
      logger.warn(
        { modelo, ano, score: bestScore.toFixed(2), top3 },
        'Auto-alias: score abaixo do threshold — adicione manualmente se necessário',
      );
    }
  }

  // Salva apenas se houve mudanças
  if (added > 0) {
    const output = { _doc: `Aliases InMetro para ${brandName}. Gerado automaticamente — revise entradas marcadas como auto-geradas.`, ...aliases };
    await writeFile(aliasPath, JSON.stringify(output, null, 2) + '\n', 'utf8');
    logger.info({ brandName, added, skipped, lowScore }, 'Auto-alias: aliases salvos');
  } else {
    logger.info({ brandName, skipped, lowScore }, 'Auto-alias: nenhuma entrada nova gerada');
  }
}
