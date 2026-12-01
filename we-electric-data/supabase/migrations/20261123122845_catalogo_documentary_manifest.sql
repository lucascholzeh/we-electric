-- Private append-only approvals for documentary Silver over the Firecrawl PDF bridge.
ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check CHECK
 (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1','inmetro-local-xlsx-review-v1',
 'manufacturer-technical-pdf-v1','byd-manufacturer-documentary-v1','toyota-technical-pdf-v1',
 'fiat-manufacturer-documentary-v1','manufacturer-documentary-v1'));

CREATE TABLE catalogo_ops.documentary_manifests (
 extraction_artifact_id uuid PRIMARY KEY REFERENCES bronze.artifacts(id) ON DELETE RESTRICT,
 manifest jsonb NOT NULL,
 manifest_sha256 text NOT NULL CHECK (manifest_sha256 ~ '^[a-f0-9]{64}$'),
 review_reference text NOT NULL,
 registered_by name NOT NULL DEFAULT session_user,
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE catalogo_ops.documentary_manifests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON catalogo_ops.documentary_manifests FROM PUBLIC,anon,authenticated,service_role,
 catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT (extraction_artifact_id,manifest,manifest_sha256) ON catalogo_ops.documentary_manifests TO catalogo_ingest,catalogo_reviewer;
CREATE POLICY documentary_manifests_read ON catalogo_ops.documentary_manifests
 FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
CREATE TRIGGER documentary_manifest_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.documentary_manifests
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();

CREATE FUNCTION catalogo_ops.documentary_hash(value jsonb) RETURNS text
 LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(value))
$$;

CREATE FUNCTION catalogo_ops.documentary_validate_chain(m jsonb, child bronze.artifacts, derived bronze.artifacts) RETURNS void
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE spec jsonb:=m->'source'; response bronze.artifacts; bridge bronze.firecrawl_pdf_derivations;
 intent bronze.acquisition_intents; acquisition bronze.acquisitions; target bronze.sources; provider bronze.sources;
 c jsonb; a jsonb; expected_manifest jsonb; initial bronze.acquisition_intents;
