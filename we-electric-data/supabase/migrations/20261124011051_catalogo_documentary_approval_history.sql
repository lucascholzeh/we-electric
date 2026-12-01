-- Keep the original registration for compatibility. Each new interpretation adds one row.
CREATE TABLE catalogo_ops.documentary_approvals (
 extraction_artifact_id uuid NOT NULL REFERENCES catalogo_ops.documentary_manifests(extraction_artifact_id),
 manifest_sha256 text NOT NULL CHECK (manifest_sha256=catalogo_ops.documentary_hash(manifest)),
 manifest jsonb NOT NULL,
 batch_key text GENERATED ALWAYS AS (manifest->>'batchKey') STORED NOT NULL,
 sequence integer NOT NULL CHECK (sequence>0),
 previous_manifest_sha256 text,
 review_reference text NOT NULL,
 registered_by name NOT NULL DEFAULT session_user,
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (extraction_artifact_id,manifest_sha256),
 UNIQUE (extraction_artifact_id,sequence),
 UNIQUE (extraction_artifact_id,previous_manifest_sha256),
 UNIQUE (batch_key),
 UNIQUE (extraction_artifact_id,manifest_sha256,batch_key),
 FOREIGN KEY (extraction_artifact_id,previous_manifest_sha256)
   REFERENCES catalogo_ops.documentary_approvals(extraction_artifact_id,manifest_sha256),
 CHECK ((sequence=1)=(previous_manifest_sha256 IS NULL))
);
ALTER TABLE silver.candidate_batches ADD UNIQUE (id,extraction_artifact_id,batch_key);
CREATE TABLE catalogo_ops.documentary_batch_approvals (
 batch_id uuid PRIMARY KEY,
 extraction_artifact_id uuid NOT NULL,
 manifest_sha256 text NOT NULL,
 batch_key text NOT NULL UNIQUE,
 FOREIGN KEY (batch_id,extraction_artifact_id,batch_key)
   REFERENCES silver.candidate_batches(id,extraction_artifact_id,batch_key),
 FOREIGN KEY (extraction_artifact_id,manifest_sha256,batch_key)
   REFERENCES catalogo_ops.documentary_approvals(extraction_artifact_id,manifest_sha256,batch_key)
);
INSERT INTO catalogo_ops.documentary_approvals
 (extraction_artifact_id,manifest_sha256,manifest,sequence,review_reference,registered_by,registered_at)
SELECT extraction_artifact_id,manifest_sha256,manifest,1,review_reference,registered_by,registered_at
 FROM catalogo_ops.documentary_manifests;

-- Every previously documentary batch must match its root and its stored ordered output.
DO $$
DECLARE b silver.candidate_batches; a catalogo_ops.documentary_approvals; hashes jsonb; payloads jsonb;
BEGIN
 FOR b IN SELECT batch.* FROM silver.candidate_batches batch
   WHERE batch.report->>'policyVersion' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1')
   OR batch.identity#>>'{adapterDescriptor,contract,policyVersion}' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1')
   OR EXISTS (SELECT 1 FROM catalogo_ops.documentary_manifests root WHERE root.extraction_artifact_id=batch.extraction_artifact_id)
 LOOP
   SELECT * INTO STRICT a FROM catalogo_ops.documentary_approvals WHERE extraction_artifact_id=b.extraction_artifact_id AND batch_key=b.batch_key;
   SELECT jsonb_agg(c.candidate_sha256 ORDER BY c.ordinal),jsonb_agg(c.payload ORDER BY c.ordinal)
     INTO hashes,payloads FROM silver.candidates c WHERE c.batch_id=b.id;
   IF (b.batch_key=catalogo_ops.documentary_hash(b.identity) AND b.output_sha256=a.manifest->>'outputSha256'
     AND catalogo_ops.documentary_hash(b.report)=a.manifest->>'reportSha256'
     AND b.output_sha256=catalogo_ops.documentary_hash(b.report||jsonb_build_object('candidates',payloads))
     AND b.candidate_count=jsonb_array_length(hashes) AND hashes=a.manifest->'candidateSha256'
     AND NOT EXISTS (SELECT 1 FROM silver.candidates c WHERE c.batch_id=b.id AND
       (c.ordinal<0 OR c.ordinal>=b.candidate_count OR c.candidate_sha256<>catalogo_ops.documentary_hash(c.payload)))) IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'DOCUMENTARY_BACKFILL_INVALID' USING ERRCODE='23514';
   END IF;
   INSERT INTO catalogo_ops.documentary_batch_approvals VALUES(b.id,b.extraction_artifact_id,a.manifest_sha256,b.batch_key);
 END LOOP;
