# Supabase environments and migration delivery

Date: 2026-12-06. Branch: `chore/supabase-environments`, based on local `master` at `a902f160aed1d74421a020d0eef15b1dd046315c` (package version 0.2.1).

Status. Issue #19 recovery is complete. The owner confirmed isolated Green for the Auth/profile and recipe-grant migrations. [Local replay and production schema comparison](../verification/supabase-local-replay-2026-12-07.md) passed for the application objects covered by the manifest. The owner applied all four migrations to staging project `ysncsphnwaizkeilvcvp` and confirmed its migration list, [catalog fingerprint](../operations/supabase-staging-schema-verification.md) and [staging Auth smoke check](../operations/supabase-staging-auth-smoke.md). The stage delivery workflow passed on GitHub. Production history registration is complete. The owner chose [release-integrated production migration delivery](../operations/supabase-production-promotion.md) after two manual preview runs failed during GitHub startup. Hosted acceptance of the new path is pending.

## Outcomes

On 2026-12-07 the owner completed the issue #19 rollback. The [MCP post-check and initial baseline inventory](../verification/supabase-post-rollback-inventory-2026-12-07.md) records the resulting schema and the observed Auth/profile prerequisites.

1. Production contains real application data and is isolated from development/staging accounts and writes.
2. A fresh isolated Supabase environment can be created from reviewed repository migrations, including application-owned Auth/profile prerequisites.
3. The exact migration set verified on staging can be promoted with a selected release; staging data never replaces production data.
4. Failures, retries, incompatible clients and recovery have observable, tested contracts.
5. Production changes remain owner-controlled and traceable to release revision, migration versions and checksums.

## Preparation evidence

- Owner-designated existing project: `yzjuwjcurtxiqhfdmfsk`. On 2026-12-06 the owner confirmed issue #19 SQL was executed manually through SQL Editor. This is not a current catalog inspection or confirmation of its migration-history state.
- Issue #19 working changes were saved with `git stash push --include-untracked`. Immutable stash object: `1d04dbfe92565ab458a820b473a6d8d4efab5e7b`; message: `feat/19-add-update-notif: preserve work before Supabase environment setup`. It contains 24 files, including untracked feature SQL/tests/documentation and the unrelated recipe-editor design note. Ignored local configuration was not stashed.
- The feature branch and `master` pointed to the same base commit at preparation. Creating this task branch did not discard feature commits or rewrite history. Do not apply the feature stash onto this branch.
- Active migration files on the task branch are `20261204000100_recipes.sql` and `20261204000200_recipe_ingredients.sql`. The notification migration remains in the stash; it must not enter the active migration chain while its feature is deferred.
- The recipe migration requires existing profiles and Auth helpers. There is no tracked Supabase CLI config, complete replayable Auth/profile baseline or pinned CLI dependency.
- `verify.yml` runs application lint/tests/build with inert Vite values; it does not execute the separate PostgreSQL suites. `deploy.yml` selects an exact published revision and serializes production work. Its controller performs final stale/current-state checks immediately before Wrangler.
- Historical architecture, roadmap and release evidence contains earlier pending statuses. Current remote state must be established independently; older statements about absent migration history are not today's facts.
- A separate GPT-6.2 Sol Medium developer prepared [three isolated recovery checks](../../tests/supabase-recovery/README.md). The architect reviewed the actual fixture, target guard, snapshot assertions and dependency-failure scenario and independently reran `node --check`. The owner subsequently reported one pass/two failures and explicitly confirmed both expected missing-recovery causes. Rollback implementation was authorized to the developer only after that verified Red. The owner then confirmed Green; developer/architect completed the refactor assessment without edits. Actual remote inspection/backup/recovery remains pending; see [preparation evidence](../verification/supabase-environments-preparation-2026-12-06.md).
- Owner follow-up: CLI 3.5.0, Supabase Free/no hosted backups, MCP authenticated according to the owner. Enabled MCP endpoint is locally confirmed, but the active task environment does not yet recognize that server. Owner selected restarting Codex and continuing this task. Pinned CLI dump flags were independently read from the cached executable; [private logical export instructions](../operations/supabase-backup-preparation.md) are prepared. No dump or remote SQL was executed.
- After restart still exposed no Supabase tools, the owner supplied [targeted SQL Editor catalog evidence](../verification/update-notification-live-catalog-2026-12-06.md): PostgreSQL 17.12, the expected #19 feature objects/definitions, no migration-history relation, no reported external dependencies/body references, one acknowledgement row. The owner confirmed no feature frontend deployment. Full legacy baseline inventory and backup/recovery execution are still outstanding.

## Scope and protected behavior

Keep GitHub Flow, `master`, short-lived branches and exact-release production delivery. Do not add a permanent `develop` branch or a second automatic publisher by default. No changes to recipe requirements, UI placeholders, account states or current authorization semantics.

Protect Auth identities, profile values, registration trigger behavior, approved-member reads/creates, creator/current-approved-admin edits/deletes, RLS/grants, RPC validation and race protection. Client guards remain presentation only. Production data and service credentials never become test fixtures or browser build values.

