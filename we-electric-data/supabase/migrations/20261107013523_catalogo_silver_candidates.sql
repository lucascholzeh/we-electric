-- Stage 4: private immutable occurrences and audited silver decisions.
-- Apply only after the four installed migrations. No existing row is rewritten.
CREATE TABLE silver.candidate_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_key text NOT NULL UNIQUE CHECK (batch_key ~ '^[0-9a-f]{64}$'),
  extraction_artifact_id uuid NOT NULL REFERENCES bronze.artifacts ON DELETE RESTRICT,
  canonical_result_sha256 text NOT NULL CHECK (canonical_result_sha256 ~ '^[0-9a-f]{64}$'),
  staging_contract_version integer NOT NULL CHECK (staging_contract_version = 1),
  adapter_descriptor jsonb NOT NULL CHECK (jsonb_typeof(adapter_descriptor) = 'object'),
  layout_descriptor_sha256 text NOT NULL CHECK (layout_descriptor_sha256 ~ '^[0-9a-f]{64}$'),
  output_sha256 text NOT NULL CHECK (output_sha256 ~ '^[0-9a-f]{64}$'),
  identity jsonb NOT NULL CHECK (jsonb_typeof(identity) = 'object'),
  report jsonb NOT NULL CHECK (jsonb_typeof(report) = 'object' AND NOT report ? 'candidates'),
  candidate_count integer NOT NULL CHECK (candidate_count BETWEEN 0 AND 100000),
  run_id uuid NOT NULL REFERENCES catalogo_ops.runs ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX candidate_batches_extraction_idx ON silver.candidate_batches(extraction_artifact_id);
CREATE INDEX candidate_batches_run_idx ON silver.candidate_batches(run_id);
CREATE TABLE silver.candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES silver.candidate_batches ON DELETE RESTRICT,
  ordinal integer NOT NULL CHECK (ordinal BETWEEN 0 AND 99999),
  source_candidate_key text NOT NULL CHECK (length(source_candidate_key) BETWEEN 1 AND 256),
  locator jsonb NOT NULL CHECK (jsonb_typeof(locator) = 'object'),
  candidate_sha256 text NOT NULL CHECK (candidate_sha256 ~ '^[0-9a-f]{64}$'),
  payload jsonb NOT NULL CHECK ((jsonb_typeof(payload) = 'object'
    AND payload->>'id' = source_candidate_key AND payload->'locator' = locator
    AND payload->>'publicationStatus' = 'pending_review'
    AND jsonb_typeof(payload->'fields') = 'object') IS TRUE),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (batch_id, source_candidate_key), UNIQUE (batch_id, ordinal)
);
CREATE TABLE catalogo_ops.silver_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_key text NOT NULL UNIQUE CHECK (length(btrim(review_key)) BETWEEN 1 AND 200),
  candidate_id uuid NOT NULL REFERENCES silver.candidates ON DELETE RESTRICT,
  sequence integer NOT NULL CHECK (sequence > 0),
  previous_review_id uuid,
  action text NOT NULL CHECK (action IN ('defer','reject','approve_fields','correct_fields','resolve_conflict')),
  proposal_sha256 text NOT NULL CHECK (proposal_sha256 ~ '^[0-9a-f]{64}$'),
  policy_version text NOT NULL CHECK (policy_version = 'inmetro-liquid-2013-v1'),
  identity_snapshot jsonb,
  subject_id uuid REFERENCES silver.subjects ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 4000),
  actor text NOT NULL DEFAULT session_user,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  request jsonb NOT NULL CHECK (jsonb_typeof(request) = 'object'),
  UNIQUE (candidate_id, sequence), UNIQUE (id, candidate_id),
  FOREIGN KEY (previous_review_id, candidate_id) REFERENCES catalogo_ops.silver_reviews(id, candidate_id) ON DELETE RESTRICT,
  CHECK ((sequence = 1) = (previous_review_id IS NULL))
);
CREATE INDEX silver_reviews_head_idx ON catalogo_ops.silver_reviews(candidate_id, sequence DESC);
CREATE INDEX silver_reviews_previous_idx ON catalogo_ops.silver_reviews(previous_review_id, candidate_id);
CREATE INDEX silver_reviews_subject_idx ON catalogo_ops.silver_reviews(subject_id);
CREATE TABLE catalogo_ops.silver_review_fields (
  review_id uuid NOT NULL REFERENCES catalogo_ops.silver_reviews ON DELETE RESTRICT,
  source_field_key text NOT NULL CHECK (length(source_field_key) BETWEEN 1 AND 128),
  decision text NOT NULL CHECK (decision IN ('defer','reject','approve','correct','resolve_conflict')),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 4000),
  domain_field text CHECK (domain_field = 'fuel_consumption'),
  intended_state text CHECK (intended_state IN ('confirmed','missing','invalid','conflicting')),
  context_id uuid REFERENCES silver.contexts ON DELETE RESTRICT,
  evidence_id uuid REFERENCES bronze.evidence ON DELETE RESTRICT,
  observation_id uuid REFERENCES silver.observations ON DELETE RESTRICT,
  context_evidence jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(context_evidence) = 'object'),
  compared_observation_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(compared_observation_ids) <= 1000),
  resolved_observation_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(resolved_observation_ids) <= 1000),
  PRIMARY KEY (review_id, source_field_key),
  CHECK ((decision IN ('defer','reject')) = (observation_id IS NULL)),
  CHECK (observation_id IS NULL OR (domain_field IS NOT NULL AND intended_state IS NOT NULL AND context_id IS NOT NULL AND evidence_id IS NOT NULL))
);
CREATE UNIQUE INDEX silver_review_fields_observation_idx ON catalogo_ops.silver_review_fields(observation_id) WHERE observation_id IS NOT NULL;
CREATE INDEX silver_review_fields_context_idx ON catalogo_ops.silver_review_fields(context_id);
CREATE INDEX silver_review_fields_evidence_idx ON catalogo_ops.silver_review_fields(evidence_id);

