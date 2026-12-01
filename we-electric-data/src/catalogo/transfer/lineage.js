import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { sha256, fail, inspectText, inspectAsset, documentReview } from './security.js';
import { validatePdfResult } from '../extraction/pdfSchema.js';
import { validateHtmlResult } from '../extraction/htmlSchema.js';
import { validateParserResult } from '../extraction/isolatedRunner.js';
import { canonicalJson, loadApprovedExtractor } from '../extraction/persist.js';
import { loadApprovedHtmlExtractor } from '../extraction/firecrawlHtml.js';
import { WORKBOOK_DESCRIPTOR_SHA256 } from '../localWorkbookDeposit.js';
import { decodeCanonicalPdfBase64 } from '../extraction/firecrawlPdf.js';

const binaryMedia = new Set(['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel']);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const HASH = /^[a-f0-9]{64}$/u;
const keys = (object, expected) => object && Object.keys(object).sort().join(',') === expected.slice().sort().join(',');

// This file imports JSON validators and approved descriptors only. No original
// parser, Docker runner invocation, HTML interpretation or external acquisition.
export async function loadContactReviews(workspace) {
  const policy = JSON.parse(await readFile(new URL('./contact-reviews.json', import.meta.url), 'utf8'));
  if (!keys(policy, ['format', 'entries']) || policy.format !== 'catalogo-transfer-institutional-contact-reviews-v1'
    || !Array.isArray(policy.entries)) fail('TRANSFER_CONTACT_REVIEW_INVALID');
  const found = new Set();
  for (const entry of policy.entries) {
    if (!keys(entry, ['artifactId', 'artifactSha256', 'sourceId', 'contact', 'decision', 'purpose', 'reviewedBy', 'decisionReference', 'decisionSha256'])
      || !UUID.test(entry.artifactId) || !HASH.test(entry.artifactSha256) || !UUID.test(entry.sourceId)
      || typeof entry.contact !== 'string' || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/u.test(entry.contact)
      || entry.decision !== 'retain_public_institutional_contact' || entry.purpose !== 'manufacturer_support_contact'
      || typeof entry.reviewedBy !== 'string' || !entry.reviewedBy.trim() || entry.reviewedBy.length > 200
      || !/^docs\/catalogo\/[a-z0-9_-]+\.md$/u.test(entry.decisionReference) || !HASH.test(entry.decisionSha256)) fail('TRANSFER_CONTACT_REVIEW_INVALID');
    const identity = `${entry.artifactId}:${entry.contact}`;
    if (found.has(identity)) fail('TRANSFER_CONTACT_REVIEW_INVALID');
    found.add(identity);
    const decision = await readFile(resolve(workspace, entry.decisionReference));
    if (decision.length > 512 * 1024 || sha256(decision) !== entry.decisionSha256) fail('TRANSFER_CONTACT_REVIEW_INVALID');
  }
  return policy;
}

export function reviewedContacts(asset, policy) {
  return policy.entries.filter(entry => entry.artifactId === asset.id && entry.artifactSha256 === asset.sha256
    && entry.sourceId === asset.source_id && entry.decision === 'retain_public_institutional_contact'
    && entry.purpose === 'manufacturer_support_contact').map(entry => entry.contact);
}

function parseJson(bytes, asset) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { documentReview(asset, 'preserved_json_invalid'); }
}

export async function validatePreservedExtraction(original, extraction, envelope, { pdfDescriptor, htmlDescriptor } = {}) {
  const invalid = () => documentReview(original, 'isolated_extraction_lineage_invalid');
  if (!extraction || extraction.kind !== 'extraction' || extraction.parent_id !== original.id
    || extraction.source_id !== original.source_id || extraction.media_type !== 'application/json'
    || envelope?.contractVersion !== 1 || !envelope.result || envelope.result.input?.sha256 !== original.sha256
    || String(envelope.result.input?.byteLength) !== original.byte_length) invalid();
  try {
    if (original.media_type === 'application/pdf') {
      if (envelope.originalArtifactId !== original.id && envelope.derivedArtifactId !== original.id) invalid();
      if (envelope.originalArtifactId && envelope.inputSha256 !== original.sha256) invalid();
      const approved = pdfDescriptor ?? await loadApprovedExtractor();
      if (canonicalJson(envelope.extractorDescriptor) !== canonicalJson(approved)) invalid();
      validatePdfResult(envelope.result, { sha256: original.sha256, byteLength: Number(original.byte_length) });
    } else if (original.media_type === 'text/html') {
      if (envelope.derivedArtifactId !== original.id || envelope.format !== 'firecrawl_html') invalid();
      const approved = htmlDescriptor ?? await loadApprovedHtmlExtractor();
      if (canonicalJson(envelope.extractorDescriptor) !== canonicalJson(approved)) invalid();
      validateHtmlResult(envelope.result, { sha256: original.sha256, byteLength: Number(original.byte_length) });
    } else {
      if (envelope.format !== 'local_workbook' || envelope.originalArtifactId !== original.id
        || envelope.inputSha256 !== original.sha256 || envelope.descriptorSha256 !== WORKBOOK_DESCRIPTOR_SHA256) invalid();
      validateParserResult(envelope.result, { sha256: original.sha256, byteLength: Number(original.byte_length) });
    }
  } catch (error) {
    if (error.code === 'TRANSFER_DOCUMENT_REVIEW_REQUIRED') throw error;
    invalid();
  }
  return { originalArtifactId: original.id, originalSha256: original.sha256, extractionArtifactId: extraction.id,
    extractionSha256: extraction.sha256, sourceId: original.source_id };
}

