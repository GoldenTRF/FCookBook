# Staging migration automation

The staging automation subsequently passed on GitHub. The same staging project and concurrency group protect the staging step of [production release delivery](supabase-production-promotion.md).

Staging project `ysncsphnwaizkeilvcvp` has four applied migrations. The owner confirmed schema parity, the staging browser smoke check, and Green for application checks and build. The workflow in this branch automates the database portion of staging delivery.

The executable tests first recorded 19 failures for missing workflow and delivery behavior. After implementation, developer and architect independently ran `./node_modules/.bin/vitest run tests/stagingMigrations.test.ts tests/deployWorkflows.test.ts -t 'staging migration delivery|exact-SHA verification'` and observed 20 passing checks and two filtered. Syntax, focused ESLint and `git diff --check` passed. The tests exercise the real delivery script with a simulated CLI. The developer and architect reviewed the target parser, manifest and process boundaries and retained them in one script. The hosted run remains unverified, and the owner's full checks were reported before this workflow change.

## Activation

1. Publish this branch through the project's usual reviewed PR process. Confirm the PR's reusable verification workflow runs the PostgreSQL job on GitHub. After review, merge into `master`.
2. In the repository's **Settings → Secrets and variables → Actions**, add repository secret `STAGING_DB_URL`. Paste the working staging **Session pooler** PostgreSQL URI. Its username is `postgres.ysncsphnwaizkeilvcvp`, host is `aws-0-eu-west-1.pooler.supabase.com`, and port is `5432`. The secret belongs only in GitHub or the owner's credential storage.
3. When ready for a hosted rehearsal, create repository variable `STAGING_MIGRATIONS_ENABLED` with value `true`. In **Actions**, choose **Staging migrations** and run it for `master`.
4. Verify the run checks the selected commit, completes its staging migration job, and prints an ordered list of migration hashes. With the current staging state, the initial run should have no pending SQL. Verify that the four remote versions still match the repository and that the staging catalog fingerprint remains the same. Retain the run link and result.

Once enabled, a push to `master` starts this workflow and reruns verification for that exact revision before deployment. Stage migration runs share one concurrency group. GitHub may replace an older pending run when a newer run enters the group. Remove or disable `STAGING_MIGRATIONS_ENABLED` to prevent future automatic runs. Inspect any active run separately before attempting another deployment.

Use a test-only staging project. On GitHub Free for private repositories, repository writers who can introduce workflows must be trusted with repository secrets. The production rollout will need its own explicit authorization and credentials. See [GitHub repository secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-a-repository).

## Reading a run

The runner checks that the URI points to the exact Session pooler endpoint and staging database before starting the CLI. It previews pending versions and applies them with Supabase CLI 3.5.0. A failed preview or apply fails the run. Logged hashes describe the checked-out migration files after successful CLI completion. Keep a separate record of staging runtime acceptance for the candidate release.

If verification fails, fix the reported check before rerunning. If deployment itself fails, compare the remote version list using [the staging CLI runbook](supabase-staging-bootstrap.md) before retrying. A GitHub runner can lose its connection after SQL has committed, so the database journal is the recovery reference.

The first hosted rehearsal, [run 47883238454](https://github.com/GoldenTRF/FCookBook/actions/runs/47883238454), passed application and PostgreSQL verification. GitHub rejected the staging job's incorrect `actions/setup-node` SHA in **Set up job**. The CLI never started. The fix uses the same full action SHA as the successful verification jobs and checks that the pins match. The old assertion passed one focused test before the fix. With the corrected expectation, the same test failed on the SHA mismatch before the workflow changed. After the fix, all 19 staging workflow checks passed, along with focused ESLint and `git diff --check`. The small change requires no additional abstraction. Confirm the fix in a new run on the corrected commit.