DO $$
DECLARE relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['silver.candidate_batches','silver.candidates','catalogo_ops.silver_reviews','catalogo_ops.silver_review_fields'] LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', relation);
    EXECUTE format('CREATE POLICY silver_private_read ON %s FOR SELECT TO catalogo_ingest,catalogo_reviewer USING (true)', relation);
    EXECUTE format('CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation()', relation);
    EXECUTE format('REVOKE ALL ON %s FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer', relation);
    EXECUTE format('GRANT SELECT ON %s TO catalogo_ingest,catalogo_reviewer', relation);
  END LOOP;
  FOREACH relation IN ARRAY ARRAY['silver.families','silver.vehicles','silver.external_identifiers','silver.generations','silver.observations'] LOOP
    EXECUTE format('DROP POLICY catalogo_internal ON %s', relation);
    EXECUTE format('CREATE POLICY silver_read ON %s FOR SELECT TO catalogo_ingest,catalogo_reviewer USING (true)', relation);
    EXECUTE format('REVOKE UPDATE,DELETE,TRUNCATE ON %s FROM catalogo_ingest,catalogo_reviewer', relation);
    IF relation IN ('silver.families','silver.vehicles','silver.external_identifiers') THEN
      EXECUTE format('CREATE POLICY silver_pending_insert ON %s FOR INSERT TO catalogo_ingest,catalogo_reviewer WITH CHECK (resolution_state = ''pending'')', relation);
    ELSIF relation = 'silver.generations' THEN
      EXECUTE format('CREATE POLICY silver_pending_insert ON %s FOR INSERT TO catalogo_ingest,catalogo_reviewer WITH CHECK (identity_evidence_id IS NULL)', relation);
    END IF;
  END LOOP;
END $$;
REVOKE INSERT ON silver.observations FROM catalogo_ingest,catalogo_reviewer;

-- Hash supplied canonical UTF-8 bytes, not PostgreSQL's jsonb text rendering.
-- The trusted host uses canonicalJson and validates the complete bronze envelope.
CREATE FUNCTION catalogo_ops.silver_sha256(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(value,'UTF8')),'hex')
$$;
CREATE FUNCTION catalogo_ops.silver_require_keys(value jsonb, required text[], optional text[] DEFAULT '{}') RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF jsonb_typeof(value) IS DISTINCT FROM 'object' OR NOT value ?& required
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(value) k WHERE NOT k = ANY(required || optional)) THEN
    RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514';
  END IF;
END $$;