All lengthy/resource-intensive execution, Docker processes, full regressions, dependency installs and hosted workflows belong to the owner under AGENTS.md. Developers prepare meaningful tests; verified executable Red precedes behavioral implementation. Commit/push/publication/deployment/history reconciliation and billable resources are not implicitly authorized by this document.

## Proposed environments

| Environment | Backend | Frontend | Data and access |
| --- | --- | --- | --- |
| Local development | Pinned Supabase CLI and isolated local Docker stack | Local Vite | Synthetic accounts/content; safe to recreate only the explicitly disposable environment |
| Staging | Separate hosted Supabase project | Separate Worker/address and stage-specific build | Synthetic representative data; no production credentials |
| Production | Existing owner-designated project after verification | Existing production Worker | Real data; one controlled migration/deployment path |

Verify Supabase plan, active-project allowance, region, pausing, backup/restore capability and expected monthly cost before creating staging. Native Supabase Branching is an alternative requiring a separate cost/topology decision, not an additional publisher to enable alongside this design.

Vite embeds URL/publishable key during build: stage and production need separate artifacts/configuration. Inventory Auth settings, redirect URLs, Edge Function deployments/secrets, extensions, platform/PostgreSQL versions and any Storage resources separately. SQL migrations do not reproduce all dashboard settings or deploy Edge Functions.

## Work packages and acceptance

### P0 — Preserve deferred feature and prepare its reversal

Preservation and targeted rollback are complete. The owner waived the backup for this rollback and executed the reviewed SQL. MCP confirmed removal of the three feature objects, the seven remaining tables and the absence of a migration history relation. The [recovery record](../operations/update-notification-recovery.md) retains the isolated test and live catalog evidence.

Acceptance evidence covers the exact target and scope, isolated rollback Red/Green and the live catalog post-check. The owner accepted deletion of the one acknowledgement row without a recovery copy. Browser smoke checks and live row comparisons were outside the catalog verification.

### P1 — Read-only inventory and recovery evidence

Use a verified project-scoped read-only MCP connection or an approved read-only catalog/dump mechanism. Inspect definitions, ownership, indexes, constraints, grants/default privileges, RLS, policies, RPCs, custom Auth triggers and migration history. Inventory extension versions and environment settings. Never read/export passwords, access tokens or managed Auth internals into Git.

Acceptance: sanitized object manifest and current history evidence; application-owned versus managed objects identified; applied manual migrations reconciled as an explanation only; backup restoration demonstrated in an isolated target. Stop dependent implementation when evidence is incomplete. `db pull` is not a guaranteed read-only inventory operation.

### P2 — Complete baseline and local replay

Prefer a verified Auth/profile prerequisite migration before `001`, preserving the existing recipe migration chain. Do not copy the synthetic test fixture: it drops `public`/`auth` and replaces managed Auth behavior. If inspection demonstrates that a consolidated baseline is necessary, document and review that alternative before changing migration history/files.

The first cycle targets `20261204000000_auth_profiles_baseline.sql`. A dedicated replay test starts with the platform-shaped Auth prerequisites and exercises the application signup/profile behavior. It then checks authorization and integration with `001` and `002` as defined by the focused test package. The owner runs the existing recipe suite and the new replay test in an isolated PostgreSQL container. The architect verifies the expected missing application profile behavior before the developer writes the baseline. After Green, a local Supabase run verifies real Auth and effective grants.

Pin the CLI version after compatibility inspection; do not install global Node tools. Capture application-owned registration triggers on managed Auth tables explicitly, without recreating managed tables. Keep synthetic seed data separate from production migrations; fixed application dictionaries may be migration data.

Acceptance: clean local Supabase replay and upgrade from the recorded prior state both pass. Real Supabase signup/profile creation and allowed/denied RLS/RPC requests pass with disposable accounts. Expected post-rollback production schema and replayed schema match, allowing documented platform-owned differences. No remote applied-version registration until equivalence is demonstrated and the exact history operation is separately authorized.

### P3 — Database verification in PR CI

Extend exact-revision verification with ephemeral database replay/upgrade/security tests. PR jobs receive no production or staging administrative secrets. Reuse meaningful isolated PostgreSQL cases while adding actual Supabase Auth integration where the synthetic fixture is insufficient.

The first CI increment is implemented on this branch. The reusable verification workflow runs baseline replay and recipe integration in an isolated PostgreSQL job after application verification. See [CI verification evidence](../verification/supabase-database-ci-2026-12-07.md) for the Red/Green results and the pending hosted check.

Acceptance: migration syntax/replay errors, changed applied files, unexpected history divergence and denied-operation regressions fail checks. Zero-test discovery is a failure. Order/time/state are reproducible, and test cleanup cannot target a hosted database. Workflow behavior itself follows Red/Green with API/process boundaries mocked; local tests do not prove hosted permissions.

### P4 — Staging delivery

After successful exact-revision checks, a controlled workflow updates staging SQL, required functions and the separate frontend. Run API/browser checks using dedicated stage identities. Record source SHA, ordered migration names/checksums and test result. Test the selected release candidate specifically; a newer stage head is not evidence for an older candidate.

