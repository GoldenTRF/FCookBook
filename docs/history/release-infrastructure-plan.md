# Release infrastructure: assessment and implementation proposal

Date: 2026-12-03. Status: **Plan accepted; R1 locally implemented and independently verified.** [R1 evidence](../verification/node24-toolchain-2026-12-03.md) records clean installation/tests and limitations. Other tasks remain planned and subject to their stated approval boundaries. Persistent-knowledge documentation is completed. This document is the release-preparation task decomposition; [release-process.md](../release-process.md) owns operating policy, [technical-debt.md](../technical-debt.md) owns open risks, and [roadmap.md](../roadmap.md) owns milestone status.

Subsequent R2 status: the bounded dependency repair was implemented by a separate developer agent, integrated and independently verified in the workspace ([evidence](../verification/dependency-remediation-2026-12-03.md)). AJV resolution is repaired and external ws patched; embedded Miniflare code and backend identifier protection remain open assessments. Core live auth was accepted by the owner. Read-only SSH confirmed remote master and no tags. The owner does not know the GitHub plan; R3/R4 must not assume paid protection settings. No commit/push/release/deployment authorization is implied.

Current update (2026-12-04): the owner confirmed **GitHub Free** and authorized continuing work. R3 and the local R4 implementation were delivered by a separate developer agent, independently reviewed/integrated and verified with 289 tests/19 files, strict TS, lint/build, actionlint and dependency checks. Hosted R4 acceptance remains outstanding; [evidence and activation checklist](../verification/pr-ci-foundation-2026-12-03.md) distinguish local fixtures from hosted behavior. CI uses no paid private branch/environment protections; green-before-squash is an owner procedure. No hosted Actions runs, Git writes or settings changes are authorized by this local task. Historical unknown-plan statements above record the earlier assessment only.

The owner's subsequent product target is **v1.0.0 with login, registration, administration and adding dishes, without photographs**. Other features move to later minor releases; see [requirements](../requirements.md#v100-release-boundary). On 2026-12-04 the owner selected intermediate v0.1.0 to exercise delivery, automatic deployment after publication with manual deployment retry, the pre-1.0 patch/minor policy and a separate exact-SHA publisher while Release Please prepares PR/changelog/version changes. [Account setup and cutover](github-cloudflare-setup.md) records these decisions. No actual release/deployment is authorized here. After infrastructure preparation, separately specify and delegate minimal administration and dish creation, then accept the v1.0.0 candidate. Do not include full CRUD, photos or discovery in its scope by default.

## Assessment and evidence

The following table preserves the initial handover snapshot before R1. Current tooling verification is recorded separately above and in the roadmap; it does not imply system Node or hosted CI was changed.

| Area | Verified locally | Not established by this assessment |
| --- | --- | --- |
| Git | master; HEAD cfa882a0c56dfedd7e520198947d1949422dfd4c; three setup commits; no local tags; origin uses GIT_GOLDEN for GoldenTRF/FCookBook | Hosted releases/tags, remote HEAD freshness, privacy/plan/rulesets, Actions permissions, repository environments |
| Working tree | Auth/UI implementation largely untracked; tracked config/source changes pre-existed this documentation work | Approval to integrate, commit or push this work |
| Toolchain | Node 23.8.0/npm 11.5.2; lockfile v3, package/lock version 0.0.0; no nvmrc/engines | Node 24 clean install and execution; CI behavior |
| Key locked versions | React 19.3.1; Router 8.5.3; Vite 8.4.1; TS 6.0.3; Supabase SDK 2.120.0; Vitest 5.1.2; Wrangler 4.170.0 | Compatible patched Wrangler/ws selection |
| App | AuthProvider/service/guards/forms, themes and responsive shells exist; placeholders remain for recipes/admin | New UI accepted against live Supabase; full WCAG compliance |
| Tests | Independently rerun: 224/15, strict test TS, lint/build, diff check passed | Live RLS/RPC protection; browser harness replay during handover |
| Browser evidence | Prior JSON/report and login/admin screenshots inspected; six widths, mocked HTTP, no recorded errors/warnings | Current remote deployment, physical devices, other engines/full AT audit |
| Cloudflare | wrangler.json: static dist, SPA fallback, public workers_dev enabled | Builds triggers, production branch/commands/env, currently deployed revision |
| Supabase | Browser client/types/service contracts; no supabase directory or migrations | Exact remote schema/Auth configuration/migration history |
| Local DB tooling | Docker CLI installed (29.10.1); Supabase CLI not found | Running/accessible Docker daemon, supported local stack/resources; no containers were started |

