# Issue #19 read-only catalog inspection

Status: investigation instructions, not a migration or recovery script. Target: Supabase project `yzjuwjcurtxiqhfdmfsk`. The owner executed the SELECT and supplied its metadata result; see [reviewed evidence](../verification/update-notification-live-catalog-2026-12-06.md). No agent remote execution occurred.

After the owner restarted Codex, the active task still returned `unknown MCP server 'supabase' for the selected environment` and exposed no Supabase tools. Use SQL Editor for this inspection rather than repeating restarts. This does not establish that the separately configured server's OAuth failed.

Open SQL Editor in the explicitly selected project. Execute this entire SELECT as one query. It produces one JSON result containing catalog definitions and dependencies, not account rows, passwords, tokens or acknowledgement values. Check that custom function definitions contain no embedded credentials before sharing the metadata result. The SQL result cannot independently attest the Supabase project ref: verify the Dashboard project URL as well.

```sql
WITH feature_functions AS (
    SELECT p.oid, p.proname, p.prosrc, p.prosecdef, p.proconfig, p.proacl,
           p.proowner
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
      AND p.proname IN ('get_update_acknowledgement', 'acknowledge_update')
), feature_objects AS (
    SELECT 'pg_class'::regclass AS classid,
           to_regclass('public.update_acknowledgements')::oid AS objid
    UNION ALL
    SELECT 'pg_proc'::regclass, oid FROM feature_functions
)
SELECT jsonb_pretty(jsonb_build_object(
    'captured_at', statement_timestamp(),
    'server_version', current_setting('server_version'),
    'database', current_database(),
    'session_role', current_user,
    'migration_history_relation',
        to_regclass('supabase_migrations.schema_migrations')::text,
    'table', (
        SELECT jsonb_build_object(
            'name', c.oid::regclass::text,
            'kind', c.relkind,
            'owner', pg_get_userbyid(c.relowner),
            'rls_enabled', c.relrowsecurity,
            'rls_forced', c.relforcerowsecurity,
            'acl', c.relacl::text
        )
        FROM pg_class c
        WHERE c.oid = to_regclass('public.update_acknowledgements')
    ),
    'columns', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name', a.attname,
            'type', format_type(a.atttypid, a.atttypmod),
            'not_null', a.attnotnull,
            'default', pg_get_expr(d.adbin, d.adrelid)
        ) ORDER BY a.attnum), '[]'::jsonb)
        FROM pg_attribute a
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = to_regclass('public.update_acknowledgements')
          AND a.attnum > 0 AND NOT a.attisdropped
    ),
    'constraints', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name', c.conname,
            'definition', pg_get_constraintdef(c.oid, true)
        ) ORDER BY c.conname), '[]'::jsonb)
        FROM pg_constraint c
        WHERE c.conrelid = to_regclass('public.update_acknowledgements')
    ),
    'policies', (
        SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.policyname), '[]'::jsonb)
        FROM pg_policies p
        WHERE p.schemaname = 'public' AND p.tablename = 'update_acknowledgements'
    ),
    'functions', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'signature', f.oid::regprocedure::text,
            'owner', pg_get_userbyid(f.proowner),
            'security_definer', f.prosecdef,
            'settings', f.proconfig,
            'acl', f.proacl::text,
            'definition', pg_get_functiondef(f.oid)
        ) ORDER BY f.oid::regprocedure::text), '[]'::jsonb)
        FROM feature_functions f
    ),
    'tracked_dependents', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'referenced_object', pg_describe_object(o.classid, o.objid, 0),
            'dependent_object', pg_describe_object(d.classid, d.objid, d.objsubid),
            'dependency_type', d.deptype
        ) ORDER BY o.classid, o.objid, d.classid, d.objid, d.objsubid), '[]'::jsonb)
        FROM feature_objects o
        JOIN pg_depend d ON d.refclassid = o.classid AND d.refobjid = o.objid
    ),
    'other_routine_body_references', (
        SELECT coalesce(jsonb_agg(p.oid::regprocedure::text
            ORDER BY p.oid::regprocedure::text), '[]'::jsonb)
        FROM pg_proc p
        WHERE p.prokind IN ('f', 'p')
          AND NOT EXISTS (SELECT 1 FROM feature_functions f WHERE f.oid = p.oid)
          AND (p.prosrc ILIKE '%update_acknowledgements%'
               OR p.prosrc ILIKE '%get_update_acknowledgement%'
               OR p.prosrc ILIKE '%acknowledge_update%')
    )
)) AS inspection;
```

Expected shape, not a claim about the live project: a table with UUID user key/Auth FK and stable version check, RLS enabled, no policies/direct browser grants, and exactly two original security-definer functions. The table's own constraints/FK machinery are expected tracked dependencies; unexpected external references need review. Text scanning is only a supplement to catalog dependencies: dynamically assembled SQL names or external clients are not exhaustively discoverable this way.

After reviewing this result, the owner reported one preference row and confirmed the feature frontend was local-only. Migration-history relation was absent at capture. Private export and restore evidence is still required. Do not execute the rollback or migration repair as part of this SELECT. See [recovery prerequisites](update-notification-recovery.md) and [owner-only backup commands](supabase-backup-preparation.md).
