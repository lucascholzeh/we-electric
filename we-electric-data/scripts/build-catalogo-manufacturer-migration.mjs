// Offline, deterministic authoring. The CLI creates an empty migration first.
import { readFile } from 'node:fs/promises';
import { writeNumericMigration } from './catalogo-numeric-migration-file.mjs';
import { manufacturerFixture } from './fixtures/manufacturer.mjs';
import { canonicalJson, candidateHash, MANUFACTURER_DESCRIPTOR_SHA256 } from '../src/catalogo/candidates/contract.js';

const dir = new URL('../supabase/migrations/', import.meta.url);
const target = new URL('20261117184719_catalogo_manufacturer_pdf.sql', dir);
const numeric = await readFile(new URL('20261112124853_catalogo_numeric_pdf.sql', dir), 'utf8');
const workbook = await readFile(new URL('20261112180117_catalogo_local_workbooks.sql', dir), 'utf8');
const f = await manufacturerFixture(), contract = f.layout;
const quote = (value) => `'${canonicalJson(value).replaceAll("'", "''")}'::jsonb`;
const replace = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`MANUFACTURER_MIGRATION_ANCHOR: ${from}`);
  return text.replace(from, () => to);
};
const section = (sql, name, end) => sql.slice(sql.indexOf(`CREATE OR REPLACE FUNCTION catalogo_ops.${name}(`), sql.indexOf(end));
const blockMap = Object.fromEntries(contract.blocks.map((b, i) => [b.id, { ...b, candidateSha256: candidateHash(canonicalJson(f.output.candidates[i])) }]));
const domains = [...new Set(contract.blocks.flatMap((b) => Object.values(b.fields).filter((v) => v.promotion === 'numeric').map((v) => v.domain)))];
const reportHash = candidateHash(canonicalJson(Object.fromEntries(Object.entries(f.output).filter(([k]) => k !== 'candidates'))));
let sql = `-- Closed manufacturer PDF policy; no source or artifact data is installed.
ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check CHECK
 (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1','inmetro-local-xlsx-review-v1','manufacturer-technical-pdf-v1'));
ALTER TABLE catalogo_ops.silver_review_fields DROP CONSTRAINT silver_review_fields_domain_field_check;
ALTER TABLE catalogo_ops.silver_review_fields ADD CONSTRAINT silver_review_fields_domain_field_check CHECK
 (domain_field IN ('fuel_consumption','nmhc_emission','nmog_nox_emission','co_emission','nox_emission','fossil_co2_emission',
 'total_co2_emission','fossil_co2e_emission','equivalent_electric_consumption','energy_consumption','electric_range',${domains.map((d) => `'${d}'`).join(',')}));

CREATE FUNCTION catalogo_ops.silver_manufacturer_blocks() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $map$ SELECT ${quote(blockMap)} $map$;

CREATE FUNCTION catalogo_ops.silver_manufacturer_proof(ids jsonb, refs jsonb, child uuid, report jsonb) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE paths jsonb; item text;
BEGIN
 SELECT jsonb_agg(path ORDER BY first_position) INTO paths FROM
  (SELECT path,min(n) AS first_position FROM jsonb_array_elements(catalogo_ops.silver_numeric_paths(refs,report)) WITH ORDINALITY AS x(path,n) GROUP BY path) p;
 PERFORM catalogo_ops.silver_check_evidence(ids);
 FOR item IN SELECT value FROM jsonb_array_elements_text(ids) LOOP
  IF NOT EXISTS(SELECT 1 FROM bronze.evidence e WHERE e.id=item::uuid AND e.artifact_id=child
   AND e.locator_kind='json_path' AND e.locator::jsonb=paths) THEN RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 END LOOP;
END $$;

CREATE FUNCTION catalogo_ops.silver_manufacturer_layout(adapter jsonb, descriptor_hash text, report jsonb,
 child bronze.artifacts, original bronze.artifacts) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE descriptor jsonb:=adapter->'contract'; source bronze.sources;
BEGIN
 SELECT * INTO source FROM bronze.sources WHERE id=original.source_id;
 IF (adapter->>'name'='manufacturer-pdf-candidates' AND adapter->>'version'='1'
  AND adapter=jsonb_build_object('name','manufacturer-pdf-candidates','version','1','contract',descriptor)
  AND descriptor_hash='${MANUFACTURER_DESCRIPTOR_SHA256}'
  AND catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(descriptor))=descriptor_hash
  AND source.kind='manufacturer' AND source.source_key='chevrolet'
  AND source.id::text=descriptor#>>'{source,sourceId}'
  AND original.id::text=descriptor#>>'{source,originalArtifactId}'
  AND child.id::text=descriptor#>>'{source,extractionArtifactId}'
  AND original.sha256=descriptor#>>'{source,originalSha256}' AND original.byte_length=(descriptor#>>'{source,originalByteLength}')::bigint
  AND child.sha256=descriptor#>>'{source,extractionSha256}' AND child.byte_length=(descriptor#>>'{source,extractionByteLength}')::bigint
  AND child.source_id=source.id AND child.parent_id=original.id AND original.kind='original' AND child.kind='extraction'
  AND original.media_type='application/pdf' AND child.media_type='application/json'
  AND original.storage_bucket='catalogo-artifacts' AND child.storage_bucket='catalogo-artifacts'
  AND original.provenance_status='documented' AND child.provenance_status='documented'
  AND source.terms=original.usage_terms AND child.usage_terms=original.usage_terms
  AND child.source_url IS NOT DISTINCT FROM original.source_url AND child.edition IS NOT DISTINCT FROM original.edition
  AND child.document_date IS NOT DISTINCT FROM original.document_date AND child.published_at IS NOT DISTINCT FROM original.published_at
  AND catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(report))='${reportHash}') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'MANUFACTURER_LAYOUT_INTEGRITY' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.lock_acquisition_source(source.id,original.usage_terms);
END $$;

CREATE FUNCTION catalogo_ops.silver_manufacturer_field(field_request jsonb, candidate silver.candidates,
 batch silver.candidate_batches, child bronze.artifacts, original bronze.artifacts) RETURNS text
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE descriptor jsonb:=catalogo_ops.silver_manufacturer_blocks()->(candidate.locator->>'blockId')->'fields'->(field_request->>'sourceFieldKey');
 source jsonb:=candidate.payload->'fields'->(field_request->>'sourceFieldKey'); context jsonb; values jsonb; attr record; proof bronze.evidence;
BEGIN
 context:=jsonb_build_object('unit',descriptor->'unit','fuel',NULL,'scenario',NULL,'cycle',NULL,'mode',NULL,'qualifiers',descriptor->'qualifiers');
 IF (descriptor->>'promotion'='numeric' AND source->>'promotion'='numeric' AND source->>'readingState'='parsed'
  AND source->'diagnostics'='[]'::jsonb AND field_request->>'decision' IN ('approve','correct') AND field_request->>'state'='confirmed'
  AND jsonb_typeof(field_request->'value')='string' AND field_request->>'value' ~ '^[0-9]+([.][0-9]+)?$'
  AND catalogo_ops.silver_numeric_value(field_request->>'value',descriptor->>'domain')
  AND field_request->'context'=context AND source->'context'=context) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_MANUFACTURER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
 values:=(context-'qualifiers')||(context->'qualifiers');
 IF jsonb_typeof(field_request->'contextEvidence') IS DISTINCT FROM 'object' OR EXISTS
  (SELECT 1 FROM jsonb_object_keys(field_request->'contextEvidence') k WHERE values->k IS NULL OR values->k='null'::jsonb) THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 FOR attr IN SELECT key,value FROM jsonb_each(values) WHERE value<>'null'::jsonb LOOP
  PERFORM catalogo_ops.silver_manufacturer_proof(field_request->'contextEvidence'->attr.key,descriptor->'contextEvidence'->attr.key,child.id,batch.report);
 END LOOP;
 IF field_request->>'decision'='correct' THEN
  PERFORM catalogo_ops.silver_check_evidence(field_request->'valueEvidenceIds',original.id);
  FOR proof IN SELECT e.* FROM bronze.evidence e WHERE e.id IN
   (SELECT value::uuid FROM jsonb_array_elements_text(field_request->'valueEvidenceIds')) LOOP
   IF proof.locator_kind<>'excerpt' OR NOT EXISTS (SELECT 1 FROM regexp_matches(proof.excerpt,'([0-9]+(?:[.,][0-9]+)*)','g') token
    WHERE replace(token[1],',','.')=field_request->>'value') THEN RAISE EXCEPTION 'SILVER_EVIDENCE_VALUE_MISMATCH' USING ERRCODE='23514'; END IF;
  END LOOP;
 END IF;
 RETURN descriptor->>'domain';
END $$;
`;

