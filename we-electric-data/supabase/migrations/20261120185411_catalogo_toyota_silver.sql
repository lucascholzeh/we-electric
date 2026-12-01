-- Toyota Corolla Cross MY26. Additive policy for the authorized response -> derived PDF -> extraction chain.

ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check CHECK
 (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1','inmetro-local-xlsx-review-v1','manufacturer-technical-pdf-v1','byd-manufacturer-documentary-v1','toyota-technical-pdf-v1'));



CREATE FUNCTION catalogo_ops.silver_toyota_entry() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $map$
 SELECT $json${"blocks":[{"blockId":"toyota-corolla-cross-my26:xrx-hybrid-1.8","identityPaths":{"brandName":["result.pages[0].items[125]"],"engineName":["result.pages[8].items[37]"],"familyName":["result.pages[8].items[16]"],"market":["result.pages[0].items[63]","result.pages[0].items[65]","result.pages[0].items[77]","result.pages[0].items[117]","result.pages[0].items[125]","result.pages[0].items[127]"],"modelYear":["result.pages[8].items[16]"],"transmission":["result.pages[8].items[81]","result.pages[8].items[83]","result.pages[8].items[85]"],"versionName":["result.pages[8].items[25]","result.pages[0].items[63]","result.pages[0].items[65]"]},"numeric":{"fuelTankCapacity":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[185]","result.pages[8].items[187]"]},"domain":"fuel_tank_capacity","valuePaths":["result.pages[8].items[187]"]},"groundClearance":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[177]","result.pages[8].items[179]"]},"domain":"ground_clearance","valuePaths":["result.pages[8].items[179]"]},"height":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[155]","result.pages[8].items[157]"]},"domain":"vehicle_height","valuePaths":["result.pages[8].items[157]"]},"kerbWeight":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[171]","result.pages[8].items[173]"]},"domain":"kerb_weight","valuePaths":["result.pages[8].items[173]"]},"length":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[159]","result.pages[8].items[161]"]},"domain":"vehicle_length","valuePaths":["result.pages[8].items[161]"]},"thermalPower":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[45]"],"fuel":["result.pages[0].items[45]"],"fuelCondition":["result.pages[0].items[45]"],"unit":["result.pages[8].items[43]","result.pages[8].items[45]"]},"domain":"thermal_power","valuePaths":["result.pages[8].items[45]"]},"thermalTorque":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[51]"],"fuel":["result.pages[0].items[47]"],"fuelCondition":["result.pages[0].items[47]"],"unit":["result.pages[8].items[49]","result.pages[8].items[51]"]},"domain":"thermal_torque","valuePaths":["result.pages[8].items[51]"]},"wheelbase":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[163]","result.pages[8].items[165]"]},"domain":"wheelbase","valuePaths":["result.pages[8].items[165]"]}}},{"blockId":"toyota-corolla-cross-my26:xrx-2.0","identityPaths":{"brandName":["result.pages[2].items[82]"],"engineName":["result.pages[8].items[39]","result.pages[8].items[41]"],"familyName":["result.pages[8].items[16]"],"market":["result.pages[2].items[20]","result.pages[2].items[22]","result.pages[2].items[34]","result.pages[2].items[74]","result.pages[2].items[82]","result.pages[2].items[84]"],"modelYear":["result.pages[8].items[16]"],"transmission":["result.pages[8].items[87]","result.pages[8].items[89]","result.pages[8].items[91]","result.pages[8].items[93]","result.pages[8].items[95]"],"versionName":["result.pages[8].items[27]","result.pages[2].items[20]","result.pages[2].items[22]"]},"numeric":{"fuelTankCapacity":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[185]","result.pages[8].items[189]"]},"domain":"fuel_tank_capacity","valuePaths":["result.pages[8].items[189]"]},"groundClearance":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[177]","result.pages[8].items[179]"]},"domain":"ground_clearance","valuePaths":["result.pages[8].items[179]"]},"height":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[155]","result.pages[8].items[157]"]},"domain":"vehicle_height","valuePaths":["result.pages[8].items[157]"]},"kerbWeight":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[171]","result.pages[8].items[175]"]},"domain":"kerb_weight","valuePaths":["result.pages[8].items[175]"]},"length":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[159]","result.pages[8].items[161]"]},"domain":"vehicle_length","valuePaths":["result.pages[8].items[161]"]},"thermalPower":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[47]"],"fuel":["result.pages[2].items[354]","result.pages[2].items[356]","result.pages[2].items[358]","result.pages[2].items[360]"],"fuelCondition":["result.pages[2].items[354]","result.pages[2].items[356]","result.pages[2].items[358]","result.pages[2].items[360]"],"unit":["result.pages[8].items[43]","result.pages[8].items[47]"]},"domain":"thermal_power","valuePaths":["result.pages[8].items[47]"]},"thermalTorque":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[53]"],"fuel":["result.pages[2].items[362]","result.pages[2].items[364]","result.pages[2].items[366]","result.pages[2].items[368]"],"fuelCondition":["result.pages[2].items[362]","result.pages[2].items[364]","result.pages[2].items[366]","result.pages[2].items[368]"],"unit":["result.pages[8].items[49]","result.pages[8].items[53]"]},"domain":"thermal_torque","valuePaths":["result.pages[8].items[53]"]},"wheelbase":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[163]","result.pages[8].items[165]"]},"domain":"wheelbase","valuePaths":["result.pages[8].items[165]"]}}},{"blockId":"toyota-corolla-cross-my26:xre-2.0","identityPaths":{"brandName":["result.pages[4].items[82]"],"engineName":["result.pages[8].items[39]","result.pages[8].items[41]"],"familyName":["result.pages[8].items[16]"],"market":["result.pages[4].items[20]","result.pages[4].items[22]","result.pages[4].items[34]","result.pages[4].items[74]","result.pages[4].items[82]","result.pages[4].items[84]"],"modelYear":["result.pages[8].items[16]"],"transmission":["result.pages[8].items[87]","result.pages[8].items[89]","result.pages[8].items[91]","result.pages[8].items[93]","result.pages[8].items[95]"],"versionName":["result.pages[8].items[29]","result.pages[4].items[20]","result.pages[4].items[22]"]},"numeric":{"fuelTankCapacity":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[185]","result.pages[8].items[189]"]},"domain":"fuel_tank_capacity","valuePaths":["result.pages[8].items[189]"]},"groundClearance":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[177]","result.pages[8].items[179]"]},"domain":"ground_clearance","valuePaths":["result.pages[8].items[179]"]},"height":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[155]","result.pages[8].items[157]"]},"domain":"vehicle_height","valuePaths":["result.pages[8].items[157]"]},"kerbWeight":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[171]","result.pages[8].items[175]"]},"domain":"kerb_weight","valuePaths":["result.pages[8].items[175]"]},"length":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[159]","result.pages[8].items[161]"]},"domain":"vehicle_length","valuePaths":["result.pages[8].items[161]"]},"thermalPower":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[47]"],"fuel":["result.pages[4].items[336]","result.pages[4].items[338]","result.pages[4].items[340]","result.pages[4].items[342]"],"fuelCondition":["result.pages[4].items[336]","result.pages[4].items[338]","result.pages[4].items[340]","result.pages[4].items[342]"],"unit":["result.pages[8].items[43]","result.pages[8].items[47]"]},"domain":"thermal_power","valuePaths":["result.pages[8].items[47]"]},"thermalTorque":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[53]"],"fuel":["result.pages[4].items[344]","result.pages[4].items[346]","result.pages[4].items[348]","result.pages[4].items[350]"],"fuelCondition":["result.pages[4].items[344]","result.pages[4].items[346]","result.pages[4].items[348]","result.pages[4].items[350]"],"unit":["result.pages[8].items[49]","result.pages[8].items[53]"]},"domain":"thermal_torque","valuePaths":["result.pages[8].items[53]"]},"wheelbase":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[163]","result.pages[8].items[165]"]},"domain":"wheelbase","valuePaths":["result.pages[8].items[165]"]}}},{"blockId":"toyota-corolla-cross-my26:xr-2.0","identityPaths":{"brandName":["result.pages[6].items[82]"],"engineName":["result.pages[8].items[39]","result.pages[8].items[41]"],"familyName":["result.pages[8].items[16]"],"market":["result.pages[6].items[20]","result.pages[6].items[22]","result.pages[6].items[34]","result.pages[6].items[74]","result.pages[6].items[82]","result.pages[6].items[84]"],"modelYear":["result.pages[8].items[16]"],"transmission":["result.pages[8].items[97]","result.pages[8].items[99]","result.pages[8].items[101]","result.pages[8].items[103]","result.pages[8].items[105]"],"versionName":["result.pages[8].items[31]","result.pages[6].items[20]","result.pages[6].items[22]"]},"numeric":{"fuelTankCapacity":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[185]","result.pages[8].items[189]"]},"domain":"fuel_tank_capacity","valuePaths":["result.pages[8].items[189]"]},"groundClearance":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[177]","result.pages[8].items[179]"]},"domain":"ground_clearance","valuePaths":["result.pages[8].items[179]"]},"height":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[155]","result.pages[8].items[157]"]},"domain":"vehicle_height","valuePaths":["result.pages[8].items[157]"]},"kerbWeight":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[171]","result.pages[8].items[175]"]},"domain":"kerb_weight","valuePaths":["result.pages[8].items[175]"]},"length":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[159]","result.pages[8].items[161]"]},"domain":"vehicle_length","valuePaths":["result.pages[8].items[161]"]},"thermalPower":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[47]"],"fuel":["result.pages[6].items[324]","result.pages[6].items[326]","result.pages[6].items[328]","result.pages[6].items[330]"],"fuelCondition":["result.pages[6].items[324]","result.pages[6].items[326]","result.pages[6].items[328]","result.pages[6].items[330]"],"unit":["result.pages[8].items[43]","result.pages[8].items[47]"]},"domain":"thermal_power","valuePaths":["result.pages[8].items[47]"]},"thermalTorque":{"contextPaths":{"component":["result.pages[8].items[33]"],"documentEdition":["result.pages[8].items[16]"],"engineSpeedRpm":["result.pages[8].items[53]"],"fuel":["result.pages[6].items[332]","result.pages[6].items[334]","result.pages[6].items[336]","result.pages[6].items[338]"],"fuelCondition":["result.pages[6].items[332]","result.pages[6].items[334]","result.pages[6].items[336]","result.pages[6].items[338]"],"unit":["result.pages[8].items[49]","result.pages[8].items[53]"]},"domain":"thermal_torque","valuePaths":["result.pages[8].items[53]"]},"wheelbase":{"contextPaths":{"documentEdition":["result.pages[8].items[16]"],"unit":["result.pages[8].items[163]","result.pages[8].items[165]"]},"domain":"wheelbase","valuePaths":["result.pages[8].items[165]"]}}}],"candidateSha256":["52a73215f301c33ef024c1301993e95a98e714df855fb33d7d8b901bce69ca4c","0d1426202c9f7797d50b70e78b2bf9999ba8a5c204b24da6fdbb83726735abb3","2feead0f38a9372503bef3f3ab7111ac5ff26fb6a7aea1ee5fac982c40da27d7","5cb94b71d99584c612960bb077b26475daa0c586a21b8a665905111ff951c553"],"canonicalResultSha256":"84976d4c06b56f91dcb236c386b6e69d03913503aef770322146cd2999bff973","descriptorSha256":"b3f70ee815f5e5da9d0715a12e6878e0ddf782e2719e91ecf8840f0ebf0b2437","outputSha256":"706128f48869c7d799079b564d7076154ff04b4751870484c2e801b5bd2d2f26","reportSha256":"69b007c6f8676ead4fa6c293754fc428a320b8760e693015bd47a5453c3f4c89"}$json$::jsonb
