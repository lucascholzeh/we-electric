import { readFile } from 'node:fs/promises';
import { adaptVwPdf } from '../../src/catalogo/extraction/vwPdf.js';

// Approved positional pins plus preserved parser metadata; no private PDF dependency.
export async function vwFixture() {
  const contract = JSON.parse(await readFile(new URL('../../../docs/catalogo/fixtures/vw-fox-16-totalflex-dados201302-1p-v1-layout.json', import.meta.url), 'utf8'));
  const { profiles, ...result } = structuredClone(metadata);
  for (const page of result.pages) page.items = page.items.map((profile, itemIndex) => {
    const pin = contract.items[`${page.pageNumber}/${itemIndex}`];
    const [dir, height, fontName, hasEOL] = profiles[profile];
    return { itemIndex, str: pin.text, transform: [...pin.transform], width: pin.width, dir, height, fontName, hasEOL };
  });
  const provenance = { originalArtifactId: contract.source.originalArtifactId, sourceSha256: contract.source.originalSha256,
    byteLength: contract.source.originalByteLength };
  return { contract, result, provenance, output: adaptVwPdf({ result, contract, provenance }) };
}

const metadata = {"input":{"byteLength":24271,"sha256":"50fd37d2c19bc3f36cd5cde0a8c29c07fb0982b7db90f90c95fcc662f313aec4"},"pages":[{"items":[0,1,2,3,2,3,4,4,4,2,3,4,4,2,3,2,3,4,2,3,2,3,4,4,2,5,0,1,4,4,4,4,2,5,0,1,4,2,5,0,1,4,4,4,2,5,0,1,4,2,5,6,0,1,4,4,4,4,2,5,0,1,4,4,2,5,0,1,4,4,2,5,0,1,4,4,2,5,0,1,2,3,4,2,3,2,3,4,2,3,2,3,4,2,3,2,3,4,2,3,2,3,2,5,0,1,4,4,2,1,7,5,0,1,2,5,8,9,1,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,2,5,9],"pageNumber":1,"rotate":0,"userUnit":1,"view":[0,0,612,792],"viewport":{"height":792,"rotation":0,"scale":1,"transform":[1,0,0,-1,0,792],"width":612}}],"parser":{"name":"pdfjs","version":"6.5.438"},"schemaVersion":1,"profiles":[["ltr",5.759997696,"g_d0_f1",false],["ltr",0,"g_d0_f2",true],["ltr",5.759997696,"g_d0_f2",false],["ltr",0,"g_d0_f2",false],["ltr",5.759997696,"g_d0_f2",true],["ltr",0,"g_d0_f1",true],["ltr",5.759997696,"g_d0_f1",true],["ltr",4.679998127999999,"g_d0_f2",false],["ltr",8.159996736,"g_d0_f1",true],["ltr",8.159996736,"g_d0_f1",false]]};
