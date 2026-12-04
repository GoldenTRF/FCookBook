# Dependency remediation verification

Date: 2026-12-03. Scope: R2 bounded local dependency remediation approved by the architect after [phase 1 investigation](dependency-assessment-2026-12-03.md). Developer implementation, isolated verification, architect independent review and coordinated shared-module integration are complete. The initial developer isolation boundary is preserved below; the final workspace checks are appended explicitly. No commit, push, deployment, release, remote infrastructure, backend or account mutation was performed.

## Implemented scope and installation boundary

- `package.json` adds only the exact-version scoped override `miniflare@5.20261129.0-beta` → `ws: 8.23.1`.
- `package-lock.json` relocates existing AJV 8.20.0 to the root, preserves ESLint's existing incompatible AJV 6.15.0 under ESLint, deduplicates/relocates json-schema-traverse, and updates npm-generated devOptional reachability metadata. No direct AJV dependency or root-wide override was added.
- The only newly selected package/version/integrity identity is ws 8.23.1, replacing ws 8.21.0. The complete lock changes 16 package entries and contains 669 entries instead of 671. Wrangler, Miniflare, jsdom, workerd, esbuild and all application dependency release identities are unchanged. Engines and Node policy are unchanged.
- `tests/dependencies.test.ts` adds eight executable tests using actual consumer module resolution and dependency behavior. There is no product helper, new test dependency or runner configuration change.

The owner's Vite process and original shared `node_modules` were preserved throughout developer implementation. All authoritative Red/Green and final compatibility checks below ran in `/tmp/f-cookbook-r2-tdd-hpu3yhns`, using isolated official Node 24.23.0/npm 11.21.3. Project manifest, lock and test files were shared/copied explicitly; installation never targeted the shared workspace. Do not describe the shared installed tree as Green until the architect coordinates installation and reruns checks.

The sanitized initial source copy excluded Git metadata, existing modules/build artifacts, real `.env*` and `.dev.vars*`, Wrangler state, agent/configuration directories and caches. npm used isolated `/tmp/f-cookbook-r2-npm-cache` plus distinct empty user/global config files. Install-script approval policy was preserved; no force, legacy-peer-deps or script approval was used. Approved network execution was used only for public npm metadata/install/audit, after restricted DNS failed during phase 1.

Initial manifest/lock hashes matched shared files byte-for-byte before the first test execution and dependency change:

```text
edef722c119f1d2dfa91bc0c46373d233ab534ea56ca7b15f660230e3f508eb2  package.json
e7de5d1078d9625bd3739380c75e45c52a72f7cbded74dc6d0f1e58872195c5d  package-lock.json
```

The initial isolated installation ran normal-policy `npm ci --no-audit --no-fund`, exit 0, 578 packages. Baseline Node 24 workspace checks before new tests passed 227 tests/16 files plus strict TS, lint and inert-env build; the known original `npm ls` optional AJV mismatch was pre-existing.

## Acceptance criteria and actual TDD cycles

All tests are in `tests/dependencies.test.ts`, automatically discovered by normal `npm test`. Vitest requires no separate test build.

| Criterion / tests | Actual Red before corresponding implementation | Green and refactor assessment |
| --- | --- | --- |
| Resolver's optional AJV 8 peer and ESLint's AJV 6 dependency resolve separately; both real constructors accept valid schema data and reject below-minimum, missing and extra properties. Test: `resolves compatible AJV separately for the optional resolver peer and ESLint` | Focused command exits 1, one test executes: `@hookform/resolvers must resolve AJV 8: expected 6 to be 8`. Manifest/lock still match the hashes above. | Only then ran isolated lock-only npm resolution and copied the reviewed 15-entry lock repair to shared files. Normal isolated npm ci succeeded; focused test passed; full suite 228/17 plus strict TS and npm ls passed. Clear consumer loop/schema assertions needed no extra abstraction or refactor. |
| All locked external ws entries satisfy the advisory floor; Miniflare and jsdom actually resolve patched external ws. Tests: `keeps every locked external WebSocket dependency above the advisory floor`; `resolves a patched external WebSocket implementation for %s` (two consumers) | Before adding override or changing ws lock entry, all three execute and fail: minor 21 is below the explicit ws 8.23.0 floor. | Added only approved exact-Miniflare override and refreshed ws lock resolution. All three pass against installed candidate modules/lock. Contract explicitly stays on stable major 8; future majors/prereleases need review. |
| Real external ws bounds pending automatic Pong responses without rejecting normal traffic. Tests: `terminates bounded automatic Pong backlogs for %s`; `preserves normal automatic Ping/Pong for %s` (two consumers each) | Both normal Ping/Pong tests pass against ws 8.21.0. Both backlog tests execute and fail because transport remains open after the third Ping, expected destroyed. At two pending responses the transport stays open as expected. | After the same ws change, both normal and both backlog tests pass. Common fixture avoids duplication and controls only I/O; no additional refactor was warranted. Eight dependency tests pass, then full suite 235/17 plus strict TS passes. |

