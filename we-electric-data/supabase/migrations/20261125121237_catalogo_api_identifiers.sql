-- Identity aliases may outlive revisions; their target must still be visible in
-- the requested published revision under current documentary authority.
-- Reuse each proof check only within this SQL statement and its MVCC snapshot.
-- No authority result survives a request or is supplied by the caller.
CREATE OR REPLACE FUNCTION gold.visible_groups(target uuid)
RETURNS TABLE(g jsonb,assessment jsonb) LANGUAGE sql STABLE SET search_path='' AS $$
 WITH document AS MATERIALIZED (
   SELECT content FROM gold.manifests WHERE revision_id=target
 ), identities AS MATERIALIZED (
   SELECT v AS identity FROM document d CROSS JOIN LATERAL jsonb_array_elements(d.content->'vehicles') v
 ), fact_groups AS MATERIALIZED (
   SELECT item,v.context,v.normalized_value FROM document d
   CROSS JOIN LATERAL jsonb_array_elements(d.content->'groups') item
   JOIN gold.values v ON v.revision_id=target AND v.observation_id=(item#>>'{decision,observationId}')::uuid
 ), proof_ids AS MATERIALIZED (
   SELECT DISTINCT ref.id FROM (
     SELECT identity->'evidenceIds' AS ids FROM identities
     UNION ALL
     SELECT h->'evidenceIds' FROM fact_groups f CROSS JOIN LATERAL jsonb_array_elements(f.item->'history') h
   ) required CROSS JOIN LATERAL jsonb_array_elements_text(required.ids) ref(id)
 ), checked AS MATERIALIZED (
   SELECT id,gold.evidence_proof(id::uuid) IS NOT NULL AS allowed FROM proof_ids
 ), allowed_identities AS MATERIALIZED (
   SELECT i.identity FROM identities i
   WHERE jsonb_array_length(i.identity->'evidenceIds')>0
     AND NOT EXISTS (
       SELECT FROM jsonb_array_elements_text(i.identity->'evidenceIds') ref(id)
       LEFT JOIN checked c ON c.id=ref.id WHERE c.allowed IS DISTINCT FROM true
     )
 )
 SELECT f.item,gold.evaluate_time(f.item->>'temporalRule',f.context,f.normalized_value,transaction_timestamp())
 FROM fact_groups f JOIN allowed_identities i ON i.identity->>'vehicleId'=f.item->>'vehicleId'
 WHERE NOT EXISTS (
   SELECT FROM jsonb_array_elements(f.item->'history') h
   WHERE (jsonb_array_length(h->'evidenceIds')>0) IS DISTINCT FROM true
     OR EXISTS (
       SELECT FROM jsonb_array_elements_text(h->'evidenceIds') ref(id)
       LEFT JOIN checked c ON c.id=ref.id WHERE c.allowed IS DISTINCT FROM true
     )
 )
$$;

CREATE FUNCTION gold.read_identifiers(requested uuid DEFAULT NULL)
RETURNS TABLE(vehicle_id uuid,namespace text,identifier text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH visible AS MATERIALIZED (SELECT v.vehicle_id FROM gold.read_vehicles(requested) v)
 SELECT v.vehicle_id,l.origin,l.legacy_id FROM visible v JOIN silver.legacy_map l ON l.vehicle_id=v.vehicle_id
 UNION
 SELECT v.vehicle_id,e.namespace,e.external_id FROM visible v JOIN silver.external_identifiers e ON e.subject_id=v.vehicle_id
 WHERE e.resolution_state='resolved' AND e.namespace NOT IN ('cars','combustion_vehicles')
  AND gold.evidence_proof(e.evidence_id) IS NOT NULL
 ORDER BY 1,2,3
$$;
REVOKE ALL ON FUNCTION gold.read_identifiers(uuid)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_publisher,catalogo_reviewer,catalogo_ingest;
GRANT EXECUTE ON FUNCTION gold.read_identifiers(uuid) TO catalogo_api;
