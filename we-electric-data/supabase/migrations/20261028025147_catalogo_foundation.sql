-- Local catalogue foundation. No legacy DDL, collection, or automatic publication.
CREATE SCHEMA bronze;
CREATE SCHEMA silver;
CREATE SCHEMA gold;
CREATE SCHEMA catalogo_ops;

DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['catalogo_api','catalogo_ingest','catalogo_reviewer','catalogo_publisher'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      RAISE EXCEPTION 'Reserved catalogue role already exists: %', role_name;
    END IF;
    EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS', role_name);
  END LOOP;
END $$;

REVOKE ALL ON SCHEMA bronze, silver, gold, catalogo_ops FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA bronze, silver, gold, catalogo_ops REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA bronze, silver, gold, catalogo_ops REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA bronze, silver, gold, catalogo_ops REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE catalogo_ops.runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation text NOT NULL CHECK (operation IN ('discover','acquire','extract','normalize','resolve','prepare','publish','reprocess','export','legacy_baseline')),
  idempotency_key text NOT NULL UNIQUE CHECK (btrim(idempotency_key) <> ''),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','succeeded','partial','failed','cancelled')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CHECK (finished_at IS NULL OR finished_at >= started_at)
);
CREATE TABLE catalogo_ops.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES catalogo_ops.runs,
  operation text NOT NULL CHECK (btrim(operation) <> ''),
  idempotency_key text NOT NULL CHECK (btrim(idempotency_key) <> ''),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','succeeded','failed','uncertain','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, idempotency_key)
);
CREATE TABLE catalogo_ops.attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES catalogo_ops.tasks,
  attempt_number integer NOT NULL CHECK (attempt_number > 0),
  status text NOT NULL CHECK (status IN ('running','succeeded','failed','uncertain')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (task_id, attempt_number),
  CHECK (finished_at IS NULL OR finished_at >= started_at)
);
CREATE TABLE catalogo_ops.errors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES catalogo_ops.attempts,
  code text NOT NULL CHECK (btrim(code) <> ''),
  diagnostic text NOT NULL CHECK (btrim(diagnostic) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Reservation enforcement/reconciliation belongs to stage 3; no paid connector is enabled here.
CREATE TABLE catalogo_ops.credit_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES catalogo_ops.attempts,
  provider text NOT NULL CHECK (btrim(provider) <> ''),
  reserved integer NOT NULL CHECK (reserved >= 0),
  charged integer CHECK (charged >= 0),
  status text NOT NULL CHECK (status IN ('reserved','reconciled','uncertain','released')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, provider)
);

CREATE TABLE bronze.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL UNIQUE CHECK (btrim(source_key) <> ''),
  kind text NOT NULL CHECK (kind IN ('manufacturer','inmetro','fipe','complementary','legacy','local')),
  name text NOT NULL CHECK (btrim(name) <> ''),
  terms text,
  retention_allowed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bronze.artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES bronze.sources,
  run_id uuid REFERENCES catalogo_ops.runs,
  kind text NOT NULL CHECK (kind IN ('original','derived','response','extraction','ocr','legacy_snapshot')),
  parent_id uuid REFERENCES bronze.artifacts ON DELETE RESTRICT,
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  storage_bucket text NOT NULL DEFAULT 'catalogo-artifacts' CHECK (storage_bucket = 'catalogo-artifacts'),
  storage_path text NOT NULL UNIQUE CHECK (btrim(storage_path) <> '' AND storage_path !~ '(^/|(^|/)\.\.(/|$))'),
  source_url text,
  media_type text NOT NULL CHECK (btrim(media_type) <> ''),
  byte_length bigint NOT NULL CHECK (byte_length >= 0),
  edition text,
  document_date date,
  published_at timestamptz,
  acquired_at timestamptz NOT NULL DEFAULT now(),
  usage_terms text NOT NULL CHECK (btrim(usage_terms) <> ''),
  provenance_status text NOT NULL DEFAULT 'incomplete' CHECK (provenance_status IN ('incomplete','documented')),
  CHECK (parent_id IS NULL OR parent_id <> id),
  CHECK (kind NOT IN ('derived','extraction','ocr') OR parent_id IS NOT NULL)
);
CREATE INDEX artifacts_source_idx ON bronze.artifacts(source_id);
CREATE INDEX artifacts_parent_idx ON bronze.artifacts(parent_id);
CREATE INDEX artifacts_run_idx ON bronze.artifacts(run_id);
CREATE INDEX artifacts_hash_idx ON bronze.artifacts(sha256);
CREATE TABLE bronze.evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_id uuid NOT NULL REFERENCES bronze.artifacts ON DELETE RESTRICT,
  locator_kind text NOT NULL CHECK (locator_kind IN ('page','table','cell','excerpt','json_path','legacy_row')),
  locator text NOT NULL CHECK (btrim(locator) <> '' AND locator !~* '^https?://'),
  excerpt text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX evidence_artifact_idx ON bronze.evidence(artifact_id);