No authenticated GitHub/Cloudflare/Supabase connector was available for this task; gh and Supabase executables were not found. Remote settings were not probed using unrelated credentials. Public official documentation was consulted. Owner-reported remote facts are retained with their provenance instead of presented as inspected facts.

### Discrepancies and limits

- Actual deployment config is wrangler.json, not the target example wrangler.jsonc. Renaming adds no current benefit.
- The previous report recommended administration next; the owner's handover explicitly supersedes that with acceptance/release infrastructure.
- Git HEAD still contains setup, not the extensive local application. No release bootstrap can assume that HEAD is the accepted UI.
- The three audit entries propagate one ws advisory; npm ls also finds the same ws through jsdom. A dev dependency may still expose dev/CI processes.
- Browser tooling exists only as temporary local artifacts, not a repository command or CI target.
- Remote database assertions are not independently inspectable from the service/types. No schema-equivalence or RLS claim is made.

## A. Application acceptance

The current UI appears ready for bounded manual acceptance: independent automated checks pass, source review found no established release-blocking frontend defect, and inspected screenshots match the approved direction. This is not live acceptance or a complete security audit.

Subsequent owner verification: the requested live wrong-password, login, F5 restoration, logout and registration-to-pending checks were reported successful on 2026-12-03. See [acceptance record](../verification/auth-ui-manual-acceptance.md). This supersedes the initial absence of core UI live evidence; unreported role cases and backend security remain unverified.

Use authorized isolated accounts/project to verify signup → pending member, duplicate/wrong credentials, profile retry, pending/rejected/blocked/approved/admin access, approved return destination, restoration/expiry/logout and direct nested URLs. Admin state changes require explicit permission. Check actual API denial independently of UI guards. Owner should inspect mobile/keyboard/themes on the candidate host. Record observed outcomes and environment; do not log passwords/tokens.

Release gates still open: owner acceptance, reviewed integration of dirty work, tested Node 24/CI/release/deploy path and safe DB baseline included in intended scope. ws exposure and identifier-invariant findings need disposition before release; a confirmed backend bypass may require an earlier fix. The 230.08 kB gzip bundle is a measured improvement candidate, not automatically a blocker.

## B–E. Proposed architecture and ownership

