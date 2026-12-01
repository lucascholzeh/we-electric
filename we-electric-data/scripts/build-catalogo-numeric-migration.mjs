// Deterministic authoring helper: never connects to a database or edits installed migrations.
import { readFile } from 'node:fs/promises';
import { numericFields, canonicalJson, candidateHash } from '../src/catalogo/candidates/contract.js';
import { writeNumericMigration } from './catalogo-numeric-migration-file.mjs';

const dir = new URL('../supabase/migrations/', import.meta.url);
const previous = await readFile(new URL('20261107013523_catalogo_silver_candidates.sql', dir), 'utf8');
const contract = JSON.parse(await readFile(new URL('../../docs/catalogo/fixtures/inmetro-pdf-layouts.json', import.meta.url), 'utf8'));
const quote = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;
const layouts = Object.fromEntries(contract.layouts.map((layout) => [layout.layoutId, {
  ...layout, descriptorSha256: candidateHash(canonicalJson(layout)),
}]));
const replace = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`Missing migration anchor: ${from}`);
  return text.replace(from, () => to);
};
let sql = `-- Numeric PDF policy. Installed migrations and historical requests stay immutable.
ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check
 CHECK (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1'));
ALTER TABLE catalogo_ops.silver_review_fields DROP CONSTRAINT silver_review_fields_domain_field_check;
ALTER TABLE catalogo_ops.silver_review_fields ADD CONSTRAINT silver_review_fields_domain_field_check
 CHECK (domain_field IN ('fuel_consumption','nmhc_emission','nmog_nox_emission','co_emission','nox_emission',
 'fossil_co2_emission','total_co2_emission','fossil_co2e_emission','equivalent_electric_consumption','energy_consumption','electric_range'));

-- Private canonicalization validates the exact approved descriptor, not client labels.
CREATE FUNCTION catalogo_ops.silver_canonical_json(value jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $$
DECLARE result text;
BEGIN
 CASE jsonb_typeof(value)
 WHEN 'object' THEN SELECT '{'||coalesce(string_agg(to_jsonb(key)::text||':'||catalogo_ops.silver_canonical_json(v),',' ORDER BY key COLLATE "C"),'')||'}'
   INTO result FROM jsonb_each(value) AS x(key,v);
 WHEN 'array' THEN SELECT '['||coalesce(string_agg(catalogo_ops.silver_canonical_json(v),',' ORDER BY n),'')||']'
   INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS x(v,n);
 ELSE result:=value::text;
 END CASE;
 RETURN result;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_layout(descriptor jsonb, layout_hash text, report jsonb, original bronze.artifacts)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE layout jsonb:=(${quote(layouts)})->(report->>'layoutId');
BEGIN
 IF (layout IS NOT NULL AND descriptor->>'name'='inmetro-pdf-candidates' AND descriptor->>'version'='1'
  AND catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(descriptor->'contract'))='${candidateHash(canonicalJson(contract))}'
  AND layout_hash=layout->>'descriptorSha256' AND original.id::text=layout->>'originalArtifactId'
  AND original.sha256=layout->>'sourceSha256'
  AND report#>>'{extraction,originalArtifactId}'=original.id::text AND report#>>'{extraction,sourceSha256}'=original.sha256
  AND report#>>'{extraction,canonicalResultSha256}'=layout->>'canonicalResultSha256') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' USING ERRCODE='23514';
 END IF;
 RETURN layout;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_mapping(layout_id text, field_key text) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$ SELECT (${quote(numericFields)})->layout_id->field_key $$;
CREATE FUNCTION catalogo_ops.silver_numeric_value(value text, domain_field text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN length(value)<=100 AND value ~ '^[+-]?[0-9]+([.][0-9]+)?$'
 THEN CASE WHEN domain_field LIKE '%_emission' THEN value::numeric>=0 ELSE value::numeric>0 END ELSE false END
$$;
CREATE FUNCTION catalogo_ops.silver_numeric_paths(refs jsonb, report jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE ref jsonb; idx jsonb; paths jsonb:='[]'; page_number integer;
BEGIN
 IF jsonb_typeof(refs) IS DISTINCT FROM 'array' OR jsonb_array_length(refs) NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 FOR ref IN SELECT value FROM jsonb_array_elements(refs) LOOP
  page_number:=(ref->>'pageNumber')::integer;
  IF page_number<1 OR jsonb_typeof(ref->'itemIndexes') IS DISTINCT FROM 'array' OR jsonb_array_length(ref->'itemIndexes') NOT BETWEEN 1 AND 1000 THEN
   RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
  FOR idx IN SELECT value FROM jsonb_array_elements(ref->'itemIndexes') LOOP
   IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(report->'pages') p,jsonb_array_elements(p->'items') i
    WHERE (p->>'pageNumber')::integer=page_number AND i->'itemIndex'=idx) THEN
    RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
   paths:=paths||jsonb_build_array(format('result.pages[%s].items[%s]',page_number-1,(idx#>>'{}')::integer));
  END LOOP;
 END LOOP;
 RETURN paths;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_proof(ids jsonb, refs jsonb, child uuid, report jsonb) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE paths jsonb:=catalogo_ops.silver_numeric_paths(refs,report); item text;
BEGIN
 PERFORM catalogo_ops.silver_check_evidence(ids);
 FOR item IN SELECT value FROM jsonb_array_elements_text(ids) LOOP
  IF NOT EXISTS (SELECT 1 FROM bronze.evidence e WHERE e.id=item::uuid AND e.artifact_id=child
   AND e.locator_kind='json_path' AND e.locator::jsonb=paths) THEN
   RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 END LOOP;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_field(field_request jsonb, candidate silver.candidates,
 batch silver.candidate_batches, child bronze.artifacts, original bronze.artifacts) RETURNS text
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE layout jsonb; mapping jsonb; source jsonb:=candidate.payload->'fields'->(field_request->>'sourceFieldKey');
 context jsonb:=field_request->'context'; values jsonb; expected jsonb; known jsonb; refs jsonb; attr record; note jsonb;
 column_descriptor jsonb; page_number integer; header_refs jsonb; code jsonb; item text; proof bronze.evidence;
BEGIN
 layout:=catalogo_ops.silver_numeric_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,original);
 mapping:=catalogo_ops.silver_numeric_mapping(batch.report->>'layoutId',field_request->>'sourceFieldKey');
 IF mapping IS NULL THEN RAISE EXCEPTION 'SILVER_FIELD_UNSUPPORTED' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.silver_require_keys(source,ARRAY['key','text','normalizedLabel','value','normalizedDeclaredLabel','readingState',
  'diagnostics','evidence','header','expectedPosition','context','contextEvidence','calculationEligible','publicationStatus']);
 PERFORM catalogo_ops.silver_require_keys(source->'header',ARRAY['pageNumber','itemIndexes','texts']);
 PERFORM catalogo_ops.silver_require_keys(source->'evidence',ARRAY['pageNumber','itemIndexes']);
 PERFORM catalogo_ops.silver_require_keys(source->'contextEvidence',ARRAY['unit','fuel','cycle','mode','scenario','fuelGroup','applicabilityLabel','referenceFuelLabel','testProtocolLabel']);
 IF (source->>'readingState' IN ('parsed','absent_text','empty_text','marker_unresolved','invalid_value')
  AND jsonb_typeof(source->'diagnostics')='array' AND jsonb_typeof(source->'text')='string'
  AND jsonb_typeof(source#>'{header,texts}')='array' AND jsonb_array_length(source#>'{header,texts}')>0
  AND jsonb_typeof(source#>'{evidence,itemIndexes}')='array'
  AND CASE WHEN source->>'readingState'='parsed' THEN jsonb_typeof(source->'value')='string'
   AND source->>'value' ~ '^[+-]?[0-9]+([.][0-9]+)?$' AND source->>'value'=replace(btrim(source->>'text'),',','.')
   ELSE source->'value'='null'::jsonb END) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
 SELECT c INTO column_descriptor FROM jsonb_array_elements(layout->'columns') c WHERE c->>'field'=field_request->>'sourceFieldKey';
 page_number:=(candidate.locator->>'pageNumber')::integer;
 IF (source->>'key'=field_request->>'sourceFieldKey' AND source#>>'{header,pageNumber}'=page_number::text
  AND source#>>'{evidence,pageNumber}'=page_number::text
  AND source#>'{header,itemIndexes}'=coalesce(column_descriptor->'headerItemsByPage'->(page_number-1),column_descriptor->'headerItems')) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 header_refs:=jsonb_build_array(jsonb_build_object('pageNumber',page_number,'itemIndexes',source#>'{header,itemIndexes}'));
 PERFORM catalogo_ops.silver_numeric_paths(header_refs,batch.report);
 expected:=jsonb_build_object('unit',mapping->'unit','fuel',mapping->'fuel','scenario',mapping->'scenario','mode',mapping->'mode',
  'cycle',NULL,'fuelGroup',mapping->'fuelGroup','applicabilityLabel',mapping->'applicabilityLabel',
  'referenceFuelLabel',mapping->'referenceFuelLabel','testProtocolLabel',NULL);
 SELECT n INTO note FROM jsonb_array_elements(layout->'notes') n WHERE n ? 'testProtocolLabel' LIMIT 1;
 IF mapping->>'unit'='km/l' THEN expected:=expected||jsonb_build_object('testProtocolLabel',note->'testProtocolLabel'); END IF;
 IF mapping->>'fuelGroup'='gasoline_or_diesel' THEN
  code:=candidate.payload#>'{fields,fuelCode}';
  expected:=expected||jsonb_build_object('fuel',CASE code->>'text' WHEN 'F' THEN 'gasoline' WHEN 'G' THEN 'gasoline' WHEN 'D' THEN 'diesel' END);
  IF expected->>'fuel' IS NOT NULL AND (code#>>'{evidence,pageNumber}' IS DISTINCT FROM page_number::text
   OR jsonb_array_length(code#>'{evidence,itemIndexes}')<1) THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 END IF;
 IF source->'context' IS DISTINCT FROM expected THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(source#>'{evidence,itemIndexes}') idx WHERE NOT EXISTS (
  SELECT 1 FROM jsonb_array_elements(batch.report->'pages') p,jsonb_array_elements(p->'items') i
  WHERE p->>'pageNumber'=page_number::text AND i->'itemIndex'=idx AND i->>'candidateId'=candidate.payload->>'id'
   AND i->>'field'=field_request->>'sourceFieldKey' AND i->>'disposition'='candidate_field')) THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 IF expected->>'fuel' IS NOT NULL AND mapping->>'fuelGroup'='gasoline_or_diesel' AND EXISTS (
  SELECT 1 FROM jsonb_array_elements(code#>'{evidence,itemIndexes}') idx WHERE NOT EXISTS (
   SELECT 1 FROM jsonb_array_elements(batch.report->'pages') p,jsonb_array_elements(p->'items') i
   WHERE p->>'pageNumber'=page_number::text AND i->'itemIndex'=idx AND i->>'candidateId'=candidate.payload->>'id'
    AND i->>'field'='fuelCode' AND i->>'disposition'='candidate_field')) THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 values:=(context-'qualifiers')||(context->'qualifiers');
 IF jsonb_typeof(field_request->'contextEvidence') IS DISTINCT FROM 'object' OR EXISTS (
  SELECT 1 FROM jsonb_object_keys(field_request->'contextEvidence') k WHERE values->k IS NULL OR values->k='null'::jsonb) THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 IF mapping->>'domain' IN ('equivalent_electric_consumption','electric_range') AND
  (values->'fuel' IS DISTINCT FROM 'null'::jsonb OR values->>'mode' IS DISTINCT FROM 'electric') THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 IF mapping->>'domain'='equivalent_electric_consumption' AND values->'referenceFuelLabel' IS DISTINCT FROM coalesce(mapping->'referenceFuelLabel','null'::jsonb)
  OR mapping->>'fuelGroup'='gasoline_or_diesel' AND values->>'fuel' IS NOT NULL AND values->>'fuel' NOT IN ('gasoline','diesel') THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 known:=expected||jsonb_build_object('documentEdition',layout#>'{edition,value}');
 FOR attr IN SELECT key,value FROM jsonb_each(known) WHERE value<>'null'::jsonb LOOP
  IF values->attr.key IS DISTINCT FROM attr.value THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
  refs:=CASE WHEN attr.key='documentEdition' THEN jsonb_build_array(jsonb_build_object('pageNumber',layout#>'{edition,page}','itemIndexes',layout#>'{edition,itemIndexes}'))
   WHEN attr.key='testProtocolLabel' THEN jsonb_build_array(jsonb_build_object('pageNumber',note->'page','itemIndexes',note->'itemIndexes'))
   WHEN attr.key='fuel' AND mapping->>'fuelGroup'='gasoline_or_diesel' THEN header_refs||jsonb_build_array(code->'evidence') ELSE header_refs END;
  IF attr.key<>'documentEdition' AND source->'contextEvidence'->attr.key IS DISTINCT FROM refs THEN
   RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.silver_numeric_proof(field_request->'contextEvidence'->attr.key,refs,child.id,batch.report);
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_each(source->'contextEvidence') x WHERE expected->x.key IS NULL
  OR expected->x.key='null'::jsonb AND x.value<>'null'::jsonb) THEN RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 IF field_request->>'state'='confirmed' THEN
  IF NOT catalogo_ops.silver_numeric_value(field_request->>'value',mapping->>'domain') OR source->>'readingState' IS DISTINCT FROM 'parsed'
   OR NOT catalogo_ops.silver_numeric_value(source->>'value',mapping->>'domain') OR jsonb_array_length(source#>'{evidence,itemIndexes}') IS DISTINCT FROM 1
   OR source->>'value' IS DISTINCT FROM replace(btrim(source->>'text'),',','.') THEN RAISE EXCEPTION 'SILVER_VALUE_INVALID' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.silver_numeric_paths(jsonb_build_array(source->'evidence'),batch.report);
 END IF;
 IF field_request->>'decision' IN ('correct','resolve_conflict') AND field_request->>'value' IS NOT NULL THEN
  FOR item IN SELECT value FROM jsonb_array_elements_text(field_request->'valueEvidenceIds') LOOP
   SELECT * INTO proof FROM bronze.evidence WHERE id=item::uuid;
   IF proof.artifact_id=child.id THEN
    PERFORM catalogo_ops.silver_numeric_proof(jsonb_build_array(item),jsonb_build_array(source->'evidence'),child.id,batch.report);
    IF source->>'value' IS DISTINCT FROM field_request->>'value' THEN RAISE EXCEPTION 'SILVER_EVIDENCE_VALUE_MISMATCH' USING ERRCODE='23514'; END IF;
   ELSIF proof.locator_kind<>'excerpt' OR NOT EXISTS (SELECT 1 FROM regexp_matches(proof.excerpt,'([+-]?[0-9]+(?:[.,][0-9]+)*)','g') token
    WHERE replace(token[1],',','.')=field_request->>'value') THEN
    RAISE EXCEPTION 'SILVER_EVIDENCE_VALUE_MISMATCH' USING ERRCODE='23514'; END IF;
  END LOOP;
 END IF;
 RETURN mapping->>'domain';
END $$;
`;
let persist = previous.slice(previous.indexOf('CREATE FUNCTION catalogo_ops.persist_candidate_batch('), previous.indexOf('\nREVOKE ALL ON FUNCTION catalogo_ops.silver_sha256'));
persist = persist.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');
persist = replace(persist, "output->>'layoutId'='inmetro-pdf-2013-23-v1'", "output->>'layoutId' IN ('inmetro-pdf-2013-23-v1','inmetro-pdf-2026-33-v1')");
persist = replace(persist, '  PERFORM catalogo_ops.lock_acquisition_source(original.source_id,original.usage_terms);', `  IF output->>'layoutId'='inmetro-pdf-2026-33-v1' THEN
    PERFORM catalogo_ops.silver_numeric_layout(ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',output,original);
  END IF;
  PERFORM catalogo_ops.lock_acquisition_source(original.source_id,original.usage_terms);`);
