# Release and deployment process

## Approved policy and actual status

Approved direction: GitHub Flow/master, short-lived PR branches, Conventional Commits, SemVer/v-tags, Release Please/changelog/GitHub Releases, Actions CI/CD, Issues/Milestones, exact-release Wrangler deploy, metadata and Supabase migrations. **Implemented and locally verified:** PR title validator/template and read-only reusable CI. **Implemented locally, awaiting hosted acceptance:** exact-candidate publication, retained-artifact deployment/retry and JSON metadata. Local evidence: [release](verification/release-automation-2026-12-04.md), [deployment](verification/deploy-automation-2026-12-04.md). **Not implemented:** migration baseline, UI version display and intentional rollback. See [ADR 0005](decisions/0005-exact-candidate-publication.md) and [activation checklist](history/github-cloudflare-setup.md). Hosted Actions acceptance is outstanding. No existing history rewrite. Owner authorization is required for commits/pushes/publication/deployment/remote configuration.

Hosted update (2026-12-04): the owner integrated PR #1, accepted green PR/master CI, and merged the green `0.1.0` Release Please PR #2. Publication stopped before creating a tag/release because the workflow-run API returned an empty `pull_requests` array for successful exact-head CI. Cloudflare's legacy automatic Git deployment is disabled; preserved active version is `ee7b853e-1b4b-4e10-9dee-9e2061eefd96`. Deployment acceptance remains pending. A local checkout may still contain pre-squash history and version `0.0.0`; update it while preserving changes before the next PR. Current config is wrangler.json. Master means integrated development; production should identify an explicitly released revision after transition.