let persist = section(numeric, 'persist_candidate_batch', '\nCREATE OR REPLACE FUNCTION catalogo_ops.apply_silver_review(');
persist = persist.replace('CREATE OR REPLACE FUNCTION catalogo_ops.persist_candidate_batch', 'CREATE FUNCTION catalogo_ops.persist_manufacturer_candidate_batch');
const guardStart = persist.indexOf('  PERFORM catalogo_ops.silver_require_keys(ident,');
const guardEnd = persist.indexOf('  key:=catalogo_ops.silver_sha256(p_identity);');
persist = persist.slice(0, guardStart) + `  PERFORM catalogo_ops.silver_require_keys(ident,ARRAY['stagingContractVersion','extractionArtifactId','extractionArtifactSha256','canonicalResultSha256','adapterDescriptor','layoutDescriptorSha256']);
  IF p_identity IS DISTINCT FROM catalogo_ops.silver_canonical_json(ident) OR p_output IS DISTINCT FROM catalogo_ops.silver_canonical_json(output)
   OR ident->>'stagingContractVersion' IS DISTINCT FROM '1' OR ident->>'canonicalResultSha256' IS DISTINCT FROM ident#>>'{adapterDescriptor,contract,source,canonicalResultSha256}'
   OR jsonb_typeof(p_candidate_texts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_candidate_texts)<>2
   OR catalogo_ops.silver_sha256(p_output) IS DISTINCT FROM '${candidateHash(canonicalJson(f.output))}' THEN
   RAISE EXCEPTION 'MANUFACTURER_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
` + persist.slice(guardEnd);
persist = replace(persist, `  IF output->>'layoutId'='inmetro-pdf-2026-33-v1' THEN
    PERFORM catalogo_ops.silver_numeric_layout(ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',output,original);
  END IF;`, `  PERFORM catalogo_ops.silver_manufacturer_layout(ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',output-'candidates',child,original);`);