The first increment covers staging SQL. The [activation runbook](../operations/supabase-staging-automation.md) records the repository secret, opt-in variable and first hosted rehearsal. Shared runtime acceptance is recorded separately for each release candidate.

Acceptance: stage targets cannot resolve to production; errors stop subsequent stages; no production secrets in PR jobs/logs/artifacts; existing production client and candidate client both work with the migrated schema when compatibility is claimed. Stage deployment and acceptance results are separate records.

### P5 — Production promotion and retry

Use the existing release deployment workflow for production SQL and frontend delivery. The exact published revision must pass verification and staging SQL, followed by production SQL under the same production serialization scope as a frontend retry. Check the latest stable tag before DB writes and again before uploading frontend assets. Both automatic and manual frontend deployment require the same DB gate.

The owner approved a repository-scoped production connection secret for the preview increment and requested release integration after the manual startup failures. Actual production application uses a separate explicit opt-in variable. Setting it and publishing the candidate release are separate owner actions. Observe the first hosted release with a compatible SQL change and verify both deployment outcomes.

The release gate verifies the staging manifest against the release SHA and file checksums, checks target identity and rejects divergent version history or an unrecognized CLI plan. This comparison is between the checked-out files used by the two jobs. Review applied files as immutable and inspect schema drift separately. A CLI dry-run reports pending versions.

For compatible releases: migration preflight → pending migrations → SQL/API checks → required compatible Edge Functions → frontend deployment → smoke verification. Incompatible changes need a separate phased rollout; never infer that DB-first is universally safe. Do not deploy frontend after a DB failure. Successful migrations remain recorded when a later operation fails; retry verifies state and applies only pending versions. Record DB success separately from frontend success, including uncertain outcomes after a disconnected client.

Acceptance: stale/wrong-target/concurrent attempts, committed-but-unreported migrations, DB failure, function failure, frontend failure after DB success and same-release retry are exercised. No automatic down migration/reset/repair. Preserve the original per-environment retained frontend artifact.

GitHub Free/private has no protected Environments for production secrets. Manual dispatch is an operational control, not independent protection against a writer changing workflows. Record who can run/edit workflows and read secrets. Keep credentials outside repository Actions if that threat model is unacceptable until the owner chooses a stronger control; do not assume a plan upgrade fixes every approval feature.

### P6 — Operations and cutover

Document backup retention, restoration rehearsal, tolerated data loss/downtime, schema drift handling, migration ownership and compatibility windows. Avoid routine manual Dashboard schema changes after cutover; urgent fixes must be captured as reviewed migrations before the next promotion.

Acceptance: one authorized publisher; real stage and production migration outcomes observed in the release run; no independent production DB deployment triggered by an ordinary `master` push. Restore and frontend rollback compatibility documented. On successful schema commit prefer a forward corrective migration; restoring a backup can discard later user writes and requires its own plan.

## Verification matrix

| Contract | Required evidence |
| --- | --- |
| Isolated development | Fresh local replay; guard rejects hosted/arbitrary test targets |
| Existing data preserved | Upgrade fixture populated before migration; explicit row/relationship assertions |
| Authorization preserved | Real Auth identities plus allowed/denied RLS/RPC and concurrent-operation cases |
| Exact staging promotion | Manifest and revision matching; changed/newer stage evidence rejected |
| Safe failure/retry | No frontend after DB failure; retry after committed SQL skips completed versions |
| Old client compatibility | Existing production artifact on new schema and candidate on new schema |
| Recoverability | Private backup restored in isolation; documented post-commit forward fix path |
| No unintended configuration writes | Workflow fixtures and separately owner-observed hosted target/permission checks |

Before each behavioral package the developer defines exact focused baseline/Red/Green commands and the architect reviews them. The owner runs required substantial commands and supplies results before dependent implementation. Final regression from the repository root remains `npm test`, `npm run lint`, `npm run build`; these are pending and not agent-run. `git diff --check` is a lightweight documentation check only.

## Decisions still requiring concrete evidence

- Supabase connection, actual catalog/history, private backup and recovery result.
- Stage plan/project/region/URL, resource allowance/cost and permitted accounts.
- Exact CLI/PostgreSQL versions and baseline strategy after inventory.
- Credential scope and storage, production workflow access model and promotion activation.
- Compatibility period, data-loss tolerance and acceptable downtime.

## References

- [Proposed ADR 0010](../decisions/0010-supabase-environments-and-migrations.md)
- [Supabase environments](https://supabase.com/docs/guides/deployment/managing-environments)
- [Migration workflow/history](https://supabase.com/docs/guides/deployment/database-migrations)
- [Project-scoped/read-only MCP](https://supabase.com/docs/guides/ai-tools/mcp)
- [Backup limitations and restoration](https://supabase.com/docs/guides/platform/backups)
- [GitHub Environment availability](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

Official documentation was consulted on 2026-12-06; check the pinned CLI's actual commands and supported flags during implementation.
