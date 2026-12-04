# Node 24 toolchain verification

Date: 2026-12-03. Scope: R1, local Linux x64 tooling only. No system Node replacement, hosted CI run, dependency upgrade, publication, deployment or backend interaction was performed.

Historical R1 evidence follows. The optional AJV mismatch and external ws audit findings described here were subsequently repaired and independently verified in [R2](dependency-remediation-2026-12-03.md); embedded Miniflare code remains separately assessed. Do not read the R1 warnings as the current dependency-tree status.

## Supported project policy

- `.nvmrc`: exact Node 24.23.0 LTS patch.
- `package.json` engines: Node `>=24.23.0 <25`, npm `>=11.21.3 <12`.
- `package-lock.json`: matching root engines metadata; every other parsed lock entry is unchanged from the R1 starting state. No dependency version, resolution or integrity change.
- These floors define the tested project baseline. They do not establish that older Node 24 patches or npm 11 releases are incompatible with dependencies. npm engines are declarations; default npm installation does not enforce strict rejection. No engine-strict setting was added.
- Linux x64 is the verified platform. Of 671 lock entries, 587 match Linux x64 platform selectors, including 361 Node engine declarations. All 361 accept Node 24.23.0. The optional `@img/sharp-win32-ia32` binary declares Node `^20.9.0`; it is outside this platform scope. Other platforms have not been executed.