Exact Red/Green commands, from the isolated directory with Node 24 prepended to PATH:

```sh
npx vitest run tests/dependencies.test.ts -t 'resolves compatible AJV separately for the optional resolver peer and ESLint'
npx vitest run tests/dependencies.test.ts
npx vitest run tests/dependencies.test.ts -t 'terminates bounded automatic Pong backlogs'
```

The final ws test revision was executed Red again before implementation. A test-fixture TypeScript narrowing error was corrected and `npx tsc -p tsconfig.test.json` passed before the ws change; that type error was not counted as Red. One initial new dependency-file invocation accidentally ran from the shared cwd, reproducing the intentionally stale installed AJV and ws; it installed or changed no modules. The authoritative ws Red was rerun in the isolated AJV-Green copy: eight tests, five expected ws failures, three passing compatibility tests. No implementation-first cycle occurred.

The ws fixture uses public `WebSocketServer({ noServer: true, maxPendingAutoPongs: 2 })` and `handleUpgrade` with a real HTTP request and controlled Node Duplex transport. It performs the real handshake and processes actual masked RFC 6455 Ping frames through ws. For normal traffic, it asserts exact unmasked Pong wire bytes and an open connection. For backpressure, the transport withholds write completion: two empty Pings remain within the limit; one additional Ping must destroy the transport. Inputs are finite (three six-byte frames), no server listens, no network peer is contacted, and no memory exhaustion is attempted. Finally blocks terminate/destroy each connection/request/transport and close its server. The external package itself, its protocol parser and Pong guard are not mocked.

## Final candidate checks