END $$;

CREATE TRIGGER documentary_approval_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.documentary_approvals
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();
CREATE TRIGGER documentary_batch_approval_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.documentary_batch_approvals
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();
ALTER TABLE catalogo_ops.documentary_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogo_ops.documentary_batch_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY documentary_approval_read ON catalogo_ops.documentary_approvals FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
CREATE POLICY documentary_batch_approval_read ON catalogo_ops.documentary_batch_approvals FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
REVOKE ALL ON catalogo_ops.documentary_approvals,catalogo_ops.documentary_batch_approvals
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT (extraction_artifact_id,manifest_sha256,manifest,previous_manifest_sha256) ON catalogo_ops.documentary_approvals TO catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.documentary_batch_approvals TO catalogo_ingest,catalogo_reviewer;
CREATE VIEW catalogo_ops.documentary_active_manifests WITH (security_invoker=true) AS
 SELECT a.extraction_artifact_id,a.manifest,a.manifest_sha256 FROM catalogo_ops.documentary_approvals a
 WHERE NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_approvals child
   WHERE child.extraction_artifact_id=a.extraction_artifact_id AND child.previous_manifest_sha256=a.manifest_sha256);
CREATE VIEW catalogo_ops.documentary_batch_manifests WITH (security_invoker=true) AS
 SELECT b.batch_id,b.batch_key,b.extraction_artifact_id,a.manifest,a.manifest_sha256,
   NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_approvals child
     WHERE child.extraction_artifact_id=a.extraction_artifact_id AND child.previous_manifest_sha256=a.manifest_sha256) AS is_active
 FROM catalogo_ops.documentary_batch_approvals b JOIN catalogo_ops.documentary_approvals a USING(extraction_artifact_id,manifest_sha256);
REVOKE ALL ON catalogo_ops.documentary_active_manifests,catalogo_ops.documentary_batch_manifests
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.documentary_active_manifests,catalogo_ops.documentary_batch_manifests TO catalogo_ingest,catalogo_reviewer;