CREATE TABLE bronze.legacy_captures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capture_key text NOT NULL UNIQUE CHECK (btrim(capture_key) <> ''),
  run_id uuid NOT NULL REFERENCES catalogo_ops.runs,
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bronze.legacy_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capture_id uuid NOT NULL REFERENCES bronze.legacy_captures,
  origin text NOT NULL CHECK (origin IN ('brands','cars','car_specs','price_history','scraping_metadata','combustion_vehicles','combustion_brands')),
  legacy_id text NOT NULL CHECK (btrim(legacy_id) <> ''),
  raw jsonb NOT NULL CHECK (jsonb_typeof(raw) = 'object'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  UNIQUE (capture_id, origin, legacy_id)
);

CREATE TABLE silver.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('family','vehicle')),
  UNIQUE (id, kind)
);
CREATE TABLE silver.families (
  id uuid PRIMARY KEY REFERENCES silver.subjects,
  subject_kind text NOT NULL DEFAULT 'family' CHECK (subject_kind = 'family'),
  brand_name text,
  name text,
  resolution_state text NOT NULL DEFAULT 'pending' CHECK (resolution_state IN ('pending','resolved','ambiguous')),
  identity_evidence_id uuid REFERENCES bronze.evidence,
  FOREIGN KEY (id, subject_kind) REFERENCES silver.subjects(id, kind),
  CHECK (resolution_state <> 'resolved' OR identity_evidence_id IS NOT NULL)
);
CREATE INDEX families_evidence_idx ON silver.families(identity_evidence_id);
CREATE TABLE silver.generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES silver.families,
  name text,
  identity_evidence_id uuid REFERENCES bronze.evidence,
  UNIQUE (id, family_id)
);
CREATE INDEX generations_family_idx ON silver.generations(family_id);
CREATE INDEX generations_evidence_idx ON silver.generations(identity_evidence_id);
CREATE TABLE silver.vehicles (
  id uuid PRIMARY KEY REFERENCES silver.subjects,
  subject_kind text NOT NULL DEFAULT 'vehicle' CHECK (subject_kind = 'vehicle'),
  family_id uuid REFERENCES silver.families,
  generation_id uuid,
  version_name text,
  model_year smallint CHECK (model_year BETWEEN 1886 AND 2200),
  manufacture_year smallint CHECK (manufacture_year BETWEEN 1886 AND 2200),
  powertrain text CHECK (powertrain IN ('BEV','HEV','PHEV','MHEV','ICE')),
  engine_name text,
  transmission text,
  market text,
  resolution_state text NOT NULL DEFAULT 'pending' CHECK (resolution_state IN ('pending','resolved','ambiguous')),
  identity_evidence_id uuid REFERENCES bronze.evidence,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (id, subject_kind) REFERENCES silver.subjects(id, kind),
  FOREIGN KEY (generation_id, family_id) REFERENCES silver.generations(id, family_id),
  CHECK (generation_id IS NULL OR family_id IS NOT NULL),
  CHECK (resolution_state <> 'resolved' OR identity_evidence_id IS NOT NULL)
);
CREATE INDEX vehicles_family_idx ON silver.vehicles(family_id);
CREATE INDEX vehicles_generation_idx ON silver.vehicles(generation_id, family_id);
CREATE INDEX vehicles_evidence_idx ON silver.vehicles(identity_evidence_id);
CREATE TABLE silver.external_identifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES silver.subjects,
  namespace text NOT NULL CHECK (btrim(namespace) <> ''),
  external_id text NOT NULL CHECK (btrim(external_id) <> ''),
  scope jsonb NOT NULL CHECK (jsonb_typeof(scope) = 'object' AND scope <> '{}'::jsonb),
  evidence_id uuid REFERENCES bronze.evidence,
  resolution_state text NOT NULL DEFAULT 'pending' CHECK (resolution_state IN ('pending','resolved','ambiguous')),
  UNIQUE (subject_id, namespace, external_id, scope),
  CHECK (resolution_state <> 'resolved' OR evidence_id IS NOT NULL)
);
CREATE INDEX external_identifiers_lookup_idx ON silver.external_identifiers(namespace, external_id);
CREATE INDEX external_identifiers_evidence_idx ON silver.external_identifiers(evidence_id);
CREATE TABLE silver.legacy_map (
  origin text NOT NULL CHECK (origin IN ('cars','combustion_vehicles')),
  legacy_id text NOT NULL CHECK (btrim(legacy_id) <> ''),
  vehicle_id uuid NOT NULL REFERENCES silver.vehicles,
  first_snapshot_id uuid NOT NULL REFERENCES bronze.legacy_snapshots,
  PRIMARY KEY (origin, legacy_id)
);
CREATE INDEX legacy_map_vehicle_idx ON silver.legacy_map(vehicle_id);
CREATE INDEX legacy_map_snapshot_idx ON silver.legacy_map(first_snapshot_id);

