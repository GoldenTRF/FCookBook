# Production migration promotion

Production project `yzjuwjcurtxiqhfdmfsk` and staging project `ysncsphnwaizkeilvcvp` share the validated application schema. On 2026-12-07 the owner registered versions `20261204000000`, `20261204000100`, `20261204000200` and `20261207000000` as applied in production. The CLI dry-run reported that the database was up to date. A separate MCP catalog check confirmed exactly those four versions and the unchanged application fingerprint `ae3bd842d18f469ddcee042ee449595c`.

The first successful [staging run](https://github.com/GoldenTRF/FCookBook/actions/runs/47891517208) verified commit `074c31801d7aa551de69b02225f60c0c57695084`, completed the staging job and emitted the same four file hashes as the repository. Following runs retain the record as an Actions artifact.

## Manual preview history

The owner approved a production connection secret in this repository and a manually started workflow for a published release tag. The first hosted rehearsal previews SQL only. It verifies the selected release and compares its migration files with the successful staging job before opening a production connection. The production connection uses the Session pooler with TLS. The preview uses the same concurrency group as the production website workflow.

The staging artifact records the exact source revision and ordered migration hashes after a successful CLI run. A different staging commit can prove the same set of migration files when every name and hash matches. GitHub run metadata must identify the trusted staging workflow on `master`, and the artifact revision must match the recorded run revision. The artifact is not a catalog snapshot or browser acceptance. Editing applied migrations in place invalidates the basis for matching files to previously applied SQL. Use a new migration for each change. Record runtime acceptance separately.

The first two manual GitHub runs ended in `startup_failure` with no jobs or downloadable logs. Neither reached Supabase. The release integration does not use this manual workflow. See [the first run](https://github.com/GoldenTRF/FCookBook/actions/runs/47900026426) and [the second run](https://github.com/GoldenTRF/FCookBook/actions/runs/47900398765).

### Preview verification evidence

The staging artifact check failed as expected in two cases before the artifact step existed, and the initial preview check failed in 15 cases before its behavior existed. A second preview test cycle observed four expected failures for the missing output diagnostics. For the retired implementation, the developer and architect verified the combined workflows and scripts with 41 passing checks. The GitHub and CLI boundaries were simulated. Neither hosted preview reached a runner.

## Release integration

On the release path, GitHub publishes the verified tag and starts the existing **Deploy published release** workflow. The deployment resolves the published tag to its exact commit, verifies it, applies that commit's pending SQL on staging, and checks the same migration files before applying pending SQL on production. Only successful production migration verification allows Cloudflare deployment. The automatic release and manual deployment retry use the same production concurrency group and the same database gate. Staging operations share the staging concurrency group with **Staging migrations**.

The tag records the release candidate. The live site switches after production migrations have passed. If staging or production migration fails, the release may already appear in GitHub and the existing site stays live. Migrations must be compatible with that existing site because production SQL can succeed before a later frontend deploy fails. Supabase tracks successfully applied versions. After fixing the reported cause, use **Re-run failed jobs** in the original **Release** run if it stopped before retaining the frontend artifact. If the artifact is already attached to the GitHub release, **Deploy release** on `master` can retry the existing published tag. A staging or production database with migration versions missing from that tag requires inspection before retry. Keep applied SQL files and history immutable. The file hashes compare the staging and production inputs for this run. Catalog inspection and recovery planning remain separate.

The developer recorded a passing 47-test baseline, then verified Red for the missing deployment gate, production CLI path and staging evidence. Additional Red checks covered the standalone dispatcher, the missing original artifact during a manual retry, and the missing verified-release log line. The developer and architect independently ran `./node_modules/.bin/vitest run tests/deployWorkflows.test.ts tests/releaseWorkflows.test.ts tests/productionMigrations.test.ts tests/stagingMigrations.test.ts` and observed 55 passing tests. The architect also ran `tests/deployAutomation.test.ts` and `tests/releasePublisher.test.ts` together with 174 passing tests. Focused ESLint, Node syntax, actionlint and `git diff --check` passed. The first owner regression hit a timeout in the existing verification workflow test. It passed both alone and alongside the migration tests, 74 passing checks in total. The owner then reported a passing `npm test && npm run lint && npm run build` rerun.

Staging and production share release SQL validation and CLI handling. The independent staging workflow keeps its existing behavior. GitHub and Supabase client interfaces were simulated in the affected Vitest checks. Hosted activation remains pending.

### First release with production migration application

1. Merge the reviewed infrastructure PR, then the small migration PR. Wait for successful staging SQL on `master`. Confirm the expected migration appears in staging's journal and that the previous site version still works with the change.
2. Before merging the `v0.2.3` release PR, verify `RELEASE_AUTOMATION_ENABLED` and `STAGING_MIGRATIONS_ENABLED` are `true`. In GitHub **Settings → Secrets and variables → Actions**, confirm the repository secrets `STAGING_DB_URL` and `PRODUCTION_DB_URL` use the corresponding Session pooler URIs. Both use `aws-0-eu-west-1.pooler.supabase.com:5432`. The production username is `postgres.yzjuwjcurtxiqhfdmfsk` and the staging username is `postgres.ysncsphnwaizkeilvcvp`. With owner approval, set the new repository variable `PRODUCTION_MIGRATION_APPLY_ENABLED` to `true`. The earlier `PRODUCTION_MIGRATIONS_ENABLED` variable belonged to the standalone preview.
3. Merge the green release PR. In Actions, open **Release** and follow **Deploy published release** through staging SQL, production SQL, and the frontend deployment. Record the release SHA and migration version from the run. Confirm the expected migration and SQL outcome in production, followed by the deployed frontend version.
4. If a database step fails, inspect its job summary and the two migration journals before retrying the existing tag. A later error can occur after one or more migrations committed. Keep the previous frontend serving, and verify which versions already applied before recovery.

The planned `v0.2.3` migration adds the PostgreSQL description of `public.recipes.created_by`. After staging and production each report successful migration delivery, query the corresponding project's SQL Editor for version `20261208090000` and its catalog description:

```sql
SELECT version
FROM supabase_migrations.schema_migrations
WHERE version = '20261208090000';

SELECT col_description(attrelid, attnum) AS creator_description
FROM pg_catalog.pg_attribute
WHERE attrelid = 'public.recipes'::regclass AND attname = 'created_by';
```

Expect one version row and `Profile of the recipe creator. Deleting the profile clears this reference and preserves the recipe.`

The owner ran `BASELINE_TEST_CONTAINER=fcookbook-recipes-test-baseline-creator node --test tests/supabase-baseline/auth-profiles.integration.mjs` via the isolated PostgreSQL harness on 2026-12-08. The baseline returned an empty description and the new assertion failed as expected. With the migration applied, both tests passed, including the existing check that deleting a profile preserves its recipe and clears the creator reference.

Writing access to workflows carries access risk for repository secrets; the owner accepted that arrangement. The repository has been public since 2026-12-28, so pull requests from forks are in scope, but GitHub never passes repository secrets to `pull_request` runs from forks, and production promotion runs only from the owner-authorized release deployment. See [GitHub repository secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-a-repository).