- **Git:** short-lived branches from master, squash merge with checked Conventional PR title; required CI where available; no mandatory independent approval that prevents sole-owner merges. No permanent develop branch or history rewrite.
- **SemVer:** first exact v0.1.0. Before 1.0, feat/breaking → minor, fix/perf → patch; never automatic v1.0.0. Configure/test both pre-major flags. Breaking changes also require explicit owner review.
- **Bootstrap:** root Node Release Please strategy, empty manifest plus explicit initial-version=0.1.0, checked against the pinned implementation; avoid persistent release-as overrides. Test that first release is 0.1.0 and override is removed. Human-review initial changelog to include existing nonconventional setup history without rewriting it.
- **CI:** reusable exact-revision checks, Node 24, npm ci/lint/test/build, read-only PR permissions, valid inert frontend build values, no production DB/token. Stable required-check names, no path filter that strands a required check, cancellation only for superseded PR validation.
- **Release:** master verification must finish successfully before Release Please publication. One pending Release PR and serialized release job; preflight its merge SHA/checks against the actual candidate and abort/revalidate on advancement/ambiguity. Tests must prove the tag identifies validated code. Release Please action v4 is the current documented major; pin a verified exact SHA at implementation time.
- **Release PR CI:** recommend GITHUB_TOKEN plus owner approval of bot-generated runs under current GitHub behavior. Validate in the actual repository. Repository-scoped GitHub App is the alternative for unattended runs; avoid a broad PAT.
- **Deployment:** Release Please release_created output calls reusable deploy directly with validated tag/full SHA; no dependency on release-event recursion. Check out released SHA, validate/build, retain original artifact, deploy locked Wrangler, verify public metadata and record deployment separately from publication.
- **Credentials:** narrowly scoped Cloudflare token only in deploy job; account ID and Vite URL/publishable key as variables. GitHub PR checks use no production secrets. Environment protections depend on private plan; plan fallback does not promise unavailable paid features.
- **Concurrency/recovery:** common production lock across automatic/manual/rollback, no cancellation of in-flight deployment; stale-candidate rejection since scheduling is not FIFO. Retry existing release without republishing. Prefer original artifact/known Worker version over rebuild; check DB compatibility separately.
- **Database:** version-pinned CLI plus isolated Docker stack; read-only schema/history inventory first. Capture application-owned public/auth objects and grants/RLS without managed Auth internals/data. Replay/compare/test; any remote history reconciliation requires a separate concrete approval. Pull can write history; do not call it read-only.
- **Documentation:** README entry/setup; AGENTS actionable workflow/TDD; architecture/requirements/roadmap/debt/release-process specialist ownership; ADRs for significant decisions. Architect maintains consistency and requires doc updates in every implementation's acceptance.

Detailed operating rules and official source links are in [release-process.md](../release-process.md). The following tasks turn the proposal into individually reviewable changes.

## F. Implementation tasks

All behavioral/configuration work follows verified Red → Green → Refactor. A normal task verification includes relevant focused tests and `npm test`, `npm run lint`, `npm run build`, `git diff --check`. Use disposable Git repositories, fixture API responses or an isolated GitHub sandbox to exercise workflow contracts without publishing this project. Static YAML lint is useful but cannot alone prove orchestration semantics. No task implicitly authorizes commit/push/publication/deployment or real-account mutations.

### R0 — Accept and inventory the current foundation

- **Objective/scope:** finish live UI acceptance, inventory hosted GitHub release/settings and Cloudflare Builds configuration, inspect DB availability/history read-only. Decide how to preserve/review/integrate current dirty application.
- **Dependencies/deliverables:** owner access; sanitized acceptance matrix, remote capability inventory, blocker list and integration/cutover constraints. No implementation dependency.
- **Acceptance/verification:** actual new forms and role states checked with authorized fixtures/accounts; hosted tags/releases and deployment source confirmed; distinguish unavailable settings from absent ones. No schema/settings/account changes without authorization.
- **Risks:** testing real accounts, unintended Cloudflare auto-deploy on push, exposure of settings/secrets. Report values by presence/scope, not secret contents.
- **Delegation/owner action:** architect leads assessment; owner performs/authorizes live testing and provides settings through a connected/read-only path. Commits/pushes/settings changes need separate permission. Can run alongside R1 and security investigations.

### R1 — Standardize Node 24 and deterministic installation

- **Objective/scope:** add `.nvmrc`, compatible engines and setup docs for Linux x64; select supported Node 24 patch/npm policy after checking package requirements. Do not update OS/global binaries or application behavior.
- **Dependencies/deliverables:** task approval; user-managed/isolated Node 24 executable; toolchain files and repeatable clean install record. No need to wait for remote settings.
- **Acceptance/verification:** observed failing policy test before config change; normal validation under Node 24; fresh isolated `npm ci` succeeds with unchanged lockfile. Explain/reconcile previous legacy-peer-deps installation history rather than silently adding flags. Platform-specific optional-package mismatch documented.
- **Risks:** peer resolution, native optional packages, engine compatibility and accidental lock churn. Any dependency fix becomes a scoped reviewed change.
- **Delegation/owner action:** developer agent implements; architect reruns clean install/checks independently. Owner approves task and any unavailable local tooling installation; global environment changes excluded.

### R2 — Resolve dependency and synthetic-identifier release risks