-- Context IDs are explicit; unknown contexts are never merged through NULL sentinels.
CREATE TABLE silver.contexts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit text,
  cycle text,
  fuel text,
  mode text,
  scenario text,
  price_kind text CHECK (price_kind IN ('suggested','fipe','other')),
  currency text CHECK (currency ~ '^[A-Z]{3}$'),
  purchase_condition text CHECK (purchase_condition IN ('new','used')),
  model_year smallint CHECK (model_year BETWEEN 1886 AND 2200),
  reference_month date CHECK (reference_month = date_trunc('month', reference_month)::date),
  valid_from timestamptz,
  valid_until timestamptz,
  verified_at timestamptz,
  expires_at timestamptz,
  qualifiers jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(qualifiers) = 'object'),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until > valid_from),
  CHECK (expires_at IS NULL OR verified_at IS NULL OR expires_at > verified_at)
);
CREATE TABLE silver.observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES silver.subjects,
  field text NOT NULL CHECK (btrim(field) <> ''),
  context_id uuid NOT NULL REFERENCES silver.contexts,
  state text NOT NULL CHECK (state IN ('confirmed','missing','not_applicable','invalid','conflicting','pending')),
  original_value jsonb,
  normalized_value jsonb,
  evidence_id uuid NOT NULL REFERENCES bronze.evidence,
  supersedes_id uuid,
  correction_reason text,
  run_id uuid REFERENCES catalogo_ops.runs,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, subject_id, field, context_id),
  UNIQUE (id, subject_id, field, context_id, state),
  FOREIGN KEY (supersedes_id, subject_id, field, context_id)
    REFERENCES silver.observations(id, subject_id, field, context_id) ON DELETE RESTRICT,
  CHECK (supersedes_id IS NULL OR (supersedes_id <> id AND btrim(correction_reason) <> '' AND correction_reason IS NOT NULL)),
  CHECK (state <> 'confirmed' OR (original_value IS NOT NULL AND original_value <> 'null'::jsonb AND normalized_value IS NOT NULL AND normalized_value <> 'null'::jsonb)),
  CHECK (state NOT IN ('missing','not_applicable') OR normalized_value IS NULL)
);
CREATE INDEX observations_subject_field_idx ON silver.observations(subject_id, field, context_id);
CREATE INDEX observations_context_idx ON silver.observations(context_id);
CREATE INDEX observations_evidence_idx ON silver.observations(evidence_id);
CREATE INDEX observations_supersedes_idx ON silver.observations(supersedes_id, subject_id, field, context_id);
CREATE INDEX observations_run_idx ON silver.observations(run_id);

