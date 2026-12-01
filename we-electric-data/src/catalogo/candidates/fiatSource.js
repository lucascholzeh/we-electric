import { canonicalJson, extractionHash } from '../extraction/persist.js';
import { validateFiatContract } from '../extraction/fiatPdf.js';
import { verifyManufacturerPdfSource } from './toyotaSource.js';
import { candidateError } from './contract.js';

export async function verifyFiatSource(input) {
  validateFiatContract(input.contract);
  const result = await verifyManufacturerPdfSource({ ...input, sourceKey: 'fiat_stellantis', errorCode: 'FIAT_SOURCE_CHAIN_INVALID' });
  const s = input.contract.source, manifest = input.lineage.derivation.manifest;
  if (extractionHash(canonicalJson(manifest)) !== s.manifestSha256 || manifest.recipeVersion !== s.recipeVersion
    || manifest.field !== s.field || manifest.encoding !== s.encoding || s.provider !== 'firecrawl' || s.targetKind !== 'manufacturer'
    || extractionHash(canonicalJson(result)) !== s.canonicalResultSha256) throw candidateError('FIAT_SOURCE_CHAIN_INVALID');
  return result;
}