persist = replace(persist, "    row_payload:=(item.value#>>'{}')::jsonb;", `    row_payload:=(item.value#>>'{}')::jsonb;
    IF item.value#>>'{}' IS DISTINCT FROM catalogo_ops.silver_canonical_json(row_payload) THEN RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;`);

let review = section(numeric, 'apply_silver_review', '\nREVOKE ALL ON FUNCTION catalogo_ops.silver_canonical_json');
review = review.replace('CREATE OR REPLACE FUNCTION catalogo_ops.apply_silver_review', 'CREATE FUNCTION catalogo_ops.apply_manufacturer_silver_review');
review = replace(review, "req->>'policyVersion' IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1')", "req->>'policyVersion'='manufacturer-technical-pdf-v1'");
review = replace(review, "('defer','reject','approve_fields','correct_fields','resolve_conflict')", "('defer','reject','approve_fields','correct_fields')");
review = replace(review, "<=CASE WHEN req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN 33 ELSE 32 END", '<=64');
review = replace(review, '  req:=p_request::jsonb; req_hash:=catalogo_ops.silver_sha256(p_request);', `  req:=p_request::jsonb; req_hash:=catalogo_ops.silver_sha256(p_request);
  IF p_request IS DISTINCT FROM catalogo_ops.silver_canonical_json(req) THEN RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(req->'fields') f GROUP BY f->>'sourceFieldKey' HAVING count(*)>1) THEN
   RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;`);
