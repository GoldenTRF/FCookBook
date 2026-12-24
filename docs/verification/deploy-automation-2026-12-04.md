# Release deployment preparation — 2026-12-04

Hosted acceptance update: the owner published `v0.1.0`, recovered its initial smoke failure through manual **Deploy release**, and accepted the site. The next `v0.1.1` publication succeeded but its immediate smoke failed with mismatching artifact metadata. A short independent GET at `2026-12-04T13:09:58Z` confirmed HTTP 200 JSON/no-store, version `0.1.1`, commit `1fd2844da889ac779d420617de0310e960c34bb2`, builtAt `2026-12-04T13:09:00.969Z`. This supports delayed serving as a hypothesis; it does not independently establish the metadata returned to the original runner or full byte verification. See the current [cutover record](../history/github-cloudflare-setup.md). Original preparation evidence below remains historical.

Status: local deployment implementation and focused verification completed; architect review and owner-hosted acceptance remain separate. No hosted workflow, publication or deployment is authorized by this document. `deploy.yml` is disabled unless `vars.RELEASE_AUTOMATION_ENABLED == 'true'` and the caller uses `master`.

## Scope and acceptance scenarios

The owner selected an intermediate first `v0.1.0` and automatic deployment after publication, with manual retry after failure. Current Workers Builds deploys on push according to the owner; cutover must occur separately before integration pushes.

| Scenario | Level and intended observable result |
| --- | --- |
| Published stable tag and full SHA | API-boundary integration: resolve exactly that commit and release; reject arbitrary refs, drafts, prereleases, moved tags and mismatches |
| Release freshness | API-boundary integration: a higher stable release prevents stale automatic deployment and manual retry |
| Build metadata | Filesystem integration: package version/tag/SHA/fixed UTC time agree; `version.json` and `_headers` are part of static assets; missing/inconsistent inputs fail |
| Original artifact | Filesystem/API integration: retain bytes and provenance once before upload, verify checksum, reject unsafe paths and corrupted/mismatched contents |
| Retry | Orchestration integration: use retained bytes without invoking a build; matching served metadata permits safe no-op; missing original artifact prevents rebuilding silently |
| Failures and gates | Orchestration integration: failed validation/build/retention/recheck prevents Wrangler; deployment/smoke failure does not alter release publication |
| Smoke | HTTP-boundary integration: matching JSON/version/SHA, JSON content type and no-store; index/assets/nested navigation work; HTML fallback is not accepted as metadata |
| Workflow contract | Parsed actual YAML: disabled by default, exact-SHA verify dependency, scoped secret and permissions, pinned actions, shared non-cancelling production concurrency, no ordinary push deploy |

Rollback and UI version display are outside this first local deployment increment. Rollback requires explicit owner authorization and database compatibility review; this workflow must not pretend a retry authorizes a downgrade.

## Test execution

Vitest needs no separate build. Use the pinned `/tmp/node-v24.23.0-linux-x64/bin` first on `PATH`.

- Baseline: `npx vitest run tests/ciWorkflows.test.ts tests/toolchain.test.ts`.
- Focused new tests: `npx vitest run tests/deployAutomation.test.ts -t '<scenario>'` and `npx vitest run tests/buildRelease.test.ts -t '<scenario>'`.
- Affected suite: `npx vitest run tests/deployAutomation.test.ts tests/buildRelease.test.ts tests/ciWorkflows.test.ts`.
- Current owner policy: run only affected feature tests. Do not start `npm test` or all Vitest tests; the owner runs the final full regression. The full regression command to provide to the owner is `npm test` on the pinned toolchain. Lint/build, whitespace checks, workflow lint and dry-run status remain distinct evidence below.

The sandbox currently prevents test subprocess creation (`spawnSync EPERM`); relevant test commands need the same narrowly approved execution permission as the existing baseline. This environment failure is not TDD Red.

## TDD evidence