$map$;

CREATE FUNCTION catalogo_ops.silver_toyota_layout(adapter jsonb, descriptor_hash text, report jsonb,
 child bronze.artifacts, derived bronze.artifacts) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE entry jsonb:=catalogo_ops.silver_toyota_entry(); spec jsonb:=adapter#>'{contract,source}';
 response bronze.artifacts; bridge bronze.firecrawl_pdf_derivations; intent bronze.acquisition_intents; acquisition bronze.acquisitions;
 target bronze.sources; provider bronze.sources; c jsonb; a jsonb; expected_manifest jsonb; initial bronze.acquisition_intents;
BEGIN
 IF descriptor_hash IS DISTINCT FROM entry->>'descriptorSha256'
   OR catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(adapter->'contract')) IS DISTINCT FROM descriptor_hash
   OR adapter IS DISTINCT FROM jsonb_build_object('name','toyota-firecrawl-pdf-candidates','version','1','contract',adapter->'contract')
   OR catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(report)) IS DISTINCT FROM entry->>'reportSha256' THEN
   RAISE EXCEPTION 'TOYOTA_LAYOUT_INTEGRITY' USING ERRCODE='23514'; END IF;
 SELECT * INTO initial FROM bronze.acquisition_intents WHERE artifact_id=derived.parent_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'TOYOTA_SOURCE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
 -- The response task, run, attempt, reservation, both ordered sources and grant precede every Silver lock.
 PERFORM catalogo_ops.lock_response_authorization(initial.task_id,initial.run_id,initial.record->'context');
 SELECT * INTO intent FROM bronze.acquisition_intents WHERE artifact_id=derived.parent_id FOR SHARE;
 IF intent IS DISTINCT FROM initial THEN RAISE EXCEPTION 'TOYOTA_SOURCE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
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
   AND c->'target'=jsonb_build_object('sourceId',target.id,'sourceKey','toyota','url',spec->'targetUrl','usageTerms',target.terms)
   AND c->'provider'=jsonb_build_object('sourceId',provider.id,'sourceKey','firecrawl','url',spec->'endpoint','usageTerms',provider.terms)
   AND target.kind='manufacturer' AND target.source_key='toyota' AND target.id::text=spec->>'targetSourceId'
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
   RAISE EXCEPTION 'TOYOTA_SOURCE_CHAIN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM catalogo_ops.runs WHERE id=derived.run_id AND operation='extract' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TOYOTA_SOURCE_RUN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM catalogo_ops.runs WHERE id=child.run_id AND operation='extract' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TOYOTA_SOURCE_RUN_INVALID' USING ERRCODE='23514'; END IF;
 RETURN entry;