- **Objective/scope:** refresh audit, map GHSA-37g9-w4hg-h9qr reachability through Wrangler/Miniflare/jsdom; evaluate compatible patch. Separately inspect direct Auth signup/update invariant with disposable accounts and actual backend definitions.
- **Dependencies/deliverables:** R1 for final tooling compatibility; R0/read-only backend evidence and isolated environment for Auth tests. Two separate review units: dependency disposition/patch and backend-security findings/proposed protection.
- **Acceptance/verification:** no new audit findings; patched behavior validated by upstream contract/regression tests plus Wrangler dry-run. Auth allowed/denied cases reproduce without relying on UI; assess signup, email update, refresh, password/admin operations. Any protection must have backend tests and owner-approved design.
- **Risks:** blind major downgrade/override, auth lockout, testing production accounts, incomplete server-state evidence. Do not run force audit fix or change remote Auth/DB in this task without specific approval.
- **Delegation/owner action:** developer can investigate and implement a bounded dependency patch after approval. Architect proposes backend protection separately; owner authorizes isolated account mutations and any security-boundary change. Investigations can run independently with disjoint ownership.

### R3 — Git conventions and PR validation

- **Objective/scope:** PR template, documented squash/Conventional policy and title validation contract. Leave historical commits unchanged. Turn the accepted high-level branching direction into concrete repository settings instructions.
- **Dependencies/deliverables:** R0 plan capability inventory; R1 for executable local checks. Template, validation tests and setup checklist, later called from CI.
- **Acceptance/verification:** valid types/scopes/breaking titles pass; malformed/injection-like titles fail safely; edited-title event rechecks; Release Please title accepted. Squash subject equals validated title. No impossible single-owner approval rule.
- **Risks:** checks validate PR title but merge uses a different subject; paid rules mistaken for available controls.
- **Delegation/owner action:** developer implements files/tests; owner approves/enables merge/protection settings separately. Local documentation/fixtures can proceed before remote setup.

### R4 — Reusable verification and CI

- **Objective/scope:** ci.yml and reusable verification workflow for PRs to master, master pushes and explicit calls. Node 24/cache/locked installation/lint/tests/types/build; least privilege and stable checks.
- **Dependencies/deliverables:** R1; R3 validation contract. Workflow files, event/permission tests, sanitized fixture variables and failure diagnostics.
- **Acceptance/verification:** real relevant tests discovered; failed tests/types/build block dependent jobs; ordinary branches cannot deploy; Release PR CI can be started and succeeds at its actual head SHA. Failed/cancelled/stale CI cannot authorize release. No credential/production-DB requirement.
- **Risks:** token-created event behavior, skipped required checks, duplicated/cancelled runs, untrusted PR execution. YAML/action lint plus contract tests and authorized sandbox execution are required; local mock results alone do not verify hosted Actions.
- **Delegation/owner action:** developer implements; architect reviews permissions/revision handling. Owner approves enabling Actions/required checks and any sandbox push/run. Required hosted checks remain unverified until that authorization.

### R5 — Release Please configuration and publication gate

- **Objective/scope:** root manifest/config, first changelog generation and release.yml using R4; explicit pre-major policy, single release candidate, publication after exact-candidate verification. Automerge disabled.
- **Dependencies/deliverables:** R0 hosted inventory and accepted-work integration plan, R3/R4, chosen token policy. Tested config/action pins, initial changelog proposal, candidate preflight and publication-gate tests.
- **Acceptance/verification:** fixture history proposes exactly 0.1.0 first; next fix/perf 0.1.1, feature/breaking 0.2.0; no automatic 1.0.0; docs/chore alone follow documented nonrelease policy. All version files agree. Failed CI, unexpected pending PRs or revision race deny publication. Owner-approved Release PR CI and review are prerequisites.
- **Risks:** manifest interpreted as already released, persistent release-as pin, omitted initial scope, action querying moving master or token run never starting. Test actual selected tag/merge SHA behavior before activation; no speculative promise of race safety.
- **Delegation/owner action:** developer implements offline/sandbox-tested automation; architect verifies history fixtures and gate design. Owner chooses manual bot-CI approval vs App and explicitly authorizes first publication/remote activation later.