BEGIN
 SELECT * INTO initial FROM bronze.acquisition_intents WHERE artifact_id=derived.parent_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENTARY_SOURCE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
 -- The response task, run, attempt, reservation, both ordered sources and grant precede every Silver lock.
 PERFORM catalogo_ops.lock_response_authorization(initial.task_id,initial.run_id,initial.record->'context');
 SELECT * INTO intent FROM bronze.acquisition_intents WHERE artifact_id=derived.parent_id FOR SHARE;
 IF intent IS DISTINCT FROM initial THEN RAISE EXCEPTION 'DOCUMENTARY_SOURCE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
 c:=intent.record->'context'; a:=intent.record->'artifact';
 SELECT * INTO response FROM bronze.artifacts WHERE id=intent.artifact_id;
 SELECT * INTO acquisition FROM bronze.acquisitions WHERE idempotency_key=intent.idempotency_key;
 SELECT * INTO bridge FROM bronze.firecrawl_pdf_derivations WHERE derived_artifact_id=derived.id;
 SELECT * INTO target FROM bronze.sources WHERE id=derived.source_id;
 SELECT * INTO provider FROM bronze.sources WHERE id=response.source_id;
 expected_manifest:=jsonb_build_object('recipeVersion',1,'format','firecrawl_pdf','field',spec->'field','encoding','base64',
   'bridgeKey',spec->'bridgeKey','responseArtifactId',response.id,'responseSha256',response.sha256,'target',c->'target','provider',c->'provider',
   'authorizationId',c->'authorizationId','endpoint',spec->'endpoint','pdfSha256',derived.sha256,'byteLength',derived.byte_length,
   'fieldLength',spec->'fieldLength','fieldSha256',spec->'fieldSha256');
 IF (intent.status='completed' AND intent.record->>'idempotencyKey'=intent.idempotency_key
   AND intent.idempotency_key=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(jsonb_build_object('kind','response','reservationId',c->'reservationId')))
   AND intent.record->>'taskId'=intent.task_id::text AND intent.record->>'runId'=intent.run_id::text
   AND intent.response_authorization_id::text=c->>'authorizationId' AND intent.response_target_source_id=target.id
   AND intent.response_attempt_id::text=c->>'attemptId' AND intent.response_reservation_id::text=c->>'reservationId'
   AND c->'contractVersion'='2'::jsonb AND intent.record#>'{http,statusCode}'='200'::jsonb
   AND c->>'authorizationId'=spec->>'grantId'
   AND c->'target'=jsonb_build_object('sourceId',target.id,'sourceKey',spec->'targetSource','url',spec->'targetUrl','usageTerms',target.terms)
   AND c->'provider'=jsonb_build_object('sourceId',provider.id,'sourceKey','firecrawl','url',spec->'endpoint','usageTerms',provider.terms)
   AND target.kind='manufacturer' AND target.source_key=spec->>'targetSource' AND target.id::text=spec->>'targetSourceId'
   AND provider.source_key='firecrawl' AND provider.id::text=spec->>'providerId' AND provider.id=intent.source_id
   AND target.retention_allowed AND provider.retention_allowed AND target.terms<>'' AND provider.terms<>''
   AND EXISTS(SELECT 1 FROM catalogo_ops.response_authorizations g WHERE g.id=intent.response_authorization_id
    AND length(btrim(g.processing_reference))>0 AND length(btrim(g.provider_retention_reference))>0)
   AND EXISTS(SELECT 1 FROM catalogo_ops.runs r JOIN catalogo_ops.tasks t ON t.run_id=r.id JOIN catalogo_ops.attempts atp ON atp.task_id=t.id
    WHERE r.id=intent.run_id AND r.operation='acquire_firecrawl' AND t.id=intent.task_id AND t.operation=r.operation
     AND atp.id=intent.response_attempt_id AND atp.status<>'cancelled' AND t.payload=jsonb_build_object('url',spec->'targetUrl','targetSourceId',target.id,'providerSourceId',provider.id,'authorizationId',c->'authorizationId'))
   AND EXISTS(SELECT 1 FROM catalogo_ops.credit_reservations r JOIN catalogo_ops.paid_requests p ON p.reservation_id=r.id
    WHERE r.id=intent.response_reservation_id AND r.unit_kind='request' AND r.request_contract_version=2 AND p.context=c)
   AND acquisition.artifact_id=response.id AND acquisition.task_id=intent.task_id AND acquisition.run_id=intent.run_id
   AND acquisition.context=c AND acquisition.http=intent.record->'http'
   AND response.id::text=spec->>'responseArtifactId' AND response.sha256=spec->>'responseSha256' AND response.byte_length=(spec->>'responseBytes')::bigint
   AND response.kind='response' AND response.parent_id IS NULL AND response.run_id=intent.run_id AND response.media_type='application/json'
   AND response.storage_path='acquisitions/'||intent.idempotency_key||'/'||response.sha256 AND response.source_url=spec->>'endpoint'
   AND response.usage_terms=provider.terms AND (a->>'acquiredAt')::timestamptz=response.acquired_at
   AND a=jsonb_build_object('sourceId',provider.id,'runId',response.run_id,'kind','response','sha256',response.sha256,'storageBucket',response.storage_bucket,
    'storagePath',response.storage_path,'sourceUrl',response.source_url,'mediaType',response.media_type,'byteLength',response.byte_length,'edition',null,
    'documentDate',null,'publishedAt',null,'acquiredAt',a->'acquiredAt','usageTerms',provider.terms,'provenanceStatus','incomplete')
   AND bridge.response_artifact_id=response.id AND bridge.creation_run_id=derived.run_id AND bridge.bridge_key=spec->>'bridgeKey'
   AND catalogo_ops.documentary_hash(bridge.manifest)=spec->>'manifestSha256'
   AND spec->>'bridgeKey'=catalogo_ops.documentary_hash(jsonb_build_object('version',1,'format','firecrawl_pdf',
     'responseArtifactId',response.id,'responseSha256',response.sha256,'field','$.data.rawHtml','encoding','base64'))
   AND spec->>'extractionKey'=catalogo_ops.documentary_hash(jsonb_build_object('bridgeKey',spec->'bridgeKey',
     'extractorDescriptor',spec->'extractorDescriptor','options','{}'::jsonb))
   AND EXISTS (SELECT 1 FROM catalogo_ops.tasks extraction_task WHERE extraction_task.run_id=child.run_id
     AND extraction_task.operation='extract' AND extraction_task.status<>'cancelled'
     AND extraction_task.idempotency_key=spec->>'extractionKey' AND extraction_task.payload=jsonb_build_object(
       'format','firecrawl_pdf','contractVersion',1,'responseArtifactId',response.id,'responseSha256',response.sha256,
       'bridgeKey',spec->'bridgeKey','extractorDescriptor',spec->'extractorDescriptor','options','{}'::jsonb,'extractionKey',spec->'extractionKey')
     FOR SHARE)
   AND bridge.manifest=expected_manifest AND derived.kind='derived' AND derived.parent_id=response.id AND derived.id::text=spec->>'derivedArtifactId'
   AND derived.sha256=spec->>'derivedSha256' AND derived.byte_length=(spec->>'derivedBytes')::bigint AND derived.media_type='application/pdf'
   AND derived.storage_path='firecrawl-pdf/'||bridge.bridge_key||'/'||derived.sha256||'.pdf'
   AND child.kind='extraction' AND child.parent_id=derived.id AND child.id::text=spec->>'extractionArtifactId'
   AND child.sha256=spec->>'extractionSha256' AND child.byte_length=(spec->>'extractionBytes')::bigint AND child.media_type='application/json'
   AND child.storage_path='extractions/'||derived.id||'/'||(spec->>'extractionKey')||'.json' AND child.source_id=target.id
   AND child.source_url=spec->>'targetUrl' AND derived.source_url=child.source_url
   AND derived.usage_terms=target.terms AND child.usage_terms=target.terms
   AND response.acquired_at=derived.acquired_at AND derived.acquired_at=child.acquired_at
   AND NOT EXISTS(SELECT 1 FROM bronze.artifacts ar WHERE ar.id IN (response.id,derived.id,child.id)
    AND (ar.edition IS NOT NULL OR ar.document_date IS NOT NULL OR ar.published_at IS NOT NULL
     OR ar.provenance_status IS DISTINCT FROM 'incomplete' OR ar.storage_bucket IS DISTINCT FROM 'catalogo-artifacts'))) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_SOURCE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM catalogo_ops.runs WHERE id=derived.run_id AND operation='extract' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENTARY_SOURCE_RUN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM catalogo_ops.runs WHERE id=child.run_id AND operation='extract' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENTARY_SOURCE_RUN_INVALID' USING ERRCODE='23514'; END IF;