The patch and LTS status were checked against [official Node downloads](https://nodejs.org/en/download) and the [release schedule](https://nodejs.org/en/about/previous-releases). The [official archive checksum list](https://nodejs.org/dist/v24.23.0/SHASUMS256.txt) supplied this Linux x64 archive digest:

```text
2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369  node-v24.23.0-linux-x64.tar.xz
```

`sha256sum --check /tmp/f-cookbook-node24-selected-checksum.txt` was run from `/tmp` and reported `node-v24.23.0-linux-x64.tar.xz: OK` before extraction. This verifies the archive against the official HTTPS checksum list; detached-signature verification was not performed.

The isolated toolchain is `/tmp/node-v24.23.0-linux-x64`, reporting Node `v24.23.0` and bundled npm `11.21.3`. Existing system commands still report Node `v23.8.0` and npm `11.5.2`. Downloads and registry installation needed network-enabled execution after restricted DNS failed; no global binaries, shell startup files or OS settings changed.

## TDD evidence and acceptance mapping

The existing execution mechanism was used without new dependencies or test-runner configuration. Baseline `npm test` executed 224 tests in 15 files and strict test TypeScript successfully on Node 23.8.0; baseline `npm run lint` passed.

`tests/toolchain.test.ts` is discovered by the normal `npm test` command. Each configuration increment followed its own observed executable Red before implementation:

| Acceptance criterion / test | Focused command | Actual Red before change | Green and refactor assessment |
| --- | --- | --- | --- |
| Exact user-managed patch: `pins the verified Node 24 LTS patch for user-managed setup` | `npx vitest run tests/toolchain.test.ts -t 'pins the verified Node 24 LTS patch for user-managed setup'` | Explicit policy assertion: received empty string because `.nvmrc` was absent; expected `24.23.0` | Added `.nvmrc`; focused pass, full suite 225/16 plus strict TS passed. No structural improvement needed. |
| Supported floors: `declares the verified Node and bundled npm compatibility floors` | `npx vitest run tests/toolchain.test.ts -t 'declares the verified Node and bundled npm compatibility floors'` | Manifest engines were `undefined`, expected declared Node/npm floors | Added package engines; focused pass, full suite 226/16 plus strict TS passed on isolated Node 24. No structural improvement needed. |
| Lock agreement: `keeps locked root engine metadata aligned with the project policy` | `npx vitest run tests/toolchain.test.ts -t 'keeps locked root engine metadata aligned with the project policy'` | Root lock engines were `undefined`, expected manifest engines | Added only root lock engines; focused pass, full suite 227/16 plus strict TS passed on isolated Node 24. Simple independent assertions retained; no helper abstraction needed. |

The first cycle ran on the existing Node 23 test mechanism; subsequent focused tests and Green suites used `env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH` before the commands above. Focused name selection naturally excluded other tests; the full suites executed all tests without skips.

The actual npm consumer was also checked in an empty temporary package containing the project's engines, with no dependencies or network:

```sh
env NPM_CONFIG_USERCONFIG=/tmp/f-cookbook-r1-empty-user.npmrc NPM_CONFIG_GLOBALCONFIG=/tmp/f-cookbook-r1-empty-global.npmrc npm install --package-lock-only --engine-strict --offline --ignore-scripts --no-audit --no-fund
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH NPM_CONFIG_USERCONFIG=/tmp/f-cookbook-r1-empty-user.npmrc NPM_CONFIG_GLOBALCONFIG=/tmp/f-cookbook-r1-empty-global.npmrc npm install --package-lock-only --engine-strict --offline --ignore-scripts --no-audit --no-fund
```

Working directory: `/tmp/f-cookbook-r1-engines-_wncy6et`. The first command rejected system Node 23.8.0/npm 11.5.2 with `EBADENGINE` and the declared required floors; the second accepted isolated Node 24.23.0/npm 11.21.3. An initial configuration attempt using `/dev/null` for both npm config paths failed due npm double-loading the same file; two distinct empty files resolved that environment issue. It was not counted as TDD Red.

## Clean locked installation and regression checks

Clean copy: `/tmp/f-cookbook-r1-clean-fluc7gvp`. Isolated registry cache: `/tmp/f-cookbook-r1-npm-cache`. These are temporary review artifacts, not required repository paths. The copy was created with:

```sh
rsync -a --exclude=.git --exclude=node_modules --exclude=dist --exclude=dist-ssr --exclude='.env*' --exclude=.wrangler --exclude='.dev.vars*' --exclude=.agents --exclude=.codex --exclude=.aws --exclude=.cache --exclude=coverage --exclude=.vite --exclude=.tmp --exclude='*.log' ./ /tmp/f-cookbook-r1-clean-fluc7gvp/
```

From that directory, using distinct empty npm user/global config files and a new isolated cache:

```sh
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH NPM_CONFIG_USERCONFIG=/tmp/f-cookbook-r1-empty-user.npmrc NPM_CONFIG_GLOBALCONFIG=/tmp/f-cookbook-r1-empty-global.npmrc NPM_CONFIG_CACHE=/tmp/f-cookbook-r1-npm-cache npm ci
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm test
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH npm run lint
env PATH=/tmp/node-v24.23.0-linux-x64/bin:$PATH VITE_SUPABASE_URL=https://example.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_f-cookbook_r1_inert_fixture npm run build
```

Results: `npm ci` exit 0, 578 packages added and 585 audited; `npm test` exit 0, 227 tests/16 files plus strict TypeScript; lint exit 0; build exit 0 including `tsc -b` and Vite production assets. The build used an inert key and reserved `.invalid` hostname; it contacted no backend. An earlier successful build used the same inert key with `https://example.supabase.co`; the reserved-hostname build was subsequently rerun successfully. `legacy-peer-deps` and `force` were explicitly queried and both were `false`. No installation bypass flags were used. A restricted-network install attempt was interrupted and rerun with registry network access; that environment attempt is not a clean-install success claim.

Checksums:

```text
aa518869cc848e8680c8e1028d2fd71ce97ffe1beb67919b72846a09f4ee06da  starting package-lock.json
e7de5d1078d9625bd3739380c75e45c52a72f7cbded74dc6d0f1e58872195c5d  policy-updated package-lock.json, before and after npm ci
```

Parsing and comparing the starting lock with the updated lock after removing only `packages[""].engines` produced equality. The clean install preserved the complete updated lock byte-for-byte. Package manifest changes from the R1 starting state are limited to `engines`; existing source and dependency declarations were preserved.

Workspace Node 24 test/lint checks passed too. The architect independently reviewed the actual scoped config/test changes and reran workspace tests, lint and build successfully. In a second clean copy, `/tmp/f-cookbook-r1-architect-clean-khypdwj8`, the architect reports successful offline `npm ci` using the populated isolated cache, followed by 227 tests/16 files plus strict TS, lint and build with inert environment values. The lock remained byte-identical and resolved dependency entries matched the starting state. An initial sandbox `EPERM` when spawning esbuild was resolved by approved execution escalation; it was an environment failure, not a product defect. The same optional AJV peer and install-script warnings were independently reproduced. Architect behavioral review accepted the bounded R1 changes with those limits; owner product/release acceptance remains separate. `git diff --check` passed locally after the changes.

## Warnings and unresolved limits

- Clean installation reports the existing three high audit entries. No audit fix, upgrade, downgrade or override was applied; [TD-02](../technical-debt.md) owns the security disposition.
- A supplementary `npm ls --all --json` in the clean copy exits 1 (`ELSPROBLEMS`): `@hookform/resolvers@7.0.10` declares optional AJV peer `^8.12.0`, but root `ajv@6.15.0` is present for ESLint 10.16.0 (`^6.14.0`). There is no resolver-local AJV 8 entry. `npm ls ajv @hookform/resolvers --all --json` in the original workspace also exits 1 with the same defect, and the starting lock contains the same metadata. This is pre-existing, not a Node policy regression. The application imports only `@hookform/resolvers/zod`, not its AJV adapter; form tests and build pass, but that does not make the whole dependency tree valid.
- The prior `--legacy-peer-deps` installation is owner-reported history. Its original failure log was not available, so the AJV mismatch is evidence consistent with a peer-resolution issue, not proof of the exact historical cause. Current `npm ci` succeeds without that flag. A separately reviewed lock-resolution task should investigate preserving ESLint's AJV 6 dependency while satisfying the optional adapter's AJV 8 contract; do not impose a root-wide AJV override or silently regenerate this lock in R1.
- npm 11.21.3 warns that esbuild 0.28.2 and workerd 1.20261129.1 install scripts are not covered by `allowScripts`; `npm install-scripts ls --json` reports both as pending. No script approval policy was added. Tests, lint and static build succeed as installed; Wrangler packaging/runtime behavior was not checked by this task.
- Existing deprecation warnings for `whatwg-encoding@3.1.1` and `node-domexception@1.0.0` remain. The build still warns about its roughly 757.60 kB main JS chunk (230.05 kB gzip); no bundling change was made.
- Hosted CI, other OS/architectures, live Supabase/Auth, browser/manual product acceptance, deployment and detached release signatures remain unverified by R1. User-managed nvm setup is documented but nvm itself was not installed or executed; isolated official Node binaries supplied the executed toolchain.