### R6 — Build metadata and release artifact

- **Objective/scope:** generate version.json and shared UI version from package version/full SHA/build timestamp, meaningful local fallback, cache/content-type/missing-JSON behavior. Retain checksummed artifact/provenance.
- **Dependencies/deliverables:** R1 and metadata contract; can be developed independently of R5 with version fixtures. Build integration, small shell footer/info UI, metadata tests and artifact manifest.
- **Acceptance/verification:** UI/JSON/version files match; exact release SHA; no secrets; local fallback explicit; repeated fetch after deployment cannot silently serve stale metadata; missing JSON does not return HTML as valid metadata. Artifact digest survives upload/download.
- **Risks:** duplicated version sources, current-HEAD substitution, SPA fallback, timestamp nondeterminism, toolchain drift. Test with fixed time/revision fixtures and actual built preview/Worker-compatible handling.
- **Delegation/owner action:** developer implements with TDD; architect reviews UI/accessibility/cache behavior. Owner approval required if serving semantics need a Worker handler or material hosting change; no new server is assumed.

### R7 — Prepare release deployment without activating production

- **Objective/scope:** reusable deploy.yml from release_created, validated existing tag/full SHA, exact checkout/checks/build/artifact, locked Wrangler, smoke checks and deployment status recording. The new production publisher remains inactive until R10; existing Cloudflare behavior is not changed here.
- **Dependencies/deliverables:** R0 Cloudflare inventory, R4/R5/R6. Workflow/selection tests, permissions/variables checklist and dry-run evidence.
- **Acceptance/verification:** deny arbitrary ref/tag mismatch/moved tag/unsupported release; deploy fixture exactly selected release even when master advanced; build-time env present; output metadata and stored SHA/digest agree; no deploy after validation failure. No ordinary branch production path.
- **Risks:** leaked token, conflicting legacy auto-deploy, partial upload or incorrectly reported success. Least-privilege secret only in deploy job; post-upload smoke failure recorded distinctly.
- **Delegation/owner action:** developer prepares/tests workflow; architect reviews security/provenance. Owner creates dedicated Cloudflare token/configures variables through GitHub, approves any real deployment. Local mocked tests/dry-run cannot prove permissions or live hosting.

### R8 — Retry, rollback and production serialization

- **Objective/scope:** explicit manual existing-release selection; common production lock, stale-auto-deploy rejection, retry without duplicate publication and intentional rollback with DB-compatibility note.
- **Dependencies/deliverables:** R7 artifact/deployment contract; R0 native Worker history access. Runbook, dispatch inputs, tests for failures/races and provenance mapping.
- **Acceptance/verification:** invalid/unreleased/moving refs denied; retry preserves version/artifact and never republishes release; overlapping automatic/manual paths do not run concurrently; uncertain upload queries current state; older selection needs rollback mode. Original artifact/native verified Worker version preferred; rebuild fallback explicitly distinguished.
- **Risks:** concurrency cancellation/pending order, artifact retention expiry, static asset version skew and incompatible DB. No automatic history rewrite or down-migration.
- **Delegation/owner action:** developer implements logic/tests; architect reviews operational cases. Owner approves sandbox/live recovery rehearsal and every production rollback.

### R9 — Establish and verify Supabase migration baseline

- **Objective/scope:** version-pinned local CLI/config, read-only remote inventory/schema capture, baseline migrations representing actual app objects, isolated replay and authorization tests. No recipe schema design.
- **Dependencies/deliverables:** R0 DB access/history and R1; Docker daemon/resources verified separately. Sanitized schema/history evidence, config/migrations, tests and migration runbook. Can proceed in parallel with R3–R8 in an isolated working area; do not overlap dependency-file ownership.
- **Acceptance/verification:** actual enums/tables/constraints/indexes/functions/triggers/grants/RLS captured; application-owned auth-schema trigger preserved without managed internals/data. Clean replay matches normalized definitions; registration produces pending member despite hostile metadata; own/admin reads and denied member writes/RPC/admin-target cases tested. No secret/user data in baseline.
- **Risks:** db pull writes history, search_path/ownership/grant drift, missing managed-schema trigger, resetting wrong target, CLI-version flags. Initial export is schema-only/read-only; never use blind --yes or production reset. Review read/write behavior of chosen CLI version before execution.
- **Delegation/owner action:** developer prepares baseline from verified evidence and tests locally; architect reviews security/equivalence. Owner provides secure access, authorizes any isolated environment mutations. Remote migration repair/history registration/db push is a separate concrete approval after equivalence, not implicit in this task.