END $$;

-- Build every value, identity and context proof under the already locked Toyota source chain.
CREATE FUNCTION catalogo_ops.silver_toyota_evidence(child uuid, paths jsonb, requested jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE hex text; evidence_id uuid; wanted_locator text;
BEGIN
 IF jsonb_typeof(paths) IS DISTINCT FROM 'array' OR jsonb_array_length(paths) NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 wanted_locator:=catalogo_ops.silver_canonical_json(paths);
 hex:=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(jsonb_build_array(child,paths)));
 evidence_id:=(substr(hex,1,8)||'-'||substr(hex,9,4)||'-5'||substr(hex,14,3)||'-a'||substr(hex,18,3)||'-'||substr(hex,21,12))::uuid;
 IF requested IS NOT NULL AND requested IS DISTINCT FROM jsonb_build_array(evidence_id) THEN RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator) VALUES(evidence_id,child,'json_path',wanted_locator) ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM bronze.evidence e WHERE e.id=evidence_id AND e.artifact_id=child AND e.locator_kind='json_path' AND e.locator=wanted_locator) THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 RETURN evidence_id;
END $$;


CREATE FUNCTION catalogo_ops.persist_toyota_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,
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
 entry:=catalogo_ops.silver_toyota_layout(ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',output-'candidates',child,original);
 IF ident IS DISTINCT FROM jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id::text,'extractionArtifactSha256',child.sha256,
     'canonicalResultSha256',entry->>'canonicalResultSha256','adapterDescriptor',ident->'adapterDescriptor','layoutDescriptorSha256',entry->>'descriptorSha256')
   OR p_identity IS DISTINCT FROM catalogo_ops.silver_canonical_json(ident) OR p_output IS DISTINCT FROM catalogo_ops.silver_canonical_json(output)
   OR catalogo_ops.silver_sha256(p_output) IS DISTINCT FROM entry->>'outputSha256'
   OR jsonb_typeof(p_candidate_texts) IS DISTINCT FROM 'array'
   OR jsonb_array_length(p_candidate_texts) IS DISTINCT FROM jsonb_array_length(entry->'candidateSha256') THEN
   RAISE EXCEPTION 'TOYOTA_BATCH_INTEGRITY' USING ERRCODE='23514'; END IF;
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
   IF NOT FOUND THEN RAISE EXCEPTION 'TOYOTA_BATCH_RUN_INVALID' USING ERRCODE='23514'; END IF;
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