CREATE FUNCTION catalogo_ops.silver_guard_lease(task_id uuid, attempt_id uuid, token uuid, task_payload jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE task catalogo_ops.tasks; attempt catalogo_ops.attempts; run catalogo_ops.runs;
BEGIN
  SELECT * INTO task FROM catalogo_ops.tasks WHERE id=task_id FOR UPDATE;
  SELECT * INTO attempt FROM catalogo_ops.attempts WHERE id=attempt_id FOR UPDATE;
  SELECT * INTO run FROM catalogo_ops.runs WHERE id=task.run_id FOR SHARE;
  IF (task.operation='normalize' AND task.status='running' AND task.lease_token=token
    AND task.leased_until>clock_timestamp() AND task.payload=task_payload
    AND task.idempotency_key=task_payload->>'batchKey'
    AND attempt.task_id=task.id AND attempt.attempt_number=task.attempt_count AND attempt.status='running'
    AND run.operation='normalize' AND run.status IN ('pending','running')) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CANDIDATE_LEASE_REJECTED' USING ERRCODE='23514';
  END IF;
  RETURN run.id;
END $$;

CREATE FUNCTION catalogo_ops.persist_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,
  p_identity text,p_output text,p_candidate_texts jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '10s' AS $$
#variable_conflict use_variable
DECLARE ident jsonb; output jsonb; key text; output_hash text; run_id uuid; task_payload jsonb;
  child bronze.artifacts; original bronze.artifacts; saved silver.candidate_batches; item record; row_payload jsonb; batch_id uuid;
BEGIN
  IF NOT pg_has_role(session_user,'catalogo_ingest','MEMBER') THEN RAISE EXCEPTION 'CANDIDATE_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
  IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
    RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
  IF octet_length(p_identity)>1048576 OR octet_length(p_output)>134217728 OR p_identity IS NULL OR p_output IS NULL THEN
    RAISE EXCEPTION 'CANDIDATE_LIMIT' USING ERRCODE='23514'; END IF;
  ident:=p_identity::jsonb; output:=p_output::jsonb;
  PERFORM catalogo_ops.silver_require_keys(ident,ARRAY['stagingContractVersion','extractionArtifactId','extractionArtifactSha256','canonicalResultSha256','adapterDescriptor','layoutDescriptorSha256']);
  IF (ident->>'stagingContractVersion'='1' AND ident#>>'{adapterDescriptor,name}'='inmetro-pdf-candidates'
    AND ident#>>'{adapterDescriptor,version}'='1' AND jsonb_typeof(ident->'adapterDescriptor')='object'
    AND output->>'layoutId'='inmetro-pdf-2013-23-v1' AND output->>'classification'='supported_layout'
    AND output->>'contractId'='inmetro-pdf-text-candidates-v1' AND output->>'schemaVersion'='1'
    AND output->'adapter'=jsonb_build_object('name','inmetro-pdf-candidates','version','1')
    AND output->>'publicationStatus'='pending_review'
    AND jsonb_typeof(output->'candidates')='array' AND jsonb_typeof(p_candidate_texts)='array') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CANDIDATE_LAYOUT_UNSUPPORTED' USING ERRCODE='23514'; END IF;
  IF jsonb_array_length(output->'candidates')>100000 OR jsonb_array_length(p_candidate_texts)<>jsonb_array_length(output->'candidates') THEN
    RAISE EXCEPTION 'CANDIDATE_COUNT' USING ERRCODE='23514'; END IF;
  IF octet_length(p_candidate_texts::text)>268435456 THEN RAISE EXCEPTION 'CANDIDATE_LIMIT' USING ERRCODE='23514'; END IF;
  key:=catalogo_ops.silver_sha256(p_identity); output_hash:=catalogo_ops.silver_sha256(p_output);
  task_payload:=jsonb_build_object('batchKey',key,'identity',ident);
  run_id:=catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
  SELECT * INTO child FROM bronze.artifacts WHERE id=(ident->>'extractionArtifactId')::uuid;
  SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
  IF (child.kind='extraction' AND original.kind='original' AND child.source_id=original.source_id
    AND child.sha256=ident->>'extractionArtifactSha256' AND child.usage_terms=original.usage_terms
    AND child.provenance_status='documented' AND original.provenance_status='documented'
    AND child.media_type='application/json' AND original.media_type='application/pdf'
    AND child.byte_length BETWEEN 1 AND 16777216 AND original.byte_length>0
    AND child.edition IS NOT DISTINCT FROM original.edition
    AND child.source_url IS NOT DISTINCT FROM original.source_url
    AND child.document_date IS NOT DISTINCT FROM original.document_date
    AND child.published_at IS NOT DISTINCT FROM original.published_at
    AND output#>>'{extraction,canonicalResultSha256}'=ident->>'canonicalResultSha256'
    AND output#>>'{extraction,originalArtifactId}'=original.id::text
    AND output#>>'{extraction,sourceSha256}'=original.sha256) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CANDIDATE_PROVENANCE' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.lock_acquisition_source(original.source_id,original.usage_terms);
  PERFORM pg_advisory_xact_lock(hashtextextended(key,743923));
  PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
  SELECT * INTO saved FROM silver.candidate_batches WHERE batch_key=key;
  IF FOUND THEN
    IF saved.identity<>ident OR saved.output_sha256<>output_hash OR saved.report<>(output-'candidates')
      OR saved.candidate_count<>jsonb_array_length(output->'candidates') THEN
      RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
    batch_id:=saved.id;
  ELSE
    INSERT INTO silver.candidate_batches(batch_key,extraction_artifact_id,canonical_result_sha256,staging_contract_version,
      adapter_descriptor,layout_descriptor_sha256,output_sha256,identity,report,candidate_count,run_id)
    VALUES(key,child.id,ident->>'canonicalResultSha256',1,ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',
      output_hash,ident,output-'candidates',jsonb_array_length(output->'candidates'),run_id) RETURNING id INTO batch_id;
  END IF;
  FOR item IN SELECT value,ordinality FROM jsonb_array_elements(p_candidate_texts) WITH ORDINALITY LOOP
    IF jsonb_typeof(item.value)<>'string' THEN RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
    row_payload:=(item.value#>>'{}')::jsonb;
    IF row_payload IS DISTINCT FROM output->'candidates'->(item.ordinality::integer-1)
      OR (row_payload->>'identityStatus'='pending_review' AND row_payload->'subjectId'='null'::jsonb
        AND row_payload->'canonicalIdentity'='null'::jsonb AND row_payload->'modelYear'='null'::jsonb
        AND row_payload->'canonicalPropulsion'='null'::jsonb) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
    IF saved.id IS NULL THEN
      INSERT INTO silver.candidates(batch_id,ordinal,source_candidate_key,locator,candidate_sha256,payload)
      VALUES(batch_id,item.ordinality-1,row_payload->>'id',row_payload->'locator',catalogo_ops.silver_sha256(item.value#>>'{}'),row_payload);
    ELSIF NOT EXISTS (SELECT 1 FROM silver.candidates c WHERE c.batch_id=saved.id AND c.ordinal=item.ordinality-1
      AND c.payload=row_payload AND c.candidate_sha256=catalogo_ops.silver_sha256(item.value#>>'{}')) THEN
      RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514';
    END IF;
  END LOOP;
  PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
  RETURN jsonb_build_object('batchId',batch_id,'reused',saved.id IS NOT NULL,'candidateCount',jsonb_array_length(output->'candidates'));
END $$;

REVOKE ALL ON FUNCTION catalogo_ops.silver_sha256(text),catalogo_ops.silver_require_keys(jsonb,text[],text[]),
  catalogo_ops.silver_guard_lease(uuid,uuid,uuid,jsonb),catalogo_ops.persist_candidate_batch(uuid,uuid,uuid,text,text,jsonb)
  FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_ingest,catalogo_reviewer,catalogo_publisher;
GRANT EXECUTE ON FUNCTION catalogo_ops.persist_candidate_batch(uuid,uuid,uuid,text,text,jsonb) TO catalogo_ingest;

-- All evidence, including complements, must remain authorized at commit. Lock
-- sources in UUID order before taking subject locks to avoid cross-review cycles.
CREATE FUNCTION catalogo_ops.silver_check_evidence(ids jsonb, forbidden_artifact uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE item jsonb; evidence_id uuid; first_id uuid;
BEGIN
  IF jsonb_typeof(ids) IS DISTINCT FROM 'array' OR jsonb_array_length(ids) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'SILVER_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(ids) LOOP
    evidence_id:=(item#>>'{}')::uuid;
    IF NOT EXISTS (SELECT 1 FROM bronze.evidence e JOIN bronze.artifacts a ON a.id=e.artifact_id
      WHERE e.id=evidence_id AND a.provenance_status='documented'
      AND e.locator_kind IN ('json_path','excerpt','cell','table')
      AND catalogo_ops.is_technical_evidence(e.id)) THEN
      RAISE EXCEPTION 'SILVER_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    IF forbidden_artifact IS NOT NULL AND EXISTS (
      WITH RECURSIVE lineage AS (
        SELECT a.id,a.parent_id FROM bronze.evidence e JOIN bronze.artifacts a ON a.id=e.artifact_id WHERE e.id=evidence_id
        UNION ALL SELECT a.id,a.parent_id FROM bronze.artifacts a JOIN lineage l ON a.id=l.parent_id
      ) SELECT 1 FROM lineage WHERE id=forbidden_artifact
    ) THEN RAISE EXCEPTION 'SILVER_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    first_id:=coalesce(first_id,evidence_id);
  END LOOP;
  RETURN first_id;
END $$;

CREATE FUNCTION catalogo_ops.silver_item_evidence(extraction uuid, report jsonb, refs jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE ref jsonb; idx jsonb; paths jsonb:='[]'; result uuid; page_number integer;
BEGIN
  IF jsonb_typeof(refs) IS DISTINCT FROM 'array' OR jsonb_array_length(refs) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'SILVER_LOCATOR_REQUIRED' USING ERRCODE='23514'; END IF;
  FOR ref IN SELECT value FROM jsonb_array_elements(refs) LOOP
    page_number:=(ref->>'pageNumber')::integer;
    IF page_number<1 OR jsonb_typeof(ref->'itemIndexes') IS DISTINCT FROM 'array'
      OR jsonb_array_length(ref->'itemIndexes') NOT BETWEEN 1 AND 1000 THEN
      RAISE EXCEPTION 'SILVER_LOCATOR_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR idx IN SELECT value FROM jsonb_array_elements(ref->'itemIndexes') LOOP
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(report->'pages') p,
        jsonb_array_elements(p->'items') i WHERE (p->>'pageNumber')::integer=page_number
          AND (i->>'itemIndex')::integer=(idx#>>'{}')::integer) THEN
        RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
      paths:=paths || jsonb_build_array(format('result.pages[%s].items[%s]',page_number-1,(idx#>>'{}')::integer));
    END LOOP;
  END LOOP;
  INSERT INTO bronze.evidence(artifact_id,locator_kind,locator) VALUES(extraction,'json_path',paths::text) RETURNING id INTO result;
  RETURN result;
END $$;

CREATE FUNCTION catalogo_ops.apply_silver_review(p_request text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '10s' AS $$
#variable_conflict use_variable
DECLARE req jsonb; req_hash text; candidate silver.candidates; batch silver.candidate_batches;
  child bronze.artifacts; original bronze.artifacts; existing catalogo_ops.silver_reviews; head catalogo_ops.silver_reviews;
  identity jsonb; attrs jsonb; attr record; field_request jsonb; source_field jsonb; context jsonb; qualifiers jsonb;
  context_proof jsonb; vehicle silver.vehicles; family silver.families; prior silver.observations;
  subject_id uuid; family_id uuid; review_id uuid; ctx_id uuid; ev_id uuid; observation_id uuid; technical_id uuid;
  source_row record; lock_id uuid; ids jsonb; all_evidence uuid[]:='{}'; compared uuid[]; expected uuid[]; resolved uuid[]; context_ids uuid[];
  field_key text; decision text; target_state text; actual_state text; val text; fuel text; scenario text;
  complete_context boolean; prior_subject uuid; sequence_number integer; result_ids jsonb:='[]'; observed_count integer:=0;
BEGIN
  IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'SILVER_REVIEW_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
  IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
    RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
  IF p_request IS NULL OR octet_length(p_request)>1048576 THEN RAISE EXCEPTION 'SILVER_REQUEST_LIMIT' USING ERRCODE='23514'; END IF;
  req:=p_request::jsonb; req_hash:=catalogo_ops.silver_sha256(p_request);
  PERFORM catalogo_ops.silver_require_keys(req,ARRAY['reviewKey','candidateId','candidateSha256','policyVersion','expectedPreviousReviewId','action','reason','identity','fields']);
  IF (req->>'policyVersion'='inmetro-liquid-2013-v1' AND req->>'action' IN ('defer','reject','approve_fields','correct_fields','resolve_conflict')
    AND length(btrim(req->>'reason')) BETWEEN 1 AND 4000 AND length(btrim(req->>'reviewKey')) BETWEEN 1 AND 200
    AND jsonb_typeof(req->'fields')='array' AND jsonb_array_length(req->'fields')<=32) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(req->>'reviewKey',743925));
  SELECT * INTO existing FROM catalogo_ops.silver_reviews WHERE review_key=req->>'reviewKey';
  IF FOUND THEN
    IF existing.request<>req OR existing.proposal_sha256<>req_hash THEN RAISE EXCEPTION 'SILVER_REVIEW_CONFLICT' USING ERRCODE='23514'; END IF;
    SELECT coalesce(jsonb_agg(f.observation_id ORDER BY f.source_field_key) FILTER (WHERE f.observation_id IS NOT NULL),'[]')
      INTO result_ids FROM catalogo_ops.silver_review_fields f WHERE f.review_id=existing.id;
    RETURN jsonb_build_object('reviewId',existing.id,'reused',true,'observationIds',result_ids);
  END IF;
  SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid FOR UPDATE;
  IF NOT FOUND OR candidate.candidate_sha256 IS DISTINCT FROM req->>'candidateSha256' THEN
    RAISE EXCEPTION 'SILVER_CANDIDATE_CHANGED' USING ERRCODE='23514'; END IF;
  SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
  SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
  SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
  SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
  IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
  sequence_number:=coalesce(head.sequence,0)+1;
  identity:=nullif(req->'identity','null');
  -- Collect only typed evidence slots; arbitrary JSON strings never become IDs.
  IF identity IS NOT NULL THEN
    PERFORM catalogo_ops.silver_require_keys(identity,ARRAY['vehicleId','familyId','expectedVehicle','expectedFamily','attributes','evidence','reason']);
    IF jsonb_typeof(identity->'evidence') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'SILVER_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR ids IN SELECT value FROM jsonb_each(identity->'evidence') LOOP
      PERFORM catalogo_ops.silver_check_evidence(ids);
      SELECT all_evidence || array_agg(value::uuid) INTO all_evidence FROM jsonb_array_elements_text(ids);
    END LOOP;
  END IF;
  FOR field_request IN SELECT value FROM jsonb_array_elements(req->'fields') LOOP
    PERFORM catalogo_ops.silver_require_keys(field_request,ARRAY['sourceFieldKey','decision','reason'],
      ARRAY['state','value','context','contextEvidence','valueEvidenceIds','comparedObservationIds','supersedesId']);
    IF jsonb_typeof(field_request->'contextEvidence')='object' THEN
      FOR ids IN SELECT value FROM jsonb_each(field_request->'contextEvidence') LOOP
        PERFORM catalogo_ops.silver_check_evidence(ids);
        SELECT all_evidence || array_agg(value::uuid) INTO all_evidence FROM jsonb_array_elements_text(ids);
      END LOOP;
    END IF;
    IF field_request ? 'valueEvidenceIds' THEN
      PERFORM catalogo_ops.silver_check_evidence(field_request->'valueEvidenceIds');
      SELECT all_evidence || array_agg(value::uuid) INTO all_evidence FROM jsonb_array_elements_text(field_request->'valueEvidenceIds');
    END IF;
  END LOOP;
  FOR source_row IN
    WITH RECURSIVE lineage AS (
      SELECT a.id,a.parent_id,a.source_id,a.usage_terms FROM bronze.artifacts a
        WHERE a.id=child.id OR a.id IN (SELECT e.artifact_id FROM bronze.evidence e WHERE e.id=ANY(all_evidence))
      UNION
      SELECT a.id,a.parent_id,a.source_id,a.usage_terms FROM bronze.artifacts a JOIN lineage l ON a.id=l.parent_id
    ) SELECT DISTINCT source_id,usage_terms FROM lineage ORDER BY source_id,usage_terms
  LOOP PERFORM catalogo_ops.lock_acquisition_source(source_row.source_id,source_row.usage_terms); END LOOP;
  IF req->>'action' IN ('defer','reject') THEN
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(req->'fields') f WHERE f->>'decision' NOT IN ('defer','reject')) THEN
      RAISE EXCEPTION 'SILVER_ACTION_MISMATCH' USING ERRCODE='23514'; END IF;
  ELSE
    IF identity IS NULL THEN RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    attrs:=identity->'attributes';
    PERFORM catalogo_ops.silver_require_keys(attrs,ARRAY['brandName','familyName','versionName','modelYear','manufactureYear','powertrain','engineName','transmission','market']);
    IF EXISTS (SELECT 1 FROM unnest(ARRAY['brandName','familyName','versionName','engineName','transmission','market','modelYear']) k
      WHERE nullif(btrim(attrs->>k),'') IS NULL) OR (jsonb_typeof(identity->'reason')='string'
        AND length(btrim(identity->>'reason')) BETWEEN 1 AND 4000) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_each(attrs) a WHERE a.value<>'null'::jsonb AND
      CASE WHEN a.key IN ('modelYear','manufactureYear') THEN jsonb_typeof(a.value)<>'number' OR a.value::text !~ '^[0-9]{4}$'
      ELSE jsonb_typeof(a.value)<>'string' OR length(btrim(a.value#>>'{}')) NOT BETWEEN 1 AND 1000 END) THEN
      RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR attr IN SELECT key,value FROM jsonb_each(attrs) WHERE value<>'null'::jsonb LOOP
      technical_id:=catalogo_ops.silver_check_evidence(identity->'evidence'->attr.key,
        CASE WHEN attr.key='modelYear' THEN original.id ELSE NULL END);
      IF attr.key='modelYear' AND EXISTS (SELECT 1 FROM bronze.evidence e
        WHERE e.id IN (SELECT value::uuid FROM jsonb_array_elements_text(identity->'evidence'->attr.key)) AND e.artifact_id=child.id) THEN
        RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    END LOOP;
    subject_id:=(identity->>'vehicleId')::uuid; family_id:=(identity->>'familyId')::uuid;
    IF subject_id IS NULL OR family_id IS NULL OR subject_id=family_id THEN RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR lock_id IN SELECT id FROM unnest(ARRAY[subject_id,family_id]) id ORDER BY id LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(lock_id::text,743924));
    END LOOP;
    PERFORM 1 FROM silver.subjects s WHERE s.id IN (subject_id,family_id) ORDER BY s.id FOR UPDATE;
    SELECT * INTO vehicle FROM silver.vehicles WHERE id=subject_id FOR UPDATE;
    SELECT * INTO family FROM silver.families WHERE id=family_id FOR UPDATE;
    IF (CASE WHEN vehicle.id IS NULL THEN 'null'::jsonb ELSE to_jsonb(vehicle) END) IS DISTINCT FROM identity->'expectedVehicle'
      OR (CASE WHEN family.id IS NULL THEN 'null'::jsonb ELSE to_jsonb(family) END) IS DISTINCT FROM identity->'expectedFamily' THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_STALE' USING ERRCODE='23514'; END IF;
    SELECT r.subject_id INTO prior_subject FROM catalogo_ops.silver_reviews r
      WHERE r.candidate_id=candidate.id AND r.subject_id IS NOT NULL ORDER BY sequence DESC LIMIT 1;
    IF prior_subject IS NOT NULL AND prior_subject<>subject_id THEN RAISE EXCEPTION 'SILVER_IDENTITY_REMAP_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    IF family.resolution_state='resolved' AND (family.brand_name IS DISTINCT FROM attrs->>'brandName' OR family.name IS DISTINCT FROM attrs->>'familyName') THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
    IF vehicle.resolution_state='resolved' AND
      jsonb_build_object('familyId',vehicle.family_id,'versionName',vehicle.version_name,'modelYear',vehicle.model_year,
        'manufactureYear',vehicle.manufacture_year,'powertrain',vehicle.powertrain,'engineName',vehicle.engine_name,
        'transmission',vehicle.transmission,'market',vehicle.market)
      IS DISTINCT FROM (attrs-'brandName'-'familyName') || jsonb_build_object('familyId',family_id) THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
    IF family.id IS NULL THEN
      INSERT INTO silver.subjects(id,kind) VALUES(family_id,'family');
      INSERT INTO silver.families(id) VALUES(family_id);
    ELSIF family.resolution_state NOT IN ('pending','resolved') THEN RAISE EXCEPTION 'SILVER_IDENTITY_AMBIGUOUS' USING ERRCODE='23514'; END IF;
    UPDATE silver.families SET brand_name=attrs->>'brandName',name=attrs->>'familyName',resolution_state='resolved',
      identity_evidence_id=(identity#>>'{evidence,brandName,0}')::uuid WHERE id=family_id AND resolution_state='pending';
    IF vehicle.id IS NULL THEN
      INSERT INTO silver.subjects(id,kind) VALUES(subject_id,'vehicle');
      INSERT INTO silver.vehicles(id) VALUES(subject_id);
    ELSIF vehicle.resolution_state NOT IN ('pending','resolved') THEN RAISE EXCEPTION 'SILVER_IDENTITY_AMBIGUOUS' USING ERRCODE='23514'; END IF;
    UPDATE silver.vehicles SET family_id=family_id,version_name=attrs->>'versionName',
      model_year=(attrs->>'modelYear')::smallint,manufacture_year=(attrs->>'manufactureYear')::smallint,
      powertrain=attrs->>'powertrain',engine_name=attrs->>'engineName',transmission=attrs->>'transmission',market=attrs->>'market',
      resolution_state='resolved',identity_evidence_id=(identity#>>'{evidence,modelYear,0}')::uuid
      WHERE id=subject_id AND resolution_state='pending';
  END IF;
  INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,
    policy_version,identity_snapshot,subject_id,reason,request)
  VALUES(req->>'reviewKey',candidate.id,sequence_number,head.id,req->>'action',req_hash,req->>'policyVersion',identity,
    subject_id,req->>'reason',req) RETURNING id INTO review_id;
  FOR field_request IN SELECT value FROM jsonb_array_elements(req->'fields') ORDER BY value->>'sourceFieldKey' LOOP
    field_key:=field_request->>'sourceFieldKey'; decision:=field_request->>'decision'; source_field:=candidate.payload->'fields'->field_key;
    IF source_field IS NULL OR decision NOT IN ('defer','reject','approve','correct','resolve_conflict')
      OR nullif(btrim(field_request->>'reason'),'') IS NULL THEN RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
    IF decision IN ('defer','reject') THEN
      IF field_request - ARRAY['sourceFieldKey','decision','reason'] <> '{}'::jsonb THEN RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
      INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason)
        VALUES(review_id,field_key,decision,field_request->>'reason');
      CONTINUE;
    END IF;
    IF (decision='approve' AND req->>'action'<>'approve_fields') OR (decision='correct' AND req->>'action'<>'correct_fields')
      OR (decision='resolve_conflict' AND req->>'action'<>'resolve_conflict') OR subject_id IS NULL THEN
      RAISE EXCEPTION 'SILVER_ACTION_MISMATCH' USING ERRCODE='23514'; END IF;
    IF field_key NOT IN ('ethanolCity','ethanolHighway','gasolineCity','gasolineHighway') THEN RAISE EXCEPTION 'SILVER_FIELD_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    fuel:=CASE WHEN field_key LIKE 'ethanol%' THEN 'ethanol' ELSE 'gasoline' END;
    scenario:=CASE WHEN field_key LIKE '%City' THEN 'city' ELSE 'highway' END;
    target_state:=field_request->>'state'; val:=field_request->>'value'; context:=field_request->'context';
    context_proof:=field_request->'contextEvidence';
    PERFORM catalogo_ops.silver_require_keys(context,ARRAY['unit','fuel','scenario','cycle','mode','qualifiers']);
    PERFORM catalogo_ops.silver_require_keys(context->'qualifiers',ARRAY['testProtocolLabel','referenceFuelLabel','fuelGroup','applicabilityLabel','documentEdition']);
    IF EXISTS (SELECT 1 FROM jsonb_each((context-'qualifiers') || (context->'qualifiers')) a
      WHERE a.value<>'null'::jsonb AND (jsonb_typeof(a.value)<>'string' OR length(btrim(a.value#>>'{}')) NOT BETWEEN 1 AND 1000)) THEN
      RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    IF (context->>'unit'='km/l' AND context->>'fuel'=fuel AND context->>'scenario'=scenario
      AND source_field#>>'{context,unit}'='km/l' AND source_field#>>'{context,fuel}'=fuel
      AND source_field#>>'{context,scenario}'=scenario AND jsonb_typeof(context_proof)='object') IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    FOR attr IN SELECT key,value FROM jsonb_each((context-'qualifiers') || (context->'qualifiers')) WHERE value<>'null'::jsonb LOOP
      PERFORM catalogo_ops.silver_check_evidence(context_proof->attr.key);
      -- Unknown dimensions require a complement, never the same PDF header
      -- interpreted as a cycle/model year because its edition/protocol is known.
      IF attr.key<>'documentEdition' AND (source_field->'context'->attr.key IS NULL OR source_field->'context'->attr.key='null'::jsonb
        OR source_field->'context'->attr.key<>attr.value) THEN
        PERFORM catalogo_ops.silver_check_evidence(context_proof->attr.key,original.id);
        IF EXISTS (SELECT 1 FROM bronze.evidence e WHERE e.id IN (SELECT value::uuid FROM jsonb_array_elements_text(context_proof->attr.key)) AND e.artifact_id=child.id) THEN
          RAISE EXCEPTION 'SILVER_CONTEXT_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
      END IF;
    END LOOP;
    IF context#>>'{qualifiers,documentEdition}' IS DISTINCT FROM original.edition THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    IF target_state='confirmed' THEN
      IF val IS NULL OR jsonb_typeof(field_request->'value')<>'string' OR length(val)>100 OR val !~ '^[+]?[0-9]+([.][0-9]+)?$' OR val::numeric<=0 THEN
        RAISE EXCEPTION 'SILVER_VALUE_INVALID' USING ERRCODE='23514'; END IF;
      IF decision='approve' AND (source_field->>'readingState' IS DISTINCT FROM 'parsed' OR source_field->>'value' IS DISTINCT FROM val
        OR source_field->'diagnostics' IS DISTINCT FROM '[]'::jsonb) THEN RAISE EXCEPTION 'SILVER_VALUE_REQUIRES_CORRECTION' USING ERRCODE='23514'; END IF;
    ELSIF target_state='missing' THEN
      IF field_request->'value' IS DISTINCT FROM 'null'::jsonb OR source_field->>'readingState' NOT IN ('absent_text','empty_text') THEN
        RAISE EXCEPTION 'SILVER_MISSING_INVALID' USING ERRCODE='23514'; END IF;
    ELSIF target_state='invalid' THEN
      IF field_request->'value' IS DISTINCT FROM 'null'::jsonb OR source_field->>'readingState' NOT IN ('invalid_value','parsed') THEN
        RAISE EXCEPTION 'SILVER_INVALID_STATE' USING ERRCODE='23514'; END IF;
    ELSE RAISE EXCEPTION 'SILVER_STATE_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    IF source_field->>'readingState'='marker_unresolved' THEN RAISE EXCEPTION 'SILVER_MARKER_UNRESOLVED' USING ERRCODE='23514'; END IF;
    IF decision IN ('correct','resolve_conflict') THEN
      ev_id:=catalogo_ops.silver_check_evidence(field_request->'valueEvidenceIds');
    ELSE
      IF field_request ? 'valueEvidenceIds' THEN RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
      ev_id:=catalogo_ops.silver_item_evidence(child.id,batch.report,jsonb_build_array(
        CASE WHEN target_state='missing' THEN source_field->'header' ELSE source_field->'evidence' END));
    END IF;
    qualifiers:=context->'qualifiers';
    complete_context:=context->>'cycle' IS NOT NULL AND context->>'mode' IS NOT NULL
      AND qualifiers->>'testProtocolLabel' IS NOT NULL AND qualifiers->>'referenceFuelLabel' IS NOT NULL;
    IF NOT complete_context THEN qualifiers:=qualifiers || jsonb_build_object('_candidateId',candidate.id,'_sourceFieldKey',field_key); END IF;
    ctx_id:=NULL; context_ids:='{}';
    IF complete_context OR decision='correct' THEN
      SELECT coalesce(array_agg(c.id ORDER BY c.id),'{}') INTO context_ids FROM silver.contexts c WHERE c.unit='km/l' AND c.fuel=fuel AND c.scenario=scenario
        AND c.cycle IS NOT DISTINCT FROM context->>'cycle' AND c.mode IS NOT DISTINCT FROM context->>'mode'
        AND c.qualifiers=qualifiers AND c.price_kind IS NULL AND c.currency IS NULL AND c.purchase_condition IS NULL
        AND c.model_year IS NULL AND c.reference_month IS NULL AND c.valid_from IS NULL AND c.valid_until IS NULL
        AND c.verified_at IS NULL AND c.expires_at IS NULL;
      ctx_id:=context_ids[1];
    END IF;
    IF decision='correct' THEN
      SELECT * INTO prior FROM silver.observations WHERE id=(field_request->>'supersedesId')::uuid;
      IF prior.id IS NULL OR prior.subject_id<>subject_id OR prior.field<>'fuel_consumption' OR NOT prior.context_id=ANY(context_ids)
        OR NOT EXISTS (SELECT 1 FROM catalogo_ops.silver_review_fields f WHERE f.observation_id=prior.id)
        OR EXISTS (SELECT 1 FROM silver.observations o WHERE o.supersedes_id=prior.id) THEN
        RAISE EXCEPTION 'SILVER_CORRECTION_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
      ctx_id:=prior.context_id;
    ELSE
      prior:=NULL;
      IF field_request ? 'supersedesId' THEN RAISE EXCEPTION 'SILVER_CORRECTION_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    END IF;
    IF ctx_id IS NULL THEN
      INSERT INTO silver.contexts(unit,fuel,scenario,cycle,mode,qualifiers)
        VALUES('km/l',fuel,scenario,context->>'cycle',context->>'mode',qualifiers) RETURNING id INTO ctx_id;
      context_ids:=ARRAY[ctx_id];
    END IF;
    -- Current heads exclude superseded and explicitly resolved observations.
    SELECT coalesce(array_agg(o.id ORDER BY o.id),'{}') INTO compared FROM silver.observations o
      WHERE o.subject_id=subject_id AND o.field='fuel_consumption' AND o.context_id=ANY(context_ids) AND o.state IN ('confirmed','conflicting')
        AND NOT EXISTS (SELECT 1 FROM silver.observations newer WHERE newer.supersedes_id=o.id)
        AND NOT EXISTS (SELECT 1 FROM catalogo_ops.silver_review_fields f WHERE o.id=ANY(f.resolved_observation_ids));
    IF jsonb_typeof(field_request->'comparedObservationIds') IS DISTINCT FROM 'array'
      OR jsonb_array_length(field_request->'comparedObservationIds')>1000 THEN RAISE EXCEPTION 'SILVER_COMPARISON_REQUIRED' USING ERRCODE='23514'; END IF;
    SELECT coalesce(array_agg(value::uuid ORDER BY value::uuid),'{}') INTO expected FROM jsonb_array_elements_text(field_request->'comparedObservationIds');
    IF expected<>compared THEN RAISE EXCEPTION 'SILVER_COMPARISON_STALE' USING ERRCODE='23514'; END IF;
    actual_state:=target_state; resolved:='{}';
    IF decision='resolve_conflict' THEN
      IF NOT complete_context OR target_state<>'confirmed' OR cardinality(compared)<2
        OR NOT EXISTS (SELECT 1 FROM silver.observations o WHERE o.id=ANY(compared) AND o.state='conflicting')
        OR NOT EXISTS (SELECT 1 FROM silver.observations o WHERE o.id=ANY(compared) AND (o.normalized_value#>>'{}')::numeric=val::numeric) THEN
        RAISE EXCEPTION 'SILVER_RESOLUTION_INVALID' USING ERRCODE='23514'; END IF;
      resolved:=compared;
    ELSIF target_state='confirmed' AND complete_context AND EXISTS (SELECT 1 FROM silver.observations o WHERE o.id=ANY(compared)
      AND o.id IS DISTINCT FROM prior.id AND (o.normalized_value#>>'{}')::numeric<>val::numeric) THEN actual_state:='conflicting'; END IF;
    INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason,run_id)
      VALUES(subject_id,'fuel_consumption',ctx_id,actual_state,source_field,CASE WHEN val IS NOT NULL THEN to_jsonb(val) END,
        ev_id,prior.id,CASE WHEN prior.id IS NOT NULL THEN field_request->>'reason' END,batch.run_id) RETURNING id INTO observation_id;
    INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason,domain_field,intended_state,context_id,
      evidence_id,observation_id,context_evidence,compared_observation_ids,resolved_observation_ids)
      VALUES(review_id,field_key,decision,field_request->>'reason','fuel_consumption',target_state,ctx_id,ev_id,observation_id,context_proof,compared,resolved);
    result_ids:=result_ids || jsonb_build_array(observation_id); observed_count:=observed_count+1;
  END LOOP;
  IF req->>'action' NOT IN ('defer','reject') AND observed_count=0 THEN RAISE EXCEPTION 'SILVER_EMPTY_APPROVAL' USING ERRCODE='23514'; END IF;
  RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds',result_ids);
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.silver_check_evidence(jsonb,uuid),catalogo_ops.silver_item_evidence(uuid,jsonb,jsonb),
  catalogo_ops.apply_silver_review(text) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_ingest,catalogo_reviewer,catalogo_publisher;
GRANT EXECUTE ON FUNCTION catalogo_ops.apply_silver_review(text) TO catalogo_reviewer;
