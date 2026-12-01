-- Block B preserves captured envelopes only. No operational authorization or
-- source/budget data is installed, and no provider request is enabled.
CREATE TABLE catalogo_ops.response_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_source_id uuid NOT NULL REFERENCES bronze.sources,
  provider_source_id uuid NOT NULL REFERENCES bronze.sources,
  target_terms text NOT NULL CHECK (btrim(target_terms)<>''),
  provider_terms text NOT NULL CHECK (btrim(provider_terms)<>''),
  processing_reference text NOT NULL CHECK (btrim(processing_reference)<>''),
  provider_retention_reference text NOT NULL CHECK (btrim(provider_retention_reference)<>''),
  approved_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz CHECK (revoked_at>=approved_at),
  CHECK (target_source_id<>provider_source_id)
);
CREATE INDEX response_authorizations_target_idx ON catalogo_ops.response_authorizations(target_source_id);
CREATE INDEX response_authorizations_provider_idx ON catalogo_ops.response_authorizations(provider_source_id);
ALTER TABLE catalogo_ops.response_authorizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON catalogo_ops.response_authorizations FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.response_authorizations TO catalogo_ingest,catalogo_reviewer;
GRANT INSERT ON catalogo_ops.response_authorizations TO catalogo_reviewer;
GRANT UPDATE(revoked_at) ON catalogo_ops.response_authorizations TO catalogo_reviewer;
CREATE POLICY response_authorization_read ON catalogo_ops.response_authorizations
  FOR SELECT TO catalogo_ingest,catalogo_reviewer USING (true);
CREATE POLICY response_authorization_register ON catalogo_ops.response_authorizations
  FOR INSERT TO catalogo_reviewer WITH CHECK (true);
CREATE POLICY response_authorization_revoke ON catalogo_ops.response_authorizations
  FOR UPDATE TO catalogo_reviewer USING (true) WITH CHECK (true);

CREATE FUNCTION catalogo_ops.guard_response_authorization() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s bronze.sources%ROWTYPE; target_found boolean := false; provider_found boolean := false;
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Response authorization evidence is immutable' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' THEN
    -- Revocation acquires no source locks, avoiding the reverse lock order.
    IF (to_jsonb(NEW)-'revoked_at') IS DISTINCT FROM (to_jsonb(OLD)-'revoked_at')
      OR OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL OR NEW.revoked_at<OLD.approved_at THEN
      RAISE EXCEPTION 'Response authorization permits only initial revocation' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'New response authorization must be active' USING ERRCODE='23514'; END IF;
  FOR s IN SELECT * FROM bronze.sources WHERE id IN (NEW.target_source_id,NEW.provider_source_id) ORDER BY id FOR SHARE LOOP
    IF NOT s.retention_allowed OR s.terms IS NULL OR btrim(s.terms)='' THEN
      RAISE EXCEPTION 'Response sources require approved retention and terms' USING ERRCODE='42501';
    END IF;
    IF s.id=NEW.target_source_id THEN target_found := s.terms=NEW.target_terms; END IF;
    IF s.id=NEW.provider_source_id THEN provider_found := s.terms=NEW.provider_terms AND s.source_key='firecrawl'; END IF;
  END LOOP;
  IF NOT target_found OR NOT provider_found OR NEW.target_source_id=NEW.provider_source_id THEN
    RAISE EXCEPTION 'Response authorization sources or terms differ' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.guard_response_authorization() FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
CREATE TRIGGER response_authorization_guard BEFORE INSERT OR UPDATE OR DELETE ON catalogo_ops.response_authorizations
  FOR EACH ROW EXECUTE FUNCTION catalogo_ops.guard_response_authorization();

