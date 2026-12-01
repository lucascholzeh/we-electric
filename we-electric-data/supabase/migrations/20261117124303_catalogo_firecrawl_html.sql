-- Offline response B -> derived HTML -> extraction only. No provider calls,
-- grants of retention, credit changes or semantic catalogue writes.
CREATE TABLE bronze.firecrawl_html_derivations (
 bridge_key text PRIMARY KEY CHECK(bridge_key ~ '^[a-f0-9]{64}$'),
 response_artifact_id uuid NOT NULL REFERENCES bronze.artifacts ON DELETE RESTRICT,
 derived_artifact_id uuid NOT NULL UNIQUE REFERENCES bronze.artifacts ON DELETE RESTRICT,
 manifest jsonb NOT NULL CHECK(jsonb_typeof(manifest)='object' AND octet_length(manifest::text)<=65536),
 creation_run_id uuid NOT NULL REFERENCES catalogo_ops.runs ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX firecrawl_html_response_idx ON bronze.firecrawl_html_derivations(response_artifact_id);
CREATE INDEX firecrawl_html_run_idx ON bronze.firecrawl_html_derivations(creation_run_id);
ALTER TABLE bronze.firecrawl_html_derivations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bronze.firecrawl_html_derivations FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON bronze.firecrawl_html_derivations TO catalogo_ingest,catalogo_reviewer;
CREATE POLICY firecrawl_html_read ON bronze.firecrawl_html_derivations FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
CREATE TRIGGER firecrawl_html_append_only BEFORE UPDATE OR DELETE ON bronze.firecrawl_html_derivations
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();

-- Inherited bronze INSERT must not bypass the registrar. Invoker observes the
-- owner within SECURITY DEFINER; source ownership and Storage bytes stay distinct.
CREATE FUNCTION catalogo_ops.firecrawl_html_registration_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF (TG_TABLE_NAME='firecrawl_html_derivations' OR NEW.storage_path LIKE 'firecrawl-html/%'
   OR EXISTS(SELECT 1 FROM bronze.artifacts p WHERE p.id=NEW.parent_id AND (p.kind='response'
     OR EXISTS(SELECT 1 FROM bronze.firecrawl_html_derivations d WHERE d.derived_artifact_id=p.id))))
   AND current_user::text IS DISTINCT FROM (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid='bronze.artifacts'::regclass) THEN
   RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER firecrawl_html_artifact_registration BEFORE INSERT ON bronze.artifacts
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.firecrawl_html_registration_guard();
-- A separate table needs a separate trigger: it has no artifact path/parent fields.
CREATE FUNCTION catalogo_ops.firecrawl_html_manifest_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF current_user::text IS DISTINCT FROM (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid='bronze.firecrawl_html_derivations'::regclass) THEN
   RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER firecrawl_html_manifest_registration BEFORE INSERT ON bronze.firecrawl_html_derivations
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.firecrawl_html_manifest_guard();

CREATE FUNCTION catalogo_ops.record_firecrawl_html(p_task uuid,p_attempt uuid,p_token uuid,p_payload jsonb,p_mode text,p_record jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
DECLARE i bronze.acquisition_intents; q bronze.acquisitions; response bronze.artifacts;
 derived bronze.artifacts; child bronze.artifacts; mapping bronze.firecrawl_html_derivations;
 task catalogo_ops.tasks; attempt catalogo_ops.attempts; run catalogo_ops.runs;
 c jsonb; a jsonb; descriptor jsonb; expected jsonb; m jsonb; key text; path text;
BEGIN
 IF p_mode IS NULL OR p_mode NOT IN ('check','derive','extract') THEN RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.silver_require_keys(p_payload,ARRAY['format','contractVersion','responseArtifactId','responseSha256','bridgeKey','extractorDescriptor','options','extractionKey']);
 descriptor:='{"format":"html","parserName":"cheerio","parserVersion":"1.2.0","outputContractVersion":1,"validatorVersion":1,"options":{"scriptingEnabled":false,"sourceCodeLocationInfo":true,"treeAdapter":"parse5-htmlparser2-preserve-attributes-v1","treeAdapterVersion":"7.1.0"},"limits":{"inputBytes":52428800,"outputBytes":16777216,"visitedNodes":100000,"depth":256,"attributes":200000,"tables":500,"cells":100000},"imageId":"sha256:4a6d56589a6ee2ea2b135f5cc5c6b942fa77f63dfb393cbef2c169a43f088a78","baseDigest":"node@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c","buildInputsSha256":"59556aef6f0cf4f643dc9c6f3ad98fbe08afb961be81be1576696720ad54d157"}'::jsonb;
 key:=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(jsonb_build_object('version',1,
   'responseArtifactId',p_payload->'responseArtifactId','responseSha256',p_payload->'responseSha256','field','$.data.rawHtml')));
 expected:=jsonb_build_object('format','firecrawl_html','contractVersion',1,'responseArtifactId',p_payload->'responseArtifactId',
   'responseSha256',p_payload->'responseSha256','bridgeKey',key,'extractorDescriptor',descriptor,'options','{}'::jsonb,
   'extractionKey',catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(jsonb_build_object('bridgeKey',key,'extractorDescriptor',descriptor,'options','{}'::jsonb))));
 IF p_payload IS DISTINCT FROM expected OR coalesce(p_payload->>'responseSha256','') !~ '^[a-f0-9]{64}$' THEN
   RAISE EXCEPTION 'INVALID_EXTRACTION_TASK' USING ERRCODE='23514'; END IF;
 SELECT * INTO i FROM bronze.acquisition_intents WHERE artifact_id=(p_payload->>'responseArtifactId')::uuid;
 IF NOT FOUND OR i.status<>'completed' OR i.record#>>'{context,contractVersion}'<>'2' OR i.record#>>'{http,statusCode}'<>'200' THEN
   RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
 c:=i.record->'context'; a:=i.record->'artifact';
 -- Lock B task/run/attempt/reservation, ordered sources and grant FIRST. Never
 -- take any extraction task lock before this original authorization chain.
 PERFORM catalogo_ops.lock_response_authorization(i.task_id,i.run_id,c);
 SELECT * INTO response FROM bronze.artifacts WHERE id=i.artifact_id;
 SELECT * INTO q FROM bronze.acquisitions WHERE idempotency_key=i.idempotency_key;
 IF (response.kind='response' AND response.parent_id IS NULL AND response.sha256=p_payload->>'responseSha256'
   AND response.source_id=i.source_id AND response.source_id=(c#>>'{provider,sourceId}')::uuid AND response.run_id=i.run_id
   AND response.source_url='https://api.firecrawl.dev/v2/scrape' AND response.storage_bucket='catalogo-artifacts'
   AND response.storage_path='acquisitions/'||i.idempotency_key||'/'||response.sha256
   AND response.media_type=a->>'mediaType' AND response.byte_length=(a->>'byteLength')::bigint
   AND response.acquired_at=(a->>'acquiredAt')::timestamptz AND response.usage_terms=c#>>'{provider,usageTerms}'
   AND response.sha256=a->>'sha256' AND response.edition IS NULL AND response.document_date IS NULL AND response.published_at IS NULL
   AND response.provenance_status='incomplete' AND q.artifact_id=response.id AND q.task_id=i.task_id AND q.run_id=i.run_id
   AND q.context=c AND q.http=i.record->'http' AND i.record->>'taskId'=i.task_id::text AND i.record->>'runId'=i.run_id::text
   AND i.response_attempt_id=(c->>'attemptId')::uuid AND i.response_reservation_id=(c->>'reservationId')::uuid
   AND i.response_authorization_id=(c->>'authorizationId')::uuid AND i.response_target_source_id=(c#>>'{target,sourceId}')::uuid) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
 SELECT * INTO task FROM catalogo_ops.tasks WHERE id=p_task FOR UPDATE;
 SELECT * INTO run FROM catalogo_ops.runs WHERE id=task.run_id FOR SHARE;
 SELECT * INTO attempt FROM catalogo_ops.attempts WHERE id=p_attempt FOR UPDATE;
 IF (task.operation='extract' AND task.status='running' AND task.lease_token=p_token AND task.leased_until>clock_timestamp()
   AND task.payload=p_payload AND task.idempotency_key=p_payload->>'extractionKey' AND attempt.task_id=task.id
   AND attempt.attempt_number=task.attempt_count AND attempt.status='running' AND run.operation='extract' AND run.status<>'cancelled') IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'EXTRACTION_LEASE_REJECTED' USING ERRCODE='23514'; END IF;
 SELECT * INTO mapping FROM bronze.firecrawl_html_derivations WHERE bridge_key=key;
 IF mapping.bridge_key IS NOT NULL THEN
   SELECT * INTO derived FROM bronze.artifacts WHERE id=mapping.derived_artifact_id;
   m:=mapping.manifest;
 END IF;
 IF p_mode='derive' THEN
   IF m IS NOT NULL AND m IS DISTINCT FROM p_record THEN RAISE EXCEPTION 'EXTRACTION_CONFLICT' USING ERRCODE='23514'; END IF;
   m:=p_record;
 END IF;
 IF m IS NOT NULL THEN
   PERFORM catalogo_ops.silver_require_keys(m,ARRAY['recipeVersion','field','responseArtifactId','responseSha256','target','provider','authorizationId','endpoint','htmlSha256','byteLength','textLength']);
   expected:=jsonb_build_object('recipeVersion',1,'field','$.data.rawHtml','responseArtifactId',response.id::text,
     'responseSha256',response.sha256,'target',c->'target','provider',c->'provider','authorizationId',c->'authorizationId',
     'endpoint','https://api.firecrawl.dev/v2/scrape','htmlSha256',m->'htmlSha256','byteLength',m->'byteLength','textLength',m->'textLength');
   IF m IS DISTINCT FROM expected OR coalesce(m->>'htmlSha256','') !~ '^[a-f0-9]{64}$'
     OR jsonb_typeof(m->'byteLength')<>'number' OR jsonb_typeof(m->'textLength')<>'number'
     OR coalesce(m->>'byteLength','') !~ '^[0-9]+$' OR coalesce(m->>'textLength','') !~ '^[0-9]+$'
     OR (m->>'byteLength')::bigint NOT BETWEEN 1 AND 52428800
     OR (m->>'textLength')::bigint NOT BETWEEN 1 AND (m->>'byteLength')::bigint THEN
     RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
   path:='firecrawl-html/'||key||'/'||(m->>'htmlSha256')||'.html';
   IF p_mode='derive' AND derived.id IS NULL THEN
     INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_bucket,storage_path,source_url,media_type,byte_length,
       edition,document_date,published_at,acquired_at,usage_terms,provenance_status)
     VALUES((c#>>'{target,sourceId}')::uuid,task.run_id,'derived',response.id,m->>'htmlSha256','catalogo-artifacts',path,c#>>'{target,url}',
       'text/html',(m->>'byteLength')::bigint,NULL,NULL,NULL,response.acquired_at,c#>>'{target,usageTerms}','incomplete') RETURNING * INTO derived;
     INSERT INTO bronze.firecrawl_html_derivations(bridge_key,response_artifact_id,derived_artifact_id,manifest,creation_run_id)
       VALUES(key,response.id,derived.id,m,task.run_id) RETURNING * INTO mapping;
   END IF;
   IF (mapping.response_artifact_id=response.id AND mapping.manifest=m AND mapping.creation_run_id=derived.run_id
     AND derived.kind='derived' AND derived.parent_id=response.id AND derived.source_id=(c#>>'{target,sourceId}')::uuid
     AND derived.sha256=m->>'htmlSha256' AND derived.byte_length=(m->>'byteLength')::bigint
     AND derived.storage_bucket='catalogo-artifacts' AND derived.storage_path=path AND derived.source_url=c#>>'{target,url}'
     AND derived.usage_terms=c#>>'{target,usageTerms}' AND derived.media_type='text/html' AND derived.provenance_status='incomplete'
     AND derived.edition IS NULL AND derived.document_date IS NULL AND derived.published_at IS NULL AND derived.acquired_at=response.acquired_at) IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'EXTRACTION_CONFLICT' USING ERRCODE='23514'; END IF;
   PERFORM 1 FROM catalogo_ops.runs WHERE id=mapping.creation_run_id AND status<>'cancelled' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'EXTRACTION_LEASE_REJECTED' USING ERRCODE='23514'; END IF;
   path:='extractions/'||derived.id||'/'||(p_payload->>'extractionKey')||'.json';
   SELECT * INTO child FROM bronze.artifacts WHERE storage_path=path;
 END IF;
 IF p_mode='extract' THEN
   PERFORM catalogo_ops.silver_require_keys(p_record,ARRAY['sha256','byteLength']);
   IF derived.id IS NULL OR coalesce(p_record->>'sha256','') !~ '^[a-f0-9]{64}$' OR jsonb_typeof(p_record->'byteLength')<>'number'
     OR coalesce(p_record->>'byteLength','') !~ '^[0-9]+$'
     OR (p_record->>'byteLength')::bigint NOT BETWEEN 1 AND 16777216 THEN RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
   IF child.id IS NULL THEN
     INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_bucket,storage_path,source_url,media_type,byte_length,
       edition,document_date,published_at,acquired_at,usage_terms,provenance_status)
     VALUES(derived.source_id,task.run_id,'extraction',derived.id,p_record->>'sha256','catalogo-artifacts',path,derived.source_url,'application/json',
       (p_record->>'byteLength')::bigint,NULL,NULL,NULL,derived.acquired_at,derived.usage_terms,'incomplete') RETURNING * INTO child;
   END IF;
   IF child.sha256 IS DISTINCT FROM p_record->>'sha256' OR child.byte_length IS DISTINCT FROM (p_record->>'byteLength')::bigint THEN
     RAISE EXCEPTION 'EXTRACTION_CONFLICT' USING ERRCODE='23514'; END IF;
 ELSIF p_mode='check' AND p_record IS DISTINCT FROM '{}'::jsonb THEN RAISE EXCEPTION 'FIRECRAWL_HTML_INVALID' USING ERRCODE='23514'; END IF;
 IF child.id IS NOT NULL AND (child.kind='extraction' AND child.parent_id=derived.id AND child.source_id=derived.source_id
   AND child.storage_bucket='catalogo-artifacts' AND child.storage_path=path AND child.media_type='application/json'
   AND child.source_url=derived.source_url AND child.usage_terms=derived.usage_terms AND child.provenance_status='incomplete'
   AND child.edition IS NULL AND child.document_date IS NULL AND child.published_at IS NULL AND child.acquired_at=derived.acquired_at
   AND child.sha256 ~ '^[a-f0-9]{64}$' AND child.byte_length BETWEEN 1 AND 16777216) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'EXTRACTION_CONFLICT' USING ERRCODE='23514'; END IF;
 IF child.id IS NOT NULL THEN
   PERFORM 1 FROM catalogo_ops.runs WHERE id=child.run_id AND status<>'cancelled' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'EXTRACTION_LEASE_REJECTED' USING ERRCODE='23514'; END IF;
 END IF;
 -- Lease can expire during host Storage I/O, even while task rows stay locked.
 IF task.leased_until<=clock_timestamp() THEN RAISE EXCEPTION 'EXTRACTION_LEASE_REJECTED' USING ERRCODE='23514'; END IF;
 RETURN jsonb_build_object('response',to_jsonb(response),'record',i.record,'derived',CASE WHEN derived.id IS NULL THEN NULL ELSE to_jsonb(derived) END,
   'manifest',m,'child',CASE WHEN child.id IS NULL THEN NULL ELSE to_jsonb(child) END);
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.firecrawl_html_registration_guard(),catalogo_ops.firecrawl_html_manifest_guard(),
 catalogo_ops.record_firecrawl_html(uuid,uuid,uuid,jsonb,text,jsonb) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.record_firecrawl_html(uuid,uuid,uuid,jsonb,text,jsonb) TO catalogo_ingest;
