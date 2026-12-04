# PR and CI foundation verification — 2026-12-03

Updated 2026-12-04 after architect integration and continuation verification. **Local implementation and independent checks passed; hosted Actions acceptance is outstanding.** No product behavior changed during the continuation; documentation was reconciled with the actual implementation.

## Approved scope and acceptance scenarios

Local R3/R4 preparation only: Conventional PR titles and a reusable, read-only verification workflow. No release, deployment, hosted configuration, commit or push is authorized by this work. GitHub Free/private repository means the owner must follow the green-then-squash procedure manually; hosted required-check enforcement is unavailable for this repository plan.

| Contract | Test level and scenarios | Planned command |
| --- | --- | --- |
| Title grammar | Black-box Node CLI: ten allowed types, scope, breaking marker, Release Please title, Russian/literal long subject; malformed/missing/empty cases | `npx vitest run tests/prTitle.test.ts` |
| Untrusted title data | Black-box CLI: controls/separators rejected; shell substitutions never execute; workflow-command text never logged | Same title suite |
| Exact revision | Parsed YAML plus actual run-step execution: required full 40-hex input, reject branch/short/ref/injection values before checkout; checkout exact SHA | `npx vitest run tests/ciWorkflows.test.ts` |
| Verification order and failures | Parsed YAML plus isolated npm-fixture execution of actual workflow run steps: ci → lint → test → build; each failure stops later stages; inert build env | Same workflow suite |
| Entry event/security contracts | YAML AST: PR-to-master events including edited; master push/manual; PR head versus master event SHA; independent title/verify jobs; minimal permissions; immutable actions; PR-scoped cancellation | Same workflow suite |
| Normal execution and regression | Existing test discovery; strict TypeScript; ESLint including CLI; production build | `npm test`, `npm run lint`, `npm run build`, `git diff --check` |
| Reproducibility | Sanitized clean copy: locked install with unchanged lock, complete dependency tree/audit, real verification command order with inert values | `npm ci`, `npm ls --all`, `npm audit`, actual run-step sequence |

No separate Vitest build is required. Tests run against a sanitized byte-identical source copy at `/tmp/f-cookbook-r3r4-a6wzybsz`, excluding credentials, real env files, `.git`, caches and build outputs. The initial existing baseline was executed in the shared workspace using isolated official Node 24.23.0/npm 11.21.3: 235 tests in 17 files passed plus strict test TypeScript. No existing behavioral code is owned by this task.

## Conventional PR title grammar

The project convention is narrower than all possible Conventional Commits scopes:

```text
TYPE[(SCOPE)][!]: SUBJECT
TYPE = feat | fix | perf | refactor | test | docs | chore | ci | build | revert
SCOPE = [a-z0-9]+(?:[./-][a-z0-9]+)*
```

The separator is exactly colon + one space; the subject begins with a non-whitespace character and has no arbitrary length cap. Unicode control characters and Unicode line/paragraph separators are rejected anywhere. `auth`, `deps-dev`, `ui/theme` and `master` scopes are supported. Examples: `feat(auth)!: change contract`, `chore(master): release 1.0.0`. English subjects are a review convention; the validator does not guess language. Literal shell-looking subject text remains data. The CLI consumes only `PR_TITLE` from its environment and emits fixed diagnostics without echoing raw title text.

Branch from `master` using a short-lived `feat/`, `fix/`, `chore/` or `ci/` branch. Use a focused PR, review evidence and owner acceptance, then squash with the currently validated PR title as the exact squash subject. Recheck green status after title edits and code changes. Do not rewrite historical commits. The PR title check does not control the merge dialog: the owner must keep its subject equal to the validated title.

## TDD execution evidence

- Baseline: `PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test` — 235/235 tests, 17/17 files, strict test TypeScript passed.
- CLI grammar Red: `node node_modules/vitest/vitest.mjs run tests/prTitle.test.ts -t 'accepts valid title feat: add recipes'` — after only inert `process.exitCode = 1` entry scaffolding, valid title returned 1 instead of expected 0. Initial missing-module output was not treated as behavioral Red. Restricted sandbox `spawnSync` produced EPERM; the identical local command with execution permission resolved the environment issue.
- CLI grammar Green: `node node_modules/vitest/vitest.mjs run tests/prTitle.test.ts` — 30/30 passed. Refactoring assessment: one expression and fixed output branches are clear; no abstraction needed.
- CLI security Red: same command with `-t 'untrusted PR title handling'` — tab, ESC, DEL and C1 cases returned 0 instead of 1 (4 failed, 6 passed). Unicode control/separator rejection is the minimal missing guard.

