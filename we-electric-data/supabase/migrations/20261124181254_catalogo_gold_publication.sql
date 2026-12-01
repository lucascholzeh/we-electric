-- Gold v1. Only private, reviewed Silver decisions can contribute to a release.
CREATE TABLE gold.manifests (
 revision_id uuid PRIMARY KEY REFERENCES gold.revisions,
 operation_key text UNIQUE NOT NULL,
 actor name NOT NULL,
 content jsonb NOT NULL,
 digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$')
);
ALTER TABLE gold.manifests ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION gold.guard_manifest() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP <> 'INSERT' OR (SELECT status FROM gold.revisions WHERE id=NEW.revision_id FOR UPDATE) IS DISTINCT FROM 'draft' THEN
  RAISE EXCEPTION 'GOLD_VALIDATION_FAILED';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER manifest_guard BEFORE INSERT OR UPDATE OR DELETE ON gold.manifests
 FOR EACH ROW EXECUTE FUNCTION gold.guard_manifest();
ALTER TABLE catalogo_ops.publications ADD COLUMN operation_key text UNIQUE,
 ADD COLUMN kind text CHECK(kind IN ('activate','rollback')),
 ADD COLUMN previous_publication_id uuid REFERENCES catalogo_ops.publications;
ALTER TABLE gold.active_revision ADD COLUMN publication_id uuid REFERENCES catalogo_ops.publications;
-- Existing Stage 4 installations have no publications. Refuse an ambiguous legacy chain.
DO $$ BEGIN IF EXISTS(SELECT FROM catalogo_ops.publications) THEN RAISE EXCEPTION 'GOLD_LEGACY_PUBLICATION_REQUIRES_REVIEW'; END IF; END $$;
ALTER TABLE catalogo_ops.publications ALTER operation_key SET NOT NULL, ALTER kind SET NOT NULL;
ALTER TABLE gold.active_revision ALTER publication_id SET NOT NULL;
DROP FUNCTION catalogo_ops.activate_revision(uuid,text);
REVOKE INSERT(id,description) ON gold.revisions FROM catalogo_reviewer;
REVOKE INSERT,UPDATE,DELETE ON gold.vehicles,gold.values FROM catalogo_reviewer;
REVOKE SELECT ON ALL TABLES IN SCHEMA gold FROM catalogo_api;

-- An epoch row bridges READ COMMITTED Silver/source writers to SERIALIZABLE releases.
-- FOR SHARE on an epoch changed since the release snapshot raises 40001.
CREATE TABLE gold.release_epoch(singleton boolean PRIMARY KEY CHECK(singleton), n bigint NOT NULL);
INSERT INTO gold.release_epoch VALUES(true,0);
ALTER TABLE gold.release_epoch ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION gold.advance_epoch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN UPDATE gold.release_epoch SET n=n+1 WHERE singleton; RETURN NULL; END $$;
DO $$ DECLARE t regclass; BEGIN
 FOREACH t IN ARRAY ARRAY['silver.vehicles'::regclass,'silver.families'::regclass,'silver.observations'::regclass,
  'catalogo_ops.silver_reviews'::regclass,'catalogo_ops.silver_review_fields'::regclass,
  'bronze.sources'::regclass,'catalogo_ops.response_authorizations'::regclass] LOOP
 EXECUTE format('CREATE TRIGGER gold_epoch AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH STATEMENT EXECUTE FUNCTION gold.advance_epoch()',t);
 END LOOP;
END $$;
CREATE FUNCTION gold.write_guard(required_role name) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT pg_has_role(session_user,required_role,'MEMBER') THEN RAISE EXCEPTION 'GOLD_ROLE_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF current_setting('transaction_isolation') <> 'serializable' THEN RAISE EXCEPTION 'GOLD_SERIALIZABLE_REQUIRED'; END IF;
 -- This serializes release operation keys and first publication, including concurrent exact retries.
 UPDATE gold.release_epoch SET n=n+1 WHERE singleton;
END $$;

-- Registry derived from the literal mappings already authorized by Silver.
CREATE TABLE gold.field_rules (
 policy text NOT NULL, field text NOT NULL, unit text NOT NULL, source_key text NOT NULL,
 value_type text NOT NULL DEFAULT 'numeric', required_axes text[] NOT NULL DEFAULT '{}',
 temporal_rule text NOT NULL DEFAULT 'technical', rank integer NOT NULL DEFAULT 1,
 PRIMARY KEY(policy,field,unit)
);
ALTER TABLE gold.field_rules ENABLE ROW LEVEL SECURITY;
INSERT INTO gold.field_rules(policy,field,unit,source_key,required_axes)
SELECT DISTINCT 'manufacturer-technical-pdf-v1',f->>'domain',f->>'unit','chevrolet',
 ARRAY(SELECT key FROM jsonb_each(f->'qualifiers') WHERE value<>'null' AND key<>'documentEdition' ORDER BY key)
FROM jsonb_each(catalogo_ops.silver_manufacturer_blocks()) b
 CROSS JOIN LATERAL jsonb_each(b.value->'fields') item(k,f) WHERE f->>'promotion'='numeric'
ON CONFLICT DO NOTHING;
INSERT INTO gold.field_rules(policy,field,unit,source_key,required_axes)
SELECT 'toyota-technical-pdf-v1',field,unit,'toyota',CASE WHEN field IN ('thermal_power','thermal_torque')
 THEN ARRAY['fuel','component','engineSpeedRpm','fuelCondition'] ELSE '{}'::text[] END
FROM (VALUES('vehicle_height','mm'),('vehicle_length','mm'),('wheelbase','mm'),('kerb_weight','kg'),
 ('ground_clearance','mm'),('fuel_tank_capacity','l'),('thermal_power','cv'),('thermal_torque','kgfm')) r(field,unit);
INSERT INTO gold.field_rules(policy,field,unit,source_key,required_axes)
SELECT DISTINCT 'inmetro-numeric-pdf-v1',m->>'domain',m->>'unit','inmetro',
 CASE m->>'domain' WHEN 'fuel_consumption' THEN ARRAY['fuel','scenario','cycle']
 WHEN 'equivalent_electric_consumption' THEN ARRAY['mode','scenario','cycle']
 WHEN 'electric_range' THEN ARRAY['mode','cycle'] ELSE ARRAY['documentEdition'] END
FROM unnest(ARRAY['inmetro-pdf-2013-23-v1','inmetro-pdf-2026-33-v1']) l
 CROSS JOIN unnest(ARRAY['ethanolCity','ethanolHighway','gasolineCity','gasolineHighway','ethanolCombined',
 'gasolineOrDieselCity','gasolineOrDieselHighway','gasolineOrDieselCombined','nox','nmhc','co','nmogNox',
 'fossilCo2Ethanol','fossilCo2Gasoline','fossilCo2GasolineOrDiesel','totalCo2GasolineOrDiesel','fossilCo2eVehp',
 'energyConsumption','equivalentElectricCity','equivalentElectricHighway','equivalentElectricFlexEthanolCity',
 'equivalentElectricFlexEthanolHighway','electricRange']) k
 CROSS JOIN LATERAL catalogo_ops.silver_numeric_mapping(l,k) m WHERE m IS NOT NULL;