CREATE FUNCTION catalogo_ops.write_documentary_approval(p_manifest text,p_review_reference text,p_previous text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
DECLARE m jsonb; s jsonb; child bronze.artifacts; derived bronze.artifacts; saved catalogo_ops.documentary_manifests;
 digest text; head catalogo_ops.documentary_approvals; prior catalogo_ops.documentary_approvals; fiat_layout text;
BEGIN
 -- A transaction-wide snapshot cannot observe a winner after waiting for its extraction lock.
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'DOCUMENTARY_READ_COMMITTED_REQUIRED' USING ERRCODE='25000'; END IF;
 IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'DOCUMENTARY_REGISTER_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_manifest IS NULL OR octet_length(p_manifest)>65536 OR catalogo_ops.silver_toyota_text(to_jsonb(p_review_reference),4000) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
 m:=p_manifest::jsonb; s:=m->'source';
 PERFORM catalogo_ops.silver_require_keys(m,ARRAY['version','policyVersion','source','adapter','layoutId','layoutDescriptorSha256',
   'batchKey','reportSha256','outputSha256','candidateSha256']);
 PERFORM catalogo_ops.silver_require_keys(m->'adapter',ARRAY['name','version']);
 IF (p_manifest=catalogo_ops.silver_canonical_json(m) AND m->'version'='1'::jsonb
   AND m->>'policyVersion' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1')
   AND catalogo_ops.silver_toyota_text(m->'layoutId',200) AND catalogo_ops.silver_toyota_text(m#>'{adapter,name}',128)
   AND catalogo_ops.silver_toyota_text(m#>'{adapter,version}',80)
   AND jsonb_typeof(m->'candidateSha256')='array' AND jsonb_array_length(m->'candidateSha256') BETWEEN 1 AND 100
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m->'candidateSha256') h WHERE jsonb_typeof(h)<>'string' OR h#>>'{}' !~ '^[a-f0-9]{64}$')
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m->'candidateSha256') h GROUP BY h HAVING count(*)>1)
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(m) j WHERE j.key IN ('layoutDescriptorSha256','batchKey','reportSha256','outputSha256')
      AND (jsonb_typeof(j.value)<>'string' OR j.value#>>'{}' !~ '^[a-f0-9]{64}$'))
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(s) j WHERE (j.key LIKE '%Sha256' OR j.key IN ('bridgeKey','extractionKey'))
      AND (jsonb_typeof(j.value)<>'string' OR j.value#>>'{}' !~ '^[a-f0-9]{64}$'))
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(s) j WHERE j.key IN ('fieldLength','responseBytes','derivedBytes','extractionBytes','originalByteLength','extractionByteLength')
      AND (jsonb_typeof(j.value)<>'number' OR j.value#>>'{}' !~ '^[1-9][0-9]{0,8}$'))
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(s) j WHERE j.key LIKE '%Id' AND catalogo_ops.silver_toyota_uuid(j.value) IS DISTINCT FROM true)
   ) IS DISTINCT FROM true THEN RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
 SELECT * INTO child FROM bronze.artifacts WHERE id=(s->>'extractionArtifactId')::uuid;
 SELECT * INTO derived FROM bronze.artifacts WHERE id=child.parent_id;
 PERFORM catalogo_ops.documentary_validate_origin(m,child,derived);
 PERFORM pg_advisory_xact_lock(hashtextextended(child.id::text,743927));
 SELECT * INTO head FROM catalogo_ops.documentary_approvals WHERE extraction_artifact_id=child.id ORDER BY sequence DESC LIMIT 1;
 digest:=catalogo_ops.silver_sha256(p_manifest);
 SELECT * INTO prior FROM catalogo_ops.documentary_approvals WHERE extraction_artifact_id=child.id AND manifest_sha256=digest;
 IF FOUND THEN
   IF prior.manifest IS DISTINCT FROM m OR prior.previous_manifest_sha256 IS DISTINCT FROM p_previous
      OR prior.review_reference IS DISTINCT FROM p_review_reference THEN
     RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_CONFLICT' USING ERRCODE='23514'; END IF;
   RETURN jsonb_build_object('extractionArtifactId',child.id,'manifestSha256',digest,'reused',true);
 END IF;
 IF p_previous IS NULL AND head.sequence IS NOT NULL THEN
   RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_CONFLICT' USING ERRCODE='23514'; END IF;
 IF head.manifest_sha256 IS DISTINCT FROM p_previous THEN
   RAISE EXCEPTION 'DOCUMENTARY_PREDECESSOR_STALE' USING ERRCODE='23514'; END IF;
 IF EXISTS (SELECT 1 FROM catalogo_ops.documentary_approvals WHERE batch_key=m->>'batchKey') THEN
   RAISE EXCEPTION 'DOCUMENTARY_BATCH_KEY_CONFLICT' USING ERRCODE='23514'; END IF;
 IF p_previous IS NOT NULL AND (m->'source' IS DISTINCT FROM head.manifest->'source'
   OR m->'policyVersion' IS DISTINCT FROM head.manifest->'policyVersion'
   OR (m->'adapter'=head.manifest->'adapter' AND m->'layoutDescriptorSha256'=head.manifest->'layoutDescriptorSha256')) THEN
   RAISE EXCEPTION 'DOCUMENTARY_SUCCESSOR_INVALID' USING ERRCODE='23514'; END IF;
 -- The four closed manufacturer documents stay reserved, including copies under other artifact IDs.
 IF coalesce(s->>'targetSource',s->>'sourceKey') LIKE 'inmetro%' OR m->>'layoutId' LIKE 'inmetro%' OR m->>'layoutId' LIKE 'local-%'
   OR m->>'layoutId' IN ('byd-dolphin-review20260709-6p-v1','byd-king-review20260709-6p-v1','chevrolet-trailblazer-2013-6p-v1','toyota-corolla-cross-my26-12p-v1')
   OR m#>>'{adapter,name}' IN ('inmetro-pdf-candidates','inmetro-row-candidates','manufacturer-pdf-candidates','byd-manufacturer-pdf-candidates','toyota-firecrawl-pdf-candidates')
   OR derived.sha256 IN ('4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9','45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17',
    '9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de','190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33')
   OR child.sha256 IN ('fb29e19721fff0bd82b68cbe177c429cd0f22428ad6a15fa293a56914163215d','99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00',
    '0b57f9e3122b3b85d809178c2b8fcf9b2489896a38f3d0c588ea82b9f784636a','f063d678389ae213c3e79077d8104f68090f24c5a3df3930dabd61bf06e7e787')
   OR (derived.kind='original' AND child.sha256 IN ('3782a457d3c439cd2425b6edf57219d0f872172bdf3726002c5fcd24565a1ab6','2ef1a47b91cf1f2ccaa38be06af0f87a0801ef6b20c0556436cea398c4677f10'))
   OR EXISTS (SELECT 1 FROM bronze.artifacts ar JOIN bronze.sources src ON src.id=ar.source_id
      WHERE src.source_key LIKE 'inmetro%' AND ar.sha256 IN (child.sha256,derived.sha256))
   OR EXISTS (SELECT 1 FROM silver.candidate_batches b WHERE b.extraction_artifact_id=child.id
      AND NOT EXISTS(SELECT 1 FROM catalogo_ops.documentary_manifests dm WHERE dm.extraction_artifact_id=child.id)) THEN
   RAISE EXCEPTION 'DOCUMENTARY_RESERVED' USING ERRCODE='23514'; END IF;
 fiat_layout:=CASE derived.sha256
   WHEN 'ef7408cb166d19362722182844ecd85b272a77dc3cf37f420c166b9c3a6ee8fe' THEN 'e4b8fdbcbe8b5ffe6db364580f6ab2fcb3b5ec8a4d2c86a4fa5b97fe52ec1aa9'
   WHEN '462b66954ccf0329341c5467115ff78f8e968e5a73a5277381561fcb4197f6cf' THEN '9d0dbd944d6afaa52ac70f92cc8e6d0f7f5d1c4fdf0486be3819cb938eebfc43' END;
 IF (fiat_layout IS NOT NULL OR m->>'policyVersion'='fiat-manufacturer-documentary-v1' OR m#>>'{adapter,name}'='fiat-firecrawl-pdf-candidates'
     OR m->>'layoutId' IN ('fiat-pulse-t200-hybrid-2p-v1','fiat-fastback-t200-hybrid-2p-v1')) AND
   (s->>'targetSource'='fiat_stellantis' AND fiat_layout IS NOT NULL AND (p_previous IS NOT NULL OR (fiat_layout=m->>'layoutDescriptorSha256'
    AND m->>'layoutId'=CASE derived.sha256 WHEN 'ef7408cb166d19362722182844ecd85b272a77dc3cf37f420c166b9c3a6ee8fe'
      THEN 'fiat-pulse-t200-hybrid-2p-v1' ELSE 'fiat-fastback-t200-hybrid-2p-v1' END
    AND m->'adapter'='{"name":"fiat-firecrawl-pdf-candidates","version":"1"}'::jsonb
    )) AND m->>'policyVersion'='fiat-manufacturer-documentary-v1'
    AND m#>>'{adapter,name}'='fiat-firecrawl-pdf-candidates' AND jsonb_array_length(m->'candidateSha256')=2) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_FIAT_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
 IF p_previous IS NULL THEN
   INSERT INTO catalogo_ops.documentary_manifests(extraction_artifact_id,manifest,manifest_sha256,review_reference)
     VALUES(child.id,m,digest,p_review_reference) RETURNING * INTO saved;
   INSERT INTO catalogo_ops.documentary_approvals(extraction_artifact_id,manifest_sha256,manifest,sequence,review_reference,registered_by,registered_at)
     VALUES(child.id,digest,m,1,p_review_reference,saved.registered_by,saved.registered_at);
 ELSE
   INSERT INTO catalogo_ops.documentary_approvals(extraction_artifact_id,manifest_sha256,manifest,sequence,previous_manifest_sha256,review_reference)
     VALUES(child.id,digest,m,head.sequence+1,p_previous,p_review_reference);
 END IF;
 RETURN jsonb_build_object('extractionArtifactId',child.id,'manifestSha256',digest,'reused',false);
END $$;
CREATE OR REPLACE FUNCTION catalogo_ops.register_documentary_manifest(p_manifest text,p_review_reference text) RETURNS jsonb
 LANGUAGE sql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
 SELECT catalogo_ops.write_documentary_approval(p_manifest,p_review_reference,NULL)
$$;
CREATE FUNCTION catalogo_ops.supersede_documentary_manifest(p_manifest text,p_review_reference text,p_expected_manifest_sha256 text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
BEGIN
 IF (p_expected_manifest_sha256 ~ '^[a-f0-9]{64}$') IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_PREDECESSOR_INVALID' USING ERRCODE='23514'; END IF;
 RETURN catalogo_ops.write_documentary_approval(p_manifest,p_review_reference,p_expected_manifest_sha256);
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.write_documentary_approval(text,text,text),catalogo_ops.supersede_documentary_manifest(text,text,text)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.supersede_documentary_manifest(text,text,text) TO catalogo_reviewer;

CREATE OR REPLACE FUNCTION catalogo_ops.documentary_batch_manifest(ident jsonb, report jsonb, child bronze.artifacts, derived bronze.artifacts) RETURNS jsonb
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m jsonb; descriptor jsonb:=ident->'adapterDescriptor'; layout jsonb:=descriptor->'contract';
BEGIN
 -- A transaction-wide snapshot cannot observe a winner after waiting for its extraction lock.
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'DOCUMENTARY_READ_COMMITTED_REQUIRED' USING ERRCODE='25000'; END IF;
 SELECT manifest INTO m FROM catalogo_ops.documentary_approvals
   WHERE extraction_artifact_id=child.id AND batch_key=catalogo_ops.documentary_hash(ident);
 IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENTARY_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.documentary_validate_origin(m,child,derived);
 PERFORM pg_advisory_xact_lock(hashtextextended(child.id::text,743927));
 IF NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_active_manifests a
     WHERE a.extraction_artifact_id=child.id AND a.manifest_sha256=catalogo_ops.documentary_hash(m))
   AND NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_batch_approvals b
     WHERE b.extraction_artifact_id=child.id AND b.batch_key=m->>'batchKey') THEN
   RAISE EXCEPTION 'DOCUMENTARY_APPROVAL_SUPERSEDED' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.silver_require_keys(report,ARRAY['schemaVersion','adapter','contractId','layoutId','policyVersion','classification',
    'publicationStatus','diagnostics','extraction','pages','reconciliation']);
 IF (catalogo_ops.documentary_hash(ident)=m->>'batchKey' AND catalogo_ops.documentary_hash(layout)=m->>'layoutDescriptorSha256'
   AND ident=jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id,'extractionArtifactSha256',child.sha256,
     'canonicalResultSha256',m#>'{source,canonicalResultSha256}','adapterDescriptor',descriptor,'layoutDescriptorSha256',m->'layoutDescriptorSha256')
   AND descriptor=(m->'adapter')||jsonb_build_object('contract',layout)
   AND layout->'policyVersion'=m->'policyVersion' AND layout->'source'=m->'source' AND layout->'adapter'=m->'adapter'
   AND layout->'layoutId'=m->'layoutId' AND report->'layoutId'=m->'layoutId' AND report->'adapter'=m->'adapter'
   AND report->'contractId'=layout->'contractId' AND report->'schemaVersion'='1'::jsonb AND report->'policyVersion'=m->'policyVersion'
   AND report->'extraction'=m->'source' AND report->>'classification'='supported_layout' AND report->>'publicationStatus'='pending_review'
   AND catalogo_ops.documentary_hash(report)=m->>'reportSha256') IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
 RETURN m;
END $$;


CREATE OR REPLACE FUNCTION catalogo_ops.persist_documentary_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,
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
 entry:=catalogo_ops.documentary_batch_manifest(ident,output-'candidates',child,original);
 IF ident IS DISTINCT FROM jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id::text,'extractionArtifactSha256',child.sha256,
     'canonicalResultSha256',entry#>>'{source,canonicalResultSha256}','adapterDescriptor',ident->'adapterDescriptor','layoutDescriptorSha256',entry->>'layoutDescriptorSha256')
   OR p_identity IS DISTINCT FROM catalogo_ops.silver_canonical_json(ident) OR p_output IS DISTINCT FROM catalogo_ops.silver_canonical_json(output)
   OR catalogo_ops.silver_sha256(p_output) IS DISTINCT FROM entry->>'outputSha256'
   OR jsonb_typeof(output->'candidates') IS DISTINCT FROM 'array'
   OR jsonb_array_length(output->'candidates') IS DISTINCT FROM jsonb_array_length(entry->'candidateSha256')
   OR jsonb_typeof(p_candidate_texts) IS DISTINCT FROM 'array'
   OR jsonb_array_length(p_candidate_texts) IS DISTINCT FROM jsonb_array_length(entry->'candidateSha256') THEN
   RAISE EXCEPTION 'DOCUMENTARY_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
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
   IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENTARY_BATCH_RUN_INVALID' USING ERRCODE='23514'; END IF;
   IF (SELECT count(*) FROM silver.candidates c WHERE c.batch_id=saved.id)<>saved.candidate_count THEN
     RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
   IF NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_batch_approvals link WHERE link.batch_id=saved.id
     AND link.manifest_sha256=catalogo_ops.documentary_hash(entry)) THEN
     RAISE EXCEPTION 'DOCUMENTARY_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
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
   PERFORM catalogo_ops.documentary_check_row(row_payload,entry);
   IF saved.id IS NULL THEN
     INSERT INTO silver.candidates(batch_id,ordinal,source_candidate_key,locator,candidate_sha256,payload)
     VALUES(batch_id,item.ordinality-1,row_payload->>'id',row_payload->'locator',catalogo_ops.silver_sha256(item.value#>>'{}'),row_payload);
   ELSIF NOT EXISTS(SELECT 1 FROM silver.candidates c WHERE c.batch_id=saved.id AND c.ordinal=item.ordinality-1
     AND c.payload=row_payload AND c.candidate_sha256=catalogo_ops.silver_sha256(item.value#>>'{}')) THEN
     RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
 END LOOP;
 IF saved.id IS NULL THEN
   INSERT INTO catalogo_ops.documentary_batch_approvals(batch_id,extraction_artifact_id,manifest_sha256,batch_key)
     VALUES(batch_id,child.id,catalogo_ops.documentary_hash(entry),key);
 END IF;
 PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 RETURN jsonb_build_object('batchId',batch_id,'reused',saved.id IS NOT NULL,'candidateCount',jsonb_array_length(output->'candidates'));
END $$;

CREATE OR REPLACE FUNCTION catalogo_ops.apply_documentary_silver_review(p_request text) RETURNS jsonb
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
 IF (p_request=catalogo_ops.silver_canonical_json(req) AND req->>'policyVersion' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1')
   AND req->>'action' IN ('defer','reject') AND req->'identity'='null'::jsonb AND catalogo_ops.silver_toyota_text(req->'reason',4000)
   AND catalogo_ops.silver_toyota_uuid(req->'candidateId') AND req->>'candidateSha256' ~ '^[a-f0-9]{64}$'
   AND (req->'expectedPreviousReviewId'='null'::jsonb OR catalogo_ops.silver_toyota_uuid(req->'expectedPreviousReviewId'))
   AND catalogo_ops.silver_toyota_text(req->'reviewKey',200) AND jsonb_typeof(req->'fields')='array'
   AND jsonb_array_length(req->'fields')<=256) IS DISTINCT FROM true THEN RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(req->'fields') f GROUP BY f->>'sourceFieldKey' HAVING count(*)>1) THEN
   RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid;
 SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
 SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 entry:=catalogo_ops.documentary_batch_manifest(batch.identity,batch.report,child,original);
 IF NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_batch_approvals link WHERE link.batch_id=batch.id
     AND link.manifest_sha256=catalogo_ops.documentary_hash(entry)) THEN
   RAISE EXCEPTION 'DOCUMENTARY_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.documentary_check_row(candidate.payload,entry);
 expected_identity:=jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id::text,'extractionArtifactSha256',child.sha256,
   'canonicalResultSha256',entry#>>'{source,canonicalResultSha256}','adapterDescriptor',batch.adapter_descriptor,'layoutDescriptorSha256',entry->>'layoutDescriptorSha256');
 PERFORM 1 FROM catalogo_ops.runs WHERE id=batch.run_id AND operation='normalize' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENTARY_BATCH_RUN_INVALID' USING ERRCODE='23514'; END IF;
 IF (req->'policyVersion'=entry->'policyVersion' AND batch.identity=expected_identity AND batch.layout_descriptor_sha256=entry->>'layoutDescriptorSha256' AND batch.batch_key=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(expected_identity))
   AND batch.output_sha256=entry->>'outputSha256' AND batch.canonical_result_sha256=entry#>>'{source,canonicalResultSha256}'
   AND batch.candidate_count=jsonb_array_length(entry->'candidateSha256') AND candidate.ordinal>=0
   AND candidate.ordinal<batch.candidate_count AND candidate.candidate_sha256=req->>'candidateSha256'
   AND candidate.candidate_sha256=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(candidate.payload))
   AND candidate.candidate_sha256=entry->'candidateSha256'->>candidate.ordinal
   AND candidate.locator=candidate.payload->'locator' AND candidate.source_candidate_key=candidate.payload->>'id'
   AND jsonb_array_length(req->'fields')<=(SELECT count(*) FROM jsonb_object_keys(candidate.payload->'fields'))) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'CANDIDATE_INTEGRITY' USING ERRCODE='23514'; END IF;
 FOR field IN SELECT value FROM jsonb_array_elements(req->'fields') LOOP
   PERFORM catalogo_ops.silver_require_keys(field,ARRAY['sourceFieldKey','decision','reason']);
   IF (catalogo_ops.silver_toyota_text(field->'sourceFieldKey',128)
     AND field->>'decision' IN ('defer','reject') AND catalogo_ops.silver_toyota_text(field->'reason',4000) AND candidate.payload->'fields' ? (field->>'sourceFieldKey')) IS DISTINCT FROM true THEN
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
 IF NOT EXISTS (SELECT 1 FROM catalogo_ops.documentary_active_manifests a WHERE a.extraction_artifact_id=child.id
   AND a.manifest_sha256=catalogo_ops.documentary_hash(entry)) THEN
   RAISE EXCEPTION 'DOCUMENTARY_APPROVAL_SUPERSEDED' USING ERRCODE='23514'; END IF;
 SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
 IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
 INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,policy_version,reason,request)
 VALUES(req->>'reviewKey',candidate.id,coalesce(head.sequence,0)+1,head.id,req->>'action',request_hash,entry->>'policyVersion',req->>'reason',req) RETURNING id INTO review_id;
 INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason)
 SELECT review_id,f->>'sourceFieldKey',f->>'decision',f->>'reason' FROM jsonb_array_elements(req->'fields') f;
 RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds','[]'::jsonb);
END $$;