- CLI security Green: full title suite executed with the lint-coverage scenario: 40 title cases passed. Refactoring assessment: the separate Unicode category guard makes the safety boundary readable; no extraction needed.
- ESM lint coverage Red: `node node_modules/vitest/vitest.mjs run tests/prTitle.test.ts` — undefined identifier fixture unexpectedly returned 0 because `.mjs` had no applicable ESLint rules. Green after a narrow `scripts/*.mjs` override: full `npm test` passed 276 tests/18 files and strict test TypeScript. Node globals remain allowed; an actual undefined identifier is rejected. Refactoring assessment: existing flat ESLint structure retained.
- Revision gate Red: `node node_modules/vitest/vitest.mjs run tests/ciWorkflows.test.ts -t 'reusable exact-revision verification'` — inert `run: ':'` returned 0 for an empty revision instead of expected 1; required input/checkout configuration was absent. Green: 2/2 tests passed after implementing the full-SHA gate before exact checkout. Invalid values never reach checkout; this does not prove that a syntactically valid SHA exists remotely. Refactoring assessment: inline pre-checkout validation is intentionally self-contained.
- Verification pipeline Red: same workflow suite with `-t 'reusable verification pipeline'` — six scenarios failed because Node setup and all four verification stages were absent. Green: 8/8 workflow tests passed after adding setup and sequential commands. The first fixture run exposed npm's rejection of using the same `/dev/null` config path for both user/global configuration; distinct isolated empty config files fixed the test harness only. This environment failure was not treated as product Red. Refactoring assessment: sequential named steps are sufficient; no general runner abstraction added.
- Entry workflow Red: full workflow suite — five event/job/title/concurrency/security contracts failed with `ci.yml` absent while all eight reusable scenarios passed. Green: 13/13 workflow tests passed after implementation. The real title run-step accepts literal shell/workflow-command text without executing or printing it and rejects malformed titles. Refactoring assessment: title and verification jobs remain independent so title edits still produce verification results.
- Review characterization: recursively inspect every parsed YAML value for a `secrets` context, including global/job/step env. The focused `-t 'allows only pinned official actions'` scenario passed immediately; no new product behavior or artificial Red was needed.

## Immutable action provenance

Read-only `git ls-remote` against official repositories on 2026-12-03 resolved:

| Action | Release tag | Full commit |
| --- | --- | --- |
| actions/checkout | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | v7.2.0 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |

