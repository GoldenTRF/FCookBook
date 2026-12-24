# Issue #19 database recovery preparation

Status as of 2026-12-07: the owner applied the tested rollback in SQL Editor after waiving the backup for this operation. MCP verified removal of all three feature objects, absence of the migration history relation and all seven expected remaining public tables with RLS enabled. Live browser smoke checks were not run.

## Target and preserved work

The owner identified project `yzjuwjcurtxiqhfdmfsk` and confirmed that `20261204000300_update_acknowledgements.sql` was applied manually through SQL Editor. Do not select a target from a local cached CLI link or assume that this action registered migration history.

The original migration is preserved in stash object `1d04dbfe92565ab458a820b473a6d8d4efab5e7b`, third parent (untracked files), path `supabase/migrations/20261204000300_update_acknowledgements.sql`. The complete deferred feature is in the same stash. A byte-identical test fixture will keep the recovery test independent of stash retention. The active task branch does not include that feature migration.

## Exact reversal contract

The migration creates:

1. `public.update_acknowledgements`, with `user_id` Auth FK/primary key and a validated `version` value; RLS enabled and no direct browser table grants.
2. `public.get_update_acknowledgement()`.
3. `public.acknowledge_update(text)`.

The table owns its constraints/index and FK machinery; both functions have their own execution grants. Removing these exact objects removes their own privileges and table data. No pre-existing function, policy, grant or account is changed by the original migration.

The owner requested reversing this change. Its scope includes deleting acknowledgement preferences; it does not include deleting Auth users, changing approval/roles, removing recipes or undoing later unrelated writes. Recreating the database from an old full backup is outside this request.

## Prerequisites before remote execution

- Verify the exact project reference using the active connection. Prefer a project-scoped read-only connection for inventory. Supabase MCP remains unavailable to the task; the owner supplied SQL Editor evidence from the identified project instead.
- Inspect the table definition, row count without user identifiers, function bodies/signatures/owners/ACLs, RLS, constraints, triggers and dependent objects. Inspect references from other functions/application code as well: PostgreSQL does not track every dynamically resolved PL/pgSQL reference.
- Confirm whether all three feature objects exist and match the reviewed original migration. If absent, partially applied, changed, overloaded unexpectedly or used by new objects, stop and review the discrepancy; do not expand deletion scope or add `CASCADE`.
- Inspect migration history separately. An unexpected registered `003` or later migration is a blocker to the assumed manual-only reversal. Do not silently delete history or mark unrelated versions reverted.
- Confirm the deployed frontend does not require these RPCs. The local issue #19 code is stashed; this does not prove which frontend is serving. Stop notification writes before the backup and keep them stopped until recovery is verified; existing issue #19 tabs may fail persistence after removal.
- The owner waived backup and restore verification for this rollback on 2026-12-07, citing the near-empty, unused database and accepting data loss. This decision satisfies the backup gate mentioned in the unchanged SQL file for this operation only.
- Run the isolated recovery tests through observed Red → implemented rollback → Green and architect review. Test success on a synthetic fixture does not substitute for inspecting this project's actual catalog.

## Planned execution properties

After owner-confirmed Red, a developer prepared the reviewed [operational rollback SQL](sql/rollback-update-acknowledgements.sql). Its SHA-256 is `b0750d540da2d4beb4309527d4cc32bf22cfe85f363c0125957db105755954c6`. The owner confirmed Green for the same three-case package; this is not permission to bypass the remote prerequisites above. Keep it out of `supabase/migrations`: it must not become an automatic destructive production upgrade or undo a future issue #19 reintroduction.

Execute the reviewed rollback as one transaction with bounded lock and statement timeouts. Drop the exact two function signatures and table with dependency restriction; no `CASCADE`, unrelated object drops or whole-schema operations. Any unexpected dependency, lock timeout or SQL error must roll back the entire transaction. Do not suppress errors with broad exception handlers or use `IF EXISTS` to hide a partially applied state.

Current permission covers the specified feature reversal. A broader deletion, newly discovered history repair or different project requires a separate concrete owner decision. Lengthy backup/test/remote processes remain owner-run under AGENTS.md; no process is started here.

## Required isolated tests

1. Establish a functioning populated pre-rollback fixture with the exact migration: own-account acknowledgement works, denied access is denied, recipes/profiles exist.
2. Reverse it and assert absence of exactly the three feature objects. Compare unrelated `public`/`auth` schema definitions and protected data to the pre-feature snapshot. Preserve data written independently after the feature migration.
3. Introduce a view dependency: rollback must fail and preserve all three feature objects, their rows and unrelated state, even if earlier statements had already dropped a function within the transaction.

Initial absence of a rollback implementation must reach observable assertions against the still-migrated database. A missing-file/import/connection error is not Red. Expected initial result and exact owner commands are maintained with the recovery test package.

## Post-execution verification and record

Verify that all three target objects are absent, unrelated schema/data/security contracts match the captured state, and existing application auth/recipe flows still work. Confirm history remains at the reviewed expected state. Record project reference, reviewed SQL checksum, backup reference/time, execution time/result and verification result without secrets or account records.

If the connection drops around commit, inspect actual state before retrying. If a transaction failed, verify rollback; never infer success from a timeout. If committed recovery later needs reversal, restoring acknowledgement preferences is a separate reviewed action from the private export. Do not reapply the feature stash or original SQL automatically.

If SQL Editor retains an aborted transaction after an error, issue `ROLLBACK` in that same session before further inspection. Do not continue individual drops outside the reviewed transaction.

## Current evidence

- Local stash and task branch creation: completed and inspected.
- Original migration scope: source-reviewed.
- Owner target/method: confirmed on 2026-12-06.
- Actual remote feature schema/history/dependencies: owner supplied [SQL Editor evidence](../verification/update-notification-live-catalog-2026-12-06.md). PostgreSQL 17.12, expected table/two RPCs, no migration-history relation and no reported external dependencies/body references. The owner separately reported one preference row and confirmed no feature frontend deployment. Broader baseline inventory remains incomplete. MCP is still unavailable to the task.
- Private backup/restore: waived by the owner for #19 only. The [backup preparation](supabase-backup-preparation.md) remains available for future work.
- MCP confirmed project `yzjuwjcurtxiqhfdmfsk`, one acknowledgement row, no migration-history relation, zero custom table triggers/column grants, and no reported external dependencies on the table or either function. Both function body checksums matched the fixture.
- Execute the unchanged rollback file in SQL Editor for this project. The MCP DDL mechanism registers a migration, which conflicts with this manual reversal and the observed absence of a migration history.
- Isolated test preparation: delivered and independently source-reviewed in [the recovery test package](../../tests/supabase-recovery/README.md). `node --check` passed. The owner reported one pass/two failures and explicitly confirmed both expected missing-recovery causes; behavioral Red is owner-confirmed. The owner then confirmed Green for the requested three-case command; raw logs/counts were not supplied for Green.
- Rollback SQL: implemented only after owner-confirmed Red and independently source-reviewed. Post-Green developer/architect refactor assessment: no changes warranted for the two direct DDL statements. The owner reported successful SQL Editor execution on 2026-12-07. See [MCP post-check and baseline inventory](../verification/supabase-post-rollback-inventory-2026-12-07.md).

See [the environment task](../history/supabase-environments-task.md) for baseline and subsequent migration delivery. This recovery does not establish a full migration baseline.
