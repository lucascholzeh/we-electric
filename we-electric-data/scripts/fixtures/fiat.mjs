import { readFile } from 'node:fs/promises';
import { adaptFiatPdf } from '../../src/catalogo/extraction/fiatPdf.js';

// Reconstruct the exact preserved result from durable positional maps and parser metadata.
export async function fiatFixture(name = 'pulse') {
  if (!['pulse', 'fastback'].includes(name)) throw new Error('INVALID_FIXTURE');
  const contract = JSON.parse(await readFile(new URL(`../../../docs/catalogo/fixtures/fiat-${name}-t200-hybrid-2p-v1-layout.json`, import.meta.url), 'utf8'));
  const { profiles, ...result } = structuredClone(metadata[name]);
  for (const page of result.pages) page.items = page.items.map((profile, itemIndex) => {
    const pin = contract.items[`${page.pageNumber}/${itemIndex}`];
    const [dir, height, fontName, hasEOL] = profiles[profile];
    return { itemIndex, str: pin.text, transform: [...pin.transform], width: pin.width, dir, height, fontName, hasEOL };
  });
  const { derivedArtifactId, derivedSha256, derivedBytes } = contract.source;
  const provenance = { derivedArtifactId, derivedSha256, derivedBytes };
  return { contract, result, provenance, output: adaptFiatPdf({ contract, result, provenance }) };
}

// Preserved PDF.js metadata omitted by the approved positional maps. No PDF bytes or local private paths.
const metadata = {
  pulse: {"input":{"byteLength":123551,"sha256":"ef7408cb166d19362722182844ecd85b272a77dc3cf37f420c166b9c3a6ee8fe"},"pages":[{"items":[0,1,2,3,0,4,5,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,1,6,4,5,4,5,1,6,4,5,1,6,4,7,5,1,6,4,5,1,6,4,5,1,6,4,5,8,6,9,10,8,6,4,7,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,6,4,5,6,4,5,4,5,11,6],"pageNumber":1,"rotate":0,"userUnit":1,"view":[0,0,612,792],"viewport":{"height":792,"rotation":0,"scale":1,"transform":[1,0,0,-1,0,792],"width":612}},{"items":[5,11,11,6,4,5,4,5,11,6,4,5,6,4,5,6,4,7,5,6,4,5,6,4,5,6,4,7,5,6,4,5,6,4,5,4,5,1,6,4,5,1,6,4,5,4,5,6,4,5,6,4,7,5,6,4,5,6,4,5,6,4,5,6,4,5,1,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,4,5,6,4,5,6,4,5,4,5,6,4,5,6],"pageNumber":2,"rotate":0,"userUnit":1,"view":[0,0,612,792],"viewport":{"height":792,"rotation":0,"scale":1,"transform":[1,0,0,-1,0,792],"width":612}}],"parser":{"name":"pdfjs","version":"6.5.438"},"schemaVersion":1,"profiles":[["ltr",14,"g_d0_f3",false],["ltr",0,"g_d0_f3",false],["ltr",14,"g_d0_f4",false],["ltr",0,"g_d0_f4",false],["ltr",0,"g_d0_f3",true],["ltr",12,"g_d0_f3",false],["ltr",12,"g_d0_f1",false],["ltr",12,"g_d0_f3",true],["ltr",0,"g_d0_f1",true],["ltr",0,"g_d0_f1",false],["ltr",12,"g_d0_f5",false],["ltr",12,"g_d0_f1",true]]},
  fastback: {"input":{"byteLength":108075,"sha256":"462b66954ccf0329341c5467115ff78f8e968e5a73a5277381561fcb4197f6cf"},"pages":[{"items":[0,1,2,3,0,4,5,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,6,4,5,1,6,4,5,4,5,1,6,4,5,1,6,7,8,9,6,4,10,5,1,6,4,5,1,6,4,5,1,6,4,5,11,6,7,8,11,6,4,10,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,1,6,4,5,6,4,5,6,4,5,4,5,12,6,4,5,6,4,5,4,5,12,6],"pageNumber":1,"rotate":0,"userUnit":1,"view":[0,0,612,792],"viewport":{"height":792,"rotation":0,"scale":1,"transform":[1,0,0,-1,0,792],"width":612}},{"items":[5,6,4,5,6,4,10,5,6,4,5,6,4,5,6,4,10,5,6,4,5,6,4,5,4,5,1,6,4,5,1,6,7,6,7,6,7,6,7,6,7,6,4,5,4,5,6,4,5,6,4,10,5,6,4,5,6,4,5,6,4,5,6,4,5,11,12,6,4,5,6,11,6,4,5,6,11,6,4,5,6,4,5,6,4,5,4,5,6,4,5,6,4,5,4,5,6,4,5,6],"pageNumber":2,"rotate":0,"userUnit":1,"view":[0,0,612,792],"viewport":{"height":792,"rotation":0,"scale":1,"transform":[1,0,0,-1,0,792],"width":612}}],"parser":{"name":"pdfjs","version":"6.5.438"},"schemaVersion":1,"profiles":[["ltr",14,"g_d0_f2",false],["ltr",0,"g_d0_f2",false],["ltr",14,"g_d0_f3",false],["ltr",0,"g_d0_f3",false],["ltr",0,"g_d0_f2",true],["ltr",12,"g_d0_f2",false],["ltr",12,"g_d0_f1",false],["ltr",0,"g_d0_f1",false],["ltr",12,"g_d0_f4",false],["ltr",0,"g_d0_f4",false],["ltr",12,"g_d0_f2",true],["ltr",0,"g_d0_f1",true],["ltr",12,"g_d0_f1",true]]},
};