Each behavioral increment was tested before implementation. New module exports first produced a missing-module/API result, then inert exported scaffolding was added and an executable `undefined` result was observed before behavior was implemented. No missing-module result alone was used to authorize implementation.

| Increment / actual test name or pattern | Focused command suffix after `npx vitest run` | Observed Red before implementation |
| --- | --- | --- |
| `packages original assets` | `tests/buildRelease.test.ts -t 'packages original assets'` | Inert `createArtifact` returned `undefined`, missing expected digest/provenance and asset metadata |
| `rejects invalid` release input matrix | `tests/buildRelease.test.ts -t 'rejects invalid'` | 12 invalid tag/version/SHA/date/public-environment cases did not throw |
| `rejects symbolic links` | `tests/buildRelease.test.ts -t 'rejects symbolic links'` | Packaging followed a symlink and did not throw |
| `before any write outside dist` | `tests/buildRelease.test.ts -t 'before any write outside dist'` | `version.json` and `_headers` symlinks overwrote external fixture files; a symlinked dist root was accepted. Architect found this boundary; preflight now precedes writes |
| `restores the original` | `tests/buildRelease.test.ts -t 'restores the original'` | Inert `restoreArtifact` returned `undefined`; no original bytes were restored |
| Retained-artifact `corruption` matrix | `tests/buildRelease.test.ts -t 'corruption'` | 13 checksum/provenance/unsafe-path/base64/metadata/header corruptions did not throw before replacement |
| `resolves an existing` published release | `tests/deployAutomation.test.ts -t 'resolves an existing'` | Inert `selectRelease` returned `undefined` |
| Release-selection rejection matrix | `tests/deployAutomation.test.ts -t 'rejects'` | Arbitrary refs reached API calls; draft/prerelease/unpublished/tag/SHA/noncommit cases returned candidates; HTTP error had an unrelated property-read exception |
| `newer stable` and `every page` | `tests/deployAutomation.test.ts -t 'newer stable\|every page'` | Older release candidates resolved despite newer stable versions; second release page was never requested |
| `peels annotated` | `tests/deployAutomation.test.ts -t 'peels annotated'` | A normal annotated release tag was rejected as a noncommit ref; single annotated tags now resolve, nested/cyclic tag objects fail closed |
| `verifies exact fresh` metadata/assets/navigation | `tests/deployAutomation.test.ts -t 'verifies exact fresh'` | Inert `smokeCheck` returned `undefined` |
| `even when another` route returns 200; `malformed JSON` | `tests/deployAutomation.test.ts -t 'even when another\|malformed JSON'` | Wrong metadata, cache, asset and nested-route results resolved; HTML/malformed JSON leaked generic parser failures |
| `rejects immutable` | `tests/deployAutomation.test.ts -t 'rejects immutable'` | Immutable release was accepted despite incompatible postpublication asset attachment |
| `builds once` | `tests/deployAutomation.test.ts -t 'builds once'` | Inert controller returned `undefined`; build/retain/deploy/smoke/record interaction was absent |
| `reuses original retained` | `tests/deployAutomation.test.ts -t 'reuses original retained'` | Both automatic rerun and manual retry rebuilt twice instead of reusing the retained original |
| `no retained artifact` / `server checksum` | `tests/deployAutomation.test.ts -t 'no retained artifact\|server checksum'` | Manual retry silently built; mismatching server-upload digest still permitted Wrangler |
| `rechecks` / `stops on` | `tests/deployAutomation.test.ts -t 'rechecks\|stops on'` | Moved tags and newly published higher versions still deployed; existing fail-stop behavior for build/retention/smoke failures already passed and required no extra implementation |
| `uncertain prior` / `current production` | `tests/deployAutomation.test.ts -t 'uncertain prior\|current production'` | Already serving bytes were uploaded again; unreachable/malformed/newer/conflicting production state was not rejected before Wrangler |
| `treats missing or malformed` Cloudflare ID | `tests/deployAutomation.test.ts -t 'treats missing or malformed'` | Success records were created with an absent or malformed version ID |
| `recovers the real` / `keeps recovery uncertain` | `tests/deployAutomation.test.ts -t 'recovers the real\|keeps recovery uncertain'` | Recovery lacked a real version ID/record; HTTP/API/mixed-rollout/changing-version cases incorrectly succeeded or raised unrelated errors |
| `before building or retaining` | `tests/deployAutomation.test.ts -t 'before building or retaining'` | Missing credentials/account/Worker/public variables were accepted or failed only after build/retention |
| `conflicting existing deployment record` | `tests/deployAutomation.test.ts -t 'conflicting existing deployment record'` | Corrupted/wrong-commit/wrong-Cloudflare-ID existing records were accepted |
| `deployment CLI boundary` | `tests/deployAutomation.test.ts -t 'deployment CLI boundary'` | Actual Node CLI wrote no outputs, accepted unsupported arguments and missing Actions output destination; unsupported deploy mode was also accepted |
| `unsafe release selection` | `tests/deployAutomation.test.ts -t 'unsafe release selection'` | Empty GitHub token succeeded; unsafe repository reached the API and failed with a parser error |
| Credential Supabase URL and `refuses legacy` | `tests/buildRelease.test.ts tests/deployAutomation.test.ts -t 'password\|refuses legacy'` | Credential URL did not throw; after a same/older successful record the controller reached Wrangler before rejecting HTML metadata. After the usage interruption these three Reds were actually executed, then implemented |
| Actual `release deployment workflow` | `tests/deployWorkflows.test.ts` | Parsed missing workflow had no event gates or exact-SHA verification dependency; both tests failed before deploy.yml was added |
| `NUL path` / `file directory collision` | `tests/buildRelease.test.ts -t 'NUL path\|file directory collision'` | NUL path raised a filesystem path error and prefix collision raised EISDIR after dist replacement began. Both now reject during preflight and preserve the original dist |