CREATE FUNCTION catalogo_ops.lock_response_authorization(p_task uuid,p_run uuid,p_context jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t catalogo_ops.tasks%ROWTYPE; r catalogo_ops.runs%ROWTYPE;
  a catalogo_ops.attempts%ROWTYPE; reservation catalogo_ops.credit_reservations%ROWTYPE;
  s bronze.sources%ROWTYPE; approval catalogo_ops.response_authorizations%ROWTYPE;
  target bronze.sources%ROWTYPE; provider bronze.sources%ROWTYPE;
  expected jsonb;
BEGIN
  SELECT * INTO t FROM catalogo_ops.tasks WHERE id=p_task FOR SHARE;
  IF NOT FOUND OR t.run_id IS DISTINCT FROM p_run OR t.status='cancelled' THEN
    RAISE EXCEPTION 'Response task/run mismatch or cancelled task' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM catalogo_ops.runs WHERE id=p_run FOR SHARE;
  IF NOT FOUND OR r.status='cancelled' THEN RAISE EXCEPTION 'Response run cancelled or missing' USING ERRCODE='42501'; END IF;
  SELECT * INTO a FROM catalogo_ops.attempts WHERE id=(p_context->>'attemptId')::uuid FOR SHARE;
  IF NOT FOUND OR a.task_id IS DISTINCT FROM p_task THEN
    RAISE EXCEPTION 'Response attempt does not belong to task' USING ERRCODE='42501'; END IF;
  SELECT * INTO reservation FROM catalogo_ops.credit_reservations WHERE id=(p_context->>'reservationId')::uuid FOR SHARE;
  IF NOT FOUND OR reservation.attempt_id IS DISTINCT FROM a.id OR reservation.provider<>'firecrawl'
    OR reservation.budget_provider IS DISTINCT FROM 'firecrawl' OR reservation.status NOT IN ('reserved','uncertain','reconciled') THEN
    RAISE EXCEPTION 'Response reservation is unavailable or differs' USING ERRCODE='42501'; END IF;
  FOR s IN SELECT * FROM bronze.sources
    WHERE id IN ((p_context->'target'->>'sourceId')::uuid,(p_context->'provider'->>'sourceId')::uuid)
    ORDER BY id FOR SHARE LOOP
    IF s.id=(p_context->'target'->>'sourceId')::uuid THEN target := s; END IF;
    IF s.id=(p_context->'provider'->>'sourceId')::uuid THEN provider := s; END IF;
  END LOOP;
  SELECT * INTO approval FROM catalogo_ops.response_authorizations WHERE id=(p_context->>'authorizationId')::uuid FOR SHARE;
  IF NOT FOUND OR approval.revoked_at IS NOT NULL OR target.id IS NULL OR provider.id IS NULL OR target.id=provider.id
    OR target.retention_allowed IS DISTINCT FROM true OR provider.retention_allowed IS DISTINCT FROM true
    OR provider.source_key<>'firecrawl' OR approval.target_source_id IS DISTINCT FROM target.id
    OR approval.provider_source_id IS DISTINCT FROM provider.id
    OR approval.target_terms IS DISTINCT FROM target.terms OR approval.provider_terms IS DISTINCT FROM provider.terms THEN
    RAISE EXCEPTION 'Response authorization is unavailable or differs' USING ERRCODE='42501'; END IF;
  expected := jsonb_build_object('contractVersion',1,'attemptId',a.id::text,'reservationId',reservation.id::text,'authorizationId',approval.id::text,
    'target',jsonb_build_object('sourceId',target.id::text,'sourceKey',target.source_key,'url',p_context->'target'->>'url','usageTerms',target.terms),
    'provider',jsonb_build_object('sourceId',provider.id::text,'sourceKey','firecrawl','url','https://api.firecrawl.dev/v2/scrape','usageTerms',provider.terms),
    'request',jsonb_build_object('url',p_context->'target'->>'url','timeout',60000,'maxAge',0,'storeInCache',false,'skipTlsVerification',false));
  IF p_context IS DISTINCT FROM expected OR octet_length(p_context::text)>65536
    OR coalesce(p_context->'target'->>'url','') !~ '^https://[^/@[:space:]]+/' THEN
    RAISE EXCEPTION 'Response context differs from approved contract' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.lock_response_authorization(uuid,uuid,jsonb)
  FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher;
GRANT EXECUTE ON FUNCTION catalogo_ops.lock_response_authorization(uuid,uuid,jsonb) TO catalogo_ingest,catalogo_reviewer;

ALTER TABLE bronze.acquisition_intents
  ADD COLUMN response_attempt_id uuid REFERENCES catalogo_ops.attempts,
  ADD COLUMN response_reservation_id uuid REFERENCES catalogo_ops.credit_reservations,
  ADD COLUMN response_authorization_id uuid REFERENCES catalogo_ops.response_authorizations,
  ADD COLUMN response_target_source_id uuid REFERENCES bronze.sources;
CREATE UNIQUE INDEX acquisition_intents_response_reservation_idx ON bronze.acquisition_intents(response_reservation_id) WHERE response_reservation_id IS NOT NULL;
CREATE INDEX acquisition_intents_response_attempt_idx ON bronze.acquisition_intents(response_attempt_id);
CREATE INDEX acquisition_intents_response_authorization_idx ON bronze.acquisition_intents(response_authorization_id);
CREATE INDEX acquisition_intents_response_target_idx ON bronze.acquisition_intents(response_target_source_id);

-- Preserve the installed CHECK verbatim except for its kind predicate.
DO $$
DECLARE c record; definition text;
BEGIN
  SELECT conname,pg_get_constraintdef(oid) AS definition INTO STRICT c FROM pg_constraint
    WHERE conrelid='bronze.acquisition_intents'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%original%';
  definition := replace(c.definition, '= ''original''::text', '= ANY (ARRAY[''original''::text,''response''::text])');
  IF definition=c.definition THEN RAISE EXCEPTION 'Unexpected installed intent kind CHECK'; END IF;
  EXECUTE format('ALTER TABLE bronze.acquisition_intents DROP CONSTRAINT %I',c.conname);
  EXECUTE format('ALTER TABLE bronze.acquisition_intents ADD CONSTRAINT %I %s',c.conname,definition);
END $$;
ALTER TABLE bronze.acquisition_intents ADD CONSTRAINT acquisition_intent_response_links CHECK ((
  (record->'artifact'->>'kind'='original' AND response_attempt_id IS NULL AND response_reservation_id IS NULL
    AND response_authorization_id IS NULL AND response_target_source_id IS NULL)
  OR (record->'artifact'->>'kind'='response' AND response_attempt_id IS NOT NULL AND response_reservation_id IS NOT NULL
    AND response_authorization_id IS NOT NULL AND response_target_source_id IS NOT NULL
    AND record->'context'->>'attemptId'=response_attempt_id::text AND record->'context'->>'reservationId'=response_reservation_id::text
    AND record->'context'->>'authorizationId'=response_authorization_id::text
    AND record->'context'->'target'->>'sourceId'=response_target_source_id::text)) IS TRUE);

CREATE OR REPLACE FUNCTION catalogo_ops.guard_acquisition_intent() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Acquisition intents preserve recovery evidence' USING ERRCODE='23514'; END IF;
  IF NEW.record->'artifact'->>'kind'='response' THEN
    PERFORM catalogo_ops.lock_response_authorization(NEW.task_id,NEW.run_id,NEW.record->'context');
    IF NEW.source_id::text IS DISTINCT FROM NEW.record->'context'->'provider'->>'sourceId'
      OR NEW.record->'artifact'->>'sourceUrl' IS DISTINCT FROM 'https://api.firecrawl.dev/v2/scrape'
      OR NEW.record->'artifact'->>'usageTerms' IS DISTINCT FROM NEW.record->'context'->'provider'->>'usageTerms'
      OR NEW.record->'artifact'->>'provenanceStatus' IS DISTINCT FROM 'incomplete'
      OR NEW.record->'artifact'->'edition' IS DISTINCT FROM 'null'::jsonb
      OR NEW.record->'artifact'->'documentDate' IS DISTINCT FROM 'null'::jsonb
      OR NEW.record->'artifact'->'publishedAt' IS DISTINCT FROM 'null'::jsonb
      OR NEW.record->'http'->>'finalUrl' IS DISTINCT FROM 'https://api.firecrawl.dev/v2/scrape'
      OR NEW.record->'http'->'redirects' IS DISTINCT FROM '[]'::jsonb
      OR jsonb_typeof(NEW.record->'http'->'statusCode') IS DISTINCT FROM 'number'
      OR (NEW.record->'http'->>'statusCode')::integer NOT BETWEEN 200 AND 599
      OR (NEW.record->'http'->>'statusCode')::integer BETWEEN 300 AND 399
      OR NEW.idempotency_key IS DISTINCT FROM encode(sha256(convert_to('{"kind":"response","reservationId":"' || NEW.response_reservation_id::text || '"}','UTF8')),'hex') THEN
      RAISE EXCEPTION 'Response record differs from capture contract' USING ERRCODE='23514';
    END IF;
  END IF;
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
        AND a.source_id=NEW.source_id AND a.run_id=NEW.run_id AND a.kind=NEW.record->'artifact'->>'kind'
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
      RAISE EXCEPTION 'Completed intent requires its persisted acquisition of matching kind' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
