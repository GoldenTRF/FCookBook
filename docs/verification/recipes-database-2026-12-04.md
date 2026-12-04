# Recipe database implementation — 2026-12-04

Status: **Owner-confirmed isolated Green; remote application/live acceptance pending.** After the corrections recorded below, the owner reported all requested checks green, including the isolated PostgreSQL rerun. Final raw logs/counts were not supplied. Scope is requirements group A, the database wire contract and the established isolated PostgreSQL mechanism. No existing Auth/profile function, table, grant or policy was changed. No database/test/type/lint/build command, container operation, dependency installation, commit, push or remote change was performed by the database implementator.

## Evidence and acceptance

The coordinator reported owner-confirmed Red for the approved test package: **25 failed, 1 passed PostgreSQL cases**, with the feature cases reporting the expected missing authorized recipe/ingredient RPC capability. The owner also confirmed the frontend Red (101 failed, 42 passed) and baseline/type results. These are owner-reported results, not executions by this implementator. See [test package](recipes-tests-2026-12-04.md) for the exact mechanism and case enumeration.

[20261204000100_recipes.sql](../../supabase/migrations/20261204000100_recipes.sql) adds six tables, the nine fixed categories, approved-only SELECT RLS, and the exact four approved RPC signatures. Only `authenticated` receives table SELECT and RPC EXECUTE; no direct feature-table write privileges are granted to browser roles. Each security-definer RPC uses an empty search path and checks the current stored approved profile. Update/delete also check creator/current approved administrator after locking the recipe row. The nullable profile FK preserves recipes on Auth/profile hard deletion. Existing profile helpers and Auth deletion are untouched.

| Acceptance | Existing integration cases |
| --- | --- |
| Server author, full detail, fixed category and selected ingredient/link order | `approved member creates and reads complete normalized ordered canonical recipe`; `seeds exactly the agreed categories` |
| Current approval and RLS/grants; creator forgery protection | Six `denies …` cases; `forbids direct feature mutations …`; `checks current approval …` |
| Creator/admin permissions, orphans, legacy compatibility | Creator/admin update/delete cases; cross-owner case; Auth-deletion case; legacy-profile case |
| Atomic writes, missing references/targets, UTF-8 boundaries and no arbitrary item cap | Invalid-create/update, missing-target, exact-boundary and 120-item cases |
| Shared normalized dictionary and independent persistence | Reuse, draft rollback, invalid-ingredient and concurrent-creation cases |
| Target serialization and cascading delete | Concurrent-deletion case and creator/admin deletion cases |

Text trimming explicitly matches ECMAScript `String.trim()` whitespace, including ASCII tabs/newlines and U+FEFF. Byte limits use `octet_length`; URL length uses `char_length` for Unicode code points. RPC validates link JSON object/string types, trimmed HTTP/HTTPS URL/authority, host, optional port and label limits before writes. This is independent backend validation, not an implementation of the complete WHATWG/browser URL grammar; URL grammar compatibility beyond the specified test cases needs owner live acceptance. Relationship arrays must be one-dimensional, nonempty, unique and reference existing rows. Invalid input/references use `22023`, denied operations `42501`, missing update/delete targets `P0002`; approved missing detail returns null. Concurrent ingredient creation uses the normalized unique index and conflict update retaining the first stored display name.

Static review assessed authorization boundaries, NULL handling, explicit outer reference qualification, array/reference validation, ordered JSON, transaction/row-lock boundaries, empty search paths, grants and unchanged legacy objects. No refactor is presently justified; a test-backed refactor assessment can only be completed after owner Green. This report does not claim PostgreSQL syntax/runtime correctness or concurrency verification before execution.

## Owner isolated Green

Working directory: `/home/avmapdp/Private/Projects/f-cookbook`.

