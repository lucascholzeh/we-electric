-- SELECT ... FOR SHARE requires UPDATE privileges even though no row changes.
-- Keep that privilege inside this private, fixed-path function; callers can
-- check and lock authorization until transaction end but cannot change it.
CREATE FUNCTION catalogo_ops.lock_acquisition_source(p_source_id uuid,p_terms text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_source bronze.sources%ROWTYPE;
BEGIN
  SELECT * INTO v_source FROM bronze.sources WHERE id=p_source_id FOR SHARE;
  IF NOT FOUND OR v_source.retention_allowed IS DISTINCT FROM true
    OR p_terms IS NULL OR pg_catalog.btrim(p_terms)=''
    OR v_source.terms IS DISTINCT FROM p_terms THEN
    RAISE EXCEPTION 'Original retention is not authorized for this source' USING ERRCODE='42501';
  END IF;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.lock_acquisition_source(uuid,text)
  FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_reviewer,catalogo_publisher;
GRANT EXECUTE ON FUNCTION catalogo_ops.lock_acquisition_source(uuid,text) TO catalogo_ingest;

-- Storage and PostgreSQL do not share a transaction. Commit this immutable
-- intent before uploading; a prepared row is also the recovery ledger when
-- upload succeeds but finalization rolls back. Never erase/rewrite it on retry.
CREATE TABLE bronze.acquisition_intents (
  idempotency_key text PRIMARY KEY CHECK (idempotency_key ~ '^[a-f0-9]{64}$'),
  task_id uuid NOT NULL REFERENCES catalogo_ops.tasks,
  run_id uuid NOT NULL REFERENCES catalogo_ops.runs,
  source_id uuid NOT NULL REFERENCES bronze.sources,
  record jsonb NOT NULL,
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','completed')),
  artifact_id uuid REFERENCES bronze.artifacts,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status='completed') = (artifact_id IS NOT NULL)),
  CHECK ((jsonb_typeof(record)='object'
    AND record->>'idempotencyKey'=idempotency_key
    AND record->>'taskId'=task_id::text AND record->>'runId'=run_id::text
    AND record->'artifact'->>'sourceId'=source_id::text
    AND record->'artifact'->>'runId'=run_id::text
    AND record->'artifact'->>'kind'='original'
    AND record->'artifact'->>'storageBucket'='catalogo-artifacts'
    AND record->'artifact'->>'sha256' ~ '^[a-f0-9]{64}$'
    AND record->'artifact'->>'storagePath'='acquisitions/' || idempotency_key || '/' || (record->'artifact'->>'sha256')
    AND (record->'artifact'->>'byteLength')::bigint BETWEEN 0 AND 52428800
    AND btrim(record->'artifact'->>'mediaType')<>''
    AND btrim(record->'artifact'->>'usageTerms')<>''
    AND (record->'artifact'->>'acquiredAt')::timestamptz IS NOT NULL
    AND jsonb_typeof(record->'context')='object' AND jsonb_typeof(record->'http')='object') IS TRUE)
);
CREATE INDEX acquisition_intents_task_idx ON bronze.acquisition_intents(task_id);
CREATE INDEX acquisition_intents_run_idx ON bronze.acquisition_intents(run_id);
CREATE INDEX acquisition_intents_source_idx ON bronze.acquisition_intents(source_id);
CREATE INDEX acquisition_intents_artifact_idx ON bronze.acquisition_intents(artifact_id);
ALTER TABLE bronze.acquisition_intents ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalogo_internal ON bronze.acquisition_intents TO catalogo_ingest,catalogo_reviewer USING (true) WITH CHECK (true);
REVOKE ALL ON bronze.acquisition_intents FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bronze.acquisition_intents TO catalogo_ingest,catalogo_reviewer;
GRANT UPDATE(status,artifact_id) ON bronze.acquisition_intents TO catalogo_ingest,catalogo_reviewer;

CREATE FUNCTION catalogo_ops.guard_acquisition_intent() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Acquisition intents preserve recovery evidence' USING ERRCODE='23514'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.status<>'prepared' OR NOT EXISTS (SELECT 1 FROM catalogo_ops.tasks WHERE id=NEW.task_id AND run_id=NEW.run_id) THEN
      RAISE EXCEPTION 'Intent requires a matching task/run and prepared state' USING ERRCODE='23514';
    END IF;
  ELSE
    IF OLD.status<>'prepared' OR NEW.status<>'completed'
      OR (to_jsonb(NEW)-'status'-'artifact_id') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'artifact_id') THEN
      RAISE EXCEPTION 'Acquisition intent metadata is immutable' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM bronze.acquisitions q JOIN bronze.artifacts a ON a.id=q.artifact_id
      WHERE q.idempotency_key=NEW.idempotency_key AND q.artifact_id=NEW.artifact_id
        AND q.task_id=NEW.task_id AND q.run_id=NEW.run_id
        AND q.context=NEW.record->'context' AND q.http=NEW.record->'http'
        AND a.source_id=NEW.source_id AND a.run_id=NEW.run_id AND a.kind='original'
        AND a.sha256=NEW.record->'artifact'->>'sha256'
        AND a.storage_bucket=NEW.record->'artifact'->>'storageBucket'
        AND a.storage_path=NEW.record->'artifact'->>'storagePath'
        AND a.source_url=NEW.record->'artifact'->>'sourceUrl'
        AND a.media_type=NEW.record->'artifact'->>'mediaType'
        AND a.byte_length=(NEW.record->'artifact'->>'byteLength')::bigint
        AND a.edition IS NOT DISTINCT FROM NEW.record->'artifact'->>'edition'
        AND a.document_date IS NOT DISTINCT FROM (NEW.record->'artifact'->>'documentDate')::date
        AND a.published_at IS NOT DISTINCT FROM (NEW.record->'artifact'->>'publishedAt')::timestamptz
        AND a.acquired_at=(NEW.record->'artifact'->>'acquiredAt')::timestamptz
        AND a.usage_terms=NEW.record->'artifact'->>'usageTerms'
        AND a.provenance_status=NEW.record->'artifact'->>'provenanceStatus') THEN
      RAISE EXCEPTION 'Completed intent requires its persisted original acquisition' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.guard_acquisition_intent() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER acquisition_intent_guard BEFORE INSERT OR UPDATE OR DELETE ON bronze.acquisition_intents
  FOR EACH ROW EXECUTE FUNCTION catalogo_ops.guard_acquisition_intent();