CREATE TABLE gold.revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL CHECK (btrim(description) <> ''),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  validated_at timestamptz,
  published_at timestamptz,
  CHECK (status = 'draft' OR validated_at IS NOT NULL),
  CHECK ((status = 'published') = (published_at IS NOT NULL))
);
CREATE TABLE gold.vehicles (
  revision_id uuid NOT NULL REFERENCES gold.revisions ON DELETE RESTRICT,
  vehicle_id uuid NOT NULL REFERENCES silver.vehicles ON DELETE RESTRICT,
  subject_id uuid NOT NULL REFERENCES silver.subjects,
  family_id uuid REFERENCES silver.families,
  identity_evidence_id uuid NOT NULL REFERENCES bronze.evidence,
  brand_name text,
  family_name text,
  version_name text,
  generation_name text,
  model_year smallint,
  manufacture_year smallint,
  powertrain text,
  engine_name text,
  transmission text,
  market text,
  PRIMARY KEY (revision_id, vehicle_id),
  UNIQUE (revision_id, vehicle_id, subject_id),
  CHECK (vehicle_id = subject_id)
);
CREATE INDEX gold_vehicles_vehicle_idx ON gold.vehicles(vehicle_id);
CREATE INDEX gold_vehicles_subject_idx ON gold.vehicles(subject_id);
CREATE INDEX gold_vehicles_family_idx ON gold.vehicles(family_id);
CREATE INDEX gold_vehicles_evidence_idx ON gold.vehicles(identity_evidence_id);
CREATE TABLE gold.values (
  revision_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  field text NOT NULL,
  context_id uuid NOT NULL,
  observation_id uuid NOT NULL,
  state text NOT NULL CHECK (state IN ('confirmed','missing','not_applicable','invalid','conflicting')),
  original_value jsonb,
  normalized_value jsonb,
  evidence_id uuid NOT NULL REFERENCES bronze.evidence,
  context jsonb NOT NULL,
  PRIMARY KEY (revision_id, vehicle_id, field, context_id),
  FOREIGN KEY (revision_id, vehicle_id, subject_id) REFERENCES gold.vehicles(revision_id, vehicle_id, subject_id) ON DELETE RESTRICT,
  FOREIGN KEY (observation_id, subject_id, field, context_id, state)
    REFERENCES silver.observations(id, subject_id, field, context_id, state) ON DELETE RESTRICT
);
CREATE INDEX gold_values_observation_idx ON gold.values(observation_id, subject_id, field, context_id, state);
CREATE INDEX gold_values_evidence_idx ON gold.values(evidence_id);
CREATE TABLE gold.active_revision (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision_id uuid NOT NULL REFERENCES gold.revisions,
  activated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX active_revision_revision_idx ON gold.active_revision(revision_id);
CREATE TABLE catalogo_ops.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_id uuid NOT NULL REFERENCES gold.revisions,
  actor text NOT NULL CHECK (btrim(actor) <> ''),
  decision text NOT NULL CHECK (decision IN ('validated','rejected')),
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_revision_idx ON catalogo_ops.reviews(revision_id);
CREATE TABLE catalogo_ops.publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_id uuid NOT NULL REFERENCES gold.revisions,
  previous_revision_id uuid REFERENCES gold.revisions,
  actor text NOT NULL CHECK (btrim(actor) <> ''),
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX publications_revision_idx ON catalogo_ops.publications(revision_id);
CREATE INDEX publications_previous_idx ON catalogo_ops.publications(previous_revision_id);

CREATE FUNCTION catalogo_ops.reject_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME USING ERRCODE = '23514';
END $$;

DO $$
DECLARE relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['bronze.artifacts','bronze.evidence','bronze.legacy_captures','bronze.legacy_snapshots','silver.contexts','silver.observations','silver.legacy_map','catalogo_ops.reviews','catalogo_ops.publications'] LOOP
    EXECUTE format('CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation()', relation);
  END LOOP;
END $$;

-- The BEFORE check requires an already visible parent, including inside a
-- multi-row INSERT. FKs alone run too late to prevent A->B->A in one statement.
CREATE FUNCTION catalogo_ops.check_artifact_parent() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bronze.artifacts WHERE id = NEW.parent_id) THEN
    RAISE EXCEPTION 'Artifact parent must already exist' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER artifact_parent BEFORE INSERT ON bronze.artifacts FOR EACH ROW EXECUTE FUNCTION catalogo_ops.check_artifact_parent();

