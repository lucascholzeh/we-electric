ALTER TABLE catalogo_ops.tasks
  ADD COLUMN payload jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(payload) = 'object'),
  ADD COLUMN available_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN lease_token uuid,
  ADD COLUMN leased_until timestamptz,
  ADD COLUMN worker_id text,
  ADD COLUMN attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  ADD COLUMN max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  ADD CONSTRAINT task_lease_shape CHECK ((lease_token IS NULL) = (leased_until IS NULL));
CREATE INDEX tasks_claim_idx ON catalogo_ops.tasks(available_at, created_at) WHERE status IN ('pending','running');

-- Foundation granted table-wide UPDATE to ingestion. Keep only the columns
-- needed to claim/finish work: moving an attempt would detach its paid history
-- and let the original task reserve again. Work identity and retry policy are
-- fixed at enqueue time; a different request must use a new idempotency key.
REVOKE UPDATE ON catalogo_ops.tasks,catalogo_ops.attempts FROM catalogo_ingest;
GRANT UPDATE(status,available_at,lease_token,leased_until,worker_id,attempt_count)
  ON catalogo_ops.tasks TO catalogo_ingest;
GRANT UPDATE(status,finished_at) ON catalogo_ops.attempts TO catalogo_ingest;

CREATE TABLE bronze.acquisitions (
  idempotency_key text PRIMARY KEY CHECK (idempotency_key ~ '^[a-f0-9]{64}$'),
  artifact_id uuid NOT NULL REFERENCES bronze.artifacts,
  task_id uuid NOT NULL REFERENCES catalogo_ops.tasks,
  run_id uuid NOT NULL REFERENCES catalogo_ops.runs,
  context jsonb NOT NULL CHECK (jsonb_typeof(context) = 'object'),
  http jsonb NOT NULL CHECK (jsonb_typeof(http) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX acquisitions_artifact_idx ON bronze.acquisitions(artifact_id);
CREATE INDEX acquisitions_task_idx ON bronze.acquisitions(task_id);
CREATE INDEX acquisitions_run_idx ON bronze.acquisitions(run_id);
ALTER TABLE bronze.acquisitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalogo_internal ON bronze.acquisitions TO catalogo_ingest,catalogo_reviewer USING (true) WITH CHECK (true);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON bronze.acquisitions FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();
REVOKE ALL ON bronze.acquisitions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bronze.acquisitions TO catalogo_ingest,catalogo_reviewer;

CREATE TABLE catalogo_ops.credit_budgets (
  provider text PRIMARY KEY CHECK (provider = 'firecrawl'),
  initial_balance integer CHECK (initial_balance >= 0),
  auto_recharge_disabled boolean,
  verified_at timestamptz,
  verification_reference text,
  max_credits_per_page integer CHECK (max_credits_per_page BETWEEN 1 AND 500),
  cost_reference text,
  cap integer GENERATED ALWAYS AS (least(500, coalesce(initial_balance,0))) STORED,
  suspended_reason text,
  CHECK (verified_at IS NULL OR (initial_balance IS NOT NULL AND auto_recharge_disabled IS TRUE
    AND verification_reference IS NOT NULL AND btrim(verification_reference) <> ''
    AND max_credits_per_page IS NOT NULL AND cost_reference IS NOT NULL AND btrim(cost_reference) <> ''))
);
INSERT INTO catalogo_ops.credit_budgets(provider,suspended_reason) VALUES ('firecrawl','Initial balance and disabled auto-recharge not verified');
ALTER TABLE catalogo_ops.credit_reservations ADD COLUMN budget_provider text REFERENCES catalogo_ops.credit_budgets(provider),
  ADD COLUMN receipt_artifact_id uuid REFERENCES bronze.artifacts,
  ADD COLUMN reconciled_at timestamptz,
  ADD COLUMN pages integer CHECK (pages BETWEEN 1 AND 500),
  ADD COLUMN lease_token uuid,
  ADD CONSTRAINT firecrawl_reservation_shape CHECK (provider <> 'firecrawl' OR
    (budget_provider IS NOT NULL AND budget_provider='firecrawl' AND pages IS NOT NULL AND lease_token IS NOT NULL AND reserved>0)),
  ADD CONSTRAINT reconciled_credit_shape CHECK (status<>'reconciled' OR
    (charged IS NOT NULL AND receipt_artifact_id IS NOT NULL AND reconciled_at IS NOT NULL));
CREATE INDEX reservations_budget_idx ON catalogo_ops.credit_reservations(budget_provider,status);
CREATE INDEX reservations_receipt_idx ON catalogo_ops.credit_reservations(receipt_artifact_id);
ALTER TABLE catalogo_ops.credit_budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalogo_budget_read ON catalogo_ops.credit_budgets FOR SELECT TO catalogo_ingest,catalogo_reviewer USING (true);
REVOKE ALL ON catalogo_ops.credit_budgets FROM PUBLIC,anon,authenticated,service_role,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON catalogo_ops.credit_budgets TO catalogo_ingest,catalogo_reviewer;
-- Direct writes would bypass the cap and permit releasing uncertain charges.
REVOKE INSERT,UPDATE ON catalogo_ops.credit_reservations FROM catalogo_ingest;

CREATE FUNCTION catalogo_ops.verify_credit_budget(balance integer, recharge_disabled boolean, reference text,
  max_credits_per_page integer DEFAULT NULL, cost_reference text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE existing catalogo_ops.credit_budgets;
BEGIN
  SELECT * INTO existing FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  IF NOT FOUND OR balance IS NULL OR balance < 0 OR recharge_disabled IS DISTINCT FROM true OR reference IS NULL OR btrim(reference)=''
    OR max_credits_per_page IS NULL OR max_credits_per_page NOT BETWEEN 1 AND 500 OR cost_reference IS NULL OR btrim(cost_reference)='' THEN
    RAISE EXCEPTION 'Verified balance, disabled auto-recharge and maximum cost evidence required' USING ERRCODE='23514';
  END IF;
  IF existing.verified_at IS NOT NULL THEN RAISE EXCEPTION 'Initial budget verification is immutable' USING ERRCODE='23514'; END IF;
  UPDATE catalogo_ops.credit_budgets SET initial_balance=balance,auto_recharge_disabled=true,verified_at=clock_timestamp(),
    verification_reference=reference,max_credits_per_page=$4,cost_reference=$5,suspended_reason=NULL WHERE provider='firecrawl';
END $$;

CREATE FUNCTION catalogo_ops.reserve_credits(target_attempt uuid, pages integer, token uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE budget catalogo_ops.credit_budgets; task catalogo_ops.tasks; committed bigint; credits integer; reservation uuid;
BEGIN
  -- All operations touching both rows take the task before the budget. The
  -- token fences workers whose lease was superseded while waiting for a lock.
  SELECT t.* INTO task FROM catalogo_ops.tasks t JOIN catalogo_ops.attempts a ON a.task_id=t.id
    WHERE a.id=target_attempt FOR UPDATE OF t;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation requires a live task attempt' USING ERRCODE='23514'; END IF;
  -- Fence direct attempt-status writes as well as queue operations, which take
  -- the task lock first. Identity columns cannot be updated by ingestion.
  PERFORM 1 FROM catalogo_ops.attempts a WHERE a.id=target_attempt AND a.task_id=task.id
    AND a.status='running' AND a.attempt_number=task.attempt_count FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation requires a live task attempt' USING ERRCODE='23514'; END IF;
  SELECT * INTO budget FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  IF NOT FOUND OR budget.verified_at IS NULL OR budget.auto_recharge_disabled IS DISTINCT FROM true OR budget.suspended_reason IS NOT NULL
    OR budget.max_credits_per_page IS NULL OR budget.cost_reference IS NULL THEN
    RAISE EXCEPTION 'Paid connector suspended: budget verification required' USING ERRCODE='23514';
  END IF;
  IF pages IS NULL OR pages < 1 OR pages > 500 THEN RAISE EXCEPTION 'Invalid page reservation' USING ERRCODE='23514'; END IF;
  IF token IS NULL OR task.lease_token IS DISTINCT FROM token OR task.status<>'running' OR task.leased_until IS NULL
    OR task.leased_until<=clock_timestamp() OR NOT EXISTS (SELECT 1 FROM catalogo_ops.attempts a
      WHERE a.id=target_attempt AND a.task_id=task.id AND a.status='running' AND a.attempt_number=task.attempt_count) THEN
    RAISE EXCEPTION 'Reservation requires a live task attempt' USING ERRCODE='23514';
  END IF;
  IF EXISTS (SELECT 1 FROM catalogo_ops.credit_reservations r JOIN catalogo_ops.attempts a ON a.id=r.attempt_id
    WHERE a.task_id=task.id) THEN RAISE EXCEPTION 'Task already has a paid request; explicit new work required' USING ERRCODE='23514'; END IF;
  credits := pages * budget.max_credits_per_page;
  SELECT coalesce(sum(CASE WHEN status='reconciled' THEN charged ELSE reserved END),0) INTO committed
    FROM catalogo_ops.credit_reservations WHERE budget_provider='firecrawl' AND status <> 'released';
  IF committed+credits > budget.cap THEN RAISE EXCEPTION 'Credit cap exceeded' USING ERRCODE='23514'; END IF;
  INSERT INTO catalogo_ops.credit_reservations(attempt_id,provider,budget_provider,reserved,status,pages,lease_token)
    VALUES(target_attempt,'firecrawl','firecrawl',credits,'reserved',pages,token) RETURNING id INTO reservation;
  RETURN reservation;
END $$;

CREATE FUNCTION catalogo_ops.uncertain_credits(target uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE reservation catalogo_ops.credit_reservations; task catalogo_ops.tasks;
BEGIN
  SELECT t.* INTO task FROM catalogo_ops.tasks t JOIN catalogo_ops.attempts a ON a.task_id=t.id
    JOIN catalogo_ops.credit_reservations r ON r.attempt_id=a.id WHERE r.id=target FOR UPDATE OF t;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation is not pending'; END IF;
  SELECT * INTO reservation FROM catalogo_ops.credit_reservations WHERE id=target FOR UPDATE;
  IF reservation.status='uncertain' THEN RETURN; END IF;
  IF reservation.status<>'reserved' THEN RAISE EXCEPTION 'Reservation is not pending'; END IF;
  IF task.lease_token IS DISTINCT FROM reservation.lease_token THEN RAISE EXCEPTION 'Reservation lease was superseded'; END IF;
  UPDATE catalogo_ops.credit_reservations SET status='uncertain' WHERE id=target AND status='reserved';
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation is not pending'; END IF;
  UPDATE catalogo_ops.tasks t SET status='uncertain',lease_token=NULL,leased_until=NULL
    FROM catalogo_ops.attempts a JOIN catalogo_ops.credit_reservations r ON r.attempt_id=a.id WHERE r.id=target AND t.id=a.task_id;
  UPDATE catalogo_ops.attempts a SET status='uncertain',finished_at=clock_timestamp()
    FROM catalogo_ops.credit_reservations r WHERE r.id=target AND r.attempt_id=a.id;
END $$;

-- Only a reviewer can reconcile a possibly charged request. A receipt points to
-- preserved provider evidence, not a local estimate or cached metadata field.
CREATE FUNCTION catalogo_ops.reconcile_credits(target uuid, actual integer, receipt uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE reservation catalogo_ops.credit_reservations;
BEGIN
  PERFORM 1 FROM catalogo_ops.tasks t JOIN catalogo_ops.attempts a ON a.task_id=t.id
    JOIN catalogo_ops.credit_reservations r ON r.attempt_id=a.id WHERE r.id=target FOR UPDATE OF t;
  PERFORM 1 FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE;
  SELECT * INTO reservation FROM catalogo_ops.credit_reservations WHERE id=target FOR UPDATE;
  IF NOT FOUND OR reservation.status NOT IN ('reserved','uncertain') THEN RAISE EXCEPTION 'Reservation is not reconcilable'; END IF;
  IF actual IS NULL OR actual<0 OR NOT EXISTS (
    SELECT 1 FROM bronze.artifacts ar JOIN bronze.sources s ON s.id=ar.source_id
    JOIN bronze.acquisitions ac ON ac.artifact_id=ar.id
    JOIN catalogo_ops.attempts a ON a.id=reservation.attempt_id
    JOIN catalogo_ops.tasks t ON t.id=a.task_id
    WHERE ar.id=receipt AND ar.kind='response' AND ar.provenance_status='documented' AND ar.byte_length>0
      AND s.source_key='firecrawl' AND ar.source_url ~ '^https://api[.]firecrawl[.]dev/'
      AND ar.run_id=t.run_id AND ac.run_id=t.run_id AND ac.task_id=t.id
      AND ac.context->>'attemptId'=a.id::text) THEN
    RAISE EXCEPTION 'Provider charge and preserved receipt required' USING ERRCODE='23514';
  END IF;
  UPDATE catalogo_ops.credit_reservations SET status='reconciled',charged=actual,receipt_artifact_id=receipt,reconciled_at=clock_timestamp() WHERE id=target;
  IF actual > reservation.reserved THEN
    UPDATE catalogo_ops.credit_budgets SET suspended_reason='Provider charge exceeded reservation; manual review required' WHERE provider='firecrawl';
  END IF;
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.verify_credit_budget(integer,boolean,text,integer,text),catalogo_ops.reserve_credits(uuid,integer,uuid),
  catalogo_ops.uncertain_credits(uuid),catalogo_ops.reconcile_credits(uuid,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION catalogo_ops.verify_credit_budget(integer,boolean,text,integer,text),catalogo_ops.reconcile_credits(uuid,integer,uuid) TO catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.reserve_credits(uuid,integer,uuid),catalogo_ops.uncertain_credits(uuid) TO catalogo_ingest;