END $$;

CREATE FUNCTION catalogo_ops.register_documentary_manifest(p_manifest text,p_review_reference text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
DECLARE m jsonb; s jsonb; child bronze.artifacts; derived bronze.artifacts; saved catalogo_ops.documentary_manifests;
 digest text; inserted_count integer; fiat_layout text;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'DOCUMENTARY_REGISTER_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_manifest IS NULL OR octet_length(p_manifest)>65536 OR catalogo_ops.silver_toyota_text(to_jsonb(p_review_reference),4000) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
 m:=p_manifest::jsonb; s:=m->'source';
 PERFORM catalogo_ops.silver_require_keys(m,ARRAY['version','policyVersion','source','adapter','layoutId','layoutDescriptorSha256',
   'batchKey','reportSha256','outputSha256','candidateSha256']);
 PERFORM catalogo_ops.silver_require_keys(m->'adapter',ARRAY['name','version']);
 PERFORM catalogo_ops.silver_require_keys(s,ARRAY['provider','providerId','targetKind','targetSource','targetSourceId','targetUrl',
   'responseArtifactId','responseSha256','responseBytes','endpoint','recipeVersion','bridgeKey','grantId','field','encoding',
   'fieldLength','fieldSha256','derivedArtifactId','derivedSha256','derivedBytes','extractionArtifactId','extractionSha256','extractionBytes',
   'extractionKey','canonicalResultSha256','extractorDescriptor','manifestSha256','provenanceStatus']);
 IF (p_manifest=catalogo_ops.silver_canonical_json(m) AND m->'version'='1'::jsonb
   AND m->>'policyVersion' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1')
   AND catalogo_ops.silver_toyota_text(m->'layoutId',200) AND catalogo_ops.silver_toyota_text(m#>'{adapter,name}',128)
   AND catalogo_ops.silver_toyota_text(m#>'{adapter,version}',80)
   AND s->'recipeVersion'='1'::jsonb AND s->>'provider'='firecrawl' AND s->>'targetKind'='manufacturer'
   AND s->>'field'='$.data.rawHtml' AND s->>'encoding'='base64' AND s->>'provenanceStatus'='incomplete'
   AND s->>'endpoint'='https://api.firecrawl.dev/v2/scrape'
   AND jsonb_typeof(m->'candidateSha256')='array' AND jsonb_array_length(m->'candidateSha256') BETWEEN 1 AND 100
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m->'candidateSha256') h WHERE jsonb_typeof(h)<>'string' OR h#>>'{}' !~ '^[a-f0-9]{64}$')
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m->'candidateSha256') h GROUP BY h HAVING count(*)>1)
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(m) j WHERE j.key IN ('layoutDescriptorSha256','batchKey','reportSha256','outputSha256')
      AND (jsonb_typeof(j.value)<>'string' OR j.value#>>'{}' !~ '^[a-f0-9]{64}$'))
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(s) j WHERE (j.key LIKE '%Sha256' OR j.key IN ('bridgeKey','extractionKey'))
      AND (jsonb_typeof(j.value)<>'string' OR j.value#>>'{}' !~ '^[a-f0-9]{64}$'))
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(s) j WHERE j.key IN ('fieldLength','responseBytes','derivedBytes','extractionBytes')
      AND (jsonb_typeof(j.value)<>'number' OR j.value#>>'{}' !~ '^[1-9][0-9]{0,8}$'))
   AND NOT EXISTS (SELECT 1 FROM jsonb_each(s) j WHERE j.key LIKE '%Id' AND catalogo_ops.silver_toyota_uuid(j.value) IS DISTINCT FROM true)
   ) IS DISTINCT FROM true THEN RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
 SELECT * INTO child FROM bronze.artifacts WHERE id=(s->>'extractionArtifactId')::uuid;
 SELECT * INTO derived FROM bronze.artifacts WHERE id=child.parent_id;
 PERFORM catalogo_ops.documentary_validate_chain(m,child,derived);
 -- The four closed manufacturer documents stay reserved, including copies under other artifact IDs.
 IF s->>'targetSource' LIKE 'inmetro%' OR m->>'layoutId' LIKE 'inmetro%' OR m->>'layoutId' LIKE 'local-%'
   OR m->>'layoutId' IN ('byd-dolphin-review20260709-6p-v1','byd-king-review20260709-6p-v1','chevrolet-trailblazer-2013-6p-v1','toyota-corolla-cross-my26-12p-v1')
   OR m#>>'{adapter,name}' IN ('inmetro-pdf-candidates','inmetro-row-candidates','manufacturer-pdf-candidates','byd-manufacturer-pdf-candidates','toyota-firecrawl-pdf-candidates')
   OR derived.sha256 IN ('4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9','45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17',
    '9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de','190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33')
   OR child.sha256 IN ('fb29e19721fff0bd82b68cbe177c429cd0f22428ad6a15fa293a56914163215d','99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00',
    '0b57f9e3122b3b85d809178c2b8fcf9b2489896a38f3d0c588ea82b9f784636a','f063d678389ae213c3e79077d8104f68090f24c5a3df3930dabd61bf06e7e787')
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
   (s->>'targetSource'='fiat_stellantis' AND fiat_layout=m->>'layoutDescriptorSha256'
    AND m->>'layoutId'=CASE derived.sha256 WHEN 'ef7408cb166d19362722182844ecd85b272a77dc3cf37f420c166b9c3a6ee8fe'
      THEN 'fiat-pulse-t200-hybrid-2p-v1' ELSE 'fiat-fastback-t200-hybrid-2p-v1' END
    AND m->>'policyVersion'='fiat-manufacturer-documentary-v1' AND m->'adapter'='{"name":"fiat-firecrawl-pdf-candidates","version":"1"}'::jsonb
    AND jsonb_array_length(m->'candidateSha256')=2) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_FIAT_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
 digest:=catalogo_ops.silver_sha256(p_manifest);
 INSERT INTO catalogo_ops.documentary_manifests(extraction_artifact_id,manifest,manifest_sha256,review_reference)
 VALUES(child.id,m,digest,p_review_reference) ON CONFLICT (extraction_artifact_id) DO NOTHING;
 GET DIAGNOSTICS inserted_count=ROW_COUNT;
 SELECT * INTO STRICT saved FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=child.id;
 IF saved.manifest IS DISTINCT FROM m OR saved.manifest_sha256 IS DISTINCT FROM digest OR saved.review_reference IS DISTINCT FROM p_review_reference THEN
   RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_CONFLICT' USING ERRCODE='23514'; END IF;
 RETURN jsonb_build_object('extractionArtifactId',child.id,'manifestSha256',digest,'reused',inserted_count=0);
END $$;

CREATE FUNCTION catalogo_ops.documentary_batch_manifest(ident jsonb, report jsonb, child bronze.artifacts, derived bronze.artifacts) RETURNS jsonb
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m jsonb; descriptor jsonb:=ident->'adapterDescriptor'; layout jsonb:=descriptor->'contract';
BEGIN
 SELECT manifest INTO STRICT m FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=child.id;
 PERFORM catalogo_ops.documentary_validate_chain(m,child,derived);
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

CREATE FUNCTION catalogo_ops.documentary_check_row(candidate jsonb,m jsonb) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE f record; field_count integer;
BEGIN
 PERFORM catalogo_ops.silver_require_keys(candidate,ARRAY['id','locator','fields','identityEvidence','subjectId','canonicalIdentity',
   'modelYear','canonicalPropulsion','identityStatus','publicationStatus','diagnostics']);
 IF (candidate->'subjectId'='null'::jsonb AND candidate->'canonicalIdentity'='null'::jsonb AND candidate->'modelYear'='null'::jsonb
   AND candidate->'canonicalPropulsion'='null'::jsonb AND candidate->>'identityStatus'='pending_review'
   AND candidate->>'publicationStatus'='pending_review' AND jsonb_typeof(candidate->'fields')='object'
   AND jsonb_typeof(candidate->'identityEvidence')='object' AND candidate->>'id' ~ '^[a-f0-9]{64}$'
   AND catalogo_ops.silver_toyota_text(candidate#>'{locator,blockId}',200)) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_CANDIDATE_INVALID' USING ERRCODE='23514'; END IF;
 SELECT count(*) INTO field_count FROM jsonb_object_keys(candidate->'fields');
 IF field_count NOT BETWEEN 1 AND 256 OR (m->>'policyVersion'='fiat-manufacturer-documentary-v1' AND field_count<>67) THEN
   RAISE EXCEPTION 'DOCUMENTARY_FIELD_COUNT' USING ERRCODE='23514'; END IF;
 FOR f IN SELECT * FROM jsonb_each(candidate->'fields') LOOP
   PERFORM catalogo_ops.silver_require_keys(f.value,ARRAY['key','text','value','readingState','diagnostics','header','evidence','context',
     'contextEvidence','diagnosticEvidence','promotion','domain','publicationStatus']);
   IF (f.value->>'key'=f.key AND catalogo_ops.silver_toyota_text(to_jsonb(f.key),128)
      AND f.value->'domain'='null'::jsonb AND f.value->>'promotion'='defer_only' AND f.value->>'publicationStatus'='pending_review') IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'DOCUMENTARY_FIELD_INVALID' USING ERRCODE='23514'; END IF;
 END LOOP;
END $$;

CREATE FUNCTION catalogo_ops.persist_documentary_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,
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
 PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
 RETURN jsonb_build_object('batchId',batch_id,'reused',saved.id IS NOT NULL,'candidateCount',jsonb_array_length(output->'candidates'));
END $$;

CREATE FUNCTION catalogo_ops.apply_documentary_silver_review(p_request text) RETURNS jsonb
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
 SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
 IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
 INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,policy_version,reason,request)
 VALUES(req->>'reviewKey',candidate.id,coalesce(head.sequence,0)+1,head.id,req->>'action',request_hash,entry->>'policyVersion',req->>'reason',req) RETURNING id INTO review_id;
 INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason)
 SELECT review_id,f->>'sourceFieldKey',f->>'decision',f->>'reason' FROM jsonb_array_elements(req->'fields') f;
 RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds','[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION catalogo_ops.documentary_hash(jsonb),
 catalogo_ops.documentary_validate_chain(jsonb,bronze.artifacts,bronze.artifacts),
 catalogo_ops.register_documentary_manifest(text,text),
 catalogo_ops.documentary_batch_manifest(jsonb,jsonb,bronze.artifacts,bronze.artifacts),
 catalogo_ops.documentary_check_row(jsonb,jsonb),
 catalogo_ops.persist_documentary_candidate_batch(uuid,uuid,uuid,text,text,jsonb),
 catalogo_ops.apply_documentary_silver_review(text)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.register_documentary_manifest(text,text) TO catalogo_reviewer;

-- Migration 14 dispatchers with an extraction-bound documentary branch before the existing routes.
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
 IF EXISTS (SELECT 1 FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=child.id) THEN
   RETURN catalogo_ops.persist_documentary_candidate_batch(p_task_id,p_attempt_id,p_token,p_identity,p_output,p_candidate_texts);
 END IF;
 IF ident#>>'{adapterDescriptor,contract,policyVersion}' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1')
   OR output->>'policyVersion' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1') THEN
   RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_REQUIRED' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND s.source_key='toyota') OR original.sha256='4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9' OR ident#>>'{adapterDescriptor,name}'='toyota-firecrawl-pdf-candidates' THEN
  RETURN catalogo_ops.persist_toyota_candidate_batch(p_task_id,p_attempt_id,p_token,p_identity,p_output,p_candidate_texts);
 END IF;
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
 IF EXISTS (SELECT 1 FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=child.id) THEN
   RETURN catalogo_ops.apply_documentary_silver_review(p_request);
 END IF;
 IF req->>'policyVersion' IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1') THEN
   RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_REQUIRED' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM bronze.sources s WHERE s.id=original.source_id AND s.source_key='toyota') OR original.sha256='4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9' OR batch.adapter_descriptor->>'name'='toyota-firecrawl-pdf-candidates' OR req->>'policyVersion'='toyota-technical-pdf-v1' THEN
  RETURN catalogo_ops.apply_toyota_silver_review(p_request);
 END IF;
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