-- Legacy evidence proves the previous database assertion, never technical truth.
CREATE FUNCTION catalogo_ops.is_technical_evidence(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH RECURSIVE lineage AS (
    SELECT a.id, a.parent_id, a.kind, a.source_id FROM bronze.evidence e JOIN bronze.artifacts a ON a.id = e.artifact_id WHERE e.id = target
    UNION ALL
    SELECT a.id, a.parent_id, a.kind, a.source_id FROM bronze.artifacts a JOIN lineage l ON a.id = l.parent_id
  ) SELECT EXISTS (SELECT 1 FROM lineage) AND NOT EXISTS (
    SELECT 1 FROM lineage l JOIN bronze.sources s ON s.id = l.source_id WHERE l.kind = 'legacy_snapshot' OR s.kind = 'legacy'
  )
$$;
CREATE FUNCTION catalogo_ops.check_identity_evidence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.resolution_state = 'resolved' AND NOT catalogo_ops.is_technical_evidence(NEW.identity_evidence_id) THEN
    RAISE EXCEPTION 'Resolved identity requires nonlegacy evidence' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER identity_evidence BEFORE INSERT OR UPDATE ON silver.families FOR EACH ROW EXECUTE FUNCTION catalogo_ops.check_identity_evidence();
CREATE TRIGGER identity_evidence BEFORE INSERT OR UPDATE ON silver.vehicles FOR EACH ROW EXECUTE FUNCTION catalogo_ops.check_identity_evidence();

CREATE FUNCTION catalogo_ops.check_external_evidence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.resolution_state = 'resolved' AND NOT catalogo_ops.is_technical_evidence(NEW.evidence_id) THEN
    RAISE EXCEPTION 'Resolved external identifier requires nonlegacy evidence' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER external_evidence BEFORE INSERT OR UPDATE ON silver.external_identifiers FOR EACH ROW EXECUTE FUNCTION catalogo_ops.check_external_evidence();

-- Also refuse unresolved subject associations and preserve correction context.
CREATE FUNCTION catalogo_ops.check_observation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE subject_state text;
BEGIN
  IF NEW.supersedes_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM silver.observations WHERE id = NEW.supersedes_id) THEN
    RAISE EXCEPTION 'Superseded observation must already exist' USING ERRCODE = '23503';
  END IF;
  IF NEW.state = 'confirmed' THEN
    IF NOT catalogo_ops.is_technical_evidence(NEW.evidence_id) THEN
      RAISE EXCEPTION 'Legacy snapshot is not technical confirmation' USING ERRCODE = '23514';
    END IF;
    SELECT CASE s.kind WHEN 'vehicle' THEN v.resolution_state ELSE f.resolution_state END INTO subject_state
      FROM silver.subjects s LEFT JOIN silver.vehicles v ON v.id = s.id LEFT JOIN silver.families f ON f.id = s.id WHERE s.id = NEW.subject_id;
    IF subject_state IS DISTINCT FROM 'resolved' THEN
      RAISE EXCEPTION 'Confirmed observation requires resolved subject association' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER observation_evidence BEFORE INSERT ON silver.observations FOR EACH ROW EXECUTE FUNCTION catalogo_ops.check_observation();

CREATE FUNCTION catalogo_ops.check_legacy_map() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM bronze.legacy_snapshots s WHERE s.id = NEW.first_snapshot_id AND s.origin = NEW.origin AND s.legacy_id = NEW.legacy_id) THEN
    RAISE EXCEPTION 'Legacy map must match snapshot origin and ID' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER legacy_map_origin BEFORE INSERT ON silver.legacy_map FOR EACH ROW EXECUTE FUNCTION catalogo_ops.check_legacy_map();