Executed after the last behavioral/configuration/test change, from `/tmp/f-cookbook-r2-tdd-hpu3yhns`:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH NPM_CONFIG_CACHE=/tmp/f-cookbook-r2-npm-cache NPM_CONFIG_USERCONFIG=/tmp/f-cookbook-r1-empty-user.npmrc NPM_CONFIG_GLOBALCONFIG=/tmp/f-cookbook-r1-empty-global.npmrc npm ci --no-audit --no-fund
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npx vitest run tests/dependencies.test.ts
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH VITE_SUPABASE_URL=https://example.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_f_cookbook_r2_inert_fixture npm run build
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm ls --all --json
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH NPM_CONFIG_CACHE=/tmp/f-cookbook-r2-npm-cache NPM_CONFIG_USERCONFIG=/tmp/f-cookbook-r1-empty-user.npmrc NPM_CONFIG_GLOBALCONFIG=/tmp/f-cookbook-r1-empty-global.npmrc npm audit --json
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH WRANGLER_SEND_METRICS=false WRANGLER_LOG_PATH=/tmp/f-cookbook-r2-wrangler-logs XDG_CONFIG_HOME=/tmp/f-cookbook-r2-xdg npx wrangler deploy --dry-run --config wrangler.json --outdir /tmp/f-cookbook-r2-dryrun
```

Every command exits 0. Clean installation adds 576 packages; lock bytes remain unchanged. Focused dependency file: 8/8; full suite: 235/17 plus strict test TypeScript. Build includes `tsc -b`; main JS remains 757.60 kB/gzip 230.05 kB with the pre-existing chunk warning. npm ls has no invalid peer. Fresh audit reports zero vulnerabilities versus three propagated high entries before remediation. Wrangler packages local static assets, reports no bindings, and exits at dry-run; no upload/deployment occurred. Build uses inert `.invalid` backend fixtures; no backend access occurs.

The final shared manifest/lock/test bytes match the isolated candidate exactly:

```text
c5ded37959f7c23204e1f2cf2408eeb6d326c6dd4947057224b7fa2303cb6b01  package.json
a2a92f045004d3041ae090f2055e8fbd0c919a5d112529469f6643b4be10120f  package-lock.json
1632b78dbb934a023e2b10bd7f255711024417eee31584ffc01c9640d5a9f4ed  tests/dependencies.test.ts
```

Developer inspected the parsed manifest/lock identity diff against the initial copy: only the scoped override and already-reviewed AJV metadata/placement changes plus ws version/integrity replacement. Shared `git diff --check` passed after the changes. Architect has reviewed and accepted the test design; independent reruns and shared installation remain separate.

## Remaining limits and removal condition

The external ws patch addresses [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) on the installed Miniflare/jsdom paths, backed by [the upstream guard change](https://github.com/websockets/ws/commit/ace7248). It does not rewrite bundled code. Miniflare's embedded containers-shared ws implementation still contains an unbounded automatic Pong handler. Its inspected local binding has no constructor use, and current project configuration is static assets without container features, but complete reachability has not been proven. TD-02 remains open for this residual assessment. Audit zero is not a claim that all vulnerable code has disappeared or that a live attack was demonstrated before the fix.

Remove the exact-Miniflare override when Wrangler selects an upstream artifact that declares a compatible patched ws dependency; verify actual resolution and real Pong guards through TDD, repeat clean install/full checks/local dry-run, and inspect the embedded implementation separately. Until then, the override cannot affect future Miniflare versions automatically.

Unchanged warnings: npm 11 lists esbuild 0.28.2 and workerd 1.20261129.1 install scripts as pending allowScripts approval; whatwg-encoding and node-domexception deprecations remain; main JS chunk warning remains. Tests and local packaging work with the existing policy. No hosted CI, other OS/architectures, physical browsers/devices or live backend checks were performed by this dependency task. Owner-reported live authentication acceptance is recorded separately by the architect.

The initial developer completion state was verified in the isolated candidate. Subsequent shared-install results follow; they do not change the execution locations of the earlier commands.

## Architect integration and independent verification

After the owner reported successful live core authentication checks, the architect stopped only the temporary Vite server on port 5174, installed the reviewed lock into the shared workspace and restarted that server at the same address. The pre-existing server on port 5173 was not stopped. Application source and existing tests remain byte-identical to the R2 baseline; only the new dependency tests, reviewed scoped override and 16 lock entries implement this repair.

From `/home/avmapdp/Private/Projects/f-cookbook`:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm ci --offline --cache /tmp/f-cookbook-r2-npm-cache --userconfig /tmp/f-cookbook-r1-empty-user.npmrc --globalconfig /tmp/f-cookbook-r1-empty-global.npmrc --legacy-peer-deps=false --force=false --audit=false --fund=false
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH VITE_SUPABASE_URL=https://example.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_r2_inert_fixture npm run build
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm ls --all --json > /tmp/f-cookbook-r2-architect-tree.json
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm audit --json --cache /tmp/f-cookbook-r2-npm-cache --userconfig /tmp/f-cookbook-r1-empty-user.npmrc --globalconfig /tmp/f-cookbook-r1-empty-global.npmrc
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH XDG_CONFIG_HOME=/tmp/f-cookbook-r2-architect-wrangler-config WRANGLER_LOG_PATH=/tmp/f-cookbook-r2-architect-wrangler.log CLOUDFLARE_SEND_METRICS=false WRANGLER_SEND_METRICS=false ./node_modules/.bin/wrangler deploy --dry-run --config wrangler.json --outdir /tmp/f-cookbook-r2-architect-dryrun
git diff --check
```

All exited 0. Offline install added 576 packages with the same deprecation/install-script warnings and no approval-policy changes. Tests executed 235 cases in 17 files plus strict TS; lint passed; production build passed at 757.59 kB JS/gzip 230.04 kB with the existing chunk warning. Full npm ls has no invalid peer; fresh audit reports zero vulnerabilities. Wrangler 4.170.0 read seven local assets and exited at dry-run without deployment. Final manifest/lock/test hashes match the verified developer candidate above. The architect inspected actual test quality, source preservation and package identity changes; only ws 8.21.0 → 8.23.1 changes release identity.

A separate read-only `git ls-remote --heads --tags origin` through the configured SSH alias confirmed master at cfa882a0c56dfedd7e520198947d1949422dfd4c and no remote tags; it did not update local refs. GitHub release API/settings, hosted CI and Cloudflare settings were not inspected or changed. The owner does not know the GitHub plan; future CI design must not assume paid protections. Remaining embedded-code/backend/platform limits above are unchanged.
