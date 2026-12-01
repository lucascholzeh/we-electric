-- Closed BYD documentary branch. No source/artifact data or historical rewrites.
ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check CHECK
 (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1','inmetro-local-xlsx-review-v1','manufacturer-technical-pdf-v1','byd-manufacturer-documentary-v1'));

CREATE FUNCTION catalogo_ops.silver_byd_entries() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $map$ SELECT '{"byd-dolphin-review20260709-6p-v1":{"descriptorSha256":"19c4b135b271d079f13a66e0ee766df607ce5c3947ac2a459e93fb66b78080bd","canonicalResultSha256":"c726f0ca5d4d71a61ae0a0a80e67821e1394126165a12f56ba448eabfd6676df","originalSha256":"9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de","originalByteLength":1491049,"extractionSha256":"0b57f9e3122b3b85d809178c2b8fcf9b2489896a38f3d0c588ea82b9f784636a","extractionByteLength":43853,"outputSha256":"62e56cb77f03c177ccb6f21d742e97c81d4770f2776a36931be46f70780df943","reportSha256":"8914a1be44346d2203f68235b3f61edd4c102052a9a98781089a64d856e98928","candidateSha256":["d31580b73d0d18864cbbee0ae33c5bc5dfd3195375b242ccaf5f20541f9d7cfe"],"blockIds":["byd-dolphin-review20260709:document"],"fieldCounts":[90]},"byd-king-review20260709-6p-v1":{"descriptorSha256":"90e03bcb043489087f1fc3ece1857cdc7e76e55e18b0eba9ff5d539f21443053","canonicalResultSha256":"f8a2edb327d76f672216fdfd53ca54b0b18ea98793f8f567d010287e0def3e82","originalSha256":"190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33","originalByteLength":2325677,"extractionSha256":"f063d678389ae213c3e79077d8104f68090f24c5a3df3930dabd61bf06e7e787","extractionByteLength":60211,"outputSha256":"3190a94e0d10b975a6c636d1f903b9b66ad370071aeac2320caf8430578a2d86","reportSha256":"6042bbd10b241d86764526ec26c2954dbb66d95c167079d48b777f6540b9be32","candidateSha256":["4a043f7cb33bd4e095cb0dbf674642bba738248ba33c1363e53d258300074b2b","099fb2366a69d801bb12b430f0015476fc6f7ac436bc434aaaf621c07447f715"],"blockIds":["byd-king-review20260709:gl","byd-king-review20260709:gs"],"fieldCounts":[110,110]}}'::jsonb $map$;

CREATE FUNCTION catalogo_ops.silver_byd_layout(adapter jsonb,descriptor_hash text,report jsonb,
 child bronze.artifacts,original bronze.artifacts) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE descriptor jsonb:=adapter->'contract'; entry jsonb; source bronze.sources; extractor jsonb; extraction_key text;
BEGIN
 entry:=catalogo_ops.silver_byd_entries()->(descriptor->>'layoutId');
 SELECT * INTO source FROM bronze.sources WHERE id=original.source_id;
 PERFORM catalogo_ops.lock_acquisition_source(source.id,original.usage_terms);
 extractor:='{"id":"catalogo-pdfjs-text","version":"6.5.438","outputContractVersion":1,"validatorVersion":1,"imageId":"sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db","baseDigest":"node@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c","buildInputsSha256":"a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67","workbookParserVersion":"0.20.3","limits":{"inputBytes":52428800,"outputBytes":16777216,"pages":500,"items":1000000,"timeoutMs":120000},"pdfOptions":{"isEvalSupported":false,"useWasm":false,"useWorkerFetch":false,"disableFontFace":true,"useSystemFonts":false,"enableXfa":false,"stopAtErrors":true,"disableRange":true,"disableStream":true,"disableAutoFetch":true,"isOffscreenCanvasSupported":false,"isImageDecoderSupported":false},"textOptions":{"disableNormalization":true,"includeMarkedContent":false}}'::jsonb;
 extraction_key:=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(jsonb_build_object('contractVersion',1,
   'originalArtifactId',original.id::text,'inputSha256',original.sha256,'extractorDescriptor',extractor,'options','{}'::jsonb)));
 IF (entry IS NOT NULL AND adapter=jsonb_build_object('name','byd-manufacturer-pdf-candidates','version','1','contract',descriptor)
   AND descriptor_hash=entry->>'descriptorSha256' AND catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(descriptor))=descriptor_hash
   AND source.kind='manufacturer' AND source.source_key='byd' AND source.retention_allowed=true
   AND descriptor#>>'{source,kind}'=source.kind AND descriptor#>>'{source,sourceKey}'=source.source_key
   AND descriptor#>>'{source,sourceId}'=source.id::text AND descriptor#>>'{source,originalArtifactId}'=original.id::text
   AND descriptor#>>'{source,extractionArtifactId}'=child.id::text
   AND original.sha256=entry->>'originalSha256' AND original.byte_length=(entry->>'originalByteLength')::bigint
   AND child.sha256=entry->>'extractionSha256' AND child.byte_length=(entry->>'extractionByteLength')::bigint
   AND original.kind='original' AND child.kind='extraction' AND child.parent_id=original.id AND child.source_id=source.id
   AND original.media_type='application/pdf' AND child.media_type='application/json'
   AND original.storage_bucket='catalogo-artifacts' AND child.storage_bucket='catalogo-artifacts'
   AND child.storage_path='extractions/'||original.id||'/'||extraction_key||'.json'
   AND original.provenance_status='documented' AND child.provenance_status='documented'
   AND source.terms=original.usage_terms AND child.usage_terms=original.usage_terms
   AND child.source_url IS NOT DISTINCT FROM original.source_url AND child.edition IS NOT DISTINCT FROM original.edition
   AND child.document_date IS NOT DISTINCT FROM original.document_date AND child.published_at IS NOT DISTINCT FROM original.published_at
   AND catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(report))=entry->>'reportSha256') IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'BYD_LAYOUT_INTEGRITY' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM catalogo_ops.runs WHERE id=original.run_id AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BYD_SOURCE_RUN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM catalogo_ops.runs WHERE id=child.run_id AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BYD_SOURCE_RUN_INVALID' USING ERRCODE='23514'; END IF;
 RETURN entry;
