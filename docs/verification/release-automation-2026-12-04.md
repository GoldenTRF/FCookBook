# Local release automation verification

Date: 2026-12-04. Status: local implementation prepared; hosted acceptance and production cutover remain outstanding. No commit, push, GitHub settings change, release publication or Cloudflare deployment was performed.

## Scope and owner decisions

The owner selected an intermediate first release `v0.1.0`, automatic deployment after publication and manual retry after failure. The usable `v1.0.0` product boundary remains unchanged. The owner approved Release Please for version/changelog/Release PR preparation with a small exact-candidate publisher, and pre-1.0 patch bumps for fix/perf and minor bumps for features/breaking changes. Publication/deployment/remote activation still require their separate concrete authorization.

The owner reports the current Cloudflare Worker is connected to `GoldenTRF/FCookBook`, production branch `master`, root `/`, build `npm run build`, deploy `npx wrangler deploy`, with automatic deployment after push. These remote settings were not inspected by this developer. New release automation is inactive unless `RELEASE_AUTOMATION_ENABLED=true`; that variable must not be enabled before the owner-approved cutover.

Developer write ownership was limited to the new release config/manifest, `release.yml`, `scripts/release-publish.mjs`, three release test files and this evidence. Application/authentication code, package dependencies, existing CI and Wrangler configuration were not edited.

## Resulting contract

- Root Node release strategy starts at `0.1.0`, with plain `vX.Y.Z` tags, an empty initial manifest and no persistent `release-as` or fabricated previous release. Normal tests accept later Release PR version updates when package, lock and manifest agree.
- A read-only selector enumerates all closed pending PR pages and selects the single approved merged Release Please PR, or the event SHA for proposal-only verification. This permits revalidation of the actual release candidate after master has advanced.
- Existing `verify.yml` verifies the selected full SHA. The publisher then re-enumerates the candidate, verifies bot/branch/repository identity, merge SHA, current master ancestry, latest successful actual-head PR CI, aligned version files and the matching changelog section.
- Tag creation explicitly writes the verified SHA. Existing matching lightweight tags and published releases are reused, conflicting/draft/prerelease publications are rejected, and a moved tag is detected before release creation. No branch name is used to select the release commit.
- Publication recovery handles a tag left behind after failed release creation, interrupted label updates, and successful pending-label removal followed by a lost response. The last case recognizes only an existing published stable release whose target and tag exactly match the independently verified revision and aligned version files; it performs no writes. An ordinary newer master commit with the same old version does not trigger this recovery.
- The workflow invokes reusable deployment directly with the publisher's tag/SHA outputs. It does not depend on a `GITHUB_TOKEN`-created release event starting another workflow. Preparing the next Release PR is a separate job, so its failure does not suppress deployment of a successfully published release.
- Selection, verification, publication and proposal jobs have distinct permissions. No Cloudflare token is passed to those jobs. Only the reusable deployment call receives the explicit Cloudflare secret. Release orchestration is serialized without cancellation; deployment has its own shared production serialization.
- The CLI accepts only no arguments (publication) or the single argument `select`; it requires `GITHUB_OUTPUT` before any API use. Inputs are validated, HTTP failures stop subsequent operations and error messages do not include GitHub response bodies or tokens.

Release Please action is pinned to official `v4.4.1`, commit `5c625bfb5d1ff62eadeeb3772007f7f66fdcf071`. Its action metadata uses the Node 20 runtime; the application's setup-node pin remains Node 24. Hosted action-runtime acceptance is unverified. The selected action's lockfile contains `release-please@17.3.0`. Checkout/setup-node pins match the existing reviewed CI.

## Preparation and baseline

