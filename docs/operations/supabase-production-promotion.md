# Production migration promotion

Production project `yzjuwjcurtxiqhfdmfsk` and staging project `ysncsphnwaizkeilvcvp` share the validated application schema. On 2026-12-07 the owner registered versions `20261204000000`, `20261204000100`, `20261204000200` and `20261207000000` as applied in production. The CLI dry-run reported that the database was up to date. A separate MCP catalog check confirmed exactly those four versions and the unchanged application fingerprint `ae3bd842d18f469ddcee042ee449595c`.

The first successful [staging run](https://github.com/GoldenTRF/FCookBook/actions/runs/47891517208) verified commit `074c31801d7aa551de69b02225f60c0c57695084`, completed the staging job and emitted the same four file hashes as the repository. Following runs retain the record as an Actions artifact.

## First increment

The owner approved a production connection secret in this repository and a manually started workflow for a published release tag. The first hosted rehearsal previews SQL only. It verifies the selected release and compares its migration files with the successful staging job before opening a production connection. The production connection uses the Session pooler with TLS. The preview uses the same concurrency group as the production website workflow.

The staging artifact records the exact source revision and ordered migration hashes after a successful CLI run. A different staging commit can prove the same set of migration files when every name and hash matches. GitHub run metadata must identify the trusted staging workflow on `master`, and the artifact revision must match the recorded run revision. The artifact is not a catalog snapshot or browser acceptance. Editing applied migrations in place invalidates the basis for matching files to previously applied SQL. Use a new migration for each change. Record runtime acceptance separately.

## Hosted rehearsal

1. Merge the reviewed preview change through the usual PR and CI process. Arrange a published release that contains the four registered migration files. A tag from before their addition cannot match this rehearsal.
2. Find a successful **Staging migrations** run with a `fcookbook-staging-migration-manifest` artifact. Earlier successful runs only logged the manifest. If the artifact is missing or expired, run staging again from `master` with the same migration set.
3. In GitHub **Settings → Secrets and variables → Actions**, create the repository secret `PRODUCTION_DB_URL` with the production Session pooler PostgreSQL URI. The username must be `postgres.yzjuwjcurtxiqhfdmfsk` and the endpoint is `aws-0-eu-west-1.pooler.supabase.com:5432`. Set the repository variable `PRODUCTION_MIGRATIONS_ENABLED` to `true` when ready to rehearse.
4. From **Actions**, run **Preview production migrations** on `master` for the published tag and numeric staging run ID. Keep the production credentials in GitHub. Test accounts and the staging secret stay separate from production.
5. Confirm the release SHA, staging evidence and successful dry-run. For the initial four registered versions, expect an up-to-date plan. Verify the remote journal still has those four versions.

On GitHub Free for private repositories, writing access to workflows carries access risk for repository secrets. The owner accepted that arrangement. See [GitHub repository secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-a-repository).

## Verification evidence

The staging artifact check failed as expected in two cases before the artifact step existed, and the initial preview check failed in 15 cases before its behavior existed. A second preview test cycle observed four expected failures for the missing output diagnostics. The developer and architect then verified the combined behavior with `./node_modules/.bin/vitest run tests/productionMigrations.test.ts tests/stagingMigrations.test.ts tests/deployWorkflows.test.ts -t 'production migration preview|staging migration delivery|exact-SHA verification'`. The independent run passed 41 checks and filtered two. Node syntax, focused ESLint and `git diff --check` passed. The GitHub and CLI boundaries were simulated, so the hosted rehearsal remains pending. The tests keep stage evidence verification separate from the credential-bearing database step.

The preview prints a no-pending result when CLI output matches the observed no-op message. It prints pending names only when it recognizes the format and the names match the ordered verified migration list. An unknown format is reported as undetermined. Check the database history manually in that case.

## Before enabling application of SQL

The current website deployment flow still follows published releases. Before enabling production SQL application, require verified production database status before deploying a site that needs new schema. Keep preview and application tied to tested migration hashes, reject stale or divergent migration history, and ensure a failed production migration blocks the website deploy. Use a separate owner decision for activation and test success, failure and retry before cutover.