### R10 — Controlled integration, cutover and first official release

- **Objective/scope:** final reviewed integration, authorized GitHub settings/Issues/Milestone, release/deploy credential setup, disable conflicting Cloudflare production build trigger at approved window, release v0.1.0 and verify/rehearse recovery.
- **Dependencies/deliverables:** R0–R9 accepted, with R2 findings resolved or explicitly dispositioned. Final runbook/checklist and release/deployment records. If a security finding requires a fix, add an independently approved task first.
- **Acceptance/verification:** exact first version, green CI and owner-accepted UI, reproducible DB baseline, one production publisher, metadata points to approved tag/SHA, direct URL/assets pass, release and deploy statuses truthful. Recovery selection/evidence available; no remote actions hidden in a local completion report.
- **Risks:** automatic legacy deploy during integration pushes, first-release races, plan limitations and schema compatibility. Until cutover, every push needs an explicit legacy-deploy impact assessment. Keep previous deployment serving while switching triggers.
- **Delegation/owner action:** architect coordinates/reviews; developer corrects implementation gaps. Owner explicitly authorizes individual commit/push/settings/publication/deployment operations and retains acceptance. Plan approval alone does not grant those operations.

## Sequencing and parallel work

Start R0 and approved R1 independently. Dependency/security investigation can proceed alongside them. R3 → R4 → R5 is the main automation chain. R6 can run independently after its contract is approved, then R5/R6 → R7 → R8. R9 is a separate isolated DB lane after read-only access/tooling; it must finish before the intended first release. R10 is strictly last after acceptance and explicit remote permissions.

Do not assign concurrent agents overlapping package/workflow files. Prefer separate developer turns for this small repository; parallelize evidence collection or truly disjoint metadata/DB tasks only when beneficial. The architect independently reviews each result and updates docs before owner acceptance.

## Owner decisions still needed

1. The first intermediate version is now owner-selected v0.1.0; usable v1.0.0 remains the product goal. R0 inventory/live acceptance and exact first-candidate publication acceptance remain outstanding.
2. GitHub Free is now owner-confirmed; inspect actual Cloudflare Builds configuration and repository Actions/merge settings through a secure read-only path before activation. Do not paste tokens or assume paid protections.
3. Pre-1.0 feature/breaking minor and fix/perf patch policy is approved. Squash-only account settings remain a recommendation; bot Release PR CI uses owner approval with GITHUB_TOKEN in the local preparation. Unattended CI would require a separately approved scoped App.
4. Authorize appropriate isolated DB/Auth tests and later any concrete remote history reconciliation. No real/test existing account changes are inferred.
5. Approve the eventual production cutover window and exact first-release candidate separately from this design.

## Local automation continuation — 2026-12-04

Two developer agents implemented release configuration/publication and retained-artifact deployment/retry through observed TDD cycles. The architect reviewed source and workflow interfaces independently and requested corrections for candidate-selection liveness, response-loss recovery, CLI mutation guards, credential leakage and post-cutover metadata loss. See [release evidence](../verification/release-automation-2026-12-04.md), [deployment evidence](../verification/deploy-automation-2026-12-04.md) and [activation checklist](github-cloudflare-setup.md). R5 and the JSON metadata/deploy/retry subsets of R6–R8 are delivered locally; this does not complete UI metadata, intentional rollback, DB baseline or hosted acceptance. Historical proposals above are superseded by ADR0005 where they assume unrestricted Release Please publication or rollback support. No remote mutation or Git write was performed.