END $$;

CREATE FUNCTION catalogo_ops.persist_byd_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,
 p_identity text,p_output text,p_candidate_texts jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
#variable_conflict use_variable
DECLARE ident jsonb; output jsonb; entry jsonb; key text; output_hash text; run_id uuid; task_payload jsonb;
 child bronze.artifacts; original bronze.artifacts; saved silver.candidate_batches; item record; row_payload jsonb; batch_id uuid;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_ingest','MEMBER') THEN RAISE EXCEPTION 'CANDIDATE_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_identity IS NULL OR p_output IS NULL OR octet_length(p_identity)>1048576 OR octet_length(p_output)>1048576
   OR p_candidate_texts IS NULL OR octet_length(p_candidate_texts::text)>2097152 THEN RAISE EXCEPTION 'CANDIDATE_LIMIT' USING ERRCODE='23514'; END IF;
 ident:=p_identity::jsonb; output:=p_output::jsonb;
 PERFORM catalogo_ops.silver_require_keys(ident,ARRAY['stagingContractVersion','extractionArtifactId','extractionArtifactSha256','canonicalResultSha256','adapterDescriptor','layoutDescriptorSha256']);
 SELECT * INTO child FROM bronze.artifacts WHERE id=(ident->>'extractionArtifactId')::uuid;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 entry:=catalogo_ops.silver_byd_layout(ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',output-'candidates',child,original);
 IF ident IS DISTINCT FROM jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id::text,'extractionArtifactSha256',child.sha256,
     'canonicalResultSha256',entry->>'canonicalResultSha256','adapterDescriptor',ident->'adapterDescriptor','layoutDescriptorSha256',entry->>'descriptorSha256')
   OR p_identity IS DISTINCT FROM catalogo_ops.silver_canonical_json(ident) OR p_output IS DISTINCT FROM catalogo_ops.silver_canonical_json(output)
   OR catalogo_ops.silver_sha256(p_output) IS DISTINCT FROM entry->>'outputSha256'
   OR jsonb_typeof(p_candidate_texts) IS DISTINCT FROM 'array'
   OR jsonb_array_length(p_candidate_texts) IS DISTINCT FROM jsonb_array_length(entry->'candidateSha256') THEN
   RAISE EXCEPTION 'BYD_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
 key:=catalogo_ops.silver_sha256(p_identity); output_hash:=catalogo_ops.silver_sha256(p_output);
 task_payload:=jsonb_build_object('batchKey',key,'identity',ident);
 run_id:=catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended(key,743923));
 PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 SELECT * INTO saved FROM silver.candidate_batches WHERE batch_key=key;
 IF FOUND THEN
   IF saved.identity<>ident OR saved.output_sha256<>output_hash OR saved.report<>(output-'candidates')
     OR saved.candidate_count<>jsonb_array_length(output->'candidates') THEN RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
   PERFORM 1 FROM catalogo_ops.runs WHERE id=saved.run_id AND operation='normalize' AND status<>'cancelled' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'BYD_BATCH_RUN_INVALID' USING ERRCODE='23514'; END IF;
   batch_id:=saved.id;
 ELSE
   INSERT INTO silver.candidate_batches(batch_key,extraction_artifact_id,canonical_result_sha256,staging_contract_version,
     adapter_descriptor,layout_descriptor_sha256,output_sha256,identity,report,candidate_count,run_id)
   VALUES(key,child.id,ident->>'canonicalResultSha256',1,ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',
     output_hash,ident,output-'candidates',jsonb_array_length(output->'candidates'),run_id) RETURNING id INTO batch_id;
 END IF;
 FOR item IN SELECT value,ordinality FROM jsonb_array_elements(p_candidate_texts) WITH ORDINALITY LOOP
   IF jsonb_typeof(item.value) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
   row_payload:=(item.value#>>'{}')::jsonb;
   IF item.value#>>'{}' IS DISTINCT FROM catalogo_ops.silver_canonical_json(row_payload)
     OR row_payload IS DISTINCT FROM output->'candidates'->(item.ordinality::integer-1)
     OR catalogo_ops.silver_sha256(item.value#>>'{}') IS DISTINCT FROM entry->'candidateSha256'->>(item.ordinality::integer-1) THEN
     RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
   IF saved.id IS NULL THEN
     INSERT INTO silver.candidates(batch_id,ordinal,source_candidate_key,locator,candidate_sha256,payload)
     VALUES(batch_id,item.ordinality-1,row_payload->>'id',row_payload->'locator',catalogo_ops.silver_sha256(item.value#>>'{}'),row_payload);
   ELSIF NOT EXISTS(SELECT 1 FROM silver.candidates c WHERE c.batch_id=saved.id AND c.ordinal=item.ordinality-1
     AND c.payload=row_payload AND c.candidate_sha256=catalogo_ops.silver_sha256(item.value#>>'{}')) THEN
     RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
 END LOOP;
 PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 RETURN jsonb_build_object('batchId',batch_id,'reused',saved.id IS NOT NULL,'candidateCount',jsonb_array_length(output->'candidates'));
END $$;

CREATE FUNCTION catalogo_ops.apply_byd_silver_review(p_request text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
#variable_conflict use_variable
DECLARE req jsonb; request_hash text; candidate silver.candidates; batch silver.candidate_batches; child bronze.artifacts; original bronze.artifacts;
 entry jsonb; existing catalogo_ops.silver_reviews; head catalogo_ops.silver_reviews; field jsonb; review_id uuid; expected_identity jsonb;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'SILVER_REVIEW_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_request IS NULL OR octet_length(p_request)>1048576 THEN RAISE EXCEPTION 'SILVER_REQUEST_LIMIT' USING ERRCODE='23514'; END IF;
 req:=p_request::jsonb; request_hash:=catalogo_ops.silver_sha256(p_request);
 PERFORM catalogo_ops.silver_require_keys(req,ARRAY['reviewKey','candidateId','candidateSha256','policyVersion','expectedPreviousReviewId','action','reason','identity','fields']);
 IF (p_request=catalogo_ops.silver_canonical_json(req) AND req->>'policyVersion'='byd-manufacturer-documentary-v1'
   AND req->>'action' IN ('defer','reject') AND req->'identity'='null'::jsonb AND jsonb_typeof(req->'reason')='string'
   AND jsonb_typeof(req->'candidateId')='string' AND jsonb_typeof(req->'candidateSha256')='string'
   AND jsonb_typeof(req->'expectedPreviousReviewId') IN ('null','string')
   AND length(btrim(req->>'reason')) BETWEEN 1 AND 4000 AND jsonb_typeof(req->'reviewKey')='string'
   AND length(btrim(req->>'reviewKey')) BETWEEN 1 AND 200 AND jsonb_typeof(req->'fields')='array'
   AND jsonb_array_length(req->'fields')<=110) IS DISTINCT FROM true THEN RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(req->'fields') f GROUP BY f->>'sourceFieldKey' HAVING count(*)>1) THEN
   RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid;
 SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
 SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 entry:=catalogo_ops.silver_byd_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,child,original);
 expected_identity:=jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id::text,'extractionArtifactSha256',child.sha256,
   'canonicalResultSha256',entry->>'canonicalResultSha256','adapterDescriptor',batch.adapter_descriptor,'layoutDescriptorSha256',entry->>'descriptorSha256');
 PERFORM 1 FROM catalogo_ops.runs WHERE id=batch.run_id AND operation='normalize' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BYD_BATCH_RUN_INVALID' USING ERRCODE='23514'; END IF;
 IF (batch.identity=expected_identity AND batch.batch_key=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(expected_identity))
   AND batch.output_sha256=entry->>'outputSha256' AND batch.canonical_result_sha256=entry->>'canonicalResultSha256'
   AND batch.candidate_count=jsonb_array_length(entry->'candidateSha256') AND candidate.ordinal>=0
   AND candidate.ordinal<batch.candidate_count AND candidate.candidate_sha256=req->>'candidateSha256'
   AND candidate.candidate_sha256=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(candidate.payload))
   AND candidate.candidate_sha256=entry->'candidateSha256'->>candidate.ordinal
   AND candidate.locator=candidate.payload->'locator' AND candidate.source_candidate_key=candidate.payload->>'id'
   AND candidate.locator->>'blockId'=entry->'blockIds'->>candidate.ordinal
   AND jsonb_array_length(req->'fields')<=(entry->'fieldCounts'->>candidate.ordinal)::integer) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'CANDIDATE_INTEGRITY' USING ERRCODE='23514'; END IF;
 FOR field IN SELECT value FROM jsonb_array_elements(req->'fields') LOOP
   PERFORM catalogo_ops.silver_require_keys(field,ARRAY['sourceFieldKey','decision','reason']);
   IF (jsonb_typeof(field->'sourceFieldKey')='string' AND length(btrim(field->>'sourceFieldKey')) BETWEEN 1 AND 128
     AND field->>'decision' IN ('defer','reject') AND jsonb_typeof(field->'reason')='string'
     AND length(btrim(field->>'reason')) BETWEEN 1 AND 4000 AND candidate.payload->'fields' ? (field->>'sourceFieldKey')) IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 END LOOP;
 PERFORM pg_advisory_xact_lock(hashtextextended(req->>'reviewKey',743925));
 SELECT * INTO candidate FROM silver.candidates WHERE id=candidate.id FOR UPDATE;
 SELECT * INTO existing FROM catalogo_ops.silver_reviews WHERE review_key=req->>'reviewKey';
 IF FOUND THEN
   IF existing.request<>req OR existing.proposal_sha256<>request_hash OR existing.candidate_id<>candidate.id THEN
     RAISE EXCEPTION 'SILVER_REVIEW_CONFLICT' USING ERRCODE='23514'; END IF;
   RETURN jsonb_build_object('reviewId',existing.id,'reused',true,'observationIds','[]'::jsonb);
 END IF;
 SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
 IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
 INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,policy_version,reason,request)
 VALUES(req->>'reviewKey',candidate.id,coalesce(head.sequence,0)+1,head.id,req->>'action',request_hash,'byd-manufacturer-documentary-v1',req->>'reason',req) RETURNING id INTO review_id;
 INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason)
 SELECT review_id,f->>'sourceFieldKey',f->>'decision',f->>'reason' FROM jsonb_array_elements(req->'fields') f;
 RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds','[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION catalogo_ops.silver_byd_entries(),
 catalogo_ops.silver_byd_layout(jsonb,text,jsonb,bronze.artifacts,bronze.artifacts),
 catalogo_ops.persist_byd_candidate_batch(uuid,uuid,uuid,text,text,jsonb),catalogo_ops.apply_byd_silver_review(text)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;

-- Preserve the installed dispatchers; prepend only the closed BYD branch.
CREATE OR REPLACE FUNCTION catalogo_ops.persist_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,p_identity text,p_output text,p_candidate_texts jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
#variable_conflict use_variable
DECLARE ident jsonb; output jsonb; child bronze.artifacts; original bronze.artifacts; source bronze.sources; entry jsonb;
 key text; task_payload jsonb; run_id uuid; saved silver.candidate_batches; batch_id uuid; item record; row_payload jsonb; adapter jsonb;
 extraction_identity jsonb; extraction_key text;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_ingest','MEMBER') THEN RAISE EXCEPTION 'CANDIDATE_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_identity IS NULL OR p_output IS NULL OR octet_length(p_identity)>1048576 OR octet_length(p_output)>134217728
   OR octet_length(p_candidate_texts::text)>268435456 THEN RAISE EXCEPTION 'CANDIDATE_LIMIT' USING ERRCODE='23514'; END IF;
 ident:=p_identity::jsonb; output:=p_output::jsonb;
 SELECT * INTO child FROM bronze.artifacts WHERE id=(ident->>'extractionArtifactId')::uuid;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 IF EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND s.source_key='byd')
   OR ident#>>'{adapterDescriptor,name}'='byd-manufacturer-pdf-candidates'
   OR original.sha256 IN ('9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de','190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33') THEN
   RETURN catalogo_ops.persist_byd_candidate_batch(p_task_id,p_attempt_id,p_token,p_identity,p_output,p_candidate_texts);
 END IF;
 IF EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND (s.kind='manufacturer' OR s.source_key='chevrolet'))
  OR ident#>>'{adapterDescriptor,name}'='manufacturer-pdf-candidates' OR original.sha256='45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17' THEN
  RETURN catalogo_ops.persist_manufacturer_candidate_batch(p_task_id,p_attempt_id,p_token,p_identity,p_output,p_candidate_texts);
 END IF;
 IF original.kind IS DISTINCT FROM 'local_submission' THEN
   IF catalogo_ops.local_workbook_quarantined(child.id) THEN RAISE EXCEPTION 'LOCAL_WORKBOOK_PROVENANCE_PENDING' USING ERRCODE='23514'; END IF;
   RETURN catalogo_ops.persist_pdf_candidate_batch_v1(p_task_id,p_attempt_id,p_token,p_identity,p_output,p_candidate_texts);
 END IF;
 entry:=catalogo_ops.local_workbook_entry(original.sha256);
 SELECT * INTO source FROM bronze.sources WHERE id=original.source_id;
 extraction_identity:=jsonb_build_object('format','local_workbook','contractVersion',1,'originalArtifactId',original.id,
   'inputSha256',original.sha256,'descriptorSha256','41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea','rawJsonSha256',entry->>'rawJsonSha256');
 extraction_key:=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(extraction_identity));
 adapter:=jsonb_build_object('name','inmetro-row-candidates','version','1.0.0','depositDescriptorSha256','41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea');
 IF ident IS DISTINCT FROM jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id,'extractionArtifactSha256',child.sha256,
   'canonicalResultSha256',entry->>'canonicalResultSha256','adapterDescriptor',adapter,'layoutDescriptorSha256',
   catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(catalogo_ops.local_workbook_descriptor()->'layout')))
   OR catalogo_ops.silver_sha256(p_output)<>entry->>'canonicalOutputSha256' OR p_identity<>catalogo_ops.silver_canonical_json(ident)
   OR (child.kind='extraction' AND child.source_id=original.source_id AND child.provenance_status='incomplete'
   AND child.storage_bucket='catalogo-artifacts' AND child.media_type='application/json' AND child.byte_length BETWEEN 1 AND 16777216
   AND child.storage_path='extractions/'||original.id||'/'||extraction_key||'.json' AND child.source_url IS NULL
   AND child.document_date IS NULL AND child.published_at IS NULL AND child.edition=original.edition
   AND original.provenance_status='incomplete' AND child.usage_terms=original.usage_terms AND source.source_key='inmetro-local-converted-quarantine-v1'
   AND source.kind='local' AND original.usage_terms=catalogo_ops.local_workbook_terms()
   AND EXISTS(SELECT 1 FROM bronze.local_submission_manifests WHERE artifact_id=original.id AND manifest=catalogo_ops.local_workbook_manifest(entry))) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
 IF jsonb_typeof(p_candidate_texts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_candidate_texts)<>(entry->>'candidateCount')::integer THEN
   RAISE EXCEPTION 'CANDIDATE_COUNT' USING ERRCODE='23514'; END IF;
 key:=catalogo_ops.silver_sha256(p_identity); task_payload:=jsonb_build_object('batchKey',key,'identity',ident);
 run_id:=catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 PERFORM catalogo_ops.lock_acquisition_source(source.id,source.terms);
 PERFORM pg_advisory_xact_lock(hashtextextended(key,743923));
 SELECT * INTO saved FROM silver.candidate_batches WHERE batch_key=key;
 IF FOUND THEN
   IF saved.identity<>ident OR saved.output_sha256<>entry->>'canonicalOutputSha256' OR saved.report<>output-'candidates'
     OR saved.candidate_count<>(entry->>'candidateCount')::integer THEN RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
   batch_id:=saved.id;
 ELSE
   INSERT INTO silver.candidate_batches(batch_key,extraction_artifact_id,canonical_result_sha256,staging_contract_version,
     adapter_descriptor,layout_descriptor_sha256,output_sha256,identity,report,candidate_count,run_id)
   VALUES(key,child.id,entry->>'canonicalResultSha256',1,adapter,ident->>'layoutDescriptorSha256',entry->>'canonicalOutputSha256',ident,
     output-'candidates',(entry->>'candidateCount')::integer,run_id) RETURNING id INTO batch_id;
 END IF;
 FOR item IN SELECT value,ordinality FROM jsonb_array_elements(p_candidate_texts) WITH ORDINALITY LOOP
   IF jsonb_typeof(item.value)<>'string' THEN RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
   row_payload:=(item.value#>>'{}')::jsonb;
   IF row_payload IS DISTINCT FROM output->'candidates'->(item.ordinality::integer-1)
     OR item.value#>>'{}' IS DISTINCT FROM catalogo_ops.silver_canonical_json(row_payload) THEN RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
   IF saved.id IS NULL THEN
     INSERT INTO silver.candidates(batch_id,ordinal,source_candidate_key,locator,candidate_sha256,payload)
     VALUES(batch_id,item.ordinality-1,row_payload->>'id',row_payload->'locator',catalogo_ops.silver_sha256(item.value#>>'{}'),row_payload);
   ELSIF NOT EXISTS(SELECT 1 FROM silver.candidates c WHERE c.batch_id=saved.id AND c.ordinal=item.ordinality-1 AND c.payload=row_payload
     AND c.candidate_sha256=catalogo_ops.silver_sha256(item.value#>>'{}')) THEN RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
 END LOOP;
 PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 RETURN jsonb_build_object('batchId',batch_id,'reused',saved.id IS NOT NULL,'candidateCount',entry->'candidateCount');
END $$;

CREATE OR REPLACE FUNCTION catalogo_ops.apply_silver_review(p_request text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
#variable_conflict use_variable
DECLARE req jsonb; candidate silver.candidates; batch silver.candidate_batches; existing catalogo_ops.silver_reviews;
 head catalogo_ops.silver_reviews; original bronze.artifacts; child bronze.artifacts; field jsonb; evidence_id text;
 review_id uuid; request_hash text; row_source record;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'SILVER_REVIEW_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_request IS NULL OR octet_length(p_request)>1048576 THEN RAISE EXCEPTION 'SILVER_REQUEST_LIMIT' USING ERRCODE='23514'; END IF;
 req:=p_request::jsonb;
 SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid;
 SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
 SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 IF batch.adapter_descriptor->>'name'='byd-manufacturer-pdf-candidates' OR req->>'policyVersion'='byd-manufacturer-documentary-v1'
   OR EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND s.source_key='byd')
   OR original.sha256 IN ('9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de','190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33') THEN
   RETURN catalogo_ops.apply_byd_silver_review(p_request);
 END IF;
 IF batch.adapter_descriptor->>'name'='manufacturer-pdf-candidates'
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
 IF batch.adapter_descriptor->>'name' IS DISTINCT FROM 'inmetro-row-candidates' THEN
   IF req->>'policyVersion'='inmetro-local-xlsx-review-v1' THEN RAISE EXCEPTION 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
   IF catalogo_ops.local_workbook_quarantined(child.id) THEN RAISE EXCEPTION 'LOCAL_WORKBOOK_PROVENANCE_PENDING' USING ERRCODE='23514'; END IF;
   -- Inspect only typed evidence slots, before delegating either PDF policy.
   FOR evidence_id IN SELECT jsonb_array_elements_text(value) FROM (
     SELECT value FROM jsonb_each(coalesce(nullif(req#>'{identity,evidence}','null'),'{}'))
     UNION ALL SELECT e.value FROM jsonb_array_elements(coalesce(req->'fields','[]')) f
       CROSS JOIN LATERAL jsonb_each(coalesce(f->'contextEvidence','{}')) e
     UNION ALL SELECT f->'valueEvidenceIds' FROM jsonb_array_elements(coalesce(req->'fields','[]')) f WHERE f ? 'valueEvidenceIds') slots
   LOOP
     IF EXISTS(SELECT 1 FROM bronze.evidence e WHERE e.id=evidence_id::uuid AND catalogo_ops.local_workbook_quarantined(e.artifact_id)) THEN
       RAISE EXCEPTION 'LOCAL_WORKBOOK_PROVENANCE_PENDING' USING ERRCODE='23514'; END IF;
   END LOOP;
   RETURN catalogo_ops.apply_pdf_silver_review_v1(p_request);
 END IF;
 IF req->>'policyVersion' IS DISTINCT FROM 'inmetro-local-xlsx-review-v1' THEN RAISE EXCEPTION 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.silver_require_keys(req,ARRAY['reviewKey','candidateId','candidateSha256','policyVersion','expectedPreviousReviewId','action','reason','identity','fields']);
 IF (req->>'action' IN ('defer','reject') AND req->'identity'='null'::jsonb AND length(btrim(req->>'reason')) BETWEEN 1 AND 4000
   AND length(btrim(req->>'reviewKey')) BETWEEN 1 AND 200 AND jsonb_typeof(req->'fields')='array' AND jsonb_array_length(req->'fields')<=28) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_PROVENANCE_PENDING' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(req->'fields') f GROUP BY f->>'sourceFieldKey' HAVING count(*)>1) THEN
   RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 FOR field IN SELECT value FROM jsonb_array_elements(req->'fields') LOOP
   PERFORM catalogo_ops.silver_require_keys(field,ARRAY['sourceFieldKey','decision','reason']);
   IF (field->>'decision' IN ('defer','reject') AND length(btrim(field->>'reason')) BETWEEN 1 AND 4000
     AND candidate.payload->'fields' ? (field->>'sourceFieldKey')) IS DISTINCT FROM true THEN RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 END LOOP;
 PERFORM catalogo_ops.lock_acquisition_source(original.source_id,original.usage_terms);
 IF original.kind IS DISTINCT FROM 'local_submission' OR original.provenance_status IS DISTINCT FROM 'incomplete' THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
 request_hash:=catalogo_ops.silver_sha256(p_request);
 PERFORM pg_advisory_xact_lock(hashtextextended(req->>'reviewKey',743925));
 SELECT * INTO existing FROM catalogo_ops.silver_reviews WHERE review_key=req->>'reviewKey';
 IF FOUND THEN
   IF existing.request<>req OR existing.proposal_sha256<>request_hash THEN RAISE EXCEPTION 'SILVER_REVIEW_CONFLICT' USING ERRCODE='23514'; END IF;
   RETURN jsonb_build_object('reviewId',existing.id,'reused',true,'observationIds','[]'::jsonb);
 END IF;
 SELECT * INTO candidate FROM silver.candidates WHERE id=candidate.id FOR UPDATE;
 IF candidate.candidate_sha256 IS DISTINCT FROM req->>'candidateSha256' THEN RAISE EXCEPTION 'SILVER_CANDIDATE_CHANGED' USING ERRCODE='23514'; END IF;
 SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
 IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
 INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,policy_version,reason,request)
 VALUES(req->>'reviewKey',candidate.id,coalesce(head.sequence,0)+1,head.id,req->>'action',request_hash,'inmetro-local-xlsx-review-v1',req->>'reason',req) RETURNING id INTO review_id;
 INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason)
 SELECT review_id,f->>'sourceFieldKey',f->>'decision',f->>'reason' FROM jsonb_array_elements(req->'fields') f;
 RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds','[]'::jsonb);
END $$;