The owner confirmed **GitHub Free** for the private repository on 2026-12-03. On 2026-12-28 the owner made the repository public after the private-repository Actions quota ran out (issue #215); it stays on GitHub Free. Public repositories on Free can use branch protection and rulesets, but none are configured; the passages below describe the procedures in force, not enforced rules. Local R3/R4 implementation is integrated and independently verified; hosted acceptance is pending. Private-repository branch protection is unavailable on this plan; do not present a passing CI convention as an enforced merge restriction. The owner reviews green checks before squash merge. Future release/deployment workflows must explicitly wait for validation rather than relying on protected branches. No paid features, environment protections or subscription/billing changes are part of the plan.

The owner-selected usable product target is v1.0.0: login, registration, administration and adding dishes without photos, as bounded in [requirements](requirements.md#v100-release-boundary). On 2026-12-04 the owner selected an intermediate **v0.1.0** to exercise delivery, with automatic deployment after publication and manual retry after a deployment failure. This does not authorize actual publication/deployment or replace the v1.0.0 goal. Before 1.0.0, the owner approved fix/perf → patch and feature/breaking → minor; the 1.0.0 transition remains an explicit product-readiness decision. The earlier tentative v0.2.0 administration assignment is superseded. [Account setup and cutover](history/github-cloudflare-setup.md) records the confirmed choices and remaining remote steps.

## Local PR/CI and planned release delivery

### Git and conventions

Branch from master with feat/fix/chore/ci prefixes; focused PR → CI → architect review → owner acceptance → squash merge. Validate PR titles including edited titles (`pr-title.yml`) and use the title as squash subject. Types: feat/fix/perf/refactor/test/docs/chore/ci/build/revert; explicit breaking marker policy. Prefer squash-only and linear history; no force push/deletion as a project convention. On the Free repository these are owner procedures/settings recommendations, not protected-branch required checks. Do not impose an impossible external approval rule on a sole maintainer. Never assume environment approval gates or upgrade the plan without owner approval.

The implemented CLI accepts `TYPE[(SCOPE)][!]: SUBJECT`, with exactly one separator space, a subject starting with a non-whitespace character, and optional scope `[a-z0-9]+(?:[./-][a-z0-9]+)*`. It rejects controls/line separators and imposes no arbitrary length limit. English subjects remain a review convention. Use `PR_TITLE='feat(auth): add approval screen' node scripts/validate-pr-title.mjs` locally. The workflow passes the title through env, never interpolates it into shell code, and does not log raw title data. The PR template requests scope, verification/TDD evidence and relevant review notes. The owner must keep the final squash subject equal to the checked title; CI cannot control that dialog on this plan.

### Bootstrap and changelog

Inventory hosted releases/tags and integrate dirty auth/UI through an approved reviewed process first; current HEAD is not the current application. Root Node release strategy, plain vX.Y.Z tags, aligned package/lock/manifest. The local configuration uses an empty initial manifest and explicit initial-version=0.1.0. Actual pinned-library fixtures confirm the bootstrap and subsequent patch/minor proposals; real hosted history acceptance remains outstanding. Verify that the pinned action/library supports this option and produces exactly that first version against real history. Never seed 0.1.0 as a previously released version.

Test first and subsequent proposals before activation. Avoid a persistent release-as override, which could pin future proposals; if the chosen pinned version requires such a fallback, scope it to bootstrap and remove it in a reviewed follow-up. The owner approved bump-minor-pre-major=true and bump-patch-for-minor-pre-major=false on 2026-12-04: pre-1.0 breaking changes increment minor, features still increment minor, fixes/perf increment patch. Existing setup subjects are not Conventional Commits: do not rewrite them; add an accurate reviewed foundation summary. bootstrap-sha is an exclusive history boundary, not a version override. Select it only after reviewed integration. The owner explicitly approves Release PR merge/publication; no auto-merge. All version/changelog/manifest/package/tag/UI values must agree.

Changelog sections (owner-approved 2026-12-09): `changelog-sections` makes every PR title type visible in the Release PR body and `CHANGELOG.md` — Features, Bug Fixes, Performance Improvements, Reverts, Code Refactoring, Documentation, Tests, Build System, Continuous Integration, Miscellaneous Chores — so technical changes are tracked alongside user-facing ones. The section types must match `scripts/validate-pr-title.mjs`; `tests/releaseConfig.test.ts` enforces this. Accepted consequence: Release Please skips a proposal only when the release notes are empty, so a period with only docs/chore/ci/refactor/test/build commits now produces a patch Release PR (for example 0.3.0 → 0.3.1). This supersedes the earlier "docs/chore → no release proposal" fixture result. Version bumps are unchanged: features and breaking changes bump minor before 1.0, everything else bumps patch. The owner may leave such a Release PR open until there is something worth releasing.

### User-facing News gate

Owner-approved 2026-12-09 ([ADR 0013](decisions/0013-user-facing-news-and-release-gate.md)). Since 2026-12-31 the project skill `release` runs the whole procedure below, preceded by the release checks and followed by the deployment check. Each released version needs a plain-language entry in `src/content/news.ts`, shown on the "Новости" page. `npm test` fails when the `package.json` version has no entry, so a Release PR stays red until the entry is merged. Procedure when a Release PR is ready to merge:

1. Confirm that no other PR is planned for this release.
2. Ask the agent to prepare the News entry (project skill `release-news`); review and edit the draft.
3. Merge it as a separate PR titled `docs(news): add X.Y.Z notes`. Release Please refreshes the Release PR.
4. Run the Release PR CI; it passes once the entry exists. Then merge the Release PR as before.

Do not add an entry for a version before its Release PR contents are final: the gate checks presence, not completeness.

Never merge a red Release PR. No branch protection or ruleset is configured, so nothing prevents it. If a Release PR is merged without its entry, the pending candidate (`autorelease: pending`) fails `Verify release candidate` in the Release workflow after every later green master CI, nothing is published or proposed, and the Release workflow stays red. No recovery procedure exists yet ([TD-14](technical-debt.md)); recovery is a separate owner-authorized operation.

### Workflow topology and credentials

Implemented locally: ci.yml for PRs to master, master pushes and manual dispatch; pr-title.yml for PR titles, including edited titles; verify.yml for reusable exact-revision checks. Job selection and the single verification per master revision are described in [Actions minutes and job selection](#actions-minutes-and-job-selection). PR CI checks out the PR head SHA (change detection checks out the PR merge commit, see [Actions minutes and job selection](#actions-minutes-and-job-selection)); push/manual CI checks the event SHA. The reusable workflow rejects non-full-SHA inputs before checkout and disables persisted checkout credentials. Node comes from `.nvmrc`; official checkout/setup-node actions are pinned to verified full commits. Concurrency cancels superseded same-PR runs and is absent from the reusable workflow, keeping future release callers separate. See [verification and hosted acceptance](verification/pr-ci-foundation-2026-12-03.md).

Local release.yml runs after a successful master CI run, selects the exact pending candidate and publishes it only when it is the CI-verified revision or after verify.yml passed for it. Release Please v4.4.1 is pinned to 5c625bfb5d1ff62eadeeb3772007f7f66fdcf071 and only proposes PR/version/changelog changes. The reusable/manual deploy.yml verifies the selected release SHA, retains the original checksummed artifact and serializes automatic deployment/manual retry. RELEASE_AUTOMATION_ENABLED must remain absent/disabled until cutover acceptance.

Implemented CI commands: Node 24 LTS, npm ci, lint, test/strict TS and build; read-only contents permissions with no production secrets. Build values use a reserved `.invalid` host and a fake publishable key, with no production DB interaction. No pull_request_target is used. Only npm downloads are cached by the lockfile; node_modules and build artifacts are not cached. Tests parse the actual YAML and execute CLI/run-step fixtures; they do not substitute for GitHub runner/event/token/cache acceptance. Standard Ubuntu runners and no matrices/schedules are used; account usage/billing settings have not been changed.

Release selection enumerates pending merged Release PRs and requires a single approved bot candidate. Verification targets its full merge SHA, including when master has advanced; publication requires current-head PR CI, aligned version files and candidate ancestry to master. Tag writes explicitly use the verified SHA. Matching existing publication can be recovered without duplicate writes. Release runs serialize without cancellation. GitHub reads/writes are not atomic against external administrator tag changes; one authorized publisher and hosted acceptance remain required.

Simplest initial token proposal: narrowly scoped repository GITHUB_TOKEN; enable Actions PR creation. Current GitHub docs permit opened/synchronize/reopened token-created PR workflows in an approval-required state: owner starts Release PR CI. Test actual behavior here. If unattended CI is required, use repository-scoped GitHub App installation token instead of broad PAT. Local workflows use GITHUB_TOKEN; its hosted permissions and bot-PR approval behavior remain unverified. Prefer this manual-approval option for the current single-owner workflow; an App adds installation/key maintenance in exchange for unattended runs.

Use the bounded publisher outputs to invoke deploy directly (`release_created` also signals recovered matching publication). Publication and deployment are separate states. A deploy failure preserves the GitHub release and the existing live site. Retry the same published tag.

### Deployment and metadata

Validate existing published tag, resolve to full commit, verify consistency, checkout that SHA. Reject arbitrary refs, moving tags, mismatches and unsupported draft/prereleases. Validate/quote structured inputs instead of interpolating shell text. Never deploy master HEAD in place of the release. Use locked local Wrangler, not unpinned npx.

Build with approved production Vite values after checks. package.json supplies version; the artifact generator writes version.json with full SHA/UTC timestamp and _headers with JSON content type/no-store. Actual local Wrangler serving was checked; missing JSON returns SPA HTML and must be rejected. UI version display/local fallback remain future work.

Retain a checksummed release artifact (e.g. GitHub release asset) before deployment. Record tag/commit/toolchain/version/artifact digest/nonsecret build-environment fingerprint and Cloudflare deployment/version ID. Automatic and manual retry share production concurrency, cancel-in-progress false; rollback is not implemented. Reject stale automatic candidates to prevent late downgrade; concurrency is not guaranteed FIFO.

Expected secret CLOUDFLARE_API_TOKEN; variables CLOUDFLARE_ACCOUNT_ID, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, PRODUCTION_URL=https://fcookbook.loldani34.workers.dev. Scope token to required account/Worker operations; do not disclose/reuse an old build token. Environment-scoped secrets/tracking where private plan supports them; otherwise owner-controlled dispatch/repository controls. Vite values must be present at build, not only Worker runtime.

Inspect actual Builds repository/branch/triggers/watch paths/commands/env/deployed revision. Prepare and dry-run replacement first; owner sets credentials and approves cutover. Pause conflicting builds, disable old production trigger at agreed window, then enable one authorized publisher. Keep previous deployment serving and document recovery. Wrangler config does not contain Builds triggers.

Smoke verification: expected version/commit JSON with correct content type/cache, assets and nested URL reload. Record release vs deployment success separately. Before retry after uncertain upload, inspect actual deployed state.

After repeated immediate verification failures on `0.1.0` and `0.1.1` followed by correct public metadata, deployment verification now waits for serving convergence: at most 12 complete strict smoke attempts, with 5 seconds between failures (55 seconds of intervals plus HTTP request time). Only GET verification repeats; build, artifact retention and Wrangler are outside the retry loop. Persistent metadata/header/byte/route mismatch still fails without a success record. Matching-current recovery uses the same bounded verification and retains its active Cloudflare version stability check. Controller code is checked out from the trusted workflow event SHA separately from the released source, so a reviewed controller correction can verify an already published release without changing its artifact. Local tests cover these contracts; hosted acceptance of this refinement is pending.

### Retry and rollback

The initial manual dispatch selects the existing latest stable published tag for retry only; resolve SHA and verify version/provenance with the same deploy/concurrency path. Prefer original retained artifact or verified existing Cloudflare deployment version. Cloudflare documents rollback to an existing Worker version, but native rollback/retention/static-assets compatibility must be verified for this Worker before promising it; already-open pages may request assets from a newer version. Rebuild of an old tag may differ due to tooling/environment and must be labelled accordingly.

Older-release rollback needs owner approval and separate DB compatibility check. Frontend rollback does not roll back schema. No deleted tags, master rewrite or automatic destructive down-migration.


## Actions minutes and job selection

Issue #215, after the free-tier minutes for private repositories ran out in December 2026. GitHub bills each job rounded up to a whole minute; skipped jobs cost nothing.

**PR events.** `pr-title.yml` runs `Conventional PR title` on `opened`, `synchronize`, `reopened`, `edited` and `ready_for_review`. `ci.yml` does not listen to `edited`, so a title or body edit neither reruns nor cancels verification. On the other PR events `ci.yml` first runs `Detect changed paths`: it checks out the PR merge commit (`github.sha`, the revision GitHub loaded the workflow from, so the classifier script always matches the workflow) with full history, lists the files changed between the PR base and the PR head since their merge base (`git diff --name-only --no-renames -z base...head` with the event's base and head SHAs, both sides of a rename; the merge commit itself is not diffed, so files that only master changed do not count) and classifies them with `scripts/ci-changed-paths.mjs`:

- **Docs-only allowlist:** `docs/**`, any `*.md` file, `.claude/**`. A PR whose changed files all match skips `Lint, test and build` and the database job.
- **Database paths:** `supabase/**`, `tests/recipes-db/**`, `tests/supabase-baseline/**`, `src/services/**`, `src/types/**`, `scripts/**`, `.github/workflows/**`, `package.json`, `package-lock.json`, `.nvmrc`. The database job runs only when a non-docs change matches one of them.
- Any other changed file runs `Lint, test and build` only. An empty file list runs everything. A git failure fails `Detect changed paths`; verification is then skipped and the CI run is red, so rerun it.

**How a skipped verification is reported.** The decision is passed to `verify.yml` as the `code` and `database` inputs, and the jobs inside it are skipped with a job-level condition. A skipped job keeps its check name (`Verify revision / Lint, test and build`, `Verify revision / Verify database migrations and recipe access`) and GitHub reports it as skipped, which counts as passing for a required check. The check names did not change. A workflow-level path filter is not used, because it would leave a required check pending.

**Superseded runs.** `ci.yml` and `pr-title.yml` each cancel their own superseded runs for the same PR. Master, staging and release runs are never cancelled.

**One verification per master revision.** A push to `master` runs `ci.yml` once, with every verification job: the `code` and `database` inputs are always true outside pull requests. `staging-migrations.yml` and `release.yml` start on `workflow_run` when CI completes and act only when that CI run concluded `success`, was a `push` to `master` and came from this repository (not a fork). They use `github.event.workflow_run.head_sha` as the revision; under `workflow_run`, `github.sha` is the default-branch tip and is not used for the deployed revision. Staging applies the migrations of exactly that revision, and only while it is still the master tip (`head_sha == github.sha`): an older green CI that finishes late or is re-run after master moved on is skipped, because the CI of the newer tip deploys its migrations too. Controller code (`scripts/release-publish.mjs` in `Select release candidate` and in the `.release-controller` checkout of `Publish verified release`, and the controller in `deploy.yml`) is always checked out at `github.sha`, the trusted workflow event SHA of ADR 0005; `head_sha` is only the input revision and the value compared with the selected candidate, and publication checks out the candidate itself only as data. Release publication reuses the CI result only when the selected revision equals that head SHA (also when no candidate is pending, where the selection returns the head SHA). A pending candidate with a different merge SHA, for example when master has moved on, is verified by `Verify release candidate` first. `Propose next release` runs after every successful publication step and `Deploy published release` after one that created a release, also when `Verify release candidate` was skipped because the CI result was reused: both jobs check `needs.publish.result` explicitly, since a job condition without a status function gets GitHub's implicit `success()`, which is false when any job in the needs chain was skipped. A failed or cancelled publication runs neither. A CI run that failed, was cancelled, came from a PR, another branch or a fork starts these workflows, but every job is skipped and the run does not join the staging or release concurrency lock, so it cannot replace a pending deployment.

**Manual runs.** `workflow_dispatch` still works for every workflow. A manual staging or release run on `master` has no CI result to reuse and always runs `verify.yml` for its revision first. The deployment workflow (`deploy.yml`) still verifies the released revision itself.

**Database suite list.** For `pull_request` events GitHub loads `verify.yml` from the PR merge ref but the verification jobs check out the PR head. The database job therefore runs `tests/recipes-db/run-all.mjs`, which lives in the checked-out revision and holds the ordered suite list (the baseline suite first). Add a new database suite runner to that file, not to the workflow.

**PRs branched before issue #215.** `Detect changed paths` runs the classifier from the merge commit, so it works for these PRs without a rebase, and `Lint, test and build` runs only `npm` scripts that every head has. Only the database job depends on a file the old head lacks: it fails with `MODULE_NOT_FOUND` for `tests/recipes-db/run-all.mjs`. A PR that changes database paths therefore needs a rebase on `master` once; code-only and docs-only PRs do not.

**Estimated billed minutes** (verification job about 6 minutes, database job about 3, small jobs 1 each; not measured on hosted runners):

| Event | Before | After |
| --- | --- | --- |
| Code PR push (no database paths) | 10 | 8 |
| Code PR push with database paths | 10 | 11 |
| PR title or body edit | 10 | 1 |
| Docs-only PR push | 10 | 2 |
| Master push, no release | 31 (CI 9, staging 10, release 12) | 13 (CI 9, staging 1, release 3) |
| Master push with a release | about 47 | about 29 (deploy.yml keeps its own verification) |

## Database migrations in release delivery

Database preparation is tracked in [the Supabase environment task](history/supabase-environments-task.md) and [ADR 0010](decisions/0010-supabase-environments-and-migrations.md). The release deployment verifies the exact source revision, runs its SQL on staging, checks the migration manifest and applies pending production SQL before the frontend job. The same gate applies to a manual deployment retry. Production migration delivery uses the deployment serialization scope and a separate owner-enabled flag. See [activation and recovery](operations/supabase-production-promotion.md).

Pin Supabase CLI, use Docker-compatible isolated local environment. Capture actual remote schema and migration history; include application objects, grants/RLS and application-owned auth-schema triggers/functions without managed Auth internals/user data. Review definitions/security, then clean replay and allowed/denied-operation tests.

Current CLI docs state schema pull can write remote migration history: it is not automatically read-only. Prefer inspected schema-only dump/read-only catalogs as initial evidence or isolate pull from production. Remote pull history writes, repair and db push need concrete reviewed owner authorization; no blind --yes. Baseline equivalence must be proven before marking anything applied.

Future changes are migration files; use compatible expand-and-contract where practical. Frontend deployment must not automatically run destructive schema changes. Remote history-only reconciliation is a separate approved operation after local verification.

## Official references

Checked 2026-12-03; recheck versions/flags during implementation.

- [Release Please action](https://github.com/googleapis/release-please-action), [bootstrap](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md), [config schema](https://github.com/googleapis/release-please/blob/main/schemas/config.json).
- [Workflow-token events](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow), [branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).
- [Cloudflare Builds sources of truth](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).
- [Supabase CLI](https://supabase.com/docs/reference/cli/supabase-db-pull), [local tooling](https://supabase.com/docs/guides/local-development/cli/getting-started).