-- Lock parent before every edit; publication and projection edits serialize on this row.
CREATE FUNCTION catalogo_ops.guard_projection() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_revision uuid; revision_status text; obs silver.observations; vehicle silver.vehicles;
BEGIN
  IF TG_OP = 'DELETE' THEN target_revision := OLD.revision_id; ELSE target_revision := NEW.revision_id; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.revision_id, NEW.vehicle_id) IS DISTINCT FROM (OLD.revision_id, OLD.vehicle_id) THEN
    RAISE EXCEPTION 'Projection identity cannot change' USING ERRCODE = '23514';
  END IF;
  SELECT status INTO revision_status FROM gold.revisions WHERE id = target_revision FOR UPDATE;
  IF revision_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Only draft projections can change' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_TABLE_NAME = 'values' THEN
    SELECT * INTO obs FROM silver.observations WHERE id = NEW.observation_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Observation does not exist' USING ERRCODE = '23503'; END IF;
    -- Do not correct caller-supplied associations: the composite FK must reject them.
    NEW.original_value := obs.original_value;
    NEW.normalized_value := obs.normalized_value;
    NEW.evidence_id := obs.evidence_id;
    SELECT to_jsonb(c) - 'id' INTO NEW.context FROM silver.contexts c WHERE c.id = obs.context_id;
  ELSE
    SELECT * INTO vehicle FROM silver.vehicles WHERE id = NEW.vehicle_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Vehicle does not exist' USING ERRCODE = '23503'; END IF;
    IF NEW.subject_id <> vehicle.id THEN RAISE EXCEPTION 'Vehicle subject mismatch' USING ERRCODE = '23514'; END IF;
    IF vehicle.resolution_state <> 'resolved' THEN RAISE EXCEPTION 'Publication requires evidenced vehicle identity' USING ERRCODE = '23514'; END IF;
    NEW.subject_id := vehicle.id;
    NEW.family_id := vehicle.family_id;
    NEW.identity_evidence_id := vehicle.identity_evidence_id;
    NEW.version_name := vehicle.version_name;
    NEW.model_year := vehicle.model_year;
    NEW.manufacture_year := vehicle.manufacture_year;
    NEW.powertrain := vehicle.powertrain;
    NEW.engine_name := vehicle.engine_name;
    NEW.transmission := vehicle.transmission;
    NEW.market := vehicle.market;
    SELECT f.brand_name, f.name INTO NEW.brand_name, NEW.family_name FROM silver.families f WHERE f.id = vehicle.family_id;
    SELECT g.name INTO NEW.generation_name FROM silver.generations g WHERE g.id = vehicle.generation_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER projection_guard BEFORE INSERT OR UPDATE OR DELETE ON gold.vehicles FOR EACH ROW EXECUTE FUNCTION catalogo_ops.guard_projection();
CREATE TRIGGER projection_guard BEFORE INSERT OR UPDATE OR DELETE ON gold.values FOR EACH ROW EXECUTE FUNCTION catalogo_ops.guard_projection();

CREATE FUNCTION catalogo_ops.guard_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Validated/published revision is immutable' USING ERRCODE = '23514'; END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'published' OR NEW.id <> OLD.id OR NEW.created_at <> OLD.created_at
    OR (OLD.status = 'validated' AND (NEW.description <> OLD.description OR NEW.validated_at <> OLD.validated_at OR NEW.status <> 'published')) THEN
    RAISE EXCEPTION 'Validated/published revision is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER revision_guard BEFORE UPDATE OR DELETE ON gold.revisions FOR EACH ROW EXECUTE FUNCTION catalogo_ops.guard_revision();

