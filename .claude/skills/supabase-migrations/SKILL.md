---
name: supabase-migrations
description: Authoring, testing and documenting Supabase/PostgreSQL changes for FCookBook - migrations, RLS, grants, SECURITY DEFINER RPC, Edge Functions, compatibility with the release pipeline. Use for any change under supabase/ or tests/recipes-db.
---

# Supabase and PostgreSQL changes

Read first: `docs/architecture.md` (backend inventory), ADR 0001, 0007, 0010, 0011, `docs/operations/supabase-local-replay.md` and the latest migrations in `supabase/migrations/`.

## Hard limits (owner approval needed)

You never run SQL, `supabase db push`, `migration repair`, `db reset` or `db pull` against a remote project. You never read or print service-role keys, passwords or tokens. Destructive migrations (drop table or column, data rewrite, truncating constraints), new extensions, new roles and anything that changes existing accounts need a discussed and approved decision before you write them. Do not use `audit fix --force` or global installs.

## Migration files

- Path `supabase/migrations/<YYYYMMDDHHMMSS>_<snake_case>.sql`. The release tooling rejects other names and duplicate timestamps (`scripts/supabase-release-migrations.mjs`). The timestamp is later than every existing one.
- **Forward-only and immutable.** Never edit a migration that is on `master` or applied anywhere. Release checks compare checksums. Fix mistakes with a new corrective migration.
- For new migrations, wrap in `BEGIN; ... COMMIT;` (most existing ones do; `20261208090000_describe_recipe_creator.sql` does not). Lock explicitly (`LOCK TABLE`) only when a backfill needs it, and say why in a comment.
- Start with a one-line comment naming the issue or ADR.
- One concern per migration. Keep data backfills in the same migration as the schema change they serve.
- Use fixed application dictionaries as migration data only. Test or sample data never goes into migrations.

## Security checklist (every new table, view, function)

1. `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on every table in `public`.
2. `REVOKE ALL ... FROM PUBLIC, anon, authenticated, service_role`, then `GRANT` only the minimum to `authenticated`. Do not assume `service_role` can read profiles; the captured backend does not grant it.
3. Policies are explicit and per command. Reads require an approved profile (`public.is_approved()` style helper). Writes go through RPC unless a direct write is the approved design.
4. `SECURITY DEFINER` functions set `SET search_path = ''`, schema-qualify every object, check `auth.uid()` and approved status first, and raise `ERRCODE '42501'` on denial. Revoke execute from `PUBLIC` and `anon`, then grant to `authenticated`.
5. Views use `security_invoker = true`.
6. Rules from issue #11 hold: all approved users read and create recipes; only the creator or an approved administrator edits or deletes. There is no artificial user cap.
7. Never trust role or status in client-editable metadata. Derive it from the `profiles` row of `auth.uid()`.
8. Constrain data in the database (CHECK, NOT NULL, FK with deliberate `ON DELETE`, unique indexes), including normalization (see `recipe_trim`). Browser validation duplicates but never replaces this.
9. Add indexes for the foreign keys and filters you introduce.

## Release compatibility

The release workflow applies SQL **before** publishing the new frontend, so the previous frontend build keeps running against the new schema for a while. Use expand then contract: add new objects first, switch the frontend, remove old objects in a later release. If a change cannot be compatible, document the interval and get owner approval (ADR 0011 is the worked example). No automatic down migrations exist; plan the forward corrective path.

## Tests

- Database behavior is tested against a throwaway local PostgreSQL container (Docker), never a hosted project. Recipes suite: `node tests/recipes-db/run.mjs --container fcookbook-recipes-test-<suffix>`. Auth/profile baseline suite: `BASELINE_TEST_CONTAINER=<container> node --test tests/supabase-baseline/auth-profiles.integration.mjs`; container setup is in `tests/supabase-baseline/README.md`. Run them when needed under the execution rules in `project-tdd`, reading only summaries. The target guard rejects hosted databases; do not weaken it.
- Cover: allowed path, denied path for each role (anonymous, pending, rejected, blocked, member, owner, other member, approved admin), boundary values of every CHECK, concurrency or atomicity for multi-row writes, and upgrade of pre-populated data when a table changes.
- Script and workflow changes (`scripts/*.mjs`) have Vitest tests (`tests/stagingMigrations.test.ts`, `productionMigrations.test.ts`) and follow Red/Green.
- Follow `project-tdd`.

## Edge Functions (`supabase/functions/<name>/`)

Split like `admin-delete-user`: `index.ts` (wiring), `handler.ts` (pure request logic, unit-testable), `backend.ts` (SDK adapter). Verify the caller token with Auth, read the caller's profile with a caller-scoped client under RLS, and use the service-role client only for the single privileged call. Return safe HTTP errors. Functions are not deployed by SQL migrations; deployment is an owner action.

## Finishing

Update `docs/architecture.md` (backend inventory, boundaries), the ADR index when a decision changes, requirements and the replay runbook. Give the owner: migration file name, the isolated test command, expected result, and the compatibility note. Status vocabulary stays strict: written, tested in isolation, applied locally, applied to staging, applied to production are different states.
