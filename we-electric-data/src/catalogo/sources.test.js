import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { validateSourceUrl } from './acquisition/http.js';

const inventory = JSON.parse(await readFile(new URL('./sources.json', import.meta.url), 'utf8'));
const declarationPath = 'docs/catalogo/autorizacao-fichas-usuario-20261117.md';
const manufacturers = ['chevrolet', 'volkswagen', 'fiat_stellantis', 'byd', 'toyota'];

describe('manufacturer technical sheet authorization inventory', () => {
  it.each(manufacturers)('%s records the user declaration with a bounded document scope', (key) => {
    const source = inventory.sources.find(({ id }) => id === key);
    expect(source.retentionAuthorization).toMatchObject({
      basis: 'user_reported_in_person_permission', evidenceDocument: declarationPath,
      independentlyVerified: false, scope: 'private_local_retention_and_extraction', redistributeOriginals: false,
    });
    expect(source.retentionAuthorization.documentTypes).toEqual(['technical_sheet_pdf', 'technical_sheet_html']);
    expect(source.permanentStorageDocumentTypes).toEqual(source.retentionAuthorization.documentTypes);
    const excluded = source.seeds.filter((seed) => !source.retentionAuthorization.documentTypes.includes(seed.documentType));
    expect(excluded.length).toBeGreaterThan(0);
    expect(excluded.some(({ documentType }) => /manual|index/.test(documentType))).toBe(true);
    for (const seed of source.seeds) expect(() => validateSourceUrl(seed.url, source.allowedHosts, source.allowedPathPrefixes)).not.toThrow();
  });

  it('keeps the existing exact host boundaries and the single Chevrolet technical seed', () => {
    const expected = {
      chevrolet: ['www.chevrolet.com.br', 'media.gm.com'],
      volkswagen: ['www.vw.com.br', 'assets.volkswagen.com', 'www.vwnews.com.br', 'vw-digital-cdn-br.itd.vw.com.br'],
      fiat_stellantis: ['www.fiat.com.br', 'servicos.fiat.com.br', 'www.media.stellantis.com'],
      byd: ['www.byd.com'], toyota: ['www.toyota.com.br', 'media.toyota.com.br', 'www.toyotacomunica.com.br'],
    };
    for (const [id, hosts] of Object.entries(expected)) {
      const source = inventory.sources.find((item) => item.id === id);
      expect(source.allowedHosts).toEqual(hosts);
      expect(() => validateSourceUrl('https://arbitrary-cdn.example/sheet.pdf', source.allowedHosts)).toThrow();
    }
    const chevrolet = inventory.sources.find(({ id }) => id === 'chevrolet');
    const technical = chevrolet.seeds.filter(({ documentType }) => chevrolet.retentionAuthorization.documentTypes.includes(documentType));
    expect(technical).toHaveLength(1);
    expect(technical[0]).toMatchObject({ documentType: 'technical_sheet_pdf', documentEditionLabel: 'Trailblazer 2013' });
  });

  it('links a local declaration that states the provenance and does not extend to other providers', async () => {
    const declaration = await readFile(new URL(`../../../${declarationPath}`, import.meta.url), 'utf8');
    expect(declaration).toContain('confirmação presencial');
    expect(declaration).toContain('verificação independente');
    expect(declaration).toContain('redistribuição pública');
    for (const key of ['inmetro', 'fipe_parallelum']) {
      expect(inventory.sources.find(({ id }) => id === key).retentionAuthorization).toBeUndefined();
    }
    expect(inventory.defaults.redistributeOriginals).toBe(false);
    expect(inventory.networkPolicy.allowlistDoesNotGrantRetention).toBe(true);
  });

  it('keeps the two verified BYD PDFs with referral evidence and an editorial review date', () => {
    const byd = inventory.sources.find(({ id }) => id === 'byd');
    const technical = byd.seeds.filter(({ documentType }) => documentType === 'technical_sheet_pdf');
    const prefix = 'https://www.byd.com/material/__CN/byd-site/br/fichas-tecnicas-2026/update-13-07-2026/07-13-2026---ficha-txiunica/';
    expect(technical).toHaveLength(2);
    expect(technical.map(({ url, referringPage }) => ({ url, referringPage }))).toEqual([
      { url: `${prefix}BYD_DolphinGS_V2.pdf`, referringPage: 'https://www.byd.com/br/car/dolphin.html' },
      { url: `${prefix}BYD_King_V2.pdf`, referringPage: 'https://www.byd.com/br/car/king.html' },
    ]);
    for (const seed of technical) {
      expect(seed).toMatchObject({ verification: 'opened_pdf_2026-11-18', documentEditionLabel: 'review2026-07-09',
        observedPageCount: 6, evidenceDocument: 'docs/catalogo/etapa4-byd-fontes.md' });
      expect(seed.modelYear).toBeUndefined();
      expect(() => validateSourceUrl(seed.referringPage, byd.allowedHosts)).not.toThrow();
    }
  });

  it('bounds the VW CDN addition to the discovered Fox PDF without inventing a model year or referral', () => {
    const vw = inventory.sources.find(({ id }) => id === 'volkswagen');
    const technical = vw.seeds.filter(({ documentType }) => documentType === 'technical_sheet_pdf');
    expect(technical).toEqual([{
      url: 'https://vw-digital-cdn-br.itd.vw.com.br/assets/newsroom-cdn-br-ps/Fox%201.6l.PDF',
      documentType: 'technical_sheet_pdf', verification: 'opened_pdf_2026-11-23',
      documentEditionLabel: 'dados fev2013', evidenceDocument: 'docs/catalogo/etapa4-vw-fontes.md',
    }]);
    expect(vw.documentHosts).toContain('vw-digital-cdn-br.itd.vw.com.br');
    for (const url of [
      'https://other.itd.vw.com.br/sheet.pdf',
      'https://vw-digital-cdn-br.itd.vw.com.br.evil.example/sheet.pdf',
      'http://vw-digital-cdn-br.itd.vw.com.br/sheet.pdf',
    ]) expect(() => validateSourceUrl(url, vw.allowedHosts)).toThrow();
  });
});
