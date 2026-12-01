-- Four previously received conversions, kept in private quarantine. No official
-- parent or right of redistribution is inferred from this operational retention.
ALTER TABLE bronze.artifacts DROP CONSTRAINT artifacts_kind_check;
ALTER TABLE bronze.artifacts ADD CONSTRAINT artifacts_kind_check CHECK
 (kind IN ('original','derived','response','extraction','ocr','legacy_snapshot','local_submission'));
ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check CHECK
 (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1','inmetro-local-xlsx-review-v1'));

CREATE TABLE bronze.local_submission_manifests (
 artifact_id uuid PRIMARY KEY REFERENCES bronze.artifacts ON DELETE RESTRICT,
 manifest jsonb NOT NULL CHECK(jsonb_typeof(manifest)='object')
);
ALTER TABLE bronze.local_submission_manifests ENABLE ROW LEVEL SECURITY;
CREATE POLICY local_submission_read ON bronze.local_submission_manifests FOR SELECT TO catalogo_ingest,catalogo_reviewer USING(true);
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON bronze.local_submission_manifests
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.reject_mutation();
REVOKE ALL ON bronze.local_submission_manifests FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer;
GRANT SELECT ON bronze.local_submission_manifests TO catalogo_ingest,catalogo_reviewer;

CREATE FUNCTION catalogo_ops.local_workbook_descriptor() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $descriptor$
 SELECT '{"schemaVersion":1,"id":"inmetro-local-workbooks-v1","parser":{"name":"sheetjs","version":"0.20.3","imageId":"sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce"},"layoutFileSha256":"6513b6858dc44e19b3ef7625f66bf2f3c9bcd73a50d374d8f5ebd0e19dd6e797","layout":{"schemaVersion":1,"layoutId":"inmetro-local-converted-28-v1","scope":"row_candidates_only","headerRow":1,"headerMatch":"exact_ordered_values","columns":[{"column":1,"header":"Categoria","field":"categoryLabel","kind":"text"},{"column":2,"header":"Marca","field":"brandLabel","kind":"text"},{"column":3,"header":"Modelo","field":"modelLabel","kind":"text"},{"column":4,"header":"Versão","field":"versionLabel","kind":"text"},{"column":5,"header":"Motor","field":"engineLabel","kind":"text"},{"column":6,"header":"Tipo Propulsão","field":"propulsionLabel","kind":"declared_label"},{"column":7,"header":"Transmissão","field":"transmissionLabel","kind":"declared_code"},{"column":8,"header":"Ar Cond.","field":"airConditioningCode","kind":"declared_code"},{"column":9,"header":"Direção","field":"steeringCode","kind":"declared_code"},{"column":10,"header":"Combustível","field":"fuelCode","kind":"declared_code"},{"column":11,"header":"NMOG+NOx","field":"nmogNox","kind":"number","unit":null},{"column":12,"header":"CO","field":"co","kind":"number","unit":null},{"column":13,"header":"NOx","field":"nox","kind":"number","unit":null},{"column":14,"header":"Redução Relativa","field":"relativeReductionLabel","kind":"text"},{"column":15,"header":"CO2 fóssil 1","field":"fossilCo2Slot1","kind":"number","unit":null,"fuel":null},{"column":16,"header":"CO2 fóssil 2","field":"fossilCo2Slot2","kind":"number","unit":null,"fuel":null},{"column":17,"header":"CO2e fóssil","field":"fossilCo2e","kind":"number","unit":null,"fuel":null},{"column":18,"header":"Cidade km/l","field":"consumptionSlot1City","kind":"number","unit":"km/l","scenario":"city","fuel":null},{"column":19,"header":"Estrada km/l","field":"consumptionSlot1Highway","kind":"number","unit":"km/l","scenario":"highway","fuel":null},{"column":20,"header":"Cidade km/l 2","field":"consumptionSlot2City","kind":"number","unit":"km/l","scenario":"city","fuel":null},{"column":21,"header":"Estrada km/l 2","field":"consumptionSlot2Highway","kind":"number","unit":"km/l","scenario":"highway","fuel":null},{"column":22,"header":"Cidade km/le","field":"equivalentConsumptionCity","kind":"number","unit":"km/le","scenario":"city","fuel":null},{"column":23,"header":"Estrada km/le","field":"equivalentConsumptionHighway","kind":"number","unit":"km/le","scenario":"highway","fuel":null},{"column":24,"header":"Consumo Energético MJ/km","field":"energyConsumption","kind":"number","unit":"MJ/km","fuel":null},{"column":25,"header":"Autonomia Elétrica km","field":"electricRange","kind":"number","unit":"km","mode":"electric"},{"column":26,"header":"Classificação Relativa","field":"relativeClassLabel","kind":"text"},{"column":27,"header":"Classificação Geral","field":"generalClassLabel","kind":"text"},{"column":28,"header":"Selo CONPET","field":"conpetLabel","kind":"declared_label"}],"propulsionDeclaredLabels":{"Elétrico":"electric","ELÉTRICO":"electric","Combustão":"combustion","Híbrido":"hybrid_unspecified","Hibrido":"hybrid_unspecified","Plug-in":"plug_in_unspecified","Plug-In":"plug_in_unspecified"},"observedFuelCodes":["E","F","G","D"],"observedTransmissionLabels":["A","A-","A-1","A-2","A-3","A-4","A-5","A-6","A-7","A-8","A-9","A-10","A - 4","A - 6","A - 8","Automática (A)","AT","M","MT","M-5","M-6","M - 5","CVT","CVT-7","eCVT","DCT","DCT-6","DCT-7","DCT-8","DCT - 7","DHT","DHT-2","DHT - 2","N.A.","--"],"unresolvedMarkerTokens":["\\","ND","-","--","N.A.","_"],"numericStringPattern":"^[+-]?[0-9]+(?:[.,][0-9]+)?$","defaults":{"fuel":null,"cycle":null,"mode":null,"scenario":null,"modelYear":null,"publicationStatus":"pending_review"},"sources":[{"filename":"Tabela_PBEV_2023_convertida.xlsx","sha256":"584ce92296f5650409dc6225af0d48b11130da7ffcb06a5f3faddee41db8ff3c","sheetIndex":0,"sheet":"Sheet1","dataRows":952,"presentCells":26655,"absentCellsWithinRange":29,"stubCells":0},{"filename":"Tabela_PBEV_2024_convertida.xlsx","sha256":"107191f4a2d541be4cf9a1774887b67c646947e8983c286dc68de002ac790a4d","sheetIndex":0,"sheet":"Sheet1","dataRows":1193,"presentCells":33432,"absentCellsWithinRange":0,"stubCells":54},{"filename":"Tabela_PBEV_2025_convertida.xlsx","sha256":"7c6c433076fc19ccb0704a89a3cd567e8c469a02a5860b6ab280275b01179164","sheetIndex":0,"sheet":"Sheet1","dataRows":893,"presentCells":25032,"absentCellsWithinRange":0,"stubCells":41},{"filename":"Tabela_PBEV_2026_convertida.xlsx","sha256":"ded426f7bebaceec401df20d5e6f24b64769a15dfc31f7524ee92edf3e3d8d7b","sheetIndex":0,"sheet":"Tabela","dataRows":761,"presentCells":21313,"absentCellsWithinRange":23,"stubCells":0}]},"entries":[{"manifest":{"originalFilename":"Tabela_PBEV_2023_convertida.xlsx","sha256":"584ce92296f5650409dc6225af0d48b11130da7ffcb06a5f3faddee41db8ff3c","byteLength":106979,"rawFile":"584ce92296f5650409dc6225af0d48b11130da7ffcb06a5f3faddee41db8ff3c-607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce.json","imageId":"sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce","kind":"derived","provenanceStatus":"incomplete","parentArtifactId":null,"declaredEditionLabel":"2023","modelYear":null,"sheets":[{"name":"Sheet1","cells":26655}]},"rawJsonSha256":"91219289fdd717505dbad26fb3baca64779543868e9a9812bda66d378c690c47","rawJsonBytes":3779779,"canonicalResultSha256":"a99335b2208cf996e6a52b9d9b8bb716bed3aad2813bbff535d2554e7d4c8156","adapterOutputSha256":"b9207fea4af8ef3ee6c043cb90b235cab5862e2b89cfc236fb72b01812fd6273","adapterOutputBytes":31344263,"canonicalOutputSha256":"e6b99679297fdd4224ea8d189c0ed635e712bf9407dd0ac84777aecbd904adc4","candidateCount":952},{"manifest":{"originalFilename":"Tabela_PBEV_2024_convertida.xlsx","sha256":"107191f4a2d541be4cf9a1774887b67c646947e8983c286dc68de002ac790a4d","byteLength":140825,"rawFile":"107191f4a2d541be4cf9a1774887b67c646947e8983c286dc68de002ac790a4d-607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce.json","imageId":"sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce","kind":"derived","provenanceStatus":"incomplete","parentArtifactId":null,"declaredEditionLabel":"2024","modelYear":null,"sheets":[{"name":"Sheet1","cells":33432}]},"rawJsonSha256":"a9b997aea6ebc3f3509edfb0cadc2c930a5fb98ef57704271658c67978bb60af","rawJsonBytes":4749921,"canonicalResultSha256":"6c8b4c65db748d48b4900c93cfdce831e7fd17d4c45e77ef0ca75cf764e52ef9","adapterOutputSha256":"250082aa53e77c4107c38d8ba5b8dac15e25468b77615fee44edc75abf9483af","adapterOutputBytes":39310308,"canonicalOutputSha256":"b0c6a158579b10991167b01948a78f7025b81d046d6fb7ed384e3ae304348fc6","candidateCount":1193},{"manifest":{"originalFilename":"Tabela_PBEV_2025_convertida.xlsx","sha256":"7c6c433076fc19ccb0704a89a3cd567e8c469a02a5860b6ab280275b01179164","byteLength":107509,"rawFile":"7c6c433076fc19ccb0704a89a3cd567e8c469a02a5860b6ab280275b01179164-607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce.json","imageId":"sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce","kind":"derived","provenanceStatus":"incomplete","parentArtifactId":null,"declaredEditionLabel":"2025","modelYear":null,"sheets":[{"name":"Sheet1","cells":25032}]},"rawJsonSha256":"1c3287e143baf853aa559a05c7646ded9ea6ad69ff5cd6b19ac1c16e7aca50e3","rawJsonBytes":3543773,"canonicalResultSha256":"c96391784cc4f5e8bdaad6e31d2b54eb01c7bb968ee056c32b523a64776c6dfe","adapterOutputSha256":"0b464500327d8b3493ba66f8d2220f20449a1f8777de7bea1d40c3bc054bef21","adapterOutputBytes":29409204,"canonicalOutputSha256":"0bacbca3a011345682f021ea3171ee98d44e51c36a1047f2a61d7572c3649b39","candidateCount":893},{"manifest":{"originalFilename":"Tabela_PBEV_2026_convertida.xlsx","sha256":"ded426f7bebaceec401df20d5e6f24b64769a15dfc31f7524ee92edf3e3d8d7b","byteLength":107992,"rawFile":"ded426f7bebaceec401df20d5e6f24b64769a15dfc31f7524ee92edf3e3d8d7b-607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce.json","imageId":"sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce","kind":"derived","provenanceStatus":"incomplete","parentArtifactId":null,"declaredEditionLabel":"2026","modelYear":null,"sheets":[{"name":"Tabela","cells":21313}]},"rawJsonSha256":"d09ff7784731c764d794a65844a4916d86323a795beb5a46af9fbc6da1cb2c8b","rawJsonBytes":3016468,"canonicalResultSha256":"9d54d811cbf9cabc8978520bbd4c44abc590124e0f06522466c4003a6311baa8","adapterOutputSha256":"f36bf79203bf74b8ea92a51e7004b5217f7b09f7abdae2adc4bd93e87db07231","adapterOutputBytes":25057483,"canonicalOutputSha256":"24439f83e524cd10a4a4ed446163575f44f1c16307ffcbf546a0f3dbe921c719","candidateCount":761}]}'::jsonb
$descriptor$;
CREATE FUNCTION catalogo_ops.local_workbook_terms() RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'Retenção privada operacional limitada aos quatro XLSX convertidos já recebidos e aceitos no plano oficial WE Electric em 2026-10-27 e aos seus resultados aprovados. Procedência oficial incompleta; não constitui licença INMETRO/fabricante nem autorização de redistribuição. Uso restrito a staging e revisão defer/reject; vedados publicação e complemento de evidência.'::text
$$;
CREATE FUNCTION catalogo_ops.local_workbook_entry(sha text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE entry jsonb;
BEGIN
 SELECT v INTO entry FROM jsonb_array_elements(catalogo_ops.local_workbook_descriptor()->'entries') v WHERE v#>>'{manifest,sha256}'=sha;
 IF entry IS NULL THEN RAISE EXCEPTION 'LOCAL_WORKBOOK_NOT_APPROVED' USING ERRCODE='23514'; END IF;
 RETURN entry;
END $$;
CREATE FUNCTION catalogo_ops.local_workbook_manifest(entry jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('schemaVersion',1,'descriptorSha256','41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea',
 'declaredKind','derived','officialParentArtifactId',NULL,'provenanceStatus','incomplete',
 'receivedFilename',entry#>>'{manifest,originalFilename}','inputSha256',entry#>>'{manifest,sha256}',
 'byteLength',entry#>'{manifest,byteLength}','rawJsonSha256',entry->>'rawJsonSha256','rawJsonBytes',entry->'rawJsonBytes','historicalManifest',entry->'manifest')
$$;
-- Quarantine follows every ancestor and every artifact from its source, including
-- an artifact falsely labelled original. Ordinary authorized complements survive.
CREATE FUNCTION catalogo_ops.local_workbook_quarantined(artifact uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 WITH RECURSIVE lineage AS (
 SELECT id,parent_id,source_id,kind FROM bronze.artifacts WHERE id=artifact
 UNION SELECT a.id,a.parent_id,a.source_id,a.kind FROM bronze.artifacts a JOIN lineage l ON a.id=l.parent_id)
 SELECT EXISTS(SELECT 1 FROM lineage l JOIN bronze.sources s ON s.id=l.source_id
 WHERE l.kind='local_submission' OR s.source_key='inmetro-local-converted-quarantine-v1'
 OR EXISTS(SELECT 1 FROM bronze.artifacts q WHERE q.source_id=l.source_id AND q.kind='local_submission'))
$$;
CREATE FUNCTION catalogo_ops.local_workbook_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a bronze.artifacts; entry jsonb; source bronze.sources; m jsonb;
BEGIN
 IF TG_TABLE_NAME='local_submission_manifests' THEN SELECT * INTO a FROM bronze.artifacts WHERE id=NEW.artifact_id;
 ELSE a:=NEW; END IF;
 IF a.kind='local_submission' THEN
   entry:=catalogo_ops.local_workbook_entry(a.sha256);
   SELECT * INTO source FROM bronze.sources WHERE id=a.source_id;
   SELECT manifest INTO m FROM bronze.local_submission_manifests WHERE artifact_id=a.id;
   IF (a.parent_id IS NULL AND a.provenance_status='incomplete' AND source.kind='local'
     AND source.source_key='inmetro-local-converted-quarantine-v1' AND a.usage_terms=catalogo_ops.local_workbook_terms()
     AND a.byte_length=(entry#>>'{manifest,byteLength}')::bigint AND a.media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
     AND a.source_url IS NULL AND a.document_date IS NULL AND a.published_at IS NULL
     AND a.edition=entry#>>'{manifest,declaredEditionLabel}' AND a.storage_bucket='catalogo-artifacts'
     AND a.storage_path='local-submissions/'||a.source_id||'/'||a.sha256||'/received.xlsx'
     AND m=catalogo_ops.local_workbook_manifest(entry)) IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
 ELSIF TG_TABLE_NAME='local_submission_manifests' THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514';
 END IF;
 IF catalogo_ops.local_workbook_quarantined(a.id) AND a.provenance_status<>'incomplete' THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_PROVENANCE_PENDING' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER local_submission_integrity AFTER INSERT ON bronze.artifacts
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogo_ops.local_workbook_integrity();
CREATE CONSTRAINT TRIGGER local_manifest_integrity AFTER INSERT ON bronze.local_submission_manifests
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogo_ops.local_workbook_integrity();

-- Operational INSERT on bronze is inherited. A local extraction may only be
-- registered by the trusted table owner, as record_local_workbook does after
-- validating the complete canonical envelope. This invoker trigger intentionally
-- observes current_user, which changes within that SECURITY DEFINER function.
-- The local migration owns both table and registrar as postgres. It does not
-- attest that an object exists in Storage; byte/existence checks remain host I/O.
CREATE FUNCTION catalogo_ops.local_workbook_registration_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.kind='extraction' AND EXISTS(SELECT 1 FROM bronze.artifacts a WHERE a.id=NEW.parent_id AND a.kind='local_submission')
   AND current_user::text IS DISTINCT FROM (SELECT pg_get_userbyid(c.relowner) FROM pg_class c
     JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='bronze' AND c.relname='artifacts') THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER local_workbook_registration BEFORE INSERT ON bronze.artifacts
 FOR EACH ROW EXECUTE FUNCTION catalogo_ops.local_workbook_registration_guard();

CREATE FUNCTION catalogo_ops.local_workbook_guard(task_id uuid,attempt_id uuid,token uuid,payload jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE task catalogo_ops.tasks; attempt catalogo_ops.attempts; run catalogo_ops.runs;
 source bronze.sources; submission bronze.artifacts; entry jsonb; identity jsonb; expected jsonb; key text; op text;
BEGIN
 IF payload->>'format' IS DISTINCT FROM 'local_workbook' OR payload->>'descriptorSha256' IS DISTINCT FROM '41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea' THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_NOT_APPROVED' USING ERRCODE='23514'; END IF;
 SELECT * INTO source FROM bronze.sources WHERE source_key='inmetro-local-converted-quarantine-v1';
 IF (source.kind='local' AND source.retention_allowed AND source.terms=catalogo_ops.local_workbook_terms()) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'SOURCE_UNAUTHORIZED' USING ERRCODE='23514'; END IF;
 IF payload ? 'depositKey' THEN
   op:='acquire'; entry:=catalogo_ops.local_workbook_entry(payload->>'approvedSha256');
   identity:=jsonb_build_object('format','local_workbook','sourceId',source.id,'approvedSha256',entry#>>'{manifest,sha256}',
     'descriptorSha256','41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea');
   key:=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(identity)); expected:=identity||jsonb_build_object('depositKey',key);
 ELSE
   op:='extract'; entry:=catalogo_ops.local_workbook_entry(payload->>'inputSha256');
   SELECT * INTO submission FROM bronze.artifacts WHERE id=(payload->>'originalArtifactId')::uuid;
   IF (submission.kind='local_submission' AND submission.source_id=source.id AND submission.sha256=entry#>>'{manifest,sha256}'
     AND submission.usage_terms=source.terms AND submission.provenance_status='incomplete'
     AND EXISTS(SELECT 1 FROM bronze.local_submission_manifests WHERE artifact_id=submission.id AND manifest=catalogo_ops.local_workbook_manifest(entry))) IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
   identity:=jsonb_build_object('format','local_workbook','contractVersion',1,'originalArtifactId',submission.id,
     'inputSha256',submission.sha256,'descriptorSha256','41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea','rawJsonSha256',entry->>'rawJsonSha256');
   key:=catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(identity)); expected:=identity||jsonb_build_object('extractionKey',key);
 END IF;
 IF payload IS DISTINCT FROM expected THEN RAISE EXCEPTION 'LOCAL_WORKBOOK_NOT_APPROVED' USING ERRCODE='23514'; END IF;
 SELECT * INTO task FROM catalogo_ops.tasks WHERE id=task_id FOR UPDATE;
 SELECT * INTO attempt FROM catalogo_ops.attempts WHERE id=attempt_id FOR UPDATE;
 SELECT * INTO run FROM catalogo_ops.runs WHERE id=task.run_id FOR SHARE;
 IF (task.operation=op AND task.status='running' AND task.lease_token=token AND task.leased_until>clock_timestamp()
   AND task.payload=payload AND task.idempotency_key=key AND attempt.task_id=task.id AND attempt.attempt_number=task.attempt_count
   AND attempt.status='running' AND run.operation=op AND run.status IN ('pending','running')) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'EXTRACTION_LEASE_REJECTED' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.lock_acquisition_source(source.id,source.terms);
 RETURN run.id;
END $$;

CREATE FUNCTION catalogo_ops.record_local_workbook(task_id uuid,attempt_id uuid,token uuid,mode text,p_payload text,p_envelope text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='10s' AS $$
#variable_conflict use_variable
DECLARE payload jsonb; entry jsonb; run_id uuid; source bronze.sources; submission bronze.artifacts; child bronze.artifacts;
 raw bronze.artifacts; envelope jsonb; expected jsonb; base text; path text; key text; already boolean;
BEGIN
 IF NOT pg_has_role(session_user,'catalogo_ingest','MEMBER') THEN RAISE EXCEPTION 'CANDIDATE_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
 IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
 RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
 IF p_payload IS NULL OR octet_length(p_payload)>8192 OR mode NOT IN ('check','deposit','extraction') THEN
 RAISE EXCEPTION 'LOCAL_WORKBOOK_NOT_APPROVED' USING ERRCODE='23514'; END IF;
 payload:=p_payload::jsonb;
 run_id:=catalogo_ops.local_workbook_guard(task_id,attempt_id,token,payload);
 IF mode='check' THEN RETURN '{}'::jsonb; END IF;
 SELECT * INTO source FROM bronze.sources WHERE source_key='inmetro-local-converted-quarantine-v1';
 entry:=catalogo_ops.local_workbook_entry(coalesce(payload->>'approvedSha256',payload->>'inputSha256'));
 IF mode='deposit' THEN
   IF NOT payload ? 'depositKey' OR p_envelope IS NOT NULL THEN RAISE EXCEPTION 'LOCAL_WORKBOOK_NOT_APPROVED' USING ERRCODE='23514'; END IF;
   key:=payload->>'depositKey'; base:='local-submissions/'||source.id||'/'||(entry#>>'{manifest,sha256}'); path:=base||'/received.xlsx';
   PERFORM pg_advisory_xact_lock(hashtextextended(key,743926));
   SELECT * INTO submission FROM bronze.artifacts WHERE storage_path=path; already:=FOUND;
   IF NOT already THEN
     INSERT INTO bronze.artifacts(source_id,run_id,kind,sha256,storage_path,media_type,byte_length,edition,usage_terms,provenance_status)
      VALUES(source.id,run_id,'local_submission',entry#>>'{manifest,sha256}',path,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
       (entry#>>'{manifest,byteLength}')::bigint,entry#>>'{manifest,declaredEditionLabel}',source.terms,'incomplete') RETURNING * INTO submission;
     INSERT INTO bronze.local_submission_manifests VALUES(submission.id,catalogo_ops.local_workbook_manifest(entry));
   END IF;
   IF (submission.kind='local_submission' AND submission.sha256=entry#>>'{manifest,sha256}' AND submission.source_id=source.id
     AND submission.parent_id IS NULL AND submission.provenance_status='incomplete' AND submission.usage_terms=source.terms
     AND submission.byte_length=(entry#>>'{manifest,byteLength}')::bigint AND submission.storage_bucket='catalogo-artifacts'
     AND submission.media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' AND submission.storage_path=path
     AND submission.source_url IS NULL AND submission.document_date IS NULL AND submission.published_at IS NULL
     AND submission.edition=entry#>>'{manifest,declaredEditionLabel}' AND EXISTS(SELECT 1 FROM bronze.local_submission_manifests WHERE artifact_id=submission.id
       AND manifest=catalogo_ops.local_workbook_manifest(entry))) IS DISTINCT FROM true THEN RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
   path:=base||'/'||(entry->>'rawJsonSha256')||'.raw.json';
   SELECT * INTO raw FROM bronze.artifacts WHERE storage_path=path;
   IF NOT FOUND THEN
     INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_path,media_type,byte_length,edition,usage_terms,provenance_status)
     VALUES(source.id,run_id,'derived',submission.id,entry->>'rawJsonSha256',path,'application/json',(entry->>'rawJsonBytes')::bigint,
       submission.edition,source.terms,'incomplete') RETURNING * INTO raw;
   END IF;
   IF (raw.kind='derived' AND raw.source_id=source.id AND raw.parent_id=submission.id AND raw.sha256=entry->>'rawJsonSha256'
     AND raw.byte_length=(entry->>'rawJsonBytes')::bigint AND raw.provenance_status='incomplete' AND raw.usage_terms=source.terms
     AND raw.storage_bucket='catalogo-artifacts' AND raw.storage_path=path AND raw.media_type='application/json'
     AND raw.source_url IS NULL AND raw.document_date IS NULL AND raw.published_at IS NULL AND raw.edition=submission.edition) IS DISTINCT FROM true THEN
     RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
   PERFORM catalogo_ops.local_workbook_guard(task_id,attempt_id,token,payload);
   RETURN jsonb_build_object('id',submission.id,'artifactId',submission.id,'rawArtifactId',raw.id,'reused',already,'diagnosticCode','LOCAL_WORKBOOK_PROVENANCE_PENDING');
 END IF;
 IF payload ? 'depositKey' OR p_envelope IS NULL OR octet_length(p_envelope)>16777216 THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
 SELECT * INTO submission FROM bronze.artifacts WHERE id=(payload->>'originalArtifactId')::uuid;
 envelope:=p_envelope::jsonb; expected:=(payload-'extractionKey')||jsonb_build_object('result',envelope->'result');
 IF envelope IS DISTINCT FROM expected OR p_envelope<>catalogo_ops.silver_canonical_json(envelope)
   OR catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(envelope->'result'))<>entry->>'canonicalResultSha256' THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
 key:=payload->>'extractionKey'; path:='extractions/'||submission.id||'/'||key||'.json';
 PERFORM pg_advisory_xact_lock(hashtextextended(key,743922));
 SELECT * INTO child FROM bronze.artifacts WHERE storage_path=path; already:=FOUND;
 IF NOT already THEN
   INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_path,media_type,byte_length,edition,usage_terms,provenance_status)
   VALUES(source.id,run_id,'extraction',submission.id,catalogo_ops.silver_sha256(p_envelope),path,'application/json',octet_length(p_envelope),
    submission.edition,source.terms,'incomplete') RETURNING * INTO child;
 END IF;
 IF (child.kind='extraction' AND child.parent_id=submission.id AND child.source_id=source.id AND child.sha256=catalogo_ops.silver_sha256(p_envelope)
   AND child.byte_length=octet_length(p_envelope) AND child.usage_terms=source.terms AND child.provenance_status='incomplete'
   AND child.storage_bucket='catalogo-artifacts' AND child.storage_path=path AND child.media_type='application/json'
   AND child.source_url IS NULL AND child.document_date IS NULL AND child.published_at IS NULL AND child.edition=submission.edition) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'LOCAL_WORKBOOK_INTEGRITY' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.local_workbook_guard(task_id,attempt_id,token,payload);
 RETURN jsonb_build_object('id',child.id,'artifactId',child.id,'reused',already,'diagnosticCode','LOCAL_WORKBOOK_PROVENANCE_PENDING');
END $$;

-- Preserve installed PDF behavior behind private functions. Only dispatch entry
-- points retain operational execution grants; no role can call a bypass helper.
ALTER FUNCTION catalogo_ops.persist_candidate_batch(uuid,uuid,uuid,text,text,jsonb) RENAME TO persist_pdf_candidate_batch_v1;
ALTER FUNCTION catalogo_ops.apply_silver_review(text) RENAME TO apply_pdf_silver_review_v1;
CREATE FUNCTION catalogo_ops.persist_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,p_identity text,p_output text,p_candidate_texts jsonb) RETURNS jsonb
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

CREATE FUNCTION catalogo_ops.apply_silver_review(p_request text) RETURNS jsonb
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

DO $$ DECLARE signature text;
BEGIN
 FOR signature IN SELECT p.oid::regprocedure::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='catalogo_ops' AND (p.proname LIKE 'local_workbook_%' OR p.proname IN
 ('record_local_workbook','persist_pdf_candidate_batch_v1','apply_pdf_silver_review_v1','persist_candidate_batch','apply_silver_review')) LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_ingest,catalogo_reviewer',signature);
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION catalogo_ops.record_local_workbook(uuid,uuid,uuid,text,text,text),catalogo_ops.persist_candidate_batch(uuid,uuid,uuid,text,text,jsonb) TO catalogo_ingest;
GRANT EXECUTE ON FUNCTION catalogo_ops.apply_silver_review(text) TO catalogo_reviewer;