Read `AGENTS.md`, existing workflows/tests, package/build settings and release-process documentation. Test execution uses `/tmp/node-v24.23.0-linux-x64/bin` first on PATH: Node 24.23.0/npm 11.21.3. No separate Vitest build is needed. The affected existing baseline was:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH ./node_modules/.bin/vitest run tests/ciWorkflows.test.ts tests/prTitle.test.ts
```

Result: 54 tests / 2 files passed. The architect's initial full baseline passed 289 tests / 19 files plus strict test TypeScript, lint, build and Wrangler dry-run. Sandbox restrictions caused `spawnSync EPERM` for CLI tests in the first restricted run; rerunning the tests with permitted child-process execution resolved this environment issue. It was not counted as Red.

Scenarios covered configuration/bootstrap and later version updates; disabled automation and permissions; no candidate; exact candidate publication; stale event/master advancement; malformed inputs and identity; multiple candidates and pagination; failed/missing/cancelled/in-progress/wrong-head/wrong-workflow/latest-failed CI; version/lock/manifest/title/notes mismatch; HTTP failures and empty DELETE responses; existing/moved/conflicting tags; existing release and partial-failure recovery; safe CLI invocation and actual output handoff. Unit/API-boundary integration tests exercise real publisher/selector behavior with a controlled fetch boundary; parsed workflow commands are executed in child processes with fake GitHub responses.

## Observed Red and incremental Green

Each behavior change followed executed Red, minimal implementation, focused/affected Green and a refactoring assessment. Important actual failures are recorded below; they are not hypothetical expected failures.

| Increment / test | Observed failure before implementation |
| --- | --- |
| `releaseConfig > proposes the first Node root release...` | Missing config read as `{}` instead of required root Node/initial version/tag policy |
| `keeps pre-1.0 feature and breaking bumps minor...` | Missing explicit bump flags; rerun after owner policy approval reproduced Red before final addition |
| `accepts aligned generated Release PR versions...` | A real subprocess running the test against generated `0.1.0` files failed because the original assertion incorrectly required the manifest to stay empty forever |
| `does not publish or read version files...` | Missing API, then inert exported scaffold returned `undefined` instead of `{released:false}`; executable Red preceded behavior |
| `publishes only the verified merge SHA...` | Existing no-publication path returned `{released:false}` |
| Candidate identity/ambiguity gates | Invalid or multiple candidates incorrectly resolved as published |
| Actual-head CI gates | Missing, failed, cancelled, pending, mismatched or superseded-success evidence incorrectly allowed publication |
| Version and changelog gates | Inconsistent files/title still published; notes included the previous release section; missing section still published |
| `selects the pending merge SHA...` | Missing selector API, then inert scaffold returned `undefined` instead of selected SHA |
| HTTP/204 handling | HTTP failure JSON was processed as normal data; empty DELETE response caused JSON parse failure |
| Pagination | Candidate on page two was missed; valid CI on page two was treated as missing |
| Ancestry and identity hardening | Behind/diverged/wrong-base candidate was published; missing pending label and invalid head SHA were not rejected at the identity gate |
| Matching existing tag/release recovery | Tag and release POSTs were repeated unconditionally; conflicting existing publications were accepted |
| Moved-tag guard | Publication succeeded after the test moved the freshly created tag |
| Actual CLI output | Script exited successfully without writing any GitHub output |
| Final workflow topology | Missing selector/publication jobs and selected-revision dependency |
| Pending-label response-loss recovery | After deletion succeeded and its response was lost, retry returned `{released:false}` and could not resume deployment |
| Unsafe CLI invocation | Unknown/extra arguments and missing output path reached the fake API instead of being rejected before networking |

The two interrupted-request scenarios for release creation and label addition passed on first execution after existing-publication recovery was implemented. They confirmed behavior already present; no extra implementation was added to manufacture Red. The full publication CLI output test also passed when first added, exercising already implemented output behavior.

Refactoring extracted the shared API request/pagination/candidate validation/version-file checks while passing affected tests. Final assessment found no further justified structural change; the small module keeps selection and publication boundaries explicit.

## Actual upstream version-strategy fixtures

Installed `release-please@17.3.0` only under `/tmp/f-cookbook-release-please-fixture`, with install scripts disabled and no project dependency changes. The official pinned action lockfile lists package integrity:

```text
sha512-dB7HsFUpAvU1Wj9RGCINUz8Zi2qQDZiGbDEEVnJ7baNfJmk5XdYhuUFL6RcuDGjReGhp1gzY8Tc2g7vHlM4zpg==
```

Executed the actual upstream `Manifest.fromManifest(...).buildPullRequests()` and actual package/lock/manifest updaters with synthetic SCM history:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH node /tmp/f-cookbook-release-please-fixture/check.cjs
```

Seven scenarios passed: first feature -> `0.1.0`; subsequent fix/perf -> `0.1.1`; feature/breaking -> `0.2.0`; docs/chore -> no release proposal. Generated version files matched. The actual head branch is `release-please--branches--master--components--f-cookbook`, and title `chore(master): release 0.1.0`. The architect independently inspected and reran this fixture successfully.

This is an exact upstream library-version check with freshly resolved temporary dependencies and synthetic history, not execution of the complete pinned action bundle, the real repository history, or GitHub's scheduler/token behavior. Temporary paths may disappear across sessions; the normal test suite retains config/version compatibility and publisher contracts, not this external installation.

## Acceptance-to-test mapping

| Acceptance | Normal `npm test` test file / cases |
| --- | --- |
| Initial root version and future aligned Release PRs | `tests/releaseConfig.test.ts` — all 3 cases |
| Safe inactive default, selected-SHA verification, scoped token, independent deploy handoff | `tests/releaseWorkflows.test.ts` — all 3 cases |
| No candidate, exact immutable-SHA publication, latest actual-head CI, candidate identity and ancestry | `tests/releasePublisher.test.ts` — named publication/identity/CI/ancestry cases |
| Input, versions, notes, HTTP failure and pagination | Same file — malformed/inconsistent/changelog/HTTP/pagination cases |
| Idempotent partial failure recovery and conflict/moved-tag rejection | Same file — existing tag/release, interrupted requests, response-loss recovery, ordinary newer-master case |
| Real configured CLI commands and sanitized output | Same file — parsed workflow CLI cases and unsafe invocation cases |