Use the existing dedicated test container from the Red stage. If it no longer exists, provision it using the exact commands in the [test package](recipes-tests-2026-12-04.md#owner-commands). Do not point the runner at a real Supabase database. The fixture **drops/recreates public/auth only inside the admitted disposable `recipes_test` database**.

```sh
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11
```

Expected: **26 passed, 0 failed**, including actual two-session lock/concurrency cases. Any migration/SQL error is a blocker, never a successful Green. The normal explicit DB regression command automatically discovers this versioned `*recipes.sql` file; no runner/test modifications are needed. Owner must return actual output/counts before verification can be recorded.

Final shared regression, owner only:

```sh
npm test
npm run lint
npm run build
```

All Green results remain pending. `git diff --check -- supabase/migrations/20261204000100_recipes.sql docs/verification/recipes-database-2026-12-04.md` is the only local validation command permitted/executed by this implementator (recorded after final edits). Untracked added files were additionally inspected for whitespace. No claim here substitutes SDK mocks for DB execution or the legacy fixture for live Supabase Auth.

## Owner SQL Editor application

Apply only after isolated Green, coordinator review and owner acceptance of the concrete migration. The owner previously reported only `public.profiles` and no `supabase_migrations.schema_migrations`. That snapshot is not a full backup or proof of today's catalog state. Do not run migration repair/history bootstrap, `supabase db push`, the destructive fixture or the test runner against the intended project.

1. Confirm the intended Supabase project in the dashboard. Obtain a restorable backup/snapshot using the established owner process. Preserve account data. No production credentials belong in this repository or returned command output.
2. Run this read-only prerequisite query in that project's SQL Editor. Expect UTF8, a profile table and the three Auth/helper functions; all feature relations/functions below must be NULL. Stop if names already exist or the prerequisite contracts differ from the approved inventory. `is_approved()` must require current approved status; `is_admin()` must require current approved status plus admin role; `profiles.id` must be a UUID key with the existing Auth deletion cascade.

```sql
select current_database(), current_setting('server_encoding') as encoding,
       to_regclass('public.profiles') as profiles,
       to_regprocedure('auth.uid()') as auth_uid,
       to_regprocedure('public.is_approved()') as approved_helper,
       to_regprocedure('public.is_admin()') as admin_helper,
       to_regclass('supabase_migrations.schema_migrations') as migration_history;
select name, to_regclass('public.' || name) as existing_relation
from unnest(array['recipes','recipe_categories','ingredients',
 'recipe_category_memberships','recipe_ingredient_memberships','recipe_links']) name;
select name, to_regprocedure(name) as existing_function
from unnest(array['public.recipe_trim(text)','public.get_recipe(uuid)',
 'public.create_ingredient(text)','public.save_recipe(uuid,text,text,text[],uuid[],jsonb)',
 'public.delete_recipe(uuid)']) name;
```

3. Open the exact reviewed migration, copy its entire contents including `BEGIN`/`COMMIT` into a **new SQL Editor query**, and execute once using the project database owner. This creates the feature atomically. It is intentionally not an idempotent replay; do not rerun against an already applied schema. Record filename, date and result in owner operational evidence, without manufacturing a migration-history record.
4. If SQL Editor reports an error, stop. The transaction must roll back; if the editor retains an aborted open transaction, execute `ROLLBACK;` in that same session. Reinspect the catalog before retrying a corrected, reviewed file. Do not remove existing objects to silence collisions.
5. After success, run the read-only checks below. Expect all six RLS flags true, exactly nine categories, false direct-write privilege flags for every feature table, and all four RPCs security-definer with empty search path and no anonymous/PUBLIC execution. Then perform the approved live browser/API acceptance with dedicated authorized test accounts: approved read/create; other-member denied edit/delete; creator/admin edits; status revocation; ordered links and UTF-8 errors. Real Auth creator deletion requires separate owner authorization and an expendable test creator; verify recipes remain with null creator and only admin edits them.

```sql
select c.relname, c.relrowsecurity,
 has_table_privilege('authenticated', c.oid, 'INSERT') as browser_insert,
 has_table_privilege('authenticated', c.oid, 'UPDATE') as browser_update,
 has_table_privilege('authenticated', c.oid, 'DELETE') as browser_delete
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('recipes','recipe_categories','ingredients',
 'recipe_category_memberships','recipe_ingredient_memberships','recipe_links') order by c.relname;
select id, name, sort_order from public.recipe_categories order by sort_order;
select p.oid::regprocedure, p.prosecdef, p.proconfig,
 has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
 has_function_privilege('anon', p.oid, 'EXECUTE') as anonymous_execute,
 exists(select from aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
        where a.grantee = 0 and a.privilege_type = 'EXECUTE') as public_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in
 ('get_recipe','save_recipe','delete_recipe','create_ingredient') order by p.proname;
```

## Recovery

Before commit, a failed transaction is rolled back; there is no partial schema/data acceptance. After successful commit, preserve feature data and capture the failing operation/error privately. Pause feature rollout and have the coordinator prepare a reviewed forward corrective migration or an owner-approved recovery plan from the backup. Do not drop feature tables/functions, reset schemas, repair history or restore a production backup as an automatic rollback. Existing authentication remains independently operable; feature rollout/recovery and any account mutation remain owner decisions.

## Owner Green attempt 1 — corrective changes, verification pending

The owner supplied five failed PostgreSQL cases in attachment `e883b7f7-1690-4fab-8a5b-f8e128bdfae8/Pasted text.txt`. This is observed Red against the prepared implementation, not a successful Green. The supplied excerpt contains failing cases only; no full-run passed count is inferred. Execution command for the established runner is `node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11` from the repository root.

Four existing cases fail with `missing FROM-clause entry for table "save_recipe"`: creator update/delete, approved administrator update/delete, administrator management after creator Auth deletion, and exact UTF-8 boundaries/optional-field update. The update branch incorrectly qualifies local `DECLARE` variables using the function name without declaring that block label. The correction gives the saved ID/title/description unambiguous `v_recipe_id`/`v_title`/`v_description` names throughout validation and persistence. No RPC signature, row-lock ordering, grant, RLS policy or authorization condition changes.

The concurrent-deletion case reports an ingredient cleanup FK error after about four seconds. Static inspection identifies a test-fixture error: `asUser(1)` prints the authenticated UUID through `set_config`, and the fixture selected the first UUID in all psql output. It consequently attempted to lock/update/delete the user ID instead of the created recipe ID. The expected lock was never held, and cleanup left the actual recipe referencing its ingredient. The fixture now prefixes the save result with `RECIPE_ID:` and extracts only that marked UUID. The existing observed-lock requirement, expected `P0002` after competing deletion, and absence-of-recipe/children assertions are unchanged. This harness correction restores the intended real concurrency scenario; its actual outcome remains unverified until rerun.

Refactor assessment: the variable renaming removes ambiguous qualification without introducing helpers or changing responsibilities; the explicit fixture marker distinguishes two real UUID outputs. No further refactor is warranted before verified Green. Static inspection covers all saved-ID references and unchanged authorization/locking. `git diff --check -- supabase/migrations/20261204000100_recipes.sql tests/recipes-db docs/verification/recipes-database-2026-12-04.md` passed after these edits; these files are currently untracked, so their new contents were also explicitly inspected for trailing whitespace. This does not establish PostgreSQL/runtime Green.

Owner rerun, in `/home/avmapdp/Private/Projects/f-cookbook`:

```sh
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11
```

Expected: 26 passed, 0 failed, including the now-correctly-targeted concurrency case. Actual output is pending. No DB process, Docker command, test/type/lint/build run, install, remote mutation, commit or push was performed by the corrective developer. Full regression (`npm test`, `npm run lint`, `npm run build`) and live Supabase acceptance remain owner-run gates.