INSERT INTO gold.field_rules(policy,field,unit,source_key,required_axes)
VALUES('inmetro-liquid-2013-v1','fuel_consumption','km/l','inmetro',ARRAY['fuel','scenario','cycle']);
-- No Silver policy may publish these fields until commercial evidence is implemented.
INSERT INTO gold.field_rules(policy,field,unit,source_key,value_type,temporal_rule) VALUES
 ('unavailable','current_line','','manufacturer','boolean','current_line'),
 ('unavailable','suggested_price','BRL','manufacturer','numeric','suggested'),
 ('unavailable','fipe_reference','BRL','fipe','numeric','fipe');

CREATE FUNCTION gold.evaluate_time(rule text, context jsonb, value jsonb, evaluated_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' SET timezone='UTC' AS $$
DECLARE start_at timestamptz:=(context->>'valid_from')::timestamptz; end_at timestamptz:=(context->>'valid_until')::timestamptz;
 verified timestamptz:=(context->>'verified_at')::timestamptz; cutoff timestamptz:=(context->>'expires_at')::timestamptz;
 month_start timestamptz; month_end timestamptz; expiry timestamptz; reason text:='current'; ok boolean;
BEGIN
 -- Flags are persisted in Silver qualifiers; typed columns retain authority.
 context:=coalesce(context->'qualifiers','{}'::jsonb)||(context-'qualifiers');
 IF rule='technical' THEN reason:='technical';
 ELSIF rule IN ('suggested','current_line') THEN
  ok:=context->'explicit_commercial'='true' AND verified IS NOT NULL AND CASE WHEN rule='current_line' THEN jsonb_typeof(value)='boolean'
   ELSE context->>'purchase_condition'='new' AND context->>'price_kind'='suggested' AND context->>'currency' ~ '^[A-Z]{3}$'
    AND end_at IS NOT NULL AND CASE WHEN value#>>'{}' ~ '^[0-9]+([.][0-9]+)?$' THEN (value#>>'{}')::numeric>0 ELSE false END END;
  start_at:=greatest(start_at,verified); end_at:=least(end_at,cutoff,verified+interval '720 hours');
  IF ok IS DISTINCT FROM true THEN reason:='insufficient_evidence'; END IF;
 ELSIF rule='fipe' THEN
  month_start:=(context->>'reference_month')::date::timestamp AT TIME ZONE 'America/Sao_Paulo';
  month_end:=(((context->>'reference_month')::date + interval '1 month') AT TIME ZONE 'America/Sao_Paulo');
  ok:=context->'identity_match'='true' AND nullif(context->>'fipe_code','') IS NOT NULL AND nullif(context->>'fuel','') IS NOT NULL
   AND context->>'model_year' ~ '^[0-9]{4}$' AND context->>'currency'='BRL' AND context->>'purchase_condition'='used'
   AND context->>'price_kind'='fipe' AND extract(day FROM (context->>'reference_month')::date)=1
   AND CASE WHEN value#>>'{}' ~ '^[0-9]+([.][0-9]+)?$' THEN (value#>>'{}')::numeric>0 ELSE false END;
  start_at:=greatest(start_at,month_start); end_at:=least(end_at,cutoff,month_end);
  IF ok IS DISTINCT FROM true THEN reason:='insufficient_evidence'; END IF;
 ELSE reason:='insufficient_evidence'; END IF;
 IF reason='current' THEN
  IF evaluated_at < start_at THEN reason:='not_yet_current';
  ELSIF evaluated_at >= end_at THEN reason:='expired'; END IF;
 END IF;
 expiry:=least(evaluated_at+interval '15 minutes',CASE WHEN start_at>evaluated_at THEN start_at END,CASE WHEN end_at>evaluated_at THEN end_at END);
 RETURN jsonb_build_object('state',CASE WHEN reason IN ('current','technical') THEN 'confirmed' ELSE 'missing' END,
  'reason',reason,'currentValue',CASE WHEN reason IN ('current','technical') THEN value END,'expiresAt',expiry);
END $$;

CREATE FUNCTION gold.decide_group(history jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE live jsonb:='{}'; item jsonb; wanted text[]; chosen text; effective text; why text;
 best integer; divergent boolean; broken boolean:=false; diagnostic text;
 nodes jsonb:='{}'; dependencies jsonb:='{}'; consumers jsonb:='{}'; processed jsonb:='{}'; pending jsonb:=history;
 node_id text; dependency text; refs jsonb;
BEGIN
 -- UUIDs and transaction timestamps do not encode review causality. Build the
 -- supersedes/resolution graph first, then visit only dependency-ready nodes.
 FOR item IN SELECT value FROM jsonb_array_elements(history) LOOP
  node_id:=item->>'observationId';
  IF node_id IS NULL THEN diagnostic:='missing_observation_id'; EXIT; END IF;
  IF nodes ? node_id THEN diagnostic:='duplicate_observation'; EXIT; END IF;
  nodes:=nodes||jsonb_build_object(node_id,item);
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(history) LOOP
  EXIT WHEN diagnostic IS NOT NULL;
  node_id:=item->>'observationId';
  refs:=CASE WHEN item->>'supersedes' IS NOT NULL THEN jsonb_build_array(item->>'supersedes') ELSE '[]'::jsonb END ||
   CASE WHEN item->>'decision'='resolve_conflict' THEN coalesce(item->'resolved','[]'::jsonb) ELSE '[]'::jsonb END;
  dependencies:=dependencies||jsonb_build_object(node_id,refs);
  FOR dependency IN SELECT value FROM jsonb_array_elements_text(refs) LOOP
   IF dependency IS NULL OR NOT (nodes ? dependency) THEN diagnostic:='missing_dependency'; EXIT; END IF;
   IF consumers ? dependency THEN diagnostic:='dependency_fork'; EXIT; END IF;
   consumers:=consumers||jsonb_build_object(dependency,node_id);
  END LOOP;
 END LOOP;
 WHILE diagnostic IS NULL AND jsonb_array_length(pending)>0 LOOP
  SELECT value INTO item FROM jsonb_array_elements(pending) p(value)
   WHERE NOT EXISTS(SELECT FROM jsonb_array_elements_text(dependencies->(p.value->>'observationId')) d(id)
    WHERE NOT (processed ? d.id)) ORDER BY value->>'observationId' COLLATE "C" LIMIT 1;
  IF NOT FOUND THEN diagnostic:='dependency_cycle'; EXIT; END IF;
  IF item->>'decision'='resolve_conflict' THEN
   SELECT array_agg(value ORDER BY value) INTO wanted FROM jsonb_array_elements_text(item->'resolved');
   IF cardinality(wanted)>=2 AND live ?& wanted AND item->>'state'='confirmed' AND item->>'supersedes' IS NULL THEN
    -- Independent competing facts survive resolution regardless of tie order.
    live:=live-wanted;
   ELSE diagnostic:='incompatible_resolution'; EXIT; END IF;
  ELSIF item->>'supersedes' IS NOT NULL THEN
   IF item->>'decision'='correct' AND live ? (item->>'supersedes') THEN live:=live-(item->>'supersedes');
   ELSE diagnostic:='incompatible_correction'; EXIT; END IF;
  END IF;
  live:=live||jsonb_build_object(item->>'observationId',item);
  processed:=processed||jsonb_build_object(item->>'observationId',true);
  SELECT coalesce(jsonb_agg(value),'[]'::jsonb) INTO pending FROM jsonb_array_elements(pending)
   WHERE value->>'observationId'<>item->>'observationId';
 END LOOP;
 IF diagnostic IS NOT NULL THEN
  broken:=true;
  -- Fail closed with every original participant available for diagnostics;
  -- never publish a partial walk of a broken dependency graph.
  SELECT coalesce(jsonb_object_agg(value->>'observationId',value) FILTER (WHERE value->>'observationId' IS NOT NULL),'{}'::jsonb)
   INTO live FROM jsonb_array_elements(history);
 END IF;
 SELECT min((value->>'rank')::integer) INTO best FROM jsonb_each(live);
 SELECT min(key),count(DISTINCT jsonb_build_array(value->>'state',CASE WHEN value->>'state'='confirmed' THEN
    to_jsonb((value->>'value')::numeric) ELSE value->'value' END))>1 OR bool_or(value->>'state'='conflicting')
  INTO chosen,divergent FROM jsonb_each(live) WHERE (value->>'rank')::integer=best;
 effective:=CASE WHEN broken OR divergent THEN 'conflicting' ELSE live->chosen->>'state' END;
 why:=CASE WHEN broken THEN 'incompatible_history' WHEN divergent THEN 'unresolved_conflict'
 WHEN EXISTS(SELECT FROM jsonb_each(live) WHERE (value->>'rank')::integer>best) THEN 'source_precedence'
 ELSE 'reviewed' END;
 RETURN jsonb_build_object('observationId',chosen,'state',effective,'reason',why,'participants',
  (SELECT jsonb_agg(key ORDER BY key) FROM jsonb_each(live))) ||
  CASE WHEN diagnostic IS NOT NULL THEN jsonb_build_object('historyDiagnostic',diagnostic) ELSE '{}'::jsonb END;
END $$;

-- Resolve exact evidence locators, hashes and current rights across every ancestor.
CREATE FUNCTION gold.evidence_proof(target uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 WITH RECURSIVE chain AS (
  SELECT a.id,a.parent_id,a.kind,a.source_id,a.sha256,a.usage_terms,a.provenance_status,0 depth
  FROM bronze.evidence e JOIN bronze.artifacts a ON a.id=e.artifact_id WHERE e.id=target
  UNION ALL SELECT a.id,a.parent_id,a.kind,a.source_id,a.sha256,a.usage_terms,a.provenance_status,c.depth+1
  FROM chain c JOIN bronze.artifacts a ON a.id=c.parent_id
 ), audited AS (
 SELECT c.*,s.source_key,g.id grant_id,
  s.retention_allowed AND s.terms=c.usage_terms AND s.kind NOT IN ('legacy','local') AND
  CASE WHEN c.kind='response' THEN g.id IS NOT NULL AND g.revoked_at IS NULL AND g.provider_source_id=s.id
     AND g.provider_terms=s.terms AND tg.retention_allowed AND tg.terms=g.target_terms AND i.status='completed'
   WHEN c.parent_id IS NULL THEN c.kind='original' AND c.provenance_status='documented'
   ELSE c.kind IN ('derived','extraction','ocr') END AS allowed
 FROM chain c JOIN bronze.sources s ON s.id=c.source_id LEFT JOIN bronze.acquisition_intents i ON i.artifact_id=c.id AND c.kind='response'
 LEFT JOIN catalogo_ops.response_authorizations g ON g.id=i.response_authorization_id
 LEFT JOIN bronze.sources tg ON tg.id=g.target_source_id)
 SELECT CASE WHEN bool_and(allowed IS TRUE) THEN jsonb_build_object('id',e.id,'locator',e.locator,'kind',e.locator_kind,
 'lineage',jsonb_agg(jsonb_strip_nulls(jsonb_build_object('artifactId',a.id,'sha256',a.sha256,'sourceId',a.source_id,
 'sourceKey',a.source_key,'grantId',a.grant_id)) ORDER BY depth)) END FROM audited a JOIN bronze.evidence e ON e.id=target
 WHERE e.locator_kind<>'legacy_row' GROUP BY e.id
$$;
CREATE FUNCTION gold.proofs_allowed(ids jsonb) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_array_length(ids)>0 AND NOT EXISTS(SELECT FROM jsonb_array_elements_text(ids) e WHERE gold.evidence_proof(e::uuid) IS NULL)
$$;
CREATE FUNCTION gold.proof_ids(slots jsonb, extras jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(id ORDER BY id),'[]') FROM (
 SELECT DISTINCT e.id FROM (SELECT value FROM jsonb_each(slots) UNION ALL SELECT extras) a CROSS JOIN LATERAL jsonb_array_elements_text(a.value) e(id)
 ) refs
$$;

-- Existing Silver policies own their documentary integrity checks. Re-run each
-- supported policy on the exact batch before building or validating a release.
CREATE FUNCTION gold.batch_allowed(policy text, b silver.candidate_batches, c silver.candidates) RETURNS boolean
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE child bronze.artifacts; original bronze.artifacts; entry jsonb; s bronze.sources;
BEGIN
 SELECT * INTO child FROM bronze.artifacts WHERE id=b.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 SELECT * INTO s FROM bronze.sources WHERE id=original.source_id;
 IF (child.kind='extraction' AND child.source_id=s.id AND s.retention_allowed AND s.terms=child.usage_terms AND s.terms=original.usage_terms
  AND b.identity->>'extractionArtifactId'=child.id::text AND b.identity->>'extractionArtifactSha256'=child.sha256
  AND b.identity->>'canonicalResultSha256'=b.canonical_result_sha256 AND b.batch_key=catalogo_ops.documentary_hash(b.identity)
  AND c.candidate_sha256=catalogo_ops.documentary_hash(c.payload)) IS DISTINCT FROM true THEN RETURN false; END IF;
 CASE policy
 WHEN 'toyota-technical-pdf-v1' THEN
  entry:=catalogo_ops.silver_toyota_layout(b.adapter_descriptor,b.layout_descriptor_sha256,b.report,child,original);
  RETURN b.output_sha256=entry->>'outputSha256' AND c.candidate_sha256=entry->'candidateSha256'->>c.ordinal
   AND c.locator->>'blockId'=entry->'blocks'->c.ordinal->>'blockId' AND c.source_candidate_key=c.payload->>'id';
 WHEN 'manufacturer-technical-pdf-v1' THEN
  PERFORM catalogo_ops.silver_manufacturer_layout(b.adapter_descriptor,b.layout_descriptor_sha256,b.report,child,original);
  RETURN c.candidate_sha256=catalogo_ops.silver_manufacturer_blocks()->(c.locator->>'blockId')->>'candidateSha256';
 WHEN 'inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1' THEN
  PERFORM catalogo_ops.silver_numeric_layout(b.adapter_descriptor,b.layout_descriptor_sha256,b.report,original);
  RETURN s.source_key='inmetro' AND s.kind='inmetro' AND original.provenance_status='documented'
   AND child.provenance_status='documented' AND (policy<>'inmetro-liquid-2013-v1' OR b.report->>'layoutId'='inmetro-pdf-2013-23-v1');
 ELSE RETURN false;
 END CASE;
EXCEPTION WHEN check_violation OR insufficient_privilege THEN RETURN false;
END $$;

CREATE FUNCTION gold.vehicle_attributes(v silver.vehicles,f silver.families) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('brandName',f.brand_name,'familyName',f.name,'versionName',v.version_name,
 'modelYear',v.model_year,'manufactureYear',v.manufacture_year,'powertrain',v.powertrain,'engineName',v.engine_name,
 'transmission',v.transmission,'market',v.market)
$$;
CREATE FUNCTION gold.semantic_context(c silver.contexts,policy text) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_strip_nulls((to_jsonb(c)-ARRAY['id','qualifiers','verified_at','expires_at','valid_from','valid_until']) ||
  (c.qualifiers-ARRAY['_sourceFieldKey','_candidateId'] -
    CASE WHEN policy LIKE 'inmetro-%' THEN '__unused' ELSE 'documentEdition' END))
$$;
CREATE FUNCTION gold.toyota_locators(child uuid, slots jsonb, paths jsonb) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_typeof(paths)='object' AND (SELECT array_agg(key ORDER BY key) FROM jsonb_each(slots))
  = (SELECT array_agg(key ORDER BY key) FROM jsonb_each(paths)) AND NOT EXISTS(
  SELECT FROM jsonb_each(paths) p WHERE NOT EXISTS(SELECT FROM bronze.evidence e
   WHERE jsonb_build_array(e.id)=slots->p.key AND e.artifact_id=child AND e.locator_kind='json_path'
    AND e.locator=catalogo_ops.silver_canonical_json(p.value)))
$$;

-- Re-run non-Toyota field validators without creating documentary evidence.
-- The legacy liquid policy retains its original context/complement contract.
CREATE FUNCTION gold.silver_identity_allowed(policy text, ident jsonb, c silver.candidates,
 b silver.candidate_batches) RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE child bronze.artifacts; original bronze.artifacts; attr record; field_key text;
BEGIN
 SELECT * INTO child FROM bronze.artifacts WHERE id=b.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 FOR attr IN SELECT key,value FROM jsonb_each(ident->'attributes') WHERE value<>'null'::jsonb LOOP
  IF policy='manufacturer-technical-pdf-v1' AND attr.key IN ('brandName','familyName','versionName','engineName','transmission') THEN
   field_key:=CASE attr.key WHEN 'brandName' THEN 'brandLabel' WHEN 'familyName' THEN 'modelLabel' WHEN 'versionName' THEN 'versionLabel'
    WHEN 'engineName' THEN 'engineLabel' ELSE 'transmissionLabel' END;
   IF c.payload->'fields'->field_key->'value' IS DISTINCT FROM attr.value THEN RETURN false; END IF;
   PERFORM catalogo_ops.silver_manufacturer_proof(ident->'evidence'->attr.key,
    catalogo_ops.silver_manufacturer_blocks()->(c.locator->>'blockId')->'identityEvidence'->attr.key,child.id,b.report);
  ELSE
   PERFORM catalogo_ops.silver_check_evidence(ident->'evidence'->attr.key,
    CASE WHEN policy='manufacturer-technical-pdf-v1' OR attr.key='modelYear' THEN original.id END);
  END IF;
 END LOOP;
 RETURN true;
EXCEPTION WHEN check_violation OR insufficient_privilege OR invalid_text_representation THEN RETURN false;
END $$;

CREATE FUNCTION gold.silver_field_allowed(policy text, req jsonb, c silver.candidates,
 b silver.candidate_batches, evidence_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE child bronze.artifacts; original bronze.artifacts; source jsonb:=c.payload->'fields'->(req->>'sourceFieldKey');
 domain_field text; attr record; refs jsonb; context jsonb:=req->'context';
BEGIN
 SELECT * INTO child FROM bronze.artifacts WHERE id=b.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 CASE policy
 WHEN 'manufacturer-technical-pdf-v1' THEN
  domain_field:=catalogo_ops.silver_manufacturer_field(req,c,b,child,original);
 WHEN 'inmetro-numeric-pdf-v1' THEN
  domain_field:=catalogo_ops.silver_numeric_field(req,c,b,child,original);
 WHEN 'inmetro-liquid-2013-v1' THEN
  domain_field:='fuel_consumption';
  IF (req->>'sourceFieldKey' IN ('ethanolCity','ethanolHighway','gasolineCity','gasolineHighway')
   AND context->>'unit'='km/l' AND context->>'fuel'=CASE WHEN req->>'sourceFieldKey' LIKE 'ethanol%' THEN 'ethanol' ELSE 'gasoline' END
   AND context->>'scenario'=CASE WHEN req->>'sourceFieldKey' LIKE '%City' THEN 'city' ELSE 'highway' END
   AND source#>>'{context,unit}'=context->>'unit' AND source#>>'{context,fuel}'=context->>'fuel'
   AND source#>>'{context,scenario}'=context->>'scenario'
   AND context#>>'{qualifiers,documentEdition}'=original.edition) IS DISTINCT FROM true THEN RETURN false; END IF;
 ELSE RETURN false;
 END CASE;
 FOR attr IN SELECT key,value FROM jsonb_each((context-'qualifiers')||(context->'qualifiers')) WHERE value<>'null'::jsonb LOOP
  PERFORM catalogo_ops.silver_check_evidence(req->'contextEvidence'->attr.key);
  IF policy LIKE 'inmetro-%' AND attr.key<>'documentEdition'
   AND source->'context'->attr.key IS DISTINCT FROM attr.value THEN
   PERFORM catalogo_ops.silver_check_evidence(req->'contextEvidence'->attr.key,original.id);
   IF EXISTS(SELECT FROM bronze.evidence e WHERE e.id IN
     (SELECT value::uuid FROM jsonb_array_elements_text(req->'contextEvidence'->attr.key)) AND e.artifact_id=child.id)
    THEN RETURN false; END IF;
  END IF;
 END LOOP;
 IF req->>'state'='confirmed' THEN
  IF (jsonb_typeof(req->'value')='string' AND catalogo_ops.silver_numeric_value(req->>'value',domain_field)
   AND (policy<>'inmetro-liquid-2013-v1' OR req->>'value' ~ '^[+]?[0-9]+([.][0-9]+)?$')) IS DISTINCT FROM true THEN RETURN false; END IF;
  IF req->>'decision'='approve' AND (source->>'readingState' IS DISTINCT FROM 'parsed'
   OR source->'value' IS DISTINCT FROM req->'value' OR source->'diagnostics' IS DISTINCT FROM '[]'::jsonb) THEN RETURN false; END IF;
 ELSIF req->>'state'='missing' THEN
  IF (req->'value'='null'::jsonb AND source->>'readingState' IN ('absent_text','empty_text')) IS DISTINCT FROM true THEN RETURN false; END IF;
 ELSIF req->>'state'='invalid' THEN
  IF (req->'value'='null'::jsonb AND source->>'readingState' IN ('invalid_value','parsed')) IS DISTINCT FROM true THEN RETURN false; END IF;
 ELSE RETURN false;
 END IF;
 IF req->>'decision'='approve' THEN
  IF req ? 'valueEvidenceIds' THEN RETURN false; END IF;
  refs:=CASE WHEN policy='manufacturer-technical-pdf-v1' THEN source->'evidence'
   ELSE jsonb_build_array(CASE WHEN req->>'state'='missing' THEN source->'header' ELSE source->'evidence' END) END;
  PERFORM catalogo_ops.silver_numeric_proof(jsonb_build_array(evidence_id),refs,child.id,b.report);
 ELSE
  IF evidence_id IS DISTINCT FROM catalogo_ops.silver_check_evidence(req->'valueEvidenceIds') THEN RETURN false; END IF;
 END IF;
 RETURN domain_field IS NOT NULL;
EXCEPTION WHEN check_violation OR insufficient_privilege OR invalid_text_representation THEN RETURN false;
END $$;

CREATE FUNCTION gold.snapshot() RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' SET timezone='UTC' AS $$
 WITH reviewed AS MATERIALIZED (
 SELECT r.id review_id,r.subject_id,r.candidate_id,r.identity_snapshot ident,r.policy_version policy,r.request,r.proposal_sha256,
  c.payload,c.candidate_sha256,c.ordinal,c.locator,b.id batch_id,b.batch_key,b.output_sha256,b.extraction_artifact_id child,
  b.report->>'layoutId' layout_id, c.source_candidate_key,
  v.family_id,v.identity_evidence_id vehicle_proof,f.identity_evidence_id family_proof,gold.vehicle_attributes(v,f) attrs,
  gold.proof_ids(r.identity_snapshot->'evidence',jsonb_build_array(v.identity_evidence_id,f.identity_evidence_id)) identity_ids
 FROM catalogo_ops.silver_reviews r JOIN silver.candidates c ON c.id=r.candidate_id JOIN silver.candidate_batches b ON b.id=c.batch_id
 JOIN silver.vehicles v ON v.id=r.subject_id JOIN silver.families f ON f.id=v.family_id
 WHERE v.resolution_state='resolved' AND f.resolution_state='resolved' AND v.generation_id IS NULL
  AND r.request->>'candidateId'=c.id::text AND r.request->>'candidateSha256'=c.candidate_sha256
  AND r.request->>'policyVersion'=r.policy_version AND r.request->'identity'=r.identity_snapshot
  AND r.proposal_sha256=catalogo_ops.documentary_hash(r.request)
  AND r.identity_snapshot->>'vehicleId'=v.id::text AND r.identity_snapshot->>'familyId'=f.id::text
  AND r.identity_snapshot->'attributes'=gold.vehicle_attributes(v,f)
  AND NOT EXISTS(SELECT FROM jsonb_each(jsonb_strip_nulls(gold.vehicle_attributes(v,f))) a
    WHERE coalesce(jsonb_array_length(r.identity_snapshot->'evidence'->a.key),0)=0)
  AND EXISTS(SELECT FROM gold.field_rules fr WHERE fr.policy=r.policy_version AND fr.policy<>'unavailable')
  AND gold.batch_allowed(r.policy_version,b,c)
 ), trusted AS MATERIALIZED (
 SELECT r.* FROM reviewed r WHERE gold.proofs_allowed(identity_ids)
  AND (policy NOT LIKE '%technical-pdf-v1' OR lower(attrs->>'brandName')=CASE policy WHEN 'toyota-technical-pdf-v1' THEN 'toyota' ELSE 'chevrolet' END)
  AND (policy<>'toyota-technical-pdf-v1' OR attrs=payload->'proposedIdentity' AND gold.toyota_locators(child,ident->'evidence',
     catalogo_ops.silver_toyota_entry()->'blocks'->ordinal->'identityPaths'))
  AND (policy='toyota-technical-pdf-v1' OR gold.silver_identity_allowed(policy,ident,
    (SELECT sc FROM silver.candidates sc WHERE sc.id=r.candidate_id),(SELECT sb FROM silver.candidate_batches sb WHERE sb.id=r.batch_id)))
 ), identities AS MATERIALIZED (
 SELECT DISTINCT ON (t.subject_id) t.subject_id, jsonb_build_object('vehicleId',t.subject_id,'familyId',t.family_id,
  'identityEvidenceId',t.vehicle_proof,'familyEvidenceId',t.family_proof,'attributes',t.attrs,
  'reviewId',t.review_id,'candidateId',t.candidate_id,'batchId',t.batch_id,'candidateSha256',t.candidate_sha256,
  'batchKey',t.batch_key,'outputSha256',t.output_sha256,'policy',t.policy,'attributeEvidence',t.ident->'evidence','evidenceIds',t.identity_ids) data
 FROM trusted t WHERE EXISTS(SELECT FROM trusted q WHERE q.subject_id=t.subject_id AND q.ident#>'{evidence,modelYear}' @> jsonb_build_array(t.vehicle_proof))
 AND EXISTS(SELECT FROM trusted q WHERE q.family_id=t.family_id AND q.ident#>'{evidence,brandName}' @> jsonb_build_array(t.family_proof))
 ORDER BY t.subject_id,t.review_id
 ), candidates AS MATERIALIZED (
 SELECT r.*, f.source_field_key,f.domain_field,f.decision,f.context_evidence,f.resolved_observation_ids,
  o.id observation_id,o.context_id,o.state,o.normalized_value,o.evidence_id,o.supersedes_id,o.created_at,
  req.value field_request,rule.rank,rule.required_axes,rule.temporal_rule, gold.semantic_context(ctx,r.policy) semantic,
  gold.proof_ids(f.context_evidence,coalesce(req.value->'valueEvidenceIds','[]')||jsonb_build_array(o.evidence_id)||r.identity_ids) ids
 FROM trusted r JOIN identities i ON i.subject_id=r.subject_id JOIN catalogo_ops.silver_review_fields f ON f.review_id=r.review_id
 JOIN silver.observations o ON o.id=f.observation_id AND o.subject_id=r.subject_id AND o.context_id=f.context_id AND o.field=f.domain_field
  AND o.evidence_id=f.evidence_id AND (o.state=f.intended_state OR o.state='conflicting' AND f.intended_state='confirmed')
 JOIN silver.contexts ctx ON ctx.id=o.context_id
 JOIN gold.field_rules rule ON rule.field=o.field AND rule.policy=r.policy AND rule.unit=ctx.unit
 CROSS JOIN LATERAL jsonb_array_elements(r.request->'fields') req
 WHERE f.decision IN ('approve','correct','resolve_conflict') AND req.value->>'sourceFieldKey'=f.source_field_key
  AND req.value->>'decision'=f.decision AND req.value->>'state'=f.intended_state AND req.value->'contextEvidence'=f.context_evidence
  AND to_jsonb(f.compared_observation_ids)=(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb)
    FROM jsonb_array_elements_text(req.value->'comparedObservationIds') e(id))
  AND to_jsonb(f.resolved_observation_ids)=CASE WHEN f.decision='resolve_conflict' THEN to_jsonb(f.compared_observation_ids) ELSE '[]'::jsonb END
  AND o.original_value=r.payload->'fields'->f.source_field_key AND (o.normalized_value IS NOT DISTINCT FROM nullif(req.value->'value','null'))
  AND req.value->'context'=jsonb_build_object('unit',ctx.unit,'fuel',ctx.fuel,'cycle',ctx.cycle,'mode',ctx.mode,
   'scenario',ctx.scenario,'qualifiers',ctx.qualifiers-ARRAY['_sourceFieldKey','_candidateId'])
  AND (f.decision NOT IN ('correct','resolve_conflict') OR (req.value->>'supersedesId')::uuid IS NOT DISTINCT FROM o.supersedes_id)
 ), eligible AS MATERIALIZED (
 SELECT c.* FROM candidates c WHERE gold.proofs_allowed(ids)
  AND CASE policy WHEN 'toyota-technical-pdf-v1' THEN
    catalogo_ops.silver_toyota_entry()->'blocks'->ordinal->'numeric'->source_field_key->>'domain'=domain_field AND
    gold.toyota_locators(child,context_evidence||jsonb_build_object('value',jsonb_build_array(evidence_id)),
      (catalogo_ops.silver_toyota_entry()->'blocks'->ordinal->'numeric'->source_field_key->'contextPaths')||
      jsonb_build_object('value',catalogo_ops.silver_toyota_entry()->'blocks'->ordinal->'numeric'->source_field_key->'valuePaths'))
   WHEN 'manufacturer-technical-pdf-v1' THEN catalogo_ops.silver_manufacturer_blocks()->(locator->>'blockId')->'fields'->source_field_key->>'domain'=domain_field
    AND gold.silver_field_allowed(policy,field_request,(SELECT sc FROM silver.candidates sc WHERE sc.id=c.candidate_id),
     (SELECT sb FROM silver.candidate_batches sb WHERE sb.id=c.batch_id),evidence_id)
   ELSE catalogo_ops.silver_numeric_mapping(layout_id,source_field_key)->>'domain'=domain_field
    AND gold.silver_field_allowed(policy,field_request,(SELECT sc FROM silver.candidates sc WHERE sc.id=c.candidate_id),
     (SELECT sb FROM silver.candidate_batches sb WHERE sb.id=c.batch_id),evidence_id) END
 ), facts AS MATERIALIZED (
 SELECT subject_id,domain_field,semantic,temporal_rule, jsonb_agg(jsonb_build_object(
  'observationId',observation_id,'state',state,'value',normalized_value,'rank',rank,'decision',decision,'supersedes',supersedes_id,
  'resolved',resolved_observation_ids,'reviewId',review_id,'candidateId',candidate_id,'candidateSha256',candidate_sha256,
  'proposalSha256',proposal_sha256,'batchId',batch_id,'batchKey',batch_key,'outputSha256',output_sha256,'policy',policy,
  'sourceFieldKey',source_field_key,'contextId',context_id,'contextEvidence',context_evidence,'evidenceId',evidence_id,'evidenceIds',ids)
  ORDER BY created_at,observation_id) history, bool_and(semantic ?& required_axes) comparable
 FROM eligible GROUP BY subject_id,domain_field,semantic,temporal_rule
 ), groups AS (
 SELECT subject_id,domain_field,semantic, jsonb_build_object('vehicleId',subject_id,'field',domain_field,'context',semantic,
  'temporalRule',temporal_rule,'history',history,'decision',gold.decide_group(history)||CASE WHEN comparable THEN '{}'::jsonb ELSE
    jsonb_build_object('state','pending','reason','required_context_unknown') END) data FROM facts
 ), proofs AS (
 SELECT DISTINCT e.id FROM identities i CROSS JOIN LATERAL jsonb_array_elements_text(i.data->'evidenceIds') e(id)
 UNION SELECT DISTINCT e.id FROM eligible c CROSS JOIN LATERAL jsonb_array_elements_text(c.ids) e(id)
 )
 SELECT jsonb_build_object('policy','catalogo-gold-v1','vehicles',coalesce((SELECT jsonb_agg(data ORDER BY subject_id) FROM identities),'[]'),
  'groups',coalesce((SELECT jsonb_agg(data ORDER BY subject_id,domain_field COLLATE "C",semantic) FROM groups),'[]'),
  'proofs',coalesce((SELECT jsonb_object_agg(id,gold.evidence_proof(id::uuid)) FROM proofs),'{}'),
  'excludedObservations',coalesce((SELECT jsonb_agg(o.id ORDER BY o.id) FROM silver.observations o
    WHERE NOT EXISTS(SELECT FROM eligible e WHERE e.observation_id=o.id)),'[]'),
  -- Raw noncanonical legacy proposal text was not retained by Silver; its hash
  -- cannot be established from jsonb and must not silently become trusted.
  'excludedReviews',coalesce((SELECT jsonb_agg(jsonb_build_object('reviewId',r.id,'reason','proposal_hash_mismatch') ORDER BY r.id)
    FROM catalogo_ops.silver_reviews r WHERE r.proposal_sha256<>catalogo_ops.documentary_hash(r.request)),'[]'),
  'fieldDecisions',coalesce((SELECT jsonb_agg(jsonb_build_array(f.review_id,f.source_field_key,f.decision,f.reason,f.observation_id)
   ORDER BY f.review_id,f.source_field_key COLLATE "C") FROM catalogo_ops.silver_review_fields f),'[]'))
$$;

CREATE FUNCTION catalogo_ops.build_gold_revision(op_key text, description text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE m gold.manifests; snapshot jsonb; target uuid; item jsonb;
BEGIN
 PERFORM gold.write_guard('catalogo_reviewer');
 IF (length(btrim(op_key)) BETWEEN 1 AND 200 AND length(btrim(description)) BETWEEN 1 AND 4000) IS DISTINCT FROM true THEN RAISE EXCEPTION 'GOLD_INVALID_INPUT'; END IF;
 SELECT * INTO m FROM gold.manifests WHERE operation_key=op_key;
 IF FOUND THEN
  IF m.actor<>session_user OR (SELECT r.description FROM gold.revisions r WHERE r.id=m.revision_id)<>description THEN RAISE EXCEPTION 'GOLD_IDEMPOTENCY_CONFLICT'; END IF;
 ELSE
  snapshot:=gold.snapshot();
  INSERT INTO gold.revisions(description) VALUES(description) RETURNING id INTO target;
  INSERT INTO gold.vehicles(revision_id,vehicle_id,subject_id)
   SELECT target,(v->>'vehicleId')::uuid,(v->>'vehicleId')::uuid FROM jsonb_array_elements(snapshot->'vehicles') v;
  INSERT INTO gold.values(revision_id,vehicle_id,subject_id,field,context_id,observation_id,state)
   SELECT target,o.subject_id,o.subject_id,o.field,o.context_id,o.id,o.state FROM jsonb_array_elements(snapshot->'groups') g
   JOIN silver.observations o ON o.id=(g#>>'{decision,observationId}')::uuid;
  INSERT INTO gold.manifests(revision_id,operation_key,actor,content,digest) VALUES
   (target,op_key,session_user,snapshot,catalogo_ops.documentary_hash(snapshot)) RETURNING * INTO m;
 END IF;
 RETURN jsonb_build_object('revisionId',m.revision_id,'digest',m.digest,'vehicles',jsonb_array_length(m.content->'vehicles'),
  'values',jsonb_array_length(m.content->'groups'));
END $$;

CREATE FUNCTION gold.check_projection(target uuid, current_selection boolean) RETURNS void LANGUAGE plpgsql SET search_path='' SET timezone='UTC' AS $$
DECLARE m gold.manifests;
BEGIN
 SELECT * INTO m FROM gold.manifests WHERE revision_id=target;
 IF NOT FOUND THEN RAISE EXCEPTION 'GOLD_REVISION_UNAVAILABLE'; END IF;
 IF jsonb_array_length(m.content->'vehicles')=0 THEN RAISE EXCEPTION 'GOLD_EMPTY_REVISION'; END IF;
 IF m.digest<>catalogo_ops.documentary_hash(m.content)
  OR (SELECT count(*) FROM gold.vehicles WHERE revision_id=target)<>jsonb_array_length(m.content->'vehicles')
  OR (SELECT count(*) FROM gold.values WHERE revision_id=target)<>jsonb_array_length(m.content->'groups')
  OR EXISTS(SELECT FROM jsonb_array_elements(m.content->'vehicles') x WHERE NOT EXISTS(
   SELECT FROM gold.vehicles v WHERE v.revision_id=target AND v.vehicle_id=(x->>'vehicleId')::uuid AND v.subject_id=v.vehicle_id
   AND v.family_id=(x->>'familyId')::uuid AND v.identity_evidence_id=(x->>'identityEvidenceId')::uuid AND v.generation_name IS NULL
   AND jsonb_build_object('brandName',v.brand_name,'familyName',v.family_name,'versionName',v.version_name,'modelYear',v.model_year,
   'manufactureYear',v.manufacture_year,'powertrain',v.powertrain,'engineName',v.engine_name,'transmission',v.transmission,'market',v.market)=x->'attributes'))
  OR EXISTS(SELECT FROM jsonb_array_elements(m.content->'groups') g WHERE NOT EXISTS(
   SELECT FROM gold.values v JOIN silver.observations o ON o.id=v.observation_id JOIN silver.contexts c ON c.id=o.context_id
   WHERE v.revision_id=target AND v.vehicle_id=(g->>'vehicleId')::uuid AND v.field=g->>'field' AND v.observation_id=(g#>>'{decision,observationId}')::uuid
   AND (v.subject_id,v.context_id,v.state,v.original_value,v.normalized_value,v.evidence_id,v.context)
   IS NOT DISTINCT FROM (o.subject_id,o.context_id,o.state,o.original_value,o.normalized_value,o.evidence_id,to_jsonb(c)-'id'))) THEN
  RAISE EXCEPTION 'GOLD_VALIDATION_FAILED';
 END IF;
 IF EXISTS(SELECT FROM jsonb_each(m.content->'proofs') p WHERE gold.evidence_proof(p.key::uuid) IS DISTINCT FROM p.value) THEN
  RAISE EXCEPTION 'GOLD_AUTHORITY_REVOKED'; END IF;
 IF current_selection AND gold.snapshot() IS DISTINCT FROM m.content THEN RAISE EXCEPTION 'GOLD_STALE_REVISION'; END IF;
END $$;

CREATE OR REPLACE FUNCTION catalogo_ops.validate_revision(target uuid, review_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE status text;
BEGIN
 PERFORM gold.write_guard('catalogo_reviewer');
 IF (length(btrim(review_reason)) BETWEEN 1 AND 4000) IS DISTINCT FROM true THEN RAISE EXCEPTION 'GOLD_INVALID_INPUT'; END IF;
 SELECT r.status INTO status FROM gold.revisions r WHERE r.id=target FOR UPDATE;
 IF status IN ('validated','published') AND EXISTS(SELECT FROM catalogo_ops.reviews a WHERE a.revision_id=target AND a.actor=session_user
  AND a.reason=review_reason AND a.decision='validated') THEN PERFORM gold.check_projection(target,true); RETURN; END IF;
 IF status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'GOLD_REVISION_UNAVAILABLE'; END IF;
 PERFORM gold.check_projection(target,true);
 INSERT INTO catalogo_ops.reviews(revision_id,actor,decision,reason) VALUES(target,session_user,'validated',review_reason);
 UPDATE gold.revisions SET status='validated',validated_at=clock_timestamp() WHERE id=target;
END $$;
CREATE FUNCTION gold.publish(kind_requested text,op_key text,target uuid,expected uuid,publication_reason text) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE p catalogo_ops.publications; active gold.active_revision; status text;
BEGIN
 PERFORM gold.write_guard('catalogo_publisher');
 IF (length(btrim(op_key)) BETWEEN 1 AND 200 AND length(btrim(publication_reason)) BETWEEN 1 AND 4000
   AND target IS NOT NULL AND (kind_requested='activate' OR expected IS NOT NULL)) IS DISTINCT FROM true THEN RAISE EXCEPTION 'GOLD_INVALID_INPUT'; END IF;
 SELECT * INTO p FROM catalogo_ops.publications WHERE operation_key=op_key;
 IF FOUND THEN
  IF (p.kind,p.revision_id,p.previous_publication_id,p.reason,p.actor) IS DISTINCT FROM
   (kind_requested,target,expected,publication_reason,session_user::text) THEN RAISE EXCEPTION 'GOLD_IDEMPOTENCY_CONFLICT'; END IF;
 ELSE
  SELECT * INTO active FROM gold.active_revision WHERE singleton FOR UPDATE;
  IF active.publication_id IS DISTINCT FROM expected THEN RAISE EXCEPTION 'GOLD_CAS_CONFLICT'; END IF;
  SELECT r.status INTO status FROM gold.revisions r WHERE r.id=target FOR UPDATE;
  IF status IS DISTINCT FROM (CASE kind_requested WHEN 'activate' THEN 'validated' ELSE 'published' END) THEN RAISE EXCEPTION 'GOLD_REVISION_UNAVAILABLE'; END IF;
  PERFORM gold.check_projection(target,kind_requested='activate');
  IF kind_requested='activate' THEN UPDATE gold.revisions SET status='published',published_at=clock_timestamp() WHERE id=target; END IF;
  INSERT INTO catalogo_ops.publications(revision_id,previous_revision_id,actor,reason,operation_key,kind,previous_publication_id)
   VALUES(target,active.revision_id,session_user,publication_reason,op_key,kind_requested,expected) RETURNING * INTO p;
  INSERT INTO gold.active_revision(singleton,revision_id,publication_id) VALUES(true,target,p.id)
   ON CONFLICT(singleton) DO UPDATE SET revision_id=excluded.revision_id,publication_id=excluded.publication_id,activated_at=clock_timestamp();
 END IF;
 RETURN jsonb_build_object('revisionId',target,'publicationId',p.id,'previousRevisionId',p.previous_revision_id,'kind',p.kind);
END $$;
CREATE FUNCTION catalogo_ops.activate_revision(op_key text,target uuid,expected uuid,publication_reason text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT gold.publish('activate',op_key,target,expected,publication_reason) $$;
CREATE FUNCTION catalogo_ops.rollback_revision(op_key text,target uuid,expected uuid,publication_reason text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT gold.publish('rollback',op_key,target,expected,publication_reason) $$;

CREATE FUNCTION gold.published_revision(requested uuid) RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE target uuid:=requested;
BEGIN
 IF target IS NULL THEN SELECT revision_id INTO target FROM gold.active_revision WHERE singleton;
  IF target IS NULL THEN RAISE EXCEPTION 'GOLD_NO_ACTIVE_REVISION'; END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM gold.revisions r JOIN gold.manifests m ON m.revision_id=r.id WHERE r.id=target AND r.status='published')
  THEN RAISE EXCEPTION 'GOLD_REVISION_UNAVAILABLE'; END IF;
 RETURN target;
END $$;

-- Recheck identity and every participating decision before computing deadlines.
CREATE FUNCTION gold.visible_groups(target uuid)
RETURNS TABLE(g jsonb,assessment jsonb) LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT item,gold.evaluate_time(item->>'temporalRule',v.context,v.normalized_value,transaction_timestamp())
 FROM gold.manifests m CROSS JOIN LATERAL jsonb_array_elements(m.content->'groups') item
 JOIN gold.values v ON v.revision_id=target AND v.observation_id=(item#>>'{decision,observationId}')::uuid
 WHERE m.revision_id=target AND EXISTS(SELECT FROM jsonb_array_elements(m.content->'vehicles') identity
   WHERE identity->>'vehicleId'=item->>'vehicleId' AND gold.proofs_allowed(identity->'evidenceIds'))
 AND NOT EXISTS(SELECT FROM jsonb_array_elements(item->'history') h WHERE NOT gold.proofs_allowed(h->'evidenceIds'))
$$;
CREATE FUNCTION gold.read_revision(requested uuid DEFAULT NULL)
RETURNS TABLE(revision_id uuid,evaluated_at timestamptz,expires_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid:=gold.published_revision(requested);
BEGIN
 RETURN QUERY SELECT target,transaction_timestamp(),least(transaction_timestamp()+interval '15 minutes',
   min((x.assessment->>'expiresAt')::timestamptz)) FROM gold.visible_groups(target) x;
END $$;
CREATE FUNCTION gold.read_vehicles(requested uuid DEFAULT NULL)
RETURNS TABLE(revision_id uuid,evaluated_at timestamptz,expires_at timestamptz,vehicle_id uuid,family_id uuid,attributes jsonb,provenance_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE meta record;
BEGIN
 SELECT * INTO STRICT meta FROM gold.read_revision(requested);
 RETURN QUERY SELECT meta.revision_id,meta.evaluated_at,meta.expires_at,(v->>'vehicleId')::uuid,
  (v->>'familyId')::uuid,v->'attributes',(v->>'identityEvidenceId')::uuid FROM gold.manifests m
 CROSS JOIN LATERAL jsonb_array_elements(m.content->'vehicles') v WHERE m.revision_id=meta.revision_id AND gold.proofs_allowed(v->'evidenceIds')
 ORDER BY v->>'vehicleId';
END $$;
CREATE FUNCTION gold.read_values(requested uuid DEFAULT NULL)
RETURNS TABLE(revision_id uuid,evaluated_at timestamptz,expires_at timestamptz,vehicle_id uuid,field text,context jsonb,
 effective_state text,normalized_value jsonb,provenance_id uuid,reason text,historical_value jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid:=gold.published_revision(requested);
BEGIN
 RETURN QUERY SELECT target,transaction_timestamp(),min((x.assessment->>'expiresAt')::timestamptz) OVER (),v.vehicle_id,v.field,x.g->'context',
  CASE WHEN x.g#>>'{decision,state}'='confirmed' THEN x.assessment->>'state' ELSE x.g#>>'{decision,state}' END,
  CASE WHEN x.g#>>'{decision,state}'='confirmed' THEN nullif(x.assessment->'currentValue','null') END,v.evidence_id,
  CASE WHEN x.g#>>'{decision,state}'='confirmed' THEN x.assessment->>'reason' ELSE x.g#>>'{decision,reason}' END,
  CASE WHEN x.g#>>'{decision,state}'='confirmed' THEN v.normalized_value END
 FROM gold.visible_groups(target) x JOIN gold.values v ON v.revision_id=target AND v.observation_id=(x.g#>>'{decision,observationId}')::uuid
 ORDER BY v.vehicle_id,v.field,x.g->'context';
END $$;
REVOKE ALL ON gold.manifests,gold.release_epoch,gold.field_rules FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer,catalogo_ingest;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gold FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer,catalogo_ingest;
REVOKE ALL ON FUNCTION catalogo_ops.build_gold_revision(text,text),catalogo_ops.validate_revision(uuid,text),
 catalogo_ops.activate_revision(text,uuid,uuid,text),catalogo_ops.rollback_revision(text,uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer,catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.build_gold_revision(text,text),catalogo_ops.validate_revision(uuid,text) TO catalogo_reviewer;
GRANT EXECUTE ON FUNCTION catalogo_ops.activate_revision(text,uuid,uuid,text),catalogo_ops.rollback_revision(text,uuid,uuid,text) TO catalogo_publisher;
GRANT EXECUTE ON FUNCTION gold.read_revision(uuid),gold.read_vehicles(uuid),gold.read_values(uuid) TO catalogo_api,catalogo_reviewer;
