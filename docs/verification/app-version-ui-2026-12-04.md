# Issue #9: application version UI

Date: 2026-12-04. Branch: `feat/9-add-app-version-to-ui`.

## Behavior and acceptance

`AppVersion` reads the named `version` export from the build's `package.json` and renders it with a lowercase `v` prefix, for example `v7.8.9`, with small, muted, left-aligned text. Login places it immediately below its submit button. The shared logout component covers desktop/mobile member/admin navigation and account status. No runtime metadata request is needed; an open older bundle keeps its own version after a newer deployment. No release version is manually bumped by this feature.

`tests/appVersion.test.tsx` verifies all six contexts (login, member/admin desktop, member/admin mobile and unapproved account). Its package boundary provides version `7.8.9` to catch a hardcoded current project version. Assertions cover the displayed value, placement below the action and semantic color/alignment classes. Existing form/navigation/status tests protect authentication and navigation behavior.

## Original TDD and focused verification (2026-12-04)

All commands below were executed with `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run` from the repository root; no global Node changes were made.

1. Baseline: `tests/navigation.test.tsx tests/authForms.test.tsx tests/accountStatus.test.tsx` — 28 tests passed.
2. Red: `tests/appVersion.test.tsx` — login test failed because `Версия 7.8.9` was absent. No implementation existed yet.
3. Green: `tests/appVersion.test.tsx tests/authForms.test.tsx` — 11 tests passed after adding the shared label and login placement.
4. Red: `tests/appVersion.test.tsx` — five new logout context cases failed because the version was absent; login still passed.
5. Green: `tests/appVersion.test.tsx tests/navigation.test.tsx tests/authForms.test.tsx tests/accountStatus.test.tsx` — 34 tests passed after adding the label to the shared logout component.

Refactoring assessment: the shared label avoids duplicated formatting and version sources; no further abstraction is justified. Implementation was small and performed directly under the project's trivial-delegation exception. Source/test review confirms no authentication logic or release/deployment controller changes.

## Label format update (2026-12-08)

The 34 focused tests passed before the change. The command below then failed because the login screen still displayed `Версия 7.8.9` while the test expected `v7.8.9`.

```sh
npx vitest run tests/appVersion.test.tsx -t 'shows the bundled version below login'
```

After updating the shared label, all 34 tests passed, including the six label placements.

```sh
npx vitest run tests/appVersion.test.tsx tests/authForms.test.tsx tests/navigation.test.tsx tests/accountStatus.test.tsx
```

The shared component keeps the format in one place. Review found no refactoring necessary.

## Owner checks pending

From the repository root with the pinned Node/npm toolchain:

```sh
npm test
npm run lint
npm run build
```

Browser acceptance: verify the label below login/logout on desktop and mobile, light and dark themes, including the mobile drawer and account status. Confirm a released build displays its release version. jsdom tests verify DOM placement and semantic classes, not actual pixel layout or a hosted deployment. Full checks and browser acceptance remain pending; no commit, push, release or deployment was performed by the agent.
