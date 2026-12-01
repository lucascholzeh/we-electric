-- Source registration and retention authorization belong to review, not ingestion.
-- Apply after the installed foundation; existing source data is unchanged.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON bronze.sources FROM catalogo_ingest;
GRANT SELECT ON bronze.sources TO catalogo_ingest, catalogo_reviewer;
GRANT INSERT ON bronze.sources TO catalogo_reviewer;
GRANT UPDATE (terms, retention_allowed) ON bronze.sources TO catalogo_reviewer;

-- Remove the foundation's permissive ALL policy for ingestion on this table.
-- RLS also denies INSERT/UPDATE/DELETE if a corresponding grant is added accidentally.
DROP POLICY catalogo_internal ON bronze.sources;
CREATE POLICY catalogo_source_read ON bronze.sources
  FOR SELECT TO catalogo_ingest, catalogo_reviewer USING (true);
CREATE POLICY catalogo_source_register ON bronze.sources
  FOR INSERT TO catalogo_reviewer WITH CHECK (true);
CREATE POLICY catalogo_source_authorize ON bronze.sources
  FOR UPDATE TO catalogo_reviewer USING (true) WITH CHECK (true);

-- Keep catalogo_ops.lock_acquisition_source(uuid,text) unchanged: ingestion
-- checks and locks approved terms through its existing SECURITY DEFINER function.