let review = previous.slice(previous.indexOf('CREATE FUNCTION catalogo_ops.apply_silver_review('), previous.indexOf('\nREVOKE ALL ON FUNCTION catalogo_ops.silver_check_evidence'));
review = review.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');
review = replace(review, 'field_key text; decision text;', 'domain_field text; field_key text; decision text;');
review = replace(review, "req->>'policyVersion'='inmetro-liquid-2013-v1'", "req->>'policyVersion' IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1')");
review = replace(review, "jsonb_array_length(req->'fields')<=32", "jsonb_array_length(req->'fields')<=CASE WHEN req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN 33 ELSE 32 END");
review = replace(review, "  SELECT * INTO head FROM catalogo_ops.silver_reviews", `  IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND batch.report->>'layoutId' IS DISTINCT FROM 'inmetro-pdf-2013-23-v1' THEN
    RAISE EXCEPTION 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
  IF req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN
    PERFORM catalogo_ops.silver_numeric_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,original);
  END IF;
  SELECT * INTO head FROM catalogo_ops.silver_reviews`);
const oldMapping = "    IF field_key NOT IN ('ethanolCity','ethanolHighway','gasolineCity','gasolineHighway') THEN RAISE EXCEPTION 'SILVER_FIELD_UNSUPPORTED' USING ERRCODE='23514'; END IF;";
review = replace(review, oldMapping, `    domain_field:='fuel_consumption';
    IF req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN
      domain_field:=catalogo_ops.silver_numeric_field(field_request,candidate,batch,child,original);
    ELSE
${oldMapping}
    END IF;`);
