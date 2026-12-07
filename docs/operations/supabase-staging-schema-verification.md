# Staging schema verification

The owner reported four matching local and remote migrations for staging project `ysncsphnwaizkeilvcvp` via Session pooler on port 5432. MCP uses production project `yzjuwjcurtxiqhfdmfsk` and returned its schema fingerprint.

Run this query in [staging SQL Editor](https://supabase.com/dashboard/project/ysncsphnwaizkeilvcvp/sql/new). It reports migration versions and one digest of the application catalog and the fixed category dictionary. It reads no user accounts or user recipes.

```sql
BEGIN READ ONLY;

SELECT md5(manifest::text) AS schema_fingerprint,
       (SELECT array_agg(version ORDER BY version)
          FROM supabase_migrations.schema_migrations) AS applied_versions
FROM (
    WITH relations AS (
     SELECT oid, relname, relowner, relrowsecurity, relforcerowsecurity, relacl FROM pg_class
     WHERE relnamespace='public'::regnamespace AND relkind='r'
    ), routines AS (
     SELECT * FROM pg_proc WHERE pronamespace='public'::regnamespace AND prokind='f'
     AND proname <> 'rls_auto_enable'
    )
    SELECT jsonb_build_object(
    'tables',(SELECT jsonb_object_agg(c.relname,jsonb_build_object(
    'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity,
    'grants',(SELECT jsonb_agg(g::text ORDER BY g::text) FROM unnest(c.relacl) g),
    'columns',(SELECT jsonb_agg(jsonb_build_array(a.attname, format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attacl) ORDER BY a.attnum)
    FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
    'constraints',(SELECT jsonb_object_agg(conname,pg_get_constraintdef(oid)) FROM pg_constraint WHERE conrelid=c.oid),
    'indexes',(SELECT jsonb_agg(pg_get_indexdef(indexrelid) ORDER BY pg_get_indexdef(indexrelid)) FROM pg_index WHERE indrelid=c.oid),
    'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY policyname) FROM pg_policies p WHERE schemaname='public' AND tablename=c.relname)
    )) FROM relations c),
    'routines',(SELECT jsonb_object_agg(p.oid::regprocedure::text, jsonb_build_object(
    'owner',pg_get_userbyid(p.proowner),'definition_md5',md5(pg_get_functiondef(p.oid)),'grants',(SELECT jsonb_agg(g::text ORDER BY g::text) FROM unnest(p.proacl) g)
    )) FROM routines p),
    'auth_triggers',(SELECT jsonb_agg(jsonb_build_array(tgname,tgenabled,pg_get_triggerdef(oid)) ORDER BY tgname) FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal),
    'categories',(SELECT jsonb_agg(jsonb_build_array(id,name,sort_order) ORDER BY sort_order) FROM public.recipe_categories)
    ) AS manifest
) AS schema_manifest;

COMMIT;
```

Expected schema fingerprint: `ae3bd842d18f469ddcee042ee449595c`.

Expected ordered versions: `20261204000000`, `20261204000100`, `20261204000200`, `20261207000000`.

If the digest differs, select `manifest` in place of `md5(manifest::text)` and compare its fields before proceeding. This digest compares the application objects included in the query. Hosted service configuration and runtime behavior require their own checks.

The owner confirmed the expected catalog result after the first staging rollout. Continue with [the staging Auth and recipe smoke check](supabase-staging-auth-smoke.md). Record Auth settings and Edge Function deployment separately. See [the staging bootstrap](supabase-staging-bootstrap.md).
