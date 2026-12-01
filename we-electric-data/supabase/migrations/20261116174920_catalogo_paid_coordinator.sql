-- Hosted single-request coordinator. No source, policy approval or paid call is
-- installed here. Preserve the eight previous migrations and their evidence.
CREATE FUNCTION catalogo_ops.firecrawl_request(p_version integer,p_url text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
  IF p_version=1 THEN RETURN jsonb_build_object('url',p_url,'timeout',60000,'maxAge',0,'storeInCache',false,'skipTlsVerification',false); END IF;
  IF p_version=2 THEN RETURN jsonb_build_object('url',p_url,'formats',jsonb_build_array('rawHtml'),'parsers','[]'::jsonb,'proxy','basic',
    'timeout',60000,'maxAge',0,'storeInCache',false,'skipTlsVerification',false,'redactPII',false); END IF;
  RAISE EXCEPTION 'Unsupported response contract version' USING ERRCODE='23514';
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.firecrawl_request(integer,text) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher;
GRANT EXECUTE ON FUNCTION catalogo_ops.firecrawl_request(integer,text) TO catalogo_ingest,catalogo_reviewer;

CREATE OR REPLACE FUNCTION catalogo_ops.lock_response_authorization(p_task uuid,p_run uuid,p_context jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t catalogo_ops.tasks%ROWTYPE; r catalogo_ops.runs%ROWTYPE;
  a catalogo_ops.attempts%ROWTYPE; reservation catalogo_ops.credit_reservations%ROWTYPE;
  s bronze.sources%ROWTYPE; approval catalogo_ops.response_authorizations%ROWTYPE;
  target bronze.sources%ROWTYPE; provider bronze.sources%ROWTYPE; expected jsonb;
BEGIN
  SELECT * INTO t FROM catalogo_ops.tasks WHERE id=p_task FOR SHARE;
  IF NOT FOUND OR t.run_id IS DISTINCT FROM p_run OR t.status='cancelled' THEN
    RAISE EXCEPTION 'Response task/run mismatch or cancelled task' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM catalogo_ops.runs WHERE id=p_run FOR SHARE;
  IF NOT FOUND OR r.status='cancelled' THEN RAISE EXCEPTION 'Response run cancelled or missing' USING ERRCODE='42501'; END IF;
  SELECT * INTO a FROM catalogo_ops.attempts WHERE id=(p_context->>'attemptId')::uuid FOR SHARE;
  IF NOT FOUND OR a.task_id IS DISTINCT FROM p_task THEN RAISE EXCEPTION 'Response attempt does not belong to task' USING ERRCODE='42501'; END IF;
  SELECT * INTO reservation FROM catalogo_ops.credit_reservations WHERE id=(p_context->>'reservationId')::uuid FOR SHARE;
  IF NOT FOUND OR reservation.attempt_id IS DISTINCT FROM a.id OR reservation.provider<>'firecrawl'
    OR reservation.budget_provider IS DISTINCT FROM 'firecrawl' OR reservation.status NOT IN ('reserved','uncertain','reconciled') THEN
    RAISE EXCEPTION 'Response reservation is unavailable or differs' USING ERRCODE='42501'; END IF;
  FOR s IN SELECT * FROM bronze.sources
    WHERE id IN ((p_context->'target'->>'sourceId')::uuid,(p_context->'provider'->>'sourceId')::uuid) ORDER BY id FOR SHARE LOOP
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
  expected := jsonb_build_object('contractVersion',(p_context->>'contractVersion')::integer,'attemptId',a.id::text,
    'reservationId',reservation.id::text,'authorizationId',approval.id::text,
    'target',jsonb_build_object('sourceId',target.id::text,'sourceKey',target.source_key,'url',p_context->'target'->>'url','usageTerms',target.terms),
    'provider',jsonb_build_object('sourceId',provider.id::text,'sourceKey','firecrawl','url','https://api.firecrawl.dev/v2/scrape','usageTerms',provider.terms),
    'request',catalogo_ops.firecrawl_request((p_context->>'contractVersion')::integer,p_context->'target'->>'url'));
  IF p_context IS DISTINCT FROM expected OR octet_length(p_context::text)>65536
    OR coalesce(p_context->'target'->>'url','') !~ '^https://[^/@[:space:]]+/' THEN
    RAISE EXCEPTION 'Response context differs from approved contract' USING ERRCODE='42501'; END IF;
END $$;

CREATE TABLE catalogo_ops.paid_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL CHECK(provider='firecrawl'),
  contract_version integer NOT NULL CHECK(contract_version=2),authorized_limit integer NOT NULL CHECK(authorized_limit=1000),
  available_balance integer NOT NULL CHECK(available_balance>=0),committed_at_approval bigint NOT NULL CHECK(committed_at_approval>=0),
  effective_cap bigint NOT NULL CHECK(effective_cap=least(1000,available_balance::bigint+committed_at_approval)),
  hosted_reference text NOT NULL CHECK(octet_length(hosted_reference) BETWEEN 1 AND 4096 AND btrim(hosted_reference)<>''),
  balance_reference text NOT NULL CHECK(octet_length(balance_reference) BETWEEN 1 AND 4096 AND btrim(balance_reference)<>''),
  recharge_reference text NOT NULL CHECK(octet_length(recharge_reference) BETWEEN 1 AND 4096 AND btrim(recharge_reference)<>''),
  cost_reference text NOT NULL CHECK(octet_length(cost_reference) BETWEEN 1 AND 4096 AND btrim(cost_reference)<>''),
  account_options_reference text NOT NULL CHECK(octet_length(account_options_reference) BETWEEN 1 AND 4096 AND btrim(account_options_reference)<>''),
  approved_at timestamptz NOT NULL DEFAULT clock_timestamp(),approved_by text NOT NULL,
  idempotency_key text NOT NULL UNIQUE CHECK(octet_length(idempotency_key) BETWEEN 1 AND 250),input_sha256 text NOT NULL CHECK(input_sha256~'^[a-f0-9]{64}$')
);
ALTER TABLE catalogo_ops.paid_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY paid_policy_read ON catalogo_ops.paid_policies FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
REVOKE ALL ON catalogo_ops.paid_policies FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.paid_policies TO catalogo_ingest,catalogo_reviewer;
CREATE TRIGGER paid_policy_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.paid_policies FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();
ALTER TABLE catalogo_ops.credit_budgets ADD COLUMN paid_policy_id uuid REFERENCES catalogo_ops.paid_policies,
  ADD COLUMN authorized_limit integer NOT NULL DEFAULT 500 CHECK(authorized_limit IN(500,1000)),
  ADD COLUMN verified_capacity bigint CHECK(verified_capacity>=0);
ALTER TABLE catalogo_ops.credit_budgets DROP COLUMN cap;
ALTER TABLE catalogo_ops.credit_budgets ADD COLUMN cap integer GENERATED ALWAYS AS (least(authorized_limit,coalesce(verified_capacity,initial_balance,0))::integer) STORED;
CREATE INDEX credit_budgets_paid_policy_idx ON catalogo_ops.credit_budgets(paid_policy_id);
CREATE FUNCTION catalogo_ops.approve_paid_policy(p_key text,p_balance integer,p_hosted text,p_balance_ref text,p_recharge text,p_cost text,p_options text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b catalogo_ops.credit_budgets%ROWTYPE; existing catalogo_ops.paid_policies%ROWTYPE;
  committed bigint; effective_capacity bigint; policy uuid; hash text; reference text;
BEGIN
  IF p_key IS NULL OR btrim(p_key)='' OR octet_length(p_key)>250 OR p_balance IS NULL OR p_balance<0 THEN
    RAISE EXCEPTION 'Invalid paid policy evidence' USING ERRCODE='23514'; END IF;
  FOREACH reference IN ARRAY ARRAY[p_key,p_hosted,p_balance_ref,p_recharge,p_cost,p_options] LOOP
    IF reference IS NULL OR btrim(reference)='' OR octet_length(reference)>4096
      OR reference~*'authorization[[:space:]]*:|bearer[[:space:]]+[^[:space:]]+|fc-[a-z0-9_-]{16,}' THEN
      RAISE EXCEPTION 'Invalid paid policy evidence' USING ERRCODE='23514'; END IF;
  END LOOP;
  hash := encode(sha256(convert_to(jsonb_build_array(p_key,p_balance,p_hosted,p_balance_ref,p_recharge,p_cost,p_options)::text,'UTF8')),'hex');
  SELECT * INTO b FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paid budget missing' USING ERRCODE='23514'; END IF;
  SELECT * INTO existing FROM catalogo_ops.paid_policies WHERE idempotency_key=p_key;
  IF FOUND THEN
    IF existing.input_sha256<>hash OR b.paid_policy_id IS DISTINCT FROM existing.id THEN RAISE EXCEPTION 'Paid policy idempotency conflict' USING ERRCODE='23514'; END IF;
    RETURN existing.id;
  END IF;
  IF b.paid_policy_id IS NOT NULL THEN RAISE EXCEPTION 'Active paid policy cannot be replaced' USING ERRCODE='23514'; END IF;
  SELECT coalesce(sum(CASE WHEN status='reconciled' THEN charged ELSE reserved END),0) INTO committed
    FROM catalogo_ops.credit_reservations WHERE budget_provider='firecrawl' AND status<>'released';
  effective_capacity := least(1000,p_balance::bigint+committed);
  IF effective_capacity<committed THEN RAISE EXCEPTION 'Paid policy below existing commitment' USING ERRCODE='23514'; END IF;
  INSERT INTO catalogo_ops.paid_policies(provider,contract_version,authorized_limit,available_balance,committed_at_approval,effective_cap,
    hosted_reference,balance_reference,recharge_reference,cost_reference,account_options_reference,approved_by,idempotency_key,input_sha256)
    VALUES('firecrawl',2,1000,p_balance,committed,effective_capacity,p_hosted,p_balance_ref,p_recharge,p_cost,p_options,
      coalesce(nullif(current_setting('role'),'none'),session_user),p_key,hash) RETURNING id INTO policy;
  UPDATE catalogo_ops.credit_budgets SET paid_policy_id=policy,authorized_limit=1000,verified_capacity=effective_capacity,
    suspended_reason=CASE WHEN verified_at IS NULL AND suspended_reason='Initial balance and disabled auto-recharge not verified' THEN NULL ELSE suspended_reason END
    WHERE provider='firecrawl';
  RETURN policy;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.approve_paid_policy(text,integer,text,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.approve_paid_policy(text,integer,text,text,text,text,text) TO catalogo_reviewer;

ALTER TABLE catalogo_ops.credit_reservations ADD COLUMN unit_kind text NOT NULL DEFAULT 'page' CHECK(unit_kind IN('page','request')),
  ADD COLUMN request_contract_version integer;
ALTER TABLE catalogo_ops.credit_reservations DROP CONSTRAINT firecrawl_reservation_shape;
ALTER TABLE catalogo_ops.credit_reservations ADD CONSTRAINT firecrawl_reservation_shape CHECK(provider<>'firecrawl' OR
  (budget_provider='firecrawl' AND budget_provider IS NOT NULL AND lease_token IS NOT NULL AND
    ((unit_kind='page' AND pages IS NOT NULL AND reserved>0 AND request_contract_version IS NULL)
      OR (unit_kind='request' AND pages IS NULL AND reserved=1 AND request_contract_version=2 AND request_contract_version IS NOT NULL))));
DO $$
DECLARE c record; definition text;
BEGIN
  SELECT conname,pg_get_constraintdef(oid) AS definition INTO STRICT c FROM pg_constraint
    WHERE conrelid='catalogo_ops.runs'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%legacy_baseline%';
  definition := replace(c.definition,'''legacy_baseline''::text','''legacy_baseline''::text,''acquire_firecrawl''::text');
  IF definition=c.definition THEN RAISE EXCEPTION 'Unexpected installed run operation CHECK'; END IF;
  EXECUTE format('ALTER TABLE catalogo_ops.runs DROP CONSTRAINT %I',c.conname);
  EXECUTE format('ALTER TABLE catalogo_ops.runs ADD CONSTRAINT %I %s',c.conname,definition);
END $$;
CREATE TABLE catalogo_ops.paid_requests (
  reservation_id uuid PRIMARY KEY REFERENCES catalogo_ops.credit_reservations,
  policy_id uuid NOT NULL REFERENCES catalogo_ops.paid_policies,
  context jsonb NOT NULL CHECK(jsonb_typeof(context)='object' AND context->>'contractVersion'='2'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX paid_requests_policy_idx ON catalogo_ops.paid_requests(policy_id);
ALTER TABLE catalogo_ops.paid_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY paid_request_read ON catalogo_ops.paid_requests FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
REVOKE ALL ON catalogo_ops.paid_requests FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.paid_requests TO catalogo_ingest,catalogo_reviewer;
CREATE TRIGGER paid_request_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.paid_requests FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();

CREATE FUNCTION catalogo_ops.reserve_paid_request(p_attempt uuid,p_token uuid) RETURNS TABLE(reservation_id uuid,context jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t catalogo_ops.tasks%ROWTYPE; run catalogo_ops.runs%ROWTYPE; a catalogo_ops.attempts%ROWTYPE;
  budget catalogo_ops.credit_budgets%ROWTYPE; policy catalogo_ops.paid_policies%ROWTYPE;
  target bronze.sources%ROWTYPE; provider bronze.sources%ROWTYPE; committed bigint; rid uuid; c jsonb;
BEGIN
  SELECT t0.* INTO t FROM catalogo_ops.tasks t0 JOIN catalogo_ops.attempts a0 ON a0.task_id=t0.id WHERE a0.id=p_attempt FOR UPDATE OF t0;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paid attempt missing' USING ERRCODE='23514'; END IF;
  SELECT * INTO run FROM catalogo_ops.runs WHERE id=t.run_id FOR SHARE;
  SELECT * INTO a FROM catalogo_ops.attempts WHERE id=p_attempt FOR UPDATE;
  IF run.operation<>'acquire_firecrawl' OR run.status='cancelled' OR t.operation<>'acquire_firecrawl' OR t.status<>'running'
    OR t.max_attempts<>1 OR t.lease_token IS DISTINCT FROM p_token OR p_token IS NULL OR t.leased_until<=clock_timestamp()
    OR a.status<>'running' OR a.attempt_number<>t.attempt_count OR t.leased_until IS NULL
    OR t.payload IS DISTINCT FROM jsonb_build_object('targetSourceId',t.payload->>'targetSourceId','providerSourceId',t.payload->>'providerSourceId',
      'authorizationId',t.payload->>'authorizationId','url',t.payload->>'url') THEN
    RAISE EXCEPTION 'Paid request requires matching live lease and closed task' USING ERRCODE='23514'; END IF;
  IF EXISTS(SELECT 1 FROM catalogo_ops.credit_reservations r JOIN catalogo_ops.attempts a0 ON a0.id=r.attempt_id WHERE a0.task_id=t.id) THEN
    RAISE EXCEPTION 'Paid task already reserved; sending again is forbidden' USING ERRCODE='23514'; END IF;
  SELECT b.* INTO budget FROM catalogo_ops.credit_budgets b WHERE b.provider='firecrawl' FOR UPDATE;
  SELECT * INTO policy FROM catalogo_ops.paid_policies WHERE id=budget.paid_policy_id;
  IF policy.id IS NULL OR policy.contract_version<>2 OR budget.authorized_limit<>1000 OR budget.verified_capacity<>policy.effective_cap
    OR budget.suspended_reason IS NOT NULL THEN RAISE EXCEPTION 'Active paid policy required' USING ERRCODE='23514'; END IF;
  SELECT coalesce(sum(CASE WHEN status='reconciled' THEN charged ELSE reserved END),0) INTO committed
    FROM catalogo_ops.credit_reservations WHERE budget_provider='firecrawl' AND status<>'released';
  IF committed+1>budget.cap THEN RAISE EXCEPTION 'Paid credit cap exceeded' USING ERRCODE='23514'; END IF;
  INSERT INTO catalogo_ops.credit_reservations(attempt_id,provider,budget_provider,reserved,status,pages,lease_token,unit_kind,request_contract_version)
    VALUES(p_attempt,'firecrawl','firecrawl',1,'reserved',NULL,p_token,'request',2) RETURNING id INTO rid;
  SELECT * INTO target FROM bronze.sources WHERE id=(t.payload->>'targetSourceId')::uuid;
  SELECT * INTO provider FROM bronze.sources WHERE id=(t.payload->>'providerSourceId')::uuid;
  c := jsonb_build_object('contractVersion',2,'attemptId',p_attempt::text,'reservationId',rid::text,'authorizationId',t.payload->>'authorizationId',
    'target',jsonb_build_object('sourceId',target.id::text,'sourceKey',target.source_key,'url',t.payload->>'url','usageTerms',target.terms),
    'provider',jsonb_build_object('sourceId',provider.id::text,'sourceKey','firecrawl','url','https://api.firecrawl.dev/v2/scrape','usageTerms',provider.terms),
    'request',catalogo_ops.firecrawl_request(2,t.payload->>'url'));
  PERFORM catalogo_ops.lock_response_authorization(t.id,t.run_id,c);
  INSERT INTO catalogo_ops.paid_requests(reservation_id,policy_id,context) VALUES(rid,policy.id,c);
  RETURN QUERY SELECT rid,c;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.reserve_paid_request(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.reserve_paid_request(uuid,uuid) TO catalogo_ingest;

CREATE FUNCTION catalogo_ops.lock_paid_dispatch(p_reservation uuid,p_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t catalogo_ops.tasks%ROWTYPE; a catalogo_ops.attempts%ROWTYPE; run catalogo_ops.runs%ROWTYPE;
  r catalogo_ops.credit_reservations%ROWTYPE; request catalogo_ops.paid_requests%ROWTYPE;
BEGIN
  SELECT t0.* INTO t FROM catalogo_ops.tasks t0 JOIN catalogo_ops.attempts a0 ON a0.task_id=t0.id
    JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a0.id WHERE r0.id=p_reservation FOR UPDATE OF t0;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paid dispatch unavailable' USING ERRCODE='23514'; END IF;
  SELECT * INTO run FROM catalogo_ops.runs WHERE id=t.run_id FOR SHARE;
  SELECT a0.* INTO a FROM catalogo_ops.attempts a0 JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a0.id
    WHERE r0.id=p_reservation FOR UPDATE OF a0;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=p_reservation FOR UPDATE;
  SELECT * INTO request FROM catalogo_ops.paid_requests WHERE reservation_id=p_reservation;
  IF request.reservation_id IS NULL OR r.unit_kind<>'request' OR r.request_contract_version<>2 OR r.status<>'reserved'
    OR t.operation<>'acquire_firecrawl' OR run.operation<>'acquire_firecrawl' OR run.status='cancelled'
    OR t.status<>'running' OR a.status<>'running' OR a.attempt_number<>t.attempt_count
    OR p_token IS NULL OR t.lease_token IS DISTINCT FROM p_token OR r.lease_token IS DISTINCT FROM p_token
    OR t.leased_until IS NULL OR t.leased_until<=clock_timestamp()
    OR NOT EXISTS(SELECT 1 FROM catalogo_ops.credit_budgets b WHERE b.provider='firecrawl' AND b.paid_policy_id=request.policy_id AND b.suspended_reason IS NULL) THEN
    RAISE EXCEPTION 'Paid dispatch lease or policy unavailable' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.lock_response_authorization(t.id,t.run_id,request.context);
  RETURN request.context;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.lock_paid_dispatch(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.lock_paid_dispatch(uuid,uuid) TO catalogo_ingest;

-- A response produced under a request reservation must describe the exact
-- committed POST context; a v1 capture cannot stand in for this v2 request.
CREATE FUNCTION catalogo_ops.guard_paid_response_context() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r catalogo_ops.credit_reservations%ROWTYPE;
BEGIN
  IF NEW.record->'artifact'->>'kind'='response' THEN
    SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=NEW.response_reservation_id;
    IF r.unit_kind='request' AND NOT EXISTS(SELECT 1 FROM catalogo_ops.paid_requests p
      WHERE p.reservation_id=r.id AND p.context=NEW.record->'context') THEN
      RAISE EXCEPTION 'Response differs from committed paid request' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.guard_paid_response_context() FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
CREATE TRIGGER paid_response_context_guard BEFORE INSERT OR UPDATE ON bronze.acquisition_intents
  FOR EACH ROW EXECUTE FUNCTION catalogo_ops.guard_paid_response_context();

ALTER FUNCTION catalogo_ops.uncertain_credits(uuid) RENAME TO uncertain_page_credits;
REVOKE ALL ON FUNCTION catalogo_ops.uncertain_page_credits(uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
CREATE FUNCTION catalogo_ops.uncertain_credits(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r catalogo_ops.credit_reservations%ROWTYPE; t catalogo_ops.tasks%ROWTYPE;
BEGIN
  SELECT t0.* INTO t FROM catalogo_ops.tasks t0 JOIN catalogo_ops.attempts a ON a.task_id=t0.id
    JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a.id WHERE r0.id=target FOR UPDATE OF t0;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation missing' USING ERRCODE='23514'; END IF;
  IF r.unit_kind='page' THEN PERFORM catalogo_ops.uncertain_page_credits(target); RETURN; END IF;
  PERFORM 1 FROM catalogo_ops.runs WHERE id=t.run_id FOR SHARE;
  PERFORM 1 FROM catalogo_ops.attempts WHERE id=r.attempt_id FOR UPDATE;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=target FOR UPDATE;
  IF r.status IN('uncertain','reconciled') THEN RETURN; END IF;
  IF r.status<>'reserved' THEN RAISE EXCEPTION 'Request reservation unavailable' USING ERRCODE='23514'; END IF;
  UPDATE catalogo_ops.credit_reservations SET status='uncertain' WHERE id=target;
  UPDATE catalogo_ops.tasks SET status='uncertain',lease_token=NULL,leased_until=NULL WHERE id=t.id AND status<>'cancelled';
  UPDATE catalogo_ops.attempts SET status='uncertain',finished_at=greatest(clock_timestamp(),started_at)
    WHERE id=r.attempt_id AND status='running';
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.uncertain_credits(uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.uncertain_credits(uuid) TO catalogo_ingest;

CREATE TABLE catalogo_ops.paid_charge_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reservation_id uuid NOT NULL REFERENCES catalogo_ops.paid_requests,
  revision integer NOT NULL CHECK(revision>0),previous_id uuid REFERENCES catalogo_ops.paid_charge_reviews,
  response_artifact_id uuid NOT NULL REFERENCES bronze.artifacts,response_sha256 text NOT NULL CHECK(response_sha256~'^[a-f0-9]{64}$'),
  decision text NOT NULL CHECK(decision IN('unresolved','confirmed')),actual_credits integer CHECK(actual_credits>=0),
  evidence_reference text NOT NULL CHECK(octet_length(evidence_reference) BETWEEN 1 AND 4096 AND btrim(evidence_reference)<>''),
  evidence_excerpt text NOT NULL CHECK(octet_length(evidence_excerpt) BETWEEN 1 AND 16384 AND btrim(evidence_excerpt)<>''),
  outcome text CHECK(outcome IN('succeeded','failed')),diagnostic_code text CHECK(diagnostic_code~'^[A-Z][A-Z0-9_]{0,79}$'),
  reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),reviewed_by text NOT NULL,
  idempotency_key text NOT NULL UNIQUE CHECK(octet_length(idempotency_key) BETWEEN 1 AND 250),input_sha256 text NOT NULL CHECK(input_sha256~'^[a-f0-9]{64}$'),
  UNIQUE(reservation_id,revision),
  CHECK((decision='unresolved' AND actual_credits IS NULL AND outcome IS NULL) OR (decision='confirmed' AND actual_credits IS NOT NULL AND outcome IS NOT NULL))
);
CREATE INDEX paid_charge_reviews_previous_idx ON catalogo_ops.paid_charge_reviews(previous_id);
CREATE INDEX paid_charge_reviews_artifact_idx ON catalogo_ops.paid_charge_reviews(response_artifact_id);
ALTER TABLE catalogo_ops.paid_charge_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY paid_charge_read ON catalogo_ops.paid_charge_reviews FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
REVOKE ALL ON catalogo_ops.paid_charge_reviews FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.paid_charge_reviews TO catalogo_ingest,catalogo_reviewer;
CREATE TRIGGER paid_charge_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.paid_charge_reviews FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();

ALTER FUNCTION catalogo_ops.reconcile_credits(uuid,integer,uuid) RENAME TO reconcile_page_credits;
REVOKE ALL ON FUNCTION catalogo_ops.reconcile_page_credits(uuid,integer,uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
CREATE FUNCTION catalogo_ops.reconcile_credits(target uuid,actual integer,receipt uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r catalogo_ops.credit_reservations%ROWTYPE; t catalogo_ops.tasks%ROWTYPE;
BEGIN
  SELECT t0.* INTO t FROM catalogo_ops.tasks t0 JOIN catalogo_ops.attempts a ON a.task_id=t0.id
    JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a.id WHERE r0.id=target FOR UPDATE OF t0;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=target;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation unavailable' USING ERRCODE='23514'; END IF;
  IF r.unit_kind='page' THEN PERFORM catalogo_ops.reconcile_page_credits(target,actual,receipt); RETURN; END IF;
  PERFORM 1 FROM catalogo_ops.runs WHERE id=t.run_id FOR SHARE;
  PERFORM 1 FROM catalogo_ops.attempts WHERE id=r.attempt_id FOR UPDATE;
  PERFORM 1 FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=target FOR UPDATE;
  IF r.status NOT IN('reserved','uncertain') OR actual IS NULL OR actual<0 OR NOT EXISTS(
    SELECT 1 FROM catalogo_ops.paid_charge_reviews review
    JOIN catalogo_ops.paid_requests request ON request.reservation_id=review.reservation_id
    JOIN bronze.acquisition_intents i ON i.response_reservation_id=review.reservation_id
    JOIN bronze.acquisitions ac ON ac.idempotency_key=i.idempotency_key AND ac.artifact_id=i.artifact_id
    JOIN bronze.artifacts ar ON ar.id=i.artifact_id JOIN bronze.sources s ON s.id=ar.source_id
    WHERE review.reservation_id=target AND review.decision='confirmed' AND review.actual_credits=actual
      AND review.response_artifact_id=receipt AND review.response_sha256=ar.sha256
      AND i.status='completed' AND i.artifact_id=receipt AND i.record->'context'=request.context
      AND ac.context=request.context AND ac.http=i.record->'http' AND ac.task_id=t.id AND ac.run_id=t.run_id
      AND i.task_id=t.id AND i.run_id=t.run_id AND i.response_attempt_id=r.attempt_id
      AND ar.kind='response' AND ar.provenance_status='incomplete' AND ar.byte_length>=0
      AND ar.sha256=i.record->'artifact'->>'sha256' AND s.source_key='firecrawl'
      AND ar.source_id::text=request.context->'provider'->>'sourceId' AND ar.run_id=t.run_id
      AND ar.source_url='https://api.firecrawl.dev/v2/scrape' AND request.context->>'contractVersion'='2') THEN
    RAISE EXCEPTION 'Confirmed request review and exact preserved response required' USING ERRCODE='23514'; END IF;
  UPDATE catalogo_ops.credit_reservations SET status='reconciled',charged=actual,receipt_artifact_id=receipt,reconciled_at=clock_timestamp() WHERE id=target;
  IF actual>r.reserved THEN UPDATE catalogo_ops.credit_budgets SET suspended_reason='Provider charge exceeded reservation; manual review required' WHERE provider='firecrawl'; END IF;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.reconcile_credits(uuid,integer,uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.reconcile_credits(uuid,integer,uuid) TO catalogo_reviewer;

CREATE FUNCTION catalogo_ops.review_paid_charge(p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t catalogo_ops.tasks%ROWTYPE; r catalogo_ops.credit_reservations%ROWTYPE;
  last_review catalogo_ops.paid_charge_reviews%ROWTYPE; existing catalogo_ops.paid_charge_reviews%ROWTYPE;
  result catalogo_ops.paid_charge_reviews%ROWTYPE; input_hash text; reference text;
BEGIN
  IF p_input IS DISTINCT FROM jsonb_build_object('reservationId',p_input->>'reservationId','idempotencyKey',p_input->>'idempotencyKey',
    'previousId',p_input->>'previousId','decision',p_input->>'decision','actualCredits',p_input->'actualCredits',
    'evidenceReference',p_input->>'evidenceReference','evidenceExcerpt',p_input->>'evidenceExcerpt','outcome',p_input->>'outcome',
    'diagnosticCode',p_input->>'diagnosticCode','responseArtifactId',p_input->>'responseArtifactId','responseSha256',p_input->>'responseSha256')
    OR p_input->>'decision' NOT IN('unresolved','confirmed') THEN
    RAISE EXCEPTION 'Closed paid review input required' USING ERRCODE='23514'; END IF;
  FOREACH reference IN ARRAY ARRAY[p_input->>'evidenceReference',p_input->>'evidenceExcerpt',p_input->>'idempotencyKey'] LOOP
    IF reference IS NULL OR btrim(reference)='' OR reference~*'authorization[[:space:]]*:|bearer[[:space:]]+[^[:space:]]+|fc-[a-z0-9_-]{16,}' THEN
      RAISE EXCEPTION 'Invalid paid review evidence' USING ERRCODE='23514'; END IF;
  END LOOP;
  input_hash := encode(sha256(convert_to(p_input::text,'UTF8')),'hex');
  SELECT t0.* INTO t FROM catalogo_ops.tasks t0 JOIN catalogo_ops.attempts a ON a.task_id=t0.id
    JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a.id WHERE r0.id=(p_input->>'reservationId')::uuid FOR UPDATE OF t0;
  IF NOT FOUND THEN RAISE EXCEPTION 'Review reservation unavailable' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM catalogo_ops.runs WHERE id=t.run_id FOR SHARE;
  PERFORM 1 FROM catalogo_ops.attempts a JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a.id
    WHERE r0.id=(p_input->>'reservationId')::uuid FOR UPDATE OF a;
  PERFORM 1 FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=(p_input->>'reservationId')::uuid FOR UPDATE;
  SELECT * INTO existing FROM catalogo_ops.paid_charge_reviews WHERE idempotency_key=p_input->>'idempotencyKey';
  IF FOUND THEN
    IF existing.input_sha256<>input_hash THEN RAISE EXCEPTION 'Paid review idempotency conflict' USING ERRCODE='23514'; END IF;
    RETURN to_jsonb(existing);
  END IF;
  SELECT * INTO last_review FROM catalogo_ops.paid_charge_reviews WHERE reservation_id=r.id ORDER BY revision DESC LIMIT 1 FOR SHARE;
  IF last_review.decision='confirmed' THEN
    UPDATE catalogo_ops.credit_budgets SET suspended_reason='Divergent review after terminal confirmed charge; manual review required' WHERE provider='firecrawl';
    RETURN jsonb_build_object('status','suspended','reviewId',last_review.id);
  END IF;
  IF r.unit_kind<>'request' OR r.status NOT IN('reserved','uncertain')
    OR (p_input->>'previousId')::uuid IS DISTINCT FROM last_review.id
    OR NOT EXISTS(SELECT 1 FROM catalogo_ops.paid_requests request
      JOIN bronze.acquisition_intents i ON i.response_reservation_id=request.reservation_id
      JOIN bronze.artifacts ar ON ar.id=i.artifact_id JOIN bronze.sources s ON s.id=ar.source_id
      JOIN bronze.acquisitions ac ON ac.idempotency_key=i.idempotency_key AND ac.artifact_id=ar.id
      WHERE request.reservation_id=r.id AND i.status='completed' AND i.artifact_id=(p_input->>'responseArtifactId')::uuid
        AND i.task_id=t.id AND i.run_id=t.run_id AND i.response_attempt_id=r.attempt_id
        AND i.record->'context'=request.context AND ac.context=request.context AND ac.http=i.record->'http'
        AND ac.task_id=t.id AND ac.run_id=t.run_id AND ar.kind='response' AND ar.provenance_status='incomplete'
        AND ar.sha256=p_input->>'responseSha256' AND ar.sha256=i.record->'artifact'->>'sha256'
        AND ar.source_id::text=request.context->'provider'->>'sourceId' AND s.source_key='firecrawl'
        AND ar.source_url='https://api.firecrawl.dev/v2/scrape' AND ar.run_id=t.run_id) THEN
    RAISE EXCEPTION 'Paid review chain or evidence differs' USING ERRCODE='23514'; END IF;
  IF p_input->>'decision'='confirmed' AND (jsonb_typeof(p_input->'actualCredits')<>'number'
    OR (p_input->>'actualCredits') !~ '^[0-9]+$' OR p_input->>'outcome' NOT IN('succeeded','failed')) THEN
    RAISE EXCEPTION 'Confirmed individual charge and outcome required' USING ERRCODE='23514'; END IF;
  INSERT INTO catalogo_ops.paid_charge_reviews(reservation_id,revision,previous_id,response_artifact_id,response_sha256,decision,actual_credits,
    evidence_reference,evidence_excerpt,outcome,diagnostic_code,reviewed_by,idempotency_key,input_sha256)
    VALUES(r.id,coalesce(last_review.revision,0)+1,last_review.id,(p_input->>'responseArtifactId')::uuid,p_input->>'responseSha256',
      p_input->>'decision',(p_input->>'actualCredits')::integer,p_input->>'evidenceReference',p_input->>'evidenceExcerpt',p_input->>'outcome',p_input->>'diagnosticCode',
      coalesce(nullif(current_setting('role'),'none'),session_user),p_input->>'idempotencyKey',input_hash) RETURNING * INTO result;
  IF result.decision='confirmed' THEN PERFORM catalogo_ops.reconcile_credits(r.id,result.actual_credits,result.response_artifact_id); END IF;
  RETURN to_jsonb(result);
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.review_paid_charge(jsonb) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.review_paid_charge(jsonb) TO catalogo_reviewer;

CREATE TABLE catalogo_ops.paid_task_finishes (
  reservation_id uuid PRIMARY KEY REFERENCES catalogo_ops.paid_requests,review_id uuid NOT NULL UNIQUE REFERENCES catalogo_ops.paid_charge_reviews,
  result jsonb NOT NULL CHECK(jsonb_typeof(result)='object'),finished_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE catalogo_ops.paid_task_finishes ENABLE ROW LEVEL SECURITY;
CREATE POLICY paid_finish_read ON catalogo_ops.paid_task_finishes FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
REVOKE ALL ON catalogo_ops.paid_task_finishes FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.paid_task_finishes TO catalogo_ingest,catalogo_reviewer;
CREATE TRIGGER paid_finish_append_only BEFORE UPDATE OR DELETE ON catalogo_ops.paid_task_finishes FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();
CREATE FUNCTION catalogo_ops.finish_paid_task(p_reservation uuid,p_review uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t catalogo_ops.tasks%ROWTYPE; run catalogo_ops.runs%ROWTYPE; a catalogo_ops.attempts%ROWTYPE;
  r catalogo_ops.credit_reservations%ROWTYPE; review catalogo_ops.paid_charge_reviews%ROWTYPE;
  finished catalogo_ops.paid_task_finishes%ROWTYPE; result jsonb; outcome text;
BEGIN
  SELECT t0.* INTO t FROM catalogo_ops.tasks t0 JOIN catalogo_ops.attempts a0 ON a0.task_id=t0.id
    JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a0.id WHERE r0.id=p_reservation FOR UPDATE OF t0;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paid task unavailable' USING ERRCODE='23514'; END IF;
  SELECT * INTO run FROM catalogo_ops.runs WHERE id=t.run_id FOR SHARE;
  SELECT a0.* INTO a FROM catalogo_ops.attempts a0 JOIN catalogo_ops.credit_reservations r0 ON r0.attempt_id=a0.id
    WHERE r0.id=p_reservation FOR UPDATE OF a0;
  SELECT * INTO r FROM catalogo_ops.credit_reservations WHERE id=p_reservation FOR UPDATE;
  SELECT * INTO review FROM catalogo_ops.paid_charge_reviews WHERE id=p_review FOR SHARE;
  IF r.unit_kind<>'request' OR r.status<>'reconciled' OR review.reservation_id IS DISTINCT FROM r.id OR review.decision<>'confirmed'
    OR review.actual_credits IS DISTINCT FROM r.charged OR review.response_artifact_id IS DISTINCT FROM r.receipt_artifact_id
    OR a.attempt_number<>t.attempt_count OR t.operation<>'acquire_firecrawl' OR run.operation<>'acquire_firecrawl' THEN
    RAISE EXCEPTION 'Applied confirmed review and current task attempt required' USING ERRCODE='23514'; END IF;
  SELECT * INTO finished FROM catalogo_ops.paid_task_finishes WHERE reservation_id=r.id;
  IF FOUND THEN
    IF finished.review_id<>p_review THEN RAISE EXCEPTION 'Paid finish identity differs' USING ERRCODE='23514'; END IF;
    RETURN finished.result;
  END IF;
  IF t.status='cancelled' OR run.status='cancelled' THEN outcome:='cancelled';
  ELSE
    IF t.status NOT IN('running','uncertain') THEN RAISE EXCEPTION 'Paid task already terminal' USING ERRCODE='23514'; END IF;
    outcome:=review.outcome;
    UPDATE catalogo_ops.attempts SET status=outcome,finished_at=greatest(clock_timestamp(),started_at) WHERE id=a.id;
    UPDATE catalogo_ops.tasks SET status=outcome,lease_token=NULL,leased_until=NULL WHERE id=t.id;
  END IF;
  result:=jsonb_build_object('status',outcome,'taskId',t.id,'attemptId',a.id,'reservationId',r.id,'reviewId',review.id);
  INSERT INTO catalogo_ops.paid_task_finishes(reservation_id,review_id,result) VALUES(r.id,review.id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.finish_paid_task(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.finish_paid_task(uuid,uuid) TO catalogo_reviewer;

-- Legacy verification cannot reset a suspension or rewrite initial evidence
-- once a request policy owns the budget. Page-only installations retain the
-- exact existing verification behavior and signature.
ALTER FUNCTION catalogo_ops.verify_credit_budget(integer,boolean,text,integer,text) RENAME TO verify_page_credit_budget;
REVOKE ALL ON FUNCTION catalogo_ops.verify_page_credit_budget(integer,boolean,text,integer,text)
  FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
CREATE FUNCTION catalogo_ops.verify_credit_budget(balance integer,recharge_disabled boolean,reference text,
  max_credits_per_page integer DEFAULT NULL,cost_reference text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b catalogo_ops.credit_budgets%ROWTYPE;
BEGIN
  SELECT * INTO b FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  IF b.paid_policy_id IS NOT NULL THEN RAISE EXCEPTION 'Active paid policy preserves legacy budget evidence and suspension' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.verify_page_credit_budget(balance,recharge_disabled,reference,max_credits_per_page,cost_reference);
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.verify_credit_budget(integer,boolean,text,integer,text)
  FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.verify_credit_budget(integer,boolean,text,integer,text) TO catalogo_reviewer;