The initial NUL fixture accidentally replaced `_headers`, so existing metadata validation already rejected it. That fixture was corrected to mutate an ordinary JavaScript asset; its actual filesystem failure was then observed before the new guard was implemented. The initial unsupported-arguments `it.each` tuple fixture was also corrected and Red rerun before CLI implementation. Environment/fixture mistakes were not counted as successful behavioral Red.

After each Green the affected deployment tests were run. Refactoring assessment completed: metadata/provenance and artifact restoration share one module; release selection, smoke and process orchestration retain separate responsibilities; public build-environment checks are shared, and a small record closure avoids duplicate serialization. No new dependencies or generalized deployment platform were introduced. No further refactor was justified for this increment.

## Implemented files and operating contract

- `.github/workflows/deploy.yml`: explicit reusable tag/full-SHA call and direct manual retry; one noncancelling `fcookbook-production` workflow lock includes selection, verification and deployment. No push/release-event trigger is introduced. Missing revision on direct manual dispatch selects retry; a caller-provided revision selects automatic mode, even when the caller release workflow was itself dispatched manually.
- `scripts/deploy-release.mjs`: explicit `select` and `deploy` commands; exact published stable-tag resolution, full revision validation, numerical SemVer freshness across release pages, preupload recheck, retained-artifact reuse, original build retention before Wrangler, current-production inspection, smoke and deployment recording. GitHub token is used only at its API boundary; build child environments strip GitHub/Cloudflare tokens, and the Cloudflare token reaches only Wrangler or the bounded Cloudflare recovery read.
- `scripts/build-release-artifact.mjs`: dependency-free checksummed JSON bundle with base64 static files, package version/tag/full commit/UTC time/toolchain/public-environment fingerprint; generated `dist/version.json` and Cloudflare `_headers`. Path, symlink, base64, checksum, metadata, prefix collision and environment checks precede restoration/mutation as appropriate.
- `tests/buildRelease.test.ts`, `tests/deployAutomation.test.ts`, `tests/deployWorkflows.test.ts`: included in ordinary Vitest discovery. CLI tests invoke actual Node processes with a fake HTTP boundary. Controller tests execute the actual exported orchestration against real isolated files and fake process/API boundaries. They do not execute GitHub's scheduler or Cloudflare's production upload.

