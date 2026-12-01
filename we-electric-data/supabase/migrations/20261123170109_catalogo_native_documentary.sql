-- Dispatch using the parent resolved from the extraction row in Bronze.
CREATE FUNCTION catalogo_ops.documentary_validate_origin(m jsonb, child bronze.artifacts, parent bronze.artifacts)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s jsonb:=m->'source'; src bronze.sources; intent bronze.acquisition_intents; acq bronze.acquisitions;
 capture_task catalogo_ops.tasks; extract_task catalogo_ops.tasks; capture_run catalogo_ops.runs; extract_run catalogo_ops.runs;
 context_doc jsonb; artifact_doc jsonb; extract_identity jsonb; extract_key text;
BEGIN
 IF parent.kind='derived' THEN
   PERFORM catalogo_ops.silver_require_keys(s,ARRAY['provider','providerId','targetKind','targetSource','targetSourceId','targetUrl',
     'responseArtifactId','responseSha256','responseBytes','endpoint','recipeVersion','bridgeKey','grantId','field','encoding',
     'fieldLength','fieldSha256','derivedArtifactId','derivedSha256','derivedBytes','extractionArtifactId','extractionSha256','extractionBytes',
     'extractionKey','canonicalResultSha256','extractorDescriptor','manifestSha256','provenanceStatus']);
   IF (s->'recipeVersion'='1'::jsonb AND s->>'provider'='firecrawl' AND s->>'targetKind'='manufacturer'
     AND s->>'field'='$.data.rawHtml' AND s->>'encoding'='base64' AND s->>'provenanceStatus'='incomplete'
     AND s->>'endpoint'='https://api.firecrawl.dev/v2/scrape') IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'DOCUMENTARY_MANIFEST_INVALID' USING ERRCODE='23514'; END IF;
   PERFORM catalogo_ops.documentary_validate_chain(m,child,parent);
   RETURN;
 END IF;
 IF parent.kind IS DISTINCT FROM 'original' OR m->>'policyVersion' IS DISTINCT FROM 'manufacturer-documentary-v1' THEN
   RAISE EXCEPTION 'DOCUMENTARY_NATIVE_ORIGIN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.silver_require_keys(s,ARRAY['kind','sourceKey','sourceId','url','originalArtifactId','originalSha256','originalByteLength',
   'extractionArtifactId','extractionSha256','extractionByteLength','extractorDescriptor','extractorDescriptorSha256','canonicalResultSha256']);
 SELECT * INTO STRICT intent FROM bronze.acquisition_intents WHERE artifact_id=parent.id;
 context_doc:=intent.record->'context'; artifact_doc:=intent.record->'artifact';
 extract_identity:=jsonb_build_object('contractVersion',1,'originalArtifactId',parent.id,'inputSha256',parent.sha256,
   'extractorDescriptor',s->'extractorDescriptor','options','{}'::jsonb);
 extract_key:=catalogo_ops.documentary_hash(extract_identity);
 -- Keep acquisition and extraction task/run locks ahead of source and Silver locks.
 SELECT * INTO capture_task FROM catalogo_ops.tasks WHERE id=intent.task_id FOR SHARE;
 SELECT * INTO capture_run FROM catalogo_ops.runs WHERE id=intent.run_id FOR SHARE;
 SELECT * INTO extract_task FROM catalogo_ops.tasks WHERE run_id=child.run_id AND idempotency_key=extract_key FOR SHARE;
 SELECT * INTO extract_run FROM catalogo_ops.runs WHERE id=child.run_id FOR SHARE;
 PERFORM catalogo_ops.lock_acquisition_source(parent.source_id,parent.usage_terms);
 SELECT * INTO src FROM bronze.sources WHERE id=parent.source_id;
 SELECT * INTO acq FROM bronze.acquisitions WHERE idempotency_key=intent.idempotency_key;
 IF (s=jsonb_build_object('kind','manufacturer','sourceKey',src.source_key,'sourceId',src.id,'url',parent.source_url,
      'originalArtifactId',parent.id,'originalSha256',parent.sha256,'originalByteLength',parent.byte_length,'extractionArtifactId',child.id,
      'extractionSha256',child.sha256,'extractionByteLength',child.byte_length,'extractorDescriptor',s->'extractorDescriptor',
      'extractorDescriptorSha256',catalogo_ops.documentary_hash(s->'extractorDescriptor'),'canonicalResultSha256',s->'canonicalResultSha256')
   AND s->>'extractorDescriptorSha256'='765b572548be78b85348482dfd103c731eca747e5e70f9e982a3641bcd01a970'
   AND src.kind='manufacturer' AND src.source_key NOT LIKE 'inmetro%' AND parent.parent_id IS NULL
   AND parent.provenance_status='documented' AND parent.media_type='application/pdf' AND parent.storage_bucket='catalogo-artifacts'
   AND parent.storage_path='acquisitions/'||intent.idempotency_key||'/'||parent.sha256 AND parent.byte_length BETWEEN 1 AND 52428800
   AND intent.status='completed' AND intent.run_id=parent.run_id AND intent.source_id=parent.source_id
   AND intent.response_authorization_id IS NULL AND intent.response_reservation_id IS NULL
   AND intent.response_attempt_id IS NULL AND intent.response_target_source_id IS NULL
   AND intent.idempotency_key=catalogo_ops.documentary_hash(jsonb_build_object('runId',intent.run_id,'taskId',intent.task_id,
       'sourceId',src.id,'url',parent.source_url,'context',context_doc))
   AND intent.record=jsonb_build_object('runId',intent.run_id,'taskId',intent.task_id,'idempotencyKey',intent.idempotency_key,
       'context',context_doc,'artifact',artifact_doc,'http',acq.http)
   AND context_doc=jsonb_build_object('inventorySchemaVersion',1,'sourceKey',src.source_key,'seedUrl',parent.source_url,
       'documentType','technical_sheet_pdf','documentEditionLabel',parent.edition)
   AND acq.artifact_id=parent.id AND acq.task_id=intent.task_id AND acq.run_id=intent.run_id AND acq.context=context_doc
   AND acq.http->'statusCode'='200'::jsonb AND acq.http->>'finalUrl' LIKE 'https://%'
   AND artifact_doc=jsonb_build_object('sourceId',src.id,'runId',parent.run_id,'kind','original','sha256',parent.sha256,
       'storageBucket',parent.storage_bucket,'storagePath',parent.storage_path,'sourceUrl',parent.source_url,'mediaType',parent.media_type,
       'byteLength',parent.byte_length,'edition',parent.edition,'documentDate',parent.document_date,'publishedAt',artifact_doc->'publishedAt',
       'acquiredAt',artifact_doc->'acquiredAt','usageTerms',parent.usage_terms,'provenanceStatus',parent.provenance_status)
   AND (artifact_doc->>'publishedAt')::timestamptz IS NOT DISTINCT FROM parent.published_at
   AND (artifact_doc->>'acquiredAt')::timestamptz=parent.acquired_at
   AND capture_task.run_id=intent.run_id AND capture_task.operation='acquire' AND capture_task.status='succeeded'
   AND capture_run.operation='acquire' AND capture_run.status<>'cancelled'
   AND capture_task.payload=jsonb_build_object('sourceKey',src.source_key,'sourceId',src.id,'url',parent.source_url,'context',context_doc)
   AND child.kind='extraction' AND child.parent_id=parent.id AND child.source_id=src.id AND child.media_type='application/json'
   AND child.storage_bucket='catalogo-artifacts' AND child.storage_path='extractions/'||parent.id||'/'||extract_key||'.json'
   AND child.byte_length BETWEEN 1 AND 16777216 AND child.source_url=parent.source_url AND child.usage_terms=parent.usage_terms
   AND child.provenance_status=parent.provenance_status AND child.edition IS NOT DISTINCT FROM parent.edition
   AND child.document_date IS NOT DISTINCT FROM parent.document_date AND child.published_at IS NOT DISTINCT FROM parent.published_at
   AND extract_task.operation='extract' AND extract_task.status='succeeded'
   AND extract_run.operation='extract' AND extract_run.status<>'cancelled'
   AND extract_task.payload=extract_identity||jsonb_build_object('extractionKey',extract_key)) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'DOCUMENTARY_NATIVE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.documentary_validate_origin(jsonb,bronze.artifacts,bronze.artifacts)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;

CREATE OR REPLACE FUNCTION catalogo_ops.register_documentary_manifest(p_manifest text,p_review_reference text) RETURNS jsonb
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

CREATE OR REPLACE FUNCTION catalogo_ops.documentary_batch_manifest(ident jsonb, report jsonb, child bronze.artifacts, derived bronze.artifacts) RETURNS jsonb
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m jsonb; descriptor jsonb:=ident->'adapterDescriptor'; layout jsonb:=descriptor->'contract';
BEGIN
 SELECT manifest INTO STRICT m FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=child.id;
 PERFORM catalogo_ops.documentary_validate_origin(m,child,derived);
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