const layoutStart = review.indexOf("  IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND batch.report");
const layoutEnd = review.indexOf('  SELECT * INTO head FROM catalogo_ops.silver_reviews');
review = review.slice(0, layoutStart) + `  PERFORM catalogo_ops.silver_manufacturer_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,child,original);
  IF catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(candidate.payload)) IS DISTINCT FROM candidate.candidate_sha256
   OR candidate.candidate_sha256 IS DISTINCT FROM catalogo_ops.silver_manufacturer_blocks()->(candidate.locator->>'blockId')->>'candidateSha256' THEN
   RAISE EXCEPTION 'CANDIDATE_INTEGRITY' USING ERRCODE='23514'; END IF;
` + review.slice(layoutEnd);
review = replace(review, "    IF EXISTS (SELECT 1 FROM jsonb_array_elements(req->'fields') f WHERE f->>'decision' NOT IN ('defer','reject')) THEN", "    IF identity IS NOT NULL OR EXISTS (SELECT 1 FROM jsonb_array_elements(req->'fields') f WHERE f->>'decision' NOT IN ('defer','reject')) THEN");
const attrStart = review.indexOf('      technical_id:=catalogo_ops.silver_check_evidence(identity');
const attrEnd = review.indexOf('\n    END LOOP;', attrStart);
review = review.slice(0, attrStart) + `      IF attr.key IN ('brandName','familyName','versionName','engineName','transmission') THEN
        field_key:=CASE attr.key WHEN 'brandName' THEN 'brandLabel' WHEN 'familyName' THEN 'modelLabel' WHEN 'versionName' THEN 'versionLabel'
         WHEN 'engineName' THEN 'engineLabel' ELSE 'transmissionLabel' END;
        IF candidate.payload->'fields'->field_key->'value' IS DISTINCT FROM attr.value THEN RAISE EXCEPTION 'SILVER_IDENTITY_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
        PERFORM catalogo_ops.silver_manufacturer_proof(identity->'evidence'->attr.key,
         catalogo_ops.silver_manufacturer_blocks()->(candidate.locator->>'blockId')->'identityEvidence'->attr.key,child.id,batch.report);
      ELSE
        technical_id:=catalogo_ops.silver_check_evidence(identity->'evidence'->attr.key,original.id);
      END IF;` + review.slice(attrEnd);
review = replace(review, "    domain_field:='fuel_consumption';", "    domain_field:='fuel_consumption';");
const mappingStart = review.indexOf("    domain_field:='fuel_consumption';");
const mappingEnd = review.indexOf("    fuel:=CASE", mappingStart);
review = review.slice(0, mappingStart) + `    domain_field:=catalogo_ops.silver_manufacturer_field(field_request,candidate,batch,child,original);
` + review.slice(mappingEnd);
const contextStart = review.indexOf("    PERFORM catalogo_ops.silver_require_keys(context,ARRAY[");
const contextEnd = review.indexOf("    IF target_state='confirmed' THEN", contextStart);
review = review.slice(0, contextStart) + review.slice(contextEnd);
review = replace(review, "ev_id:=catalogo_ops.silver_item_evidence(child.id,batch.report,jsonb_build_array(\n        CASE WHEN target_state='missing' THEN source_field->'header' ELSE source_field->'evidence' END));", 'ev_id:=catalogo_ops.silver_item_evidence(child.id,batch.report,source_field->\'evidence\');');
const completeStart = review.indexOf('    complete_context:=');
const completeEnd = review.indexOf('    IF NOT complete_context THEN', completeStart);
review = review.slice(0, completeStart) + '    complete_context:=false;\n' + review.slice(completeEnd);
review = replace(review, "    IF complete_context OR decision='correct' THEN", '    IF true THEN');
review = replace(review, "    actual_state:=target_state; resolved:='{}';", `    IF decision='approve' AND cardinality(compared)>0 THEN RAISE EXCEPTION 'SILVER_DUPLICATE_APPROVAL' USING ERRCODE='23514'; END IF;
    actual_state:=target_state; resolved:='{}';`);