The original retained asset is `fcookbook-vX.Y.Z.artifact.json`; server SHA256 must match its bytes. The separately verified deployment record is `fcookbook-vX.Y.Z.deployment.json` with tag, full commit, artifact digest, actual Cloudflare version UUID and deployment time. A failed upload leaves the published release intact. A manual retry without the original retained asset fails and instructs rerunning the original automatic workflow; it never silently rebuilds.

For uncertain prior uploads, exact public metadata/assets/nested navigation and a stable single-100%-active Cloudflare version are required. The controller reads the actual active version twice around smoke and recovers a missing record without uploading the Worker again. Existing records must match checksum, artifact, commit and actual active version. API errors, ambiguous rollout or changing active IDs remain uncertain failures. This GET uses the same scoped Workers Scripts Write permission already needed for deployment; see [Cloudflare's deployment-list contract](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/list/). Installed Wrangler 4.170.0 also reads this endpoint and uses the first deployment (`wrangler-dist/cli.js`, `fetchLatestDeployments`/`fetchLatestDeployment`). No live API call was made here.

Legacy HTML at `/version.json` is accepted only while no successful deployment record exists in published stable-release history. Once a record exists, HTML/missing metadata is an uncertainty failure before Wrangler. A successful HTTP status alone never establishes JSON metadata. Cloudflare `_headers` behavior is based on [official static asset header rules](https://developers.cloudflare.com/workers/static-assets/headers/); the architect independently exercised real local Wrangler/workerd serving, including the actual HTML SPA fallback, as recorded in the integration evidence.

## Executed checks and limits

Baseline: `npx vitest run tests/ciWorkflows.test.ts tests/toolchain.test.ts` passed 16 tests/2 files. The root also supplied a fresh prechange 289-test/19-file application baseline, lint/build and Wrangler dry-run.

Final developer checks after the final behavioral preflight guard:

| Command | Actual result |
| --- | --- |
| `env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npx vitest run tests/buildRelease.test.ts tests/deployAutomation.test.ts tests/deployWorkflows.test.ts` | Passed 114 tests / 3 files |
| `env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test` | Started before the owner's new focused-test-only rule; completed 476 tests / 25 files and strict test TypeScript, exit 0. Not restarted after the rule |
| `env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint` | Started before that rule; completed exit 0 |
| `/tmp/f-cookbook-deploy-actionlint-1.7.12/actionlint -shellcheck= .github/workflows/deploy.yml .github/workflows/release.yml` | Exit 0 after the last behavioral guard; optional ShellCheck unavailable, explicitly disabled |
| `git diff --check` | Exit 0 after the last behavioral guard; new-file whitespace separately inspected before handoff |

The owner subsequently reported the full tests passed on 2026-12-04; no new log/count was supplied. Do not initiate another full suite autonomously. The owner also reserves all substantial commands, including broad lint/build/install/audit and hosted runs; provide the exact command and working directory instead. No new build was run by this developer: app/build configuration was unchanged, and the architect owns the separately executed historical inert production build, dry-run and actual local Worker serving checks.

Hosted Actions scheduling, inherited contexts/concurrency, real release-asset upload/download permissions and digest behavior, Cloudflare token permissions/API semantics against this account, propagation and production smoke remain unexecuted acceptance checks. Native rollback and mixed/gradual deployments are not supported by this first workflow; older releases are rejected. UI version display remains outside this increment. Immutable releases are rejected because this flow retains assets after publication; the setting must be inspected before cutover, and must not be disabled silently. JSON bundle encoding increases retained size; it avoids archive extraction and introduces no dependency.

No commit, push, release publication, hosted run, deployment, secret change, Cloudflare trigger change, Supabase request or account mutation was performed. The existing automatic-on-push Cloudflare Builds trigger remains an owner-reported risk until separately disabled during the agreed cutover.

## Repeated immediate-smoke failure and bounded verification

Hosted evidence: `v0.1.0` first smoke failed metadata headers, then the owner-run manual retry passed and the site was accepted. On `v0.1.1`, publication/selection/exact-source checks passed, but immediate post-upload smoke returned metadata not matching the retained artifact. The independent public response recorded above later served the correct release. The original runner response was not captured; delayed serving is a supported hypothesis, not a proven Cloudflare internals diagnosis.

Acceptance and test mapping (API/process-boundary integration in `tests/deployAutomation.test.ts`, YAML contract in `tests/deployWorkflows.test.ts`):

- Stale metadata followed by exact expected metadata succeeds after waiting, with one build and one Wrangler upload (`waits for stale metadata ...`).
- Metadata HTTP/HTML/JSON/cache/network faults, mixed asset bytes and nested-route bytes are rechecked with the same strict contracts (`rechecks every strict smoke contract ...`).
- The twelfth exact response succeeds; twelve persistent metadata/asset failures fail without a deployment record (`accepts the twelfth ...`, `bounds persistent propagation ...`, `refuses persistent incorrect asset bytes ...`).
- Matching-current recovery can wait for mixed serving responses without rebuilding or reuploading original bytes; Cloudflare active-version stability checks remain enforced (`waits for mixed serving responses during recovery ...` and existing uncertainty cases).
- Deployment uses trusted event controller code with root released-source inputs (`uses a trusted event controller ...`); the executable CLI fixture puts a throwing obsolete controller at the candidate path and verifies the workflow executes corrected code and retains the original artifact digest (`executes the trusted workflow controller ...`).

The developer established the lightweight baseline and observed actual Red: a stale first response raised `metadata does not identify the retained artifact`; the budget test initially observed only two attempts instead of twelve; recovery did not retry mixed serving. The workflow test failed for the missing trusted checkout, and the executable CLI failed with `Obsolete candidate deployment controller must not execute`. Initial sandbox process `EPERM` was excluded from Red and resolved only for the bounded fixture test. No real sleeps, builds, uploads or network calls occur in these fixtures.

Green after the final behavioral change: `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/deployAutomation.test.ts tests/deployWorkflows.test.ts` passed **94 tests / 2 affected files**, 722 ms; bounded escalation was used solely for local CLI spawning. Refactoring assessment complete: a local `maxAttempts` constant avoids duplicate retry-limit literals; existing strict smoke logic remains unchanged, with no added dependencies or permissions.

Architect independent diff review covered retry scope, exhaustion, success-record timing, unchanged protections, controller checkout refs, CLI fixture and artifact preservation. Independent final checks:

- `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/deployAutomation.test.ts tests/deployWorkflows.test.ts -t 'propagation|twelfth strict|persistent incorrect|waits for|rejects .*even when|rechecks .*immediately|Cloudflare .*performs no upload|release deployment workflow'`: **35 passed**, 59 filtered, 296 ms.
- `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/deployAutomation.test.ts -t 'executes the trusted workflow controller'`: **1 passed**, 90 filtered, 260 ms, bounded local-process escalation.

The retry policy is 12 attempts and 11 intervals of 5 seconds (55 seconds of waiting plus request duration), not a hard 55-second wall-clock timeout. Persistent bad state still fails. Tests remain in normal discovery. Full `npm test`, `npm run lint`, `npm run build` are owner-only and unexecuted for this change. The architect's final whitespace check passed. New hosted controller/propagation acceptance and the `v0.1.1` deployment record remain pending; no agent commit, push or deployment was performed.
