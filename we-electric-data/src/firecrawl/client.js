// The legacy pipeline has neither a reserved budget nor the audited v2 task
// context. Importing it must never load a legacy .env or initialize a paid SDK.
export async function scrape() {
  throw Object.assign(new Error('Legacy paid scraping is disabled: use the catalogue connector with a verified credit reservation'), {
    code: 'FIRECRAWL_AUTHORIZATION_REQUIRED',
  });
}