export async function inspectPreservedAssets(assets, blobs, knownSecrets, policy) {
  const parsed = new Map();
  const byId = new Map(assets.map(asset => [asset.id, asset]));
  if (byId.size !== assets.length) fail('TRANSFER_ASSET_INVALID');
  const proofs = [];
  // Validate all content hashes before this function. JSON documents can then
  // be inspected as preserved bytes; binary/HTML inputs are never re-parsed.
  for (const asset of assets) {
    if (asset.media_type === 'application/json') parsed.set(asset.id, parseJson(blobs.get(asset.sha256), asset));
  }
  for (const asset of assets) {
    const children = assets.filter(child => child.parent_id === asset.id && child.kind === 'extraction');
    const requiresExtraction = binaryMedia.has(asset.media_type) || asset.media_type === 'text/html';
    let proof;
    if (requiresExtraction) {
      if (children.length !== 1) documentReview(asset, 'isolated_extraction_missing');
      const child = children[0]; const envelope = parsed.get(child.id);
      proof = await validatePreservedExtraction(asset, child, envelope);
      const contactContext = { asset, allowedContacts: reviewedContacts(asset, policy) };
      inspectText(blobs.get(child.sha256).toString('utf8'), knownSecrets, contactContext);
      proofs.push(proof);
    }
    const envelope = parsed.get(asset.id);
    if (asset.kind === 'response' && typeof envelope?.data?.rawHtml === 'string') {
      const derived = assets.filter(child => child.parent_id === asset.id && (binaryMedia.has(child.media_type) || child.media_type === 'text/html'));
      if (derived.length !== 1) documentReview(asset, 'embedded_document_lineage_missing');
      const extraction = assets.find(child => child.parent_id === derived[0].id && child.kind === 'extraction');
      const childEnvelope = parsed.get(extraction?.id);
      if (!childEnvelope || childEnvelope.responseArtifactId !== asset.id || childEnvelope.responseSha256 !== asset.sha256) documentReview(asset, 'embedded_document_lineage_invalid');
      let embedded;
      try {
        if (derived[0].media_type === 'application/pdf') embedded = decodeCanonicalPdfBase64(envelope.data.rawHtml);
        else if (derived[0].media_type === 'text/html') embedded = Buffer.from(envelope.data.rawHtml, 'utf8');
        else documentReview(asset, 'embedded_document_lineage_invalid');
      } catch { documentReview(asset, 'embedded_document_lineage_invalid'); }
      if (sha256(embedded) !== derived[0].sha256 || String(embedded.length) !== derived[0].byte_length) documentReview(asset, 'embedded_document_lineage_invalid');
    }
    // An extraction inherits only the exact reviewed public contact of its
    // verified original; secrets, CPF and client fields are never exempted.
    const parent = asset.kind === 'extraction' ? byId.get(asset.parent_id) : null;
    if (asset.kind === 'extraction' && (!parent || !binaryMedia.has(parent.media_type) && parent.media_type !== 'text/html')) documentReview(asset, 'isolated_extraction_lineage_invalid');
    const contacts = [...reviewedContacts(asset, policy), ...(parent ? reviewedContacts(parent, policy) : [])];
    await inspectAsset(blobs.get(asset.sha256), asset.media_type, knownSecrets,
      { asset, allowedContacts: contacts, preservedExtractionValidated: Boolean(proof) });
  }
  return proofs;
}