let persistDispatch = workbook.slice(workbook.indexOf('CREATE FUNCTION catalogo_ops.persist_candidate_batch('), workbook.indexOf('\nCREATE FUNCTION catalogo_ops.apply_silver_review('));
persistDispatch = persistDispatch.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');
persistDispatch = replace(persistDispatch, " IF original.kind IS DISTINCT FROM 'local_submission' THEN", ` IF EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND (s.kind='manufacturer' OR s.source_key='chevrolet'))
  OR ident#>>'{adapterDescriptor,name}'='manufacturer-pdf-candidates' OR original.sha256='${contract.source.originalSha256}' THEN
  RETURN catalogo_ops.persist_manufacturer_candidate_batch(p_task_id,p_attempt_id,p_token,p_identity,p_output,p_candidate_texts);
 END IF;
 IF original.kind IS DISTINCT FROM 'local_submission' THEN`);
let reviewDispatch = workbook.slice(workbook.indexOf('CREATE FUNCTION catalogo_ops.apply_silver_review('), workbook.indexOf('\nDO $$ DECLARE signature text;'));
reviewDispatch = reviewDispatch.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');
reviewDispatch = replace(reviewDispatch, " IF batch.adapter_descriptor->>'name' IS DISTINCT FROM 'inmetro-row-candidates' THEN", ` IF batch.adapter_descriptor->>'name'='manufacturer-pdf-candidates'
  OR req->>'policyVersion'='manufacturer-technical-pdf-v1'
  OR EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND (s.kind='manufacturer' OR s.source_key='chevrolet')) THEN
  -- A workbook complement is never technical evidence for this policy.
  FOR evidence_id IN SELECT jsonb_array_elements_text(value) FROM (
   SELECT value FROM jsonb_each(coalesce(nullif(req#>'{identity,evidence}','null'),'{}'))
   UNION ALL SELECT e.value FROM jsonb_array_elements(coalesce(req->'fields','[]')) f CROSS JOIN LATERAL jsonb_each(coalesce(f->'contextEvidence','{}')) e
   UNION ALL SELECT f->'valueEvidenceIds' FROM jsonb_array_elements(coalesce(req->'fields','[]')) f WHERE f ? 'valueEvidenceIds') slots LOOP
   IF EXISTS(SELECT 1 FROM bronze.evidence e WHERE e.id=evidence_id::uuid AND catalogo_ops.local_workbook_quarantined(e.artifact_id)) THEN
    RAISE EXCEPTION 'LOCAL_WORKBOOK_PROVENANCE_PENDING' USING ERRCODE='23514'; END IF;
  END LOOP;
  RETURN catalogo_ops.apply_manufacturer_silver_review(p_request);
 END IF;
 IF batch.adapter_descriptor->>'name' IS DISTINCT FROM 'inmetro-row-candidates' THEN`);
sql += '\n' + persist + '\n' + review + '\n' + persistDispatch + '\n' + reviewDispatch + `
REVOKE ALL ON FUNCTION catalogo_ops.silver_manufacturer_blocks(),
 catalogo_ops.silver_manufacturer_proof(jsonb,jsonb,uuid,jsonb),
 catalogo_ops.silver_manufacturer_layout(jsonb,text,jsonb,bronze.artifacts,bronze.artifacts),
 catalogo_ops.silver_manufacturer_field(jsonb,silver.candidates,silver.candidate_batches,bronze.artifacts,bronze.artifacts),
 catalogo_ops.persist_manufacturer_candidate_batch(uuid,uuid,uuid,text,text,jsonb),catalogo_ops.apply_manufacturer_silver_review(text)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
`;
if (/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/u.test(sql)) throw new Error('MANUFACTURER_SQL_CONTAINS_EVIDENCE_UUID');
const written = await writeNumericMigration(target, sql);
process.stdout.write(`${written ? 'Wrote' : 'Preserved identical'} manufacturer migration (${Buffer.byteLength(sql)} bytes), offline.\n`);