review = replace(review, "    IF (context->>'unit'='km/l'", "    IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND (context->>'unit'='km/l'");
review = replace(review, "val !~ '^[+]?[0-9]+([.][0-9]+)?$' OR val::numeric<=0", "NOT catalogo_ops.silver_numeric_value(val,domain_field)");
review = replace(review, "IF context#>>'{qualifiers,documentEdition}' IS DISTINCT FROM original.edition", "IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND context#>>'{qualifiers,documentEdition}' IS DISTINCT FROM original.edition");
review = replace(review, "    IF NOT complete_context THEN qualifiers", `    IF req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN
      complete_context:=complete_context AND context->>'unit' IS NOT NULL AND context->>'fuel' IS NOT NULL AND context->>'scenario' IS NOT NULL;
    END IF;
    IF NOT complete_context THEN qualifiers`);
review = replace(review, "WHERE c.unit='km/l' AND c.fuel=fuel AND c.scenario=scenario", "WHERE c.unit=context->>'unit' AND c.fuel IS NOT DISTINCT FROM context->>'fuel' AND c.scenario IS NOT DISTINCT FROM context->>'scenario'");
review = review.replaceAll("prior.field<>'fuel_consumption'", 'prior.field<>domain_field').replaceAll("o.field='fuel_consumption'", 'o.field=domain_field');
review = replace(review, "VALUES('km/l',fuel,scenario,context->>'cycle'", "VALUES(context->>'unit',context->>'fuel',context->>'scenario',context->>'cycle'");
review = replace(review, "VALUES(subject_id,'fuel_consumption',ctx_id", 'VALUES(subject_id,domain_field,ctx_id');
review = replace(review, "field_request->>'reason','fuel_consumption',target_state", "field_request->>'reason',domain_field,target_state");
// Preserve legacy numeric validation exactly: negative lexical zero stays rejected.
review = replace(review, "NOT catalogo_ops.silver_numeric_value(val,domain_field)", "NOT catalogo_ops.silver_numeric_value(val,domain_field) OR req->>'policyVersion'='inmetro-liquid-2013-v1' AND val !~ '^[+]?[0-9]+([.][0-9]+)?$'");
sql += '\n' + persist + '\n' + review + `
REVOKE ALL ON FUNCTION catalogo_ops.silver_canonical_json(jsonb),catalogo_ops.silver_numeric_layout(jsonb,text,jsonb,bronze.artifacts),
 catalogo_ops.silver_numeric_mapping(text,text),catalogo_ops.silver_numeric_value(text,text),catalogo_ops.silver_numeric_paths(jsonb,jsonb),
 catalogo_ops.silver_numeric_proof(jsonb,jsonb,uuid,jsonb),
 catalogo_ops.silver_numeric_field(jsonb,silver.candidates,silver.candidate_batches,bronze.artifacts,bronze.artifacts)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_ingest,catalogo_reviewer,catalogo_publisher;
`;
const written = await writeNumericMigration(new URL('20261112124853_catalogo_numeric_pdf.sql', dir), sql);
process.stdout.write(`${written ? 'Wrote' : 'Preserved identical'} numeric PDF migration (${Buffer.byteLength(sql)} bytes); no database connection.\n`);
