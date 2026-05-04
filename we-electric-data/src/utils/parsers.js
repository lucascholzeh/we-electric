export function parseFloatPtBr(s) {
  if (s === null || s === undefined) return null;
  // Aceita pt-BR ("1.150,5") e en-US ("108.8")
  const ptBr = String(s).match(/-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+,\d+/);
  if (ptBr) {
    const n = parseFloat(ptBr[0].replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  const enUs = String(s).match(/-?\d+(?:\.\d+)?/);
  if (enUs) {
    const n = parseFloat(enUs[0]);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function parseIntPtBr(s) {
  const f = parseFloatPtBr(s);
  if (f === null) return null;
  return Math.trunc(f);
}
