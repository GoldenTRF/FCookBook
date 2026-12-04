# Dependency assessment

Date: 2026-12-03. R2 phase 1 investigation, before shared dependency implementation. No shared manifest, lockfile, source, test, account, backend or infrastructure changes were made during this investigation. Temporary candidate manifests/installations are experiments, not completed TDD cycles or approved project changes.

Subsequent status: the architect approved the bounded phase 2 proposal below. The AJV repair and external ws patch have now been implemented through observed Red/Green cycles and verified in an isolated installation. The phase 1 evidence below remains historical; see [implementation evidence](dependency-remediation-2026-12-03.md) for exact changes, tests, isolation and outstanding integration review. Embedded container ws remains an explicit unresolved limitation.

## Baseline and isolation

The developer independently ran the existing workspace with the official isolated `/tmp/node-v24.23.0-linux-x64` toolchain: Node 24.23.0/npm 11.21.3. System Node remains 23.8.0. Commands, each exit 0:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH VITE_SUPABASE_URL=https://example.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_f_cookbook_r2_inert_fixture npm run build
```

Tests: 227/16 files, followed by strict test TypeScript. Build includes `tsc -b`; existing main-chunk warning remains (757.60 kB, gzip 230.05 kB). Build fixtures identify no real backend. The pre-existing optional AJV mismatch makes the original dependency tree invalid despite passing application checks; R1 already independently reproduced `npm ls --all` failure.

Registry commands used distinct empty npm user/global configuration files from R1 and isolated cache `/tmp/f-cookbook-r2-npm-cache`. Restricted DNS failed with `EAI_AGAIN`; read-only public registry operations and temporary installations then succeeded with network-enabled execution. No authentication configuration or secret values were printed. No workspace dependency installation was performed; the owner's running Vite process was preserved.

## Fresh audit and upstream state

`npm audit --json` exits 1: exactly three high entries (`ws`, `miniflare`, `wrangler`) propagate one advisory, [GHSA-37g9-w4hg-h9qr / CVE-2026-140009](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). No other severities were reported. `npm audit --omit=dev --json` exits 0 with zero vulnerabilities. This audit distinction describes dependency classification, not proof of exploitability or absence of other vulnerabilities.

The advisory describes memory exhaustion when a peer sends Ping frames but stops reading automatic Pong responses. For ws 8.x the affected range is `>=8.0.0 <8.23.0`; 8.23.0 is patched. The [upstream fix](https://github.com/websockets/ws/commit/ace7248) limits pending automatic Pong responses and terminates connections above the limit. [ws 8.23.1](https://github.com/websockets/ws/releases/tag/8.23.1) is the current patch release and additionally fixes protocol parsing, cross-realm masking and redirect error handling.

Public npm metadata inspected with `npm view <package> version dependencies engines --json` (plus exact-version and dist-tag queries):

| Package/path | Current evidence | Consequence |
| --- | --- | --- |
| Wrangler | latest 4.170.0; Node >=22.12.0; exact Miniflare 5.20261129.0-beta | No newer published stable Wrangler path to the patch was found. |
| Miniflare beta | beta tag 5.20261129.0-beta; exact ws 8.21.0 | A normal in-range ws refresh cannot satisfy this exact dependency. |
| Miniflare stable | latest 4.20260730.0; exact ws 8.21.0 | Switching away from the current beta is not a demonstrated patch and changes more behavior. |
| jsdom 26.1.0 | ws ^8.18.0; Node >=18 | A lock refresh can select ws 8.23.1 without changing jsdom. |
| ws | latest 8.23.1; Node >=10 | The candidate stays on major 8 and supports the project toolchain. |

`npm audit` proposes Wrangler 3.107.3 and marks it a semver-major change. That downgrade is rejected here: it is not an assessed compatible fix for the existing Wrangler 4 static-assets configuration.

## Reachability and residual bundled code

All locked external ws entries are development dependencies. Current production consists of Vite-generated static assets; it does not execute Miniflare, Wrangler or jsdom. Application source imports the Zod adapter only and contains no application WebSocket/Realtime connection. The normal development command is Vite, not Wrangler. No hosted CI configuration exists in the inspected working tree.

External ws is nevertheless used by real tooling: installed `miniflare/dist/src/index.js` calls `require("ws")` for HTTP WebSocket handling, the inspector proxy and other features. It constructs a `WebSocketServer` in Miniflare initialization and an HTTP-backed inspector WebSocket server. Wrangler's schema defaults development and inspector bindings to loopback. Loopback reduces remote reachability but is not a vulnerability fix; configurable/public listeners, tunnels, hostile local peers or malicious connected endpoints need separate assessment. jsdom's WebSocket implementation constructs a real external ws client when a test opens a WebSocket. Current test inspection found no such connections, and no exploit was attempted.

The installed Miniflare bundle also includes a second ws implementation inside `../containers-shared/dist/index.mjs`; its `receiverOnPing` still queues Pong responses without the new limit (installed file around line 41592). Its local `import_websocket2` binding occurs only at declaration and initialization in the inspected bundle, with no constructor call through that binding found. Current `wrangler.json` configures only static assets and no containers, Hyperdrive or Worker WebSocket handler. These facts do not establish an exploitable current container path, but neither a transitive override nor npm audit can patch or enumerate embedded code. Do not describe a zero external audit as complete removal of all vulnerable code. Track the residual embedded implementation until an upstream artifact removes or patches it, or a separately reviewed reachability assessment establishes its status for all supported commands.

## Isolated resolution experiments

The temporary candidates initially contained only copies of the current manifest and lock. Registry access used the isolated toolchain/cache/config described above. Candidate installs used `--ignore-scripts`; these are resolution checks, not validation of npm's install-script approval policy.

### AJV: no manifest change required

Directory `/tmp/f-cookbook-r2-candidate-k961kssq`. Command:

```sh
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
npm ci --ignore-scripts --no-audit --no-fund
npm ls --all --json
```

All exit 0 with npm 11.21.3. The lock-only command changes 15 package entries (671 to 669 total entries). It selects existing AJV 8.20.0 at the root, relocates existing AJV 6.15.0 under ESLint, relocates/deduplicates the corresponding json-schema-traverse versions, and updates devOptional reachability flags (including React types). The package/version/integrity identities are already present in the original lock; no new package release is introduced. There is no root AJV dependency or override. `package.json` remains byte-identical.

Actual Node `createRequire` resolution from each installed consumer confirms:

| Consumer | Resolved AJV |
| --- | --- |
| @hookform/resolvers | root 8.20.0 |
| ESLint | eslint/node_modules/ajv 6.15.0 |
| ajv-formats | root 8.20.0 |
| conf | root 8.20.0 |

Source/tests/config were then copied into the candidate excluding real environment files, Git metadata and existing modules. `npm test` passes 227 tests/16 files plus strict TS; lint passes; inert-env build passes with identical output sizes and the existing warning. This is a useful bounded lock repair candidate; shared implementation still requires observed Red first.

### External ws: narrow temporary override candidate

Directory `/tmp/f-cookbook-r2-ws-b4c10855`. The experimental manifest adds only:

```json
"overrides": {
  "miniflare@5.20261129.0-beta": {
    "ws": "8.23.1"
  }
}
```

`npm update ws --package-lock-only --ignore-scripts --no-audit --no-fund` exits 0. It performs the same AJV repair plus changes root ws from 8.21.0 to 8.23.1: 16 changed lock entries in total. No Wrangler, Miniflare, jsdom, workerd, esbuild or application dependency release changes. jsdom deduplicates to the patched in-range root ws; the override is confined to the exact current Miniflare release, not every ws consumer or future Miniflare version. `npm audit --json` in this isolated candidate exits 0 with zero vulnerabilities. `npm ci --ignore-scripts --no-audit --no-fund` and `npm ls ws ajv --all --json` also exit 0. Actual Node consumer resolution confirms both Miniflare and jsdom load root ws 8.23.1. Additional compatibility checks belong in the implementation verification record, not an assumed pass here.

Removal condition: when the Wrangler-selected Miniflare artifact itself declares a patched compatible ws release, remove the scoped override through its own TDD cycle and rerun actual resolution, security contract, application tests, clean install and local packaging checks. Inspect embedded code independently at that upgrade. No broad override or speculative upstream replacement is proposed.

## Bounded implementation proposal and TDD plan

Recommend two independent increments after architect review: (1) the lock-only AJV resolution repair; (2) the exact-Miniflare scoped external ws override plus jsdom in-range lock refresh. Keep TD-02 open for residual embedded-code assessment. Do not alter runtime auth, browser UI, Node policy, script approvals or release infrastructure. Reverse the exact scoped manifest/lock changes and restore modules from the prior lock to roll back; never overwrite unrelated owner changes.

Before shared lock or manifest mutation, add executable tests discovered by normal `npm test`, observe each relevant expected failure against the current installation/lock, then apply only the corresponding resolution change:

| Criterion / scenario | Level and meaningful assertion | Expected Red |
| --- | --- | --- |
| Optional resolver AJV peer and ESLint's incompatible requirement are both satisfied | Node integration test: actual `createRequire` resolution from the installed resolver and ESLint entrypoints; validate schema acceptance/rejection using the resolved constructors, and verify major ranges independently | Resolver resolves AJV 6 rather than its declared AJV 8 contract. |
| Every locked external ws is above the advisory floor, and installed Miniflare/jsdom resolve a safe version | Node dependency contract: enumerate all locked ws entries, reject unsupported/unpatched majors using explicit advisory ranges; inspect actual consumer resolution | Locked/resolved 8.21.0 is below the documented 8.23.0 floor. |
| The external ws implementation bounds automatic Pong backlog | Prefer a bounded real-ws protocol test through a controlled Duplex stream at the I/O boundary (or finite loopback exchange): hold write completion, deliver only enough masked Ping frames to cross a small configured limit, assert termination; also accept a normal Ping/Pong | Old ws continues accepting the finite backlog. No OOM stress or live network endpoint. If a stable behavioral fixture cannot be established, the explicit advisory-backed dependency contract remains required; do not fabricate behavioral Red. |
| Compatibility | Existing auth/forms and complete project tests, ESLint's schema use via lint, strict TS/build, npm ls, clean npm ci, read-only audit, Wrangler local dry-run packaging with inert fixtures | Existing baseline is passing apart from documented dependency-tree failure. |

Exact commands after tests exist: `npx vitest run tests/dependencies.test.ts -t '<specific test name>'`, then `npm test`, `npm run lint`, inert-env `npm run build`, `npm ls --all --json`, `npm audit --json`, `git diff --check`. Clean-install verification uses a separate sanitized copy with `npm ci` (without force/legacy-peer-deps and without silently approving scripts). Wrangler `deploy --dry-run --config wrangler.json` must remain local with telemetry disabled and inert build values; it does not authorize deployment. Reassess refactoring after each Green and record even when no change is justified.

At the end of phase 1, shared behavioral tests and implementation had not yet been written, executed Red or applied. The [phase 2 record](dependency-remediation-2026-12-03.md) supersedes that implementation status. No live Supabase or account operation was performed by the dependency investigation or remediation.
