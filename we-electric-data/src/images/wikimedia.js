import { config } from './config.js';

const API_URL = 'https://commons.wikimedia.org/w/api.php';

const GOOD_TITLE_TERMS = ['side', 'lateral', 'profile', 'exterior', 'front', 'rear'];
const BAD_TITLE_TERMS = ['interior', 'dashboard', 'engine', 'badge', 'logo', 'wheel', 'tire', 'detail', 'inside'];
const VALID_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const VALID_LICENSES = ['cc-by-sa', 'cc-by', 'cc0', 'cc-zero', 'publicdomain', 'pd'];

function buildQuery(brand, modelo, combustivel) {
  const base = `${brand} ${modelo}`;
  const typeTerms = combustivel === 'eletrico' ? 'electric car' : combustivel === 'hibrido' ? 'hybrid car' : 'car';
  return `${base} ${typeTerms}`;
}

function scoreTitle(title) {
  const lower = title.toLowerCase();
  let score = 0;
  for (const term of GOOD_TITLE_TERMS) if (lower.includes(term)) score += 2;
  for (const term of BAD_TITLE_TERMS) if (lower.includes(term)) score -= 3;
  return score;
}

function hasValidExtension(title) {
  const lower = title.toLowerCase();
  return VALID_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function normalizeLicense(raw) {
  if (!raw) return '';
  return raw.toLowerCase().replace(/\s+/g, '-');
}

export function checkLicense(license) {
  const normalized = normalizeLicense(license);
  if (normalized.includes('-nc') || normalized.includes('-nd')) return false;
  return VALID_LICENSES.some((l) => normalized.includes(l));
}

export async function searchWikimedia(brand, modelo, ano, combustivel) {
  const query = buildQuery(brand, modelo, combustivel);

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} ${ano}`,
    gsrlimit: '20',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    format: 'json',
    origin: '*',
  });

  const response = await fetch(`${API_URL}?${params}`, {
    headers: { 'User-Agent': config.WIKIMEDIA_USER_AGENT },
  });

  if (!response.ok) throw new Error(`Wikimedia search falhou: ${response.status}`);

  const data = await response.json();
  const pages = data?.query?.pages ?? {};
  const results = Object.values(pages).map((page) => ({
    title: page.title,
    score: scoreTitle(page.title),
    imageinfo: page.imageinfo?.[0] ?? null,
  }));

  return { query, results };
}

export function pickBestCandidate(results) {
  const valid = results.filter(
    (r) => r.imageinfo?.url && hasValidExtension(r.title) && r.score >= 0,
  );
  if (valid.length === 0) return null;
  valid.sort((a, b) => b.score - a.score);
  return valid[0];
}

export async function resolveImageUrl(title) {
  const params = new URLSearchParams({
    action: 'query',
    titles: title,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    format: 'json',
    origin: '*',
  });

  const response = await fetch(`${API_URL}?${params}`, {
    headers: { 'User-Agent': config.WIKIMEDIA_USER_AGENT },
  });

  if (!response.ok) return null;

  const data = await response.json();
  const pages = data?.query?.pages ?? {};
  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info?.url) return null;

  const license = info.extmetadata?.License?.value ?? info.extmetadata?.LicenseShortName?.value ?? '';
  return { url: info.url, license };
}