CREATE FUNCTION catalogo_ops.validate_revision(target uuid, review_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE revision_status text;
BEGIN
  IF review_reason IS NULL OR btrim(review_reason) = '' THEN RAISE EXCEPTION 'Review reason required'; END IF;
  SELECT status INTO revision_status FROM gold.revisions WHERE id = target FOR UPDATE;
  IF revision_status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Revision must be draft'; END IF;
  IF NOT EXISTS (SELECT 1 FROM gold.vehicles WHERE revision_id = target) THEN RAISE EXCEPTION 'Empty revision'; END IF;
  INSERT INTO catalogo_ops.reviews(revision_id, actor, decision, reason) VALUES (target, session_user, 'validated', review_reason);
  UPDATE gold.revisions SET status = 'validated', validated_at = clock_timestamp() WHERE id = target;
END $$;

CREATE FUNCTION catalogo_ops.activate_revision(target uuid, publication_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE revision_status text; previous_id uuid;
BEGIN
  IF publication_reason IS NULL OR btrim(publication_reason) = '' THEN RAISE EXCEPTION 'Publication reason required'; END IF;
  -- Single transaction lock serializes even the very first activation (no pointer yet).
  PERFORM pg_advisory_xact_lock(743921, 2);
  SELECT status INTO revision_status FROM gold.revisions WHERE id = target FOR UPDATE;
  IF revision_status IS NULL OR revision_status NOT IN ('validated','published') THEN RAISE EXCEPTION 'Revision must be validated'; END IF;
  SELECT revision_id INTO previous_id FROM gold.active_revision WHERE singleton;
  IF revision_status = 'validated' THEN
    UPDATE gold.revisions SET status = 'published', published_at = clock_timestamp() WHERE id = target;
  END IF;
  INSERT INTO gold.active_revision(singleton, revision_id) VALUES (true, target)
    ON CONFLICT (singleton) DO UPDATE SET revision_id = excluded.revision_id, activated_at = clock_timestamp();
  INSERT INTO catalogo_ops.publications(revision_id, previous_revision_id, actor, reason)
    VALUES (target, previous_id, session_user, publication_reason);
END $$;

-- All private tables opt in to RLS; no web/JWT role receives a policy.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname IN ('bronze','silver','gold','catalogo_ops') LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.schemaname, t.tablename);
    IF t.schemaname IN ('bronze','silver','catalogo_ops') THEN
      EXECUTE format('CREATE POLICY catalogo_internal ON %I.%I TO catalogo_ingest, catalogo_reviewer USING (true) WITH CHECK (true)', t.schemaname, t.tablename);
    ELSE
      EXECUTE format('CREATE POLICY catalogo_review ON %I.%I TO catalogo_reviewer USING (true) WITH CHECK (true)', t.schemaname, t.tablename);
      IF t.tablename = 'revisions' THEN
        EXECUTE 'CREATE POLICY catalogo_read ON gold.revisions FOR SELECT TO catalogo_api USING (status = ''published'')';
      ELSE
        EXECUTE format('CREATE POLICY catalogo_read ON gold.%I FOR SELECT TO catalogo_api USING (EXISTS (SELECT 1 FROM gold.revisions r WHERE r.id = revision_id AND r.status = ''published''))', t.tablename);
      END IF;
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA bronze, silver, gold, catalogo_ops FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA bronze, silver, gold, catalogo_ops FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bronze, silver, gold, catalogo_ops FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA gold TO catalogo_api;
GRANT SELECT ON ALL TABLES IN SCHEMA gold TO catalogo_api;
GRANT USAGE ON SCHEMA bronze, silver, catalogo_ops TO catalogo_ingest, catalogo_reviewer;
GRANT SELECT ON ALL TABLES IN SCHEMA bronze, silver, catalogo_ops TO catalogo_ingest, catalogo_reviewer;
GRANT INSERT ON bronze.sources, bronze.artifacts, bronze.evidence, bronze.legacy_captures, bronze.legacy_snapshots,
  silver.subjects, silver.families, silver.generations, silver.vehicles, silver.external_identifiers, silver.legacy_map, silver.contexts, silver.observations TO catalogo_ingest, catalogo_reviewer;
GRANT UPDATE ON silver.families, silver.generations, silver.vehicles, silver.external_identifiers TO catalogo_reviewer;
GRANT INSERT, UPDATE ON catalogo_ops.runs, catalogo_ops.tasks, catalogo_ops.attempts, catalogo_ops.credit_reservations TO catalogo_ingest;
GRANT INSERT ON catalogo_ops.errors TO catalogo_ingest;
GRANT USAGE ON SCHEMA gold TO catalogo_reviewer;
GRANT SELECT ON ALL TABLES IN SCHEMA gold TO catalogo_reviewer;
GRANT INSERT (id, description) ON gold.revisions TO catalogo_reviewer;
GRANT INSERT, UPDATE, DELETE ON gold.vehicles, gold.values TO catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.validate_revision(uuid, text) TO catalogo_reviewer;
GRANT USAGE ON SCHEMA catalogo_ops TO catalogo_publisher;
GRANT EXECUTE ON FUNCTION catalogo_ops.activate_revision(uuid, text) TO catalogo_publisher;

-- Private documents: JWT-facing roles have restrictive fences even if another
-- application later installs broad storage policies. The ingestion DB role is
-- separate from public JWT roles; local service_role remains Storage's trusted owner.
INSERT INTO storage.buckets(id, name, public, file_size_limit)
VALUES ('catalogo-artifacts', 'catalogo-artifacts', false, 52428800);
CREATE POLICY catalogo_objects_fence ON storage.objects AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (bucket_id <> 'catalogo-artifacts') WITH CHECK (bucket_id <> 'catalogo-artifacts');
CREATE POLICY catalogo_bucket_fence ON storage.buckets AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (id <> 'catalogo-artifacts') WITH CHECK (id <> 'catalogo-artifacts');