Final release-focused run after the last behavioral change:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH ./node_modules/.bin/vitest run tests/releasePublisher.test.ts tests/releaseConfig.test.ts tests/releaseWorkflows.test.ts
```

Result: **73 tests / 3 files passed** (67 publisher/API/CLI, 3 config, 3 workflow). Full integrated regression and final independent architect review are recorded in the shared setup/continuation evidence after deployment work is integrated.

Additional checks actually executed after the final release behavioral change:

| Command | Observed result |
| --- | --- |
| `env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test` | 467 tests / 24 files passed, then strict test TypeScript passed; includes the then-current concurrent deployment test tree |
| `env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint` | Passed |
| `git diff --check` | Passed |
| `git diff --no-index --check /dev/null FILE` for each of the eight new release files | Empty whitespace diagnostics; expected no-index difference exits accepted |

The earlier affected release/CI/PR-title run passed 119 tests / 5 files before the final response-loss and CLI-safety increments; the full 467-test run above includes those later increments. Production TypeScript/Vite build also passed with the existing 757.60 kB / 230.05 kB gzip entry warning. A strict test TypeScript attempt during concurrent development initially found the sibling `deployAutomation.test.ts` Buffer/BodyInit mismatch; the final normal `npm test` passed after that was corrected. These temporary development states were not counted as release Red.

At this developer handoff, `actionlint -shellcheck= .github/workflows/release.yml` was blocked solely because the concurrently developed `deploy.yml` had not been created yet. The architect must rerun it against the complete workflow set. ShellCheck is unavailable; disabling its optional integration is not a ShellCheck pass.

## Limits and hosted acceptance

No actual GitHub release was created or Cloudflare token used. Local fixtures do not execute hosted workflow dependencies, expressions, permissions, bot-PR approval, action runtimes, runner concurrency or network failures in the real service. The Free/private repository still requires owner-controlled green checks and squash acceptance. Current Cloudflare Builds must be inspected and safely disabled before enabling the replacement publisher.

GitHub reads and tag/release writes are not one atomic transaction. The publisher always writes the already verified SHA and checks tag state before publication; external administrators can still move tags between API requests. No unapproved protection feature, history rewrite or tag repair is performed. Hosted race/recovery acceptance must verify this exact repository's behavior.

The deployment implementation requires mutable release assets. GitHub immutable release settings must be inventoried before cutover; this task does not change them. Publication and deployment remain separate outcomes. A failure after successful publication preserves the release and requires the documented failed-job rerun or retained-artifact retry, never duplicate publication.

## Hosted empty-association recovery fix

The owner accepted PR #1/master CI and approved CI for the first `0.1.0` proposal PR #2. After merge, publication failed before tag/release writes. Owner-supplied REST evidence for run `47310440750` confirms head `65e37163ec12d5071a1afa2e6b16470f1a898e81`, event `pull_request`, path `.github/workflows/ci.yml`, repository `GoldenTRF/FCookBook`, completed/success, and `pull_requests: []`. The owner disabled release automation during recovery preparation.

A delegated developer reproduced the missing-association failure before implementation. Empty run associations now require paginated commit-associated PR evidence matching the exact candidate number, head SHA, source/target repositories and branches. Explicit wrong PR evidence remains refused; latest failure/cancellation/pending cannot be hidden by an older success. API errors and missing/conflicting commit associations cause no publication writes. Existing repository-token permissions suffice.

A separate workflow Red exposed that checking out the candidate also executes its old publisher. The executable CLI reproduction failed with `Obsolete candidate controller must not execute`. The workflow now checks out the trusted event SHA into `.release-controller` and executes that script while retaining the verified candidate as the working directory for version/changelog inputs. This permits publishing the original accepted release snapshot without changing its SHA. The initial `spawnSync bash EPERM` was an environment blocker, not Red; only the bounded fixture test was escalated to obtain valid executable Red/Green.

Developer Green after the final behavior change: `PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH /tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/releasePublisher.test.ts tests/releaseWorkflows.test.ts` passed **84 tests / 2 affected files**, 545 ms. No full-suite run was performed. Refactoring assessment: reuse the existing pagination helper with correct query delimiters; no further abstraction is needed.

Independent architect review covered the API predicate, refusal paths, workflow permissions, two exact checkout revisions and CLI fixture. Independent checks:

- `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/releasePublisher.test.ts tests/releaseWorkflows.test.ts -t 'empty run PR links|latest empty-link|paginates commit associations|commit association API|trusted event revision|requires successful actual-head CI'`: **23 passed**, 61 filtered out, 224 ms.
- `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/releasePublisher.test.ts -t 'emits the exact published tag'`: **1 passed**, 79 filtered out, 248 ms; bounded escalation for local process execution, API mocked.

The tests remain in normal Vitest discovery; filtered tests are not source-skipped. Owner-only final checks from the updated repository root remain `npm test`, `npm run lint`, `npm run build`. Hosted recovery is still unverified. Preserve this fix while updating the stale local pre-squash branch, create a focused fix PR against current master, and keep automation disabled through PR/master CI. After acceptance, re-enable automation and start a **new manual Release run on master**, so corrected workflow/controller code executes against the original `0.1.0` candidate. Rerunning the old failed run reuses its old workflow and is not this recovery path. The deployment outcome remains separate and pending.

## HTTP 403 diagnostics after hosted recovery attempt

The owner subsequently reported green full tests/lint/build and green fix PR/master checks. New hosted Release run `47314523252` executed the trusted controller checkout but failed with generic HTTP 403 for candidate `785cea7b9604fd6a4b04c20af12edd8fcd68ddb1`. This log does not identify the denied endpoint, prove the association check failed again, or establish whether a tag/release write already succeeded. Token permissions and existing publication state were requested from the owner; the cause remains unconfirmed.

A developer added three observable 403 diagnostic tests (GET commit PR associations, GET CI runs, POST tag refs). All three first failed because the method/route was absent. The one-line implementation now appends method and internal route without query to the existing status error. Request/response bodies and token headers are not logged; optional missing 404 behavior is preserved. No permissions, credentials or publication decisions were changed. Refactoring assessment: no abstraction is justified for this bounded change.

Subsequent screenshots supplied by the owner show an already-published `v0.1.0` at `785cea7`, authored by github-actions, with only generated source archives. Actual job token permissions are Actions read, Contents write, Issues write, Metadata read, PullRequests read. The owner confirmed automation is disabled. Publication therefore succeeded before the job failed: its only subsequent API calls add the tagged label and delete the pending label on PR #2. Preserve the release/tag and diagnose the denied label operation; deployment/artifact retention has not run. The generic error does not distinguish those two label calls.

Developer command `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/releasePublisher.test.ts -t 'identifies a forbidden|fails closed on GitHub HTTP|does not publish when the commit association API fails|accepts the real empty 204|publishes only the verified merge SHA|denies conflicting existing publication'` passed **16 relevant tests**, 234 ms. Architect reviewed the diff and independently ran `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/releasePublisher.test.ts -t 'identifies a forbidden|fails closed on GitHub HTTP|does not publish when the commit association API fails|accepts the real empty 204'`: **9 passed**, 74 filtered out, 212 ms. Final whitespace check passed. Full tests/lint/build for this diagnostic change remain owner-only and unexecuted; no hosted rerun or remote mutation was performed. Diagnostic readiness is not resolution of the underlying HTTP 403.

## Publication PR-label permission recovery

The owner subsequently accepted the diagnostic change through green full checks/PR/master CI. Hosted run `47336649159` reports `GitHub API request failed (403). POST /issues/2/labels`. Thus the publication already exists and the failure is adding `autorelease: tagged` to merged Release PR #2. The publish token's Issues write permission did not authorize this observed operation; its PullRequests permission was read.

The architect directly implemented this bounded one-line configuration fix (no substantial implementation requiring delegation): publish job `pull-requests: write`, leaving selection read-only and all other permissions unchanged. This grants the job the PR write scope for its existing label updates. The configuration test asserts the actual publish job scope; it cannot prove GitHub's live permission enforcement. No PAT, token rotation, release deletion, tag movement or deployment was performed.

Acceptance/scenarios: publish has PR write for label updates; selection and global workflow remain read-only; exact-candidate checkout, separate trusted controller and deployment dependency remain unchanged. Existing `tests/releaseWorkflows.test.ts` covers these contracts in normal discovery. Baseline `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/releaseWorkflows.test.ts`: **4 passed**, 204 ms. After strengthening the publish permission assertion, focused `-t 'publishes only after'` failed as expected: expected PullRequests write, actual read (**1 failed**, 212 ms). Only then was the workflow edited. The same affected-file command passed **4 tests**, 190 ms, after the edit. Refactoring assessment complete: no structural change is warranted. Final `git diff --check` passed.

Full tests/lint/build remain owner-only and pending for this change. Keep automation disabled while integrating the fix and accepting hosted PR/master CI, then run a new manual Release on master. Live label-update authorization, recovery of the existing release, artifact retention and deployment remain unverified until that owner-run workflow completes.
