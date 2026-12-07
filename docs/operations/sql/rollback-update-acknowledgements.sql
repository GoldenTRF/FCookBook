-- Operational recovery for project yzjuwjcurtxiqhfdmfsk. Do not run as a migration.
-- Complete the target, catalog, history and private backup checks in
-- ../update-notification-recovery.md before execution. This deletes acknowledgement data.

BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

DROP FUNCTION public.get_update_acknowledgement(), public.acknowledge_update(pg_catalog.text) RESTRICT;
DROP TABLE public.update_acknowledgements RESTRICT;

COMMIT;