Inspected pinned `action.yml` and README from [checkout](https://github.com/actions/checkout/tree/3d3c42e5aac5ba805825da76410c181273ba90b1) and [setup-node](https://github.com/actions/setup-node/tree/8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce). Both use the `node24` action runtime and document runner >=2.327.1. Checkout additionally needs >=2.329.0 for authenticated git in a container; this workflow disables persisted credentials and uses no container. Standard GitHub-hosted `ubuntu-24.04` is selected; actual hosted runner compatibility remains an activation check. setup-node caches npm downloads using the lockfile; it does not cache node_modules.

The single new direct devDependency `yaml@^2.9.1` is justified by real YAML 1.2 structural parsing, duplicate-key error checks and executable workflow-step extraction, rather than brittle YAML text matching. Official [YAML documentation](https://eemeli.org/yaml/) and registry metadata were checked; the package has no runtime dependencies. Registry integrity: `sha512-3NxN8+78OdzbT7C/WjGsyfPAtJaN3FNDsWxv7Y7mcDsT/oOmgW8BpyQQFFBnvZE3j9Y2Sdz1ULFLezL7Eb2yFw==`.
## Final local results

Pinned toolchain for all commands: `/tmp/node-v24.23.0-linux-x64/bin` first on PATH (Node 24.23.0, npm 11.21.3). Public registry operations use separate empty user/global npm config files and `/tmp/f-cookbook-r3r4-cache`.

| Executed check | Result |
| --- | --- |
| `npm test` | 289 tests / 19 files passed; strict `tsc -p tsconfig.test.json` passed |
| `npm run lint` | Passed, including the actual `.mjs` CLI |
| `VITE_SUPABASE_URL=https://ci-supabase.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ci_placeholder_not_a_real_key npm run build` | TypeScript and Vite production build passed |
| `actionlint -shellcheck= .github/workflows/ci.yml .github/workflows/verify.yml` | Passed for the actual workflow files |
| Clean `npm ci` in `/tmp/f-cookbook-r3r4-clean-74tkwz6g` | Passed; 577 packages installed, lock unchanged |
| Actual `verify.yml` run blocks in the clean copy: gate → `npm ci` → `npm run lint` → `npm test` → `npm run build` | All passed, 289 tests plus strict TS; only inert build env |
| `npm ls --all --json` | Passed, no invalid dependency tree |
| `npm audit --json` | Passed; 0 vulnerabilities |
| `git diff --check` in the shared repository; `git diff --no-index --check /dev/null FILE` for each new file | No whitespace errors (no-index exits 1 for file differences with empty diagnostics) |

The clean run used `/tmp/f-cookbook-r3r4-run-verify.mjs` to extract the actual parsed workflow `run` strings and execute them with bash `-e -o pipefail`. Its revision-gate sample was the current local HEAD SHA `cfa882a0c56dfedd7e520198947d1949422dfd4c`; source was copied from the dirty working tree, so this is a syntax-gate exercise, not a claim that this tree equals that committed revision. No checkout action was executed locally.

The reusable fixtures execute real configured npm commands in isolated minimal packages. They verify no later stage runs after actual install/lint/test/build failure, including lifecycle exit 17 and a real missing-lock `npm ci` failure. They assert the default fail-stop contract through parsed step conditions plus actual process results. They **do not execute GitHub's scheduler, expression evaluator, checkout/setup/cache actions or token behavior**. The successful clean application run complements these fixtures; neither replaces hosted acceptance.

Actionlint was downloaded only to `/tmp/f-cookbook-actionlint-1.7.12` from the [official v1.7.12 release](https://github.com/rhysd/actionlint/releases/tag/v1.7.12); archive SHA256 `8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8` matches both release API metadata and the published checksums file. ShellCheck is not installed, so the optional ShellCheck integration was disabled explicitly; shell run steps were executed by the tests instead.

Existing warnings remain: whatwg-encoding and node-domexception deprecations; npm reports unapproved esbuild/workerd install scripts (no approvals changed); Vite reports a >500kB chunk. Existing dependency versions were preserved; only the root yaml devDependency and its new lock entry were added. Against the architect's 74-file baseline snapshot, only package.json, package-lock.json and the authorized narrow eslint.config.js change differ; protected source/auth/toolchain/Wrangler files are unchanged.

Lock SHA256 after installation: `f95a4b5b5a186b5be4d29b02fea9b9ae1c9681ee92340da957cd6ef66d6716d3`.

## Acceptance-to-test mapping

| Acceptance criterion | Tests in normal `npm test` discovery |
| --- | --- |
| Valid Conventional grammar / Release Please compatibility / no arbitrary length cap | `Conventional PR title CLI > accepts valid title …` |
| Invalid/missing/malformed titles and control boundaries | `rejects malformed title …`; `untrusted PR title handling > rejects control or line separator …`; final-newline test |
| No shell execution or workflow-command logging | `treats shell substitutions and workflow commands as literal subject text`; CI title run-step test |
| ESM script static checks | `PR validation script lint coverage` |
| Required full SHA before exact checkout | Both `reusable exact-revision verification` tests |
| Node pin, download cache, locked sequential checks, inert build env | `uses pinned Node setup and only npm download caching keyed by the lockfile` |
| Failed installation/lint/test/build prevents later stages | Five `executes actual npm run steps and stops on … failure` scenarios |
| Edited-title event, PR head / integrated master distinction, permissions, concurrency, action pins | All five `CI entry workflow` tests |

## Hosted activation and owner acceptance — outstanding

Local R3/R4 implementation is prepared; hosted Actions acceptance remains unverified. Before any separately authorized push, assess existing Cloudflare Builds triggers because integration may trigger the legacy deployment. Preserve the currently serving deployment; this work creates no release/deploy path.

After explicit owner authorization for integration/settings and sandbox Actions execution:

1. Confirm Actions is enabled, immutable pinned actions are permitted, the standard Ubuntu 24.04 runner starts and has the documented action runtime minimum; check account allowance/billing without enabling paid resources.
2. Open an authorized PR to master. Confirm both title and verification jobs, exact `pull_request.head.sha` checkout and no production credentials. PR verification deliberately tests the branch head, **not** GitHub's synthetic merge ref. A master push independently verifies the integrated event SHA; neither green result automatically authorizes release.
3. Exercise valid/invalid and edited titles, synchronize/reopen/ready-for-review, a failed verification stage and a newer run cancelling its superseded same-PR run. Confirm different PRs and master/manual runs stay separate.
4. Run authorized push/master and manual cases; inspect checked-out SHA and verify read-only token behavior, download cache behavior and exact toolchain. Future release callers must pass their exact candidate SHA to the local reusable workflow; no release authorization gate is implemented here.
5. Later, when Release Please work is authorized, exercise a GITHUB_TOKEN-created Release PR. Current GitHub policy allows opened/synchronize/reopened runs in an approval-required state; owner starts that actual-head CI. No bot exclusion, PAT or App installation is introduced by this foundation.
6. On this Free private repository, use owner-controlled green → review/acceptance → squash. If configuring squash-only merge options is approved, set them separately and keep the final squash subject equal to the validated current PR title. No inaccessible paid protections, external approval gate or hosted branch enforcement is assumed.

No commit, push, remote settings mutation, release publication, deployment, real Supabase call or account change was performed.

## Architect integration and continuation

On 2026-12-03 the architect independently reviewed the CLI, workflow/test contracts, permissions, action pins and the parsed manifest/lock diff, then integrated the developer artifacts into the workspace. Both official action tag SHAs were independently confirmed with read-only `git ls-remote`. The application and pre-existing tests were preserved; the new YAML dev dependency is the only new package entry, with no existing dependency version changes. The reviewed narrow ESLint change adds Node ESM script coverage.

The temporary Vite server on port 5174 was stopped for workspace dependency installation, then restarted after successful checks. The unrelated server on port 5173 was not stopped. From the project directory the architect ran:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm ci --offline --cache /tmp/f-cookbook-r3r4-cache --userconfig /tmp/f-cookbook-r1-empty-user.npmrc --globalconfig /tmp/f-cookbook-r1-empty-global.npmrc --legacy-peer-deps=false --force=false --audit=false --fund=false
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH VITE_SUPABASE_URL=https://ci-supabase.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ci_placeholder_not_a_real_key npm run build
/tmp/f-cookbook-actionlint-1.7.12/actionlint -shellcheck= .github/workflows/ci.yml .github/workflows/verify.yml
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm ls --all --json
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm audit --json --cache /tmp/f-cookbook-r3r4-cache --userconfig /tmp/f-cookbook-r1-empty-user.npmrc --globalconfig /tmp/f-cookbook-r1-empty-global.npmrc
git diff --check
```

All exited 0. Workspace installation added 577 packages; the lock hash remained `f95a4b5b5a186b5be4d29b02fea9b9ae1c9681ee92340da957cd6ef66d6716d3`. Tests executed 289 cases in 19 files plus strict test TypeScript. Lint includes the real CLI. Build passed at 757.60 kB JS / 230.05 kB gzip with the existing chunk warning. Full npm ls has no invalid peer, and the independent audit reported zero vulnerabilities. Actionlint's optional ShellCheck integration was disabled because ShellCheck is unavailable; this is not a ShellCheck pass.

After the interrupted session, the 2026-12-04 continuation found the temporary tool directories/baseline copies unavailable. Persisted workflow and lock hashes matched the reviewed artifacts:

```text
341224663b78f8cc90737575f804ac2b7d8dc04816acc3af529432d6e09bb195  .github/workflows/ci.yml
deadecaff56b2d75286b96edfa56db560fe2075c33c167068b8a62a826d7255a  .github/workflows/verify.yml
f95a4b5b5a186b5be4d29b02fea9b9ae1c9681ee92340da957cd6ef66d6716d3  package-lock.json
```

The architect restored the pinned official Node 24.23.0 archive into `/tmp`, verified its SHA256 against the official checksum list and the digest in R1 evidence, and confirmed npm 11.21.3. Extraction initially stopped at validation of an optional Corepack symlink; restoring regular files and local npm/npx links within the temporary tool directory resolved the environment issue. Corepack is unused here. System Node remained 23.8.0; no OS, shell initialization or global package change occurred. This environment recovery was not counted as TDD Red.

The following were actually rerun on 2026-12-04 and all exited 0:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH VITE_SUPABASE_URL=https://ci-supabase.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ci_placeholder_not_a_real_key npm run build
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm ls --all --json
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm audit --json --registry=https://registry.npmjs.org --cache /tmp/f-cookbook-ci-resume-cache --userconfig /tmp/f-cookbook-ci-resume-user.npmrc --globalconfig /tmp/f-cookbook-ci-resume-global.npmrc
git diff --check
```

Results remained 289 tests/19 files plus strict TS, lint/build/tree passed, fresh audit zero and unchanged bundle warning. The continuation used distinct empty temporary npm user/global config files for audit. It did not repeat clean installation, actionlint, hosted workflows or browser verification; their prior successful/local or outstanding status is retained explicitly. A current source/test/config hash snapshot was taken before continuation documentation edits to verify that those edits did not modify behavioral implementation. The earlier full 74-file baseline cannot be rechecked from its deleted `/tmp` file; its original comparison remains historical evidence.

Local review is accepted; R4 is not fully verified until the hosted checklist above has been executed under separate authorization. This task did not activate a release/deploy path or mutate remote infrastructure.