-- Match the installed host z.uuid() and ECMAScript String.trim(), including
-- nil/max UUIDs and UTF-16 length limits, without coercing JSON scalars.
CREATE FUNCTION catalogo_ops.silver_toyota_uuid(value jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_typeof(value)='string' AND length(value#>>'{}')=36 AND value#>>'{}' ~
 '^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|[0]{8}-[0]{4}-[0]{4}-[0]{4}-[0]{12}|[f]{8}-[f]{4}-[f]{4}-[f]{4}-[f]{12})$'
$$;
CREATE FUNCTION catalogo_ops.silver_toyota_text(value jsonb,max_length integer) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_typeof(value)='string'
  AND length(trimmed)+length(regexp_replace(trimmed,U&'[^\+010000-\+10FFFF]','','g')) BETWEEN 1 AND max_length
 FROM (SELECT btrim(value#>>'{}',U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') AS trimmed) t
$$;

CREATE FUNCTION catalogo_ops.apply_toyota_silver_review(p_request text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
#variable_conflict use_variable
DECLARE req jsonb; request_hash text; candidate silver.candidates; batch silver.candidate_batches; child bronze.artifacts; original bronze.artifacts;
 entry jsonb; block jsonb; identity jsonb; attrs jsonb; family silver.families; vehicle silver.vehicles;
 existing catalogo_ops.silver_reviews; head catalogo_ops.silver_reviews; expected_identity jsonb; review_id uuid;
 subject_id uuid; family_id uuid; prior_subject uuid; lock_id uuid; field_request jsonb; field_key text; decision text;
 proof record; source_field jsonb; field_map jsonb; field_context jsonb; ctx_id uuid; ev_id uuid; observation_id uuid; result_ids jsonb:='[]'; observed_count integer:=0;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'SILVER_REVIEW_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
   RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_request IS NULL OR octet_length(p_request)>1048576 THEN RAISE EXCEPTION 'SILVER_REQUEST_LIMIT' USING ERRCODE='23514'; END IF;
 req:=p_request::jsonb; request_hash:=catalogo_ops.silver_sha256(p_request);
 PERFORM catalogo_ops.silver_require_keys(req,ARRAY['reviewKey','candidateId','candidateSha256','policyVersion','expectedPreviousReviewId','action','reason','identity','fields']);
 IF (p_request=catalogo_ops.silver_canonical_json(req) AND req->>'policyVersion'='toyota-technical-pdf-v1'
   AND req->>'action' IN ('defer','reject','approve_fields') AND catalogo_ops.silver_toyota_text(req->'reason',4000)
   AND catalogo_ops.silver_toyota_text(req->'reviewKey',200)
   AND catalogo_ops.silver_toyota_uuid(req->'candidateId') AND jsonb_typeof(req->'candidateSha256')='string'
   AND (req->'expectedPreviousReviewId'='null'::jsonb OR catalogo_ops.silver_toyota_uuid(req->'expectedPreviousReviewId')) AND jsonb_typeof(req->'fields')='array'
   AND jsonb_array_length(req->'fields')<=129 AND (req->>'action'='approve_fields')=(jsonb_typeof(req->'identity')='object')
   AND jsonb_typeof(req->'identity') IN ('object','null')) IS DISTINCT FROM true OR EXISTS(
   SELECT 1 FROM jsonb_array_elements(req->'fields') f GROUP BY f->>'sourceFieldKey' HAVING count(*)>1) THEN
   RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
 SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid;
 SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
 SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
 entry:=catalogo_ops.silver_toyota_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,child,original);
 expected_identity:=jsonb_build_object('stagingContractVersion',1,'extractionArtifactId',child.id,'extractionArtifactSha256',child.sha256,
  'canonicalResultSha256',entry->>'canonicalResultSha256','adapterDescriptor',batch.adapter_descriptor,'layoutDescriptorSha256',entry->>'descriptorSha256');
 PERFORM 1 FROM catalogo_ops.runs WHERE id=batch.run_id AND operation='normalize' AND status<>'cancelled' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TOYOTA_BATCH_RUN_INVALID' USING ERRCODE='23514'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(req->>'reviewKey',743925));
 SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid FOR UPDATE;
 block:=entry->'blocks'->candidate.ordinal;
 IF (batch.identity=expected_identity AND batch.batch_key=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(expected_identity))
   AND batch.output_sha256=entry->>'outputSha256' AND batch.canonical_result_sha256=entry->>'canonicalResultSha256'
   AND batch.candidate_count=4 AND candidate.ordinal BETWEEN 0 AND 3 AND candidate.candidate_sha256=req->>'candidateSha256'
   AND candidate.candidate_sha256=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(candidate.payload))
   AND candidate.candidate_sha256=entry->'candidateSha256'->>candidate.ordinal
   AND candidate.locator=candidate.payload->'locator' AND candidate.source_candidate_key=candidate.payload->>'id'
   AND candidate.locator->>'blockId'=block->>'blockId') IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'CANDIDATE_INTEGRITY' USING ERRCODE='23514'; END IF;
 SELECT * INTO existing FROM catalogo_ops.silver_reviews WHERE review_key=req->>'reviewKey';
 IF FOUND THEN
   IF existing.request IS DISTINCT FROM req OR existing.proposal_sha256 IS DISTINCT FROM request_hash OR existing.candidate_id<>candidate.id THEN
    RAISE EXCEPTION 'SILVER_REVIEW_CONFLICT' USING ERRCODE='23514'; END IF;
   SELECT coalesce(jsonb_agg(f.observation_id ORDER BY f.source_field_key) FILTER(WHERE f.observation_id IS NOT NULL),'[]') INTO result_ids
    FROM catalogo_ops.silver_review_fields f WHERE f.review_id=existing.id;
   RETURN jsonb_build_object('reviewId',existing.id,'reused',true,'observationIds',result_ids);
 END IF;
 SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
 IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
 identity:=nullif(req->'identity','null');
 IF identity IS NOT NULL THEN
   PERFORM catalogo_ops.silver_require_keys(identity,ARRAY['vehicleId','familyId','expectedVehicle','expectedFamily','attributes','evidence','reason']);
   attrs:=identity->'attributes';
   IF attrs IS DISTINCT FROM candidate.payload->'proposedIdentity' OR catalogo_ops.silver_toyota_text(identity->'reason',4000) IS DISTINCT FROM true
    OR catalogo_ops.silver_toyota_uuid(identity->'vehicleId') IS DISTINCT FROM true
    OR catalogo_ops.silver_toyota_uuid(identity->'familyId') IS DISTINCT FROM true OR jsonb_typeof(identity->'evidence') IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
   PERFORM catalogo_ops.silver_require_keys(identity->'evidence',ARRAY(SELECT jsonb_object_keys(block->'identityPaths')));
   PERFORM pg_advisory_xact_lock(hashtextextended(batch.batch_key,743926));
   IF EXISTS(SELECT 1 FROM catalogo_ops.silver_reviews r JOIN silver.candidates s ON s.id=r.candidate_id
     WHERE s.batch_id=batch.id AND r.subject_id IS NOT NULL AND (r.identity_snapshot->>'familyId' IS DISTINCT FROM identity->>'familyId'
       OR (s.id<>candidate.id AND r.subject_id=(identity->>'vehicleId')::uuid))) THEN
    RAISE EXCEPTION 'SILVER_IDENTITY_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
   FOR proof IN SELECT key,value FROM jsonb_each(block->'identityPaths') ORDER BY key LOOP
    PERFORM catalogo_ops.silver_toyota_evidence(child.id,proof.value,identity->'evidence'->proof.key);
   END LOOP;
    subject_id:=(identity->>'vehicleId')::uuid; family_id:=(identity->>'familyId')::uuid;
    IF subject_id IS NULL OR family_id IS NULL OR subject_id=family_id THEN RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR lock_id IN SELECT id FROM unnest(ARRAY[subject_id,family_id]) id ORDER BY id LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(lock_id::text,743924));
    END LOOP;
    PERFORM 1 FROM silver.subjects s WHERE s.id IN (subject_id,family_id) ORDER BY s.id FOR UPDATE;
    SELECT * INTO vehicle FROM silver.vehicles WHERE id=subject_id FOR UPDATE;
    SELECT * INTO family FROM silver.families WHERE id=family_id FOR UPDATE;
    IF (CASE WHEN vehicle.id IS NULL THEN 'null'::jsonb ELSE to_jsonb(vehicle) END) IS DISTINCT FROM identity->'expectedVehicle'
      OR (CASE WHEN family.id IS NULL THEN 'null'::jsonb ELSE to_jsonb(family) END) IS DISTINCT FROM identity->'expectedFamily' THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_STALE' USING ERRCODE='23514'; END IF;
    SELECT r.subject_id INTO prior_subject FROM catalogo_ops.silver_reviews r
      WHERE r.candidate_id=candidate.id AND r.subject_id IS NOT NULL ORDER BY sequence DESC LIMIT 1;
    IF prior_subject IS NOT NULL AND prior_subject<>subject_id THEN RAISE EXCEPTION 'SILVER_IDENTITY_REMAP_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    IF vehicle.generation_id IS NOT NULL THEN RAISE EXCEPTION 'SILVER_IDENTITY_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    IF family.resolution_state='resolved' AND (family.brand_name IS DISTINCT FROM attrs->>'brandName' OR family.name IS DISTINCT FROM attrs->>'familyName') THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
    IF vehicle.resolution_state='resolved' AND
      jsonb_build_object('familyId',vehicle.family_id,'versionName',vehicle.version_name,'modelYear',vehicle.model_year,
        'manufactureYear',vehicle.manufacture_year,'powertrain',vehicle.powertrain,'engineName',vehicle.engine_name,
        'transmission',vehicle.transmission,'market',vehicle.market)
      IS DISTINCT FROM (attrs-'brandName'-'familyName') || jsonb_build_object('familyId',family_id) THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
    IF family.id IS NULL THEN
      INSERT INTO silver.subjects(id,kind) VALUES(family_id,'family');
      INSERT INTO silver.families(id) VALUES(family_id);
    ELSIF family.resolution_state NOT IN ('pending','resolved') THEN RAISE EXCEPTION 'SILVER_IDENTITY_AMBIGUOUS' USING ERRCODE='23514'; END IF;
    UPDATE silver.families SET brand_name=attrs->>'brandName',name=attrs->>'familyName',resolution_state='resolved',
      identity_evidence_id=(identity#>>'{evidence,brandName,0}')::uuid WHERE id=family_id AND resolution_state='pending';
    IF vehicle.id IS NULL THEN
      INSERT INTO silver.subjects(id,kind) VALUES(subject_id,'vehicle');
      INSERT INTO silver.vehicles(id) VALUES(subject_id);
    ELSIF vehicle.resolution_state NOT IN ('pending','resolved') THEN RAISE EXCEPTION 'SILVER_IDENTITY_AMBIGUOUS' USING ERRCODE='23514'; END IF;
    UPDATE silver.vehicles SET family_id=family_id,version_name=attrs->>'versionName',
      model_year=(attrs->>'modelYear')::smallint,manufacture_year=(attrs->>'manufactureYear')::smallint,
      powertrain=attrs->>'powertrain',engine_name=attrs->>'engineName',transmission=attrs->>'transmission',market=attrs->>'market',
      resolution_state='resolved',identity_evidence_id=(identity#>>'{evidence,modelYear,0}')::uuid
      WHERE id=subject_id AND resolution_state='pending';
 END IF;
 INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,policy_version,identity_snapshot,subject_id,reason,request)
 VALUES(req->>'reviewKey',candidate.id,coalesce(head.sequence,0)+1,head.id,req->>'action',request_hash,req->>'policyVersion',identity,subject_id,req->>'reason',req)
 RETURNING id INTO review_id;
 FOR field_request IN SELECT value FROM jsonb_array_elements(req->'fields') ORDER BY value->>'sourceFieldKey' LOOP
  field_key:=field_request->>'sourceFieldKey'; decision:=field_request->>'decision'; source_field:=candidate.payload->'fields'->field_key;
  IF source_field IS NULL OR (jsonb_typeof(field_request->'sourceFieldKey')='string'
   AND catalogo_ops.silver_toyota_text(field_request->'reason',4000) AND decision IN ('defer','reject','approve')) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
  IF decision IN ('defer','reject') THEN
   PERFORM catalogo_ops.silver_require_keys(field_request,ARRAY['sourceFieldKey','decision','reason']);
   INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason) VALUES(review_id,field_key,decision,field_request->>'reason');
   CONTINUE;
  END IF;
  PERFORM catalogo_ops.silver_require_keys(field_request,ARRAY['sourceFieldKey','decision','reason','state','value','context','contextEvidence','comparedObservationIds']);
  field_map:=block->'numeric'->field_key; field_context:=source_field->'context';
  IF (identity IS NOT NULL AND field_map IS NOT NULL AND req->>'action'='approve_fields' AND field_request->>'state'='confirmed'
    AND field_request->'context'=field_context AND jsonb_typeof(field_request->'contextEvidence')='object'
    AND field_request->'comparedObservationIds'='[]'::jsonb AND source_field->>'promotion'='numeric'
    AND source_field->>'domain'=field_map->>'domain' AND source_field->>'readingState'='parsed' AND source_field->'diagnostics'='[]'::jsonb
    AND field_request->'value'=source_field->'value' AND jsonb_typeof(field_request->'value')='string'
    AND field_request->>'value' ~ '^[0-9]+([.][0-9]+)?$' AND (source_field->>'value')::numeric>0) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.silver_require_keys(field_request->'contextEvidence',ARRAY(SELECT jsonb_object_keys(field_map->'contextPaths')));
  FOR proof IN SELECT key,value FROM jsonb_each(field_map->'contextPaths') ORDER BY key LOOP
   PERFORM catalogo_ops.silver_toyota_evidence(child.id,proof.value,field_request->'contextEvidence'->proof.key);
  END LOOP;
  IF EXISTS(SELECT 1 FROM catalogo_ops.silver_review_fields f JOIN catalogo_ops.silver_reviews r ON r.id=f.review_id
   WHERE r.candidate_id=candidate.id AND f.source_field_key=field_key AND f.observation_id IS NOT NULL) THEN
   RAISE EXCEPTION 'SILVER_DUPLICATE_APPROVAL' USING ERRCODE='23514'; END IF;
  ev_id:=catalogo_ops.silver_toyota_evidence(child.id,field_map->'valuePaths',NULL);
  INSERT INTO silver.contexts(unit,fuel,scenario,cycle,mode,qualifiers)
   VALUES(field_context->>'unit',field_context->>'fuel',field_context->>'scenario',field_context->>'cycle',field_context->>'mode',
    field_context->'qualifiers'||jsonb_build_object('_candidateId',candidate.id,'_sourceFieldKey',field_key)) RETURNING id INTO ctx_id;
  INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id,run_id)
   VALUES(subject_id,field_map->>'domain',ctx_id,'confirmed',source_field,source_field->'value',ev_id,batch.run_id) RETURNING id INTO observation_id;
  INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason,domain_field,intended_state,context_id,evidence_id,observation_id,context_evidence)
   VALUES(review_id,field_key,'approve',field_request->>'reason',field_map->>'domain','confirmed',ctx_id,ev_id,observation_id,field_request->'contextEvidence');
  result_ids:=result_ids||jsonb_build_array(observation_id); observed_count:=observed_count+1;
 END LOOP;
 IF identity IS NOT NULL AND observed_count=0 THEN RAISE EXCEPTION 'SILVER_EMPTY_APPROVAL' USING ERRCODE='23514'; END IF;
 RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds',result_ids);
END $$;


REVOKE ALL ON FUNCTION catalogo_ops.silver_toyota_uuid(jsonb),catalogo_ops.silver_toyota_text(jsonb,integer),
 catalogo_ops.silver_toyota_entry(),catalogo_ops.silver_toyota_layout(jsonb,text,jsonb,bronze.artifacts,bronze.artifacts),
 catalogo_ops.silver_toyota_evidence(uuid,jsonb,jsonb),catalogo_ops.persist_toyota_candidate_batch(uuid,uuid,uuid,text,text,jsonb),
 catalogo_ops.apply_toyota_silver_review(text) FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;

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
 IF req->>'policyVersion'='toyota-technical-pdf-v1' THEN
  RETURN catalogo_ops.apply_toyota_silver_review(p_request);
 END IF;
 SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid;
 SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
 SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
 SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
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
