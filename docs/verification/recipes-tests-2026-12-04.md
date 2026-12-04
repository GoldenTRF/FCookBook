# Recipe test package — 2026-12-04

Status: **Owner-confirmed automated Green and working live recipe flow; PR preparation.** After the corrections below, the owner reported all requested checks green, including full tests/types, lint, build and isolated PostgreSQL. The owner then followed migration/local-preview instructions and reported that the checked functionality works. Raw final logs and an individually enumerated visual/security matrix were not supplied; this is owner-reported evidence, not agent execution. Earlier Red and correction records are retained below. The owner explicitly requested the entire test package before Red execution and owner-run Green after implementation.

## Contract and acceptance mapping

The approved source is [recipe-feature-requirements.md](../recipe-feature-requirements.md). Domain/API/UI entry points follow its shared contract. The service additionally exports `RecipeSavedReadError(recipeId, cause)` so a confirmed write followed by a failed/missing canonical read cannot be mistaken for a failed write or retried as another creation.

| Acceptance | Tests | Scope |
| --- | --- | --- |
| Trimmed required values; UTF-8 exact boundaries/overflow; Unicode URL length; optional fields; safe protocols; duplicate/reference selections; no arbitrary item cap | `recipeRules.test.ts`; DB validation cases | Unit plus real PostgreSQL |
| Complete exact-count pagination under smaller server caps; stable order; empty, missing-count, stalled and failed pages; literal escaped ingredient substring lookup | `recipeService.test.ts` | Actual service with mocked SDK transport |
| RPC payload/identity; canonical reads; denied and unconfirmed mutations; committed write/read failure distinction | `recipeService.test.ts`; editor committed-read case | Service/component integration |
| Accessible fields/byte counters; multiple categories; ingredient select/remove/create/cancel/failure/staleness; ordered editable links; validation; retained draft; duplicate-submit prevention; prefilled editor/cancel/direct permission denial | `recipeEditor.test.tsx` | Pages with mocked service boundary |
| List/detail/direct URLs; modal/keyboard/focus; safe links/text; owner/admin/orphan/current status controls; deletion confirmation/denial/awaited success; loading/empty/not-found/error/retry; stale detail/list | `recipePages.test.tsx` | Pages/router/service interaction |
| Route replacement and unchanged shell/guards/public routes/environment-free imports | `router.test.tsx`; existing regression suites | Router integration |
| Current approved identity; denied guest/status/profile; direct write and creator-forgery resistance; cross-owner denial; admin/owner updates; orphan retention; rollback; shared dictionary; real uniqueness/update-delete concurrency | `recipes-db/recipes.integration.mjs` | Isolated PostgreSQL, real role/JWT/RLS/RPC/constraints |

Picker tests use accessible listbox options and named creation/removal buttons, ordinary labeled textboxes, `used/max байт` counters and retry buttons containing `Повторить`. Exact component layout/classes are not asserted. The new page entry points are tested directly before route replacement; router tests separately require the production route graph to use them.

## Enumerated predictions, not execution results

| File/command group | Enumerated cases | Predicted initial failing | Predicted initial passing | Expected final passing |
| --- | ---: | ---: | ---: | ---: |
| `recipeRules.test.ts` | 52 | 23 | 29 | 52 |
| `recipeService.test.ts` | 28 | 28 | 0 | 28 |
| `recipeEditor.test.tsx` | 21 | 21 | 0 | 21 |
| `recipePages.test.tsx` | 24 | 24 | 0 | 24 |
| Four recipe Vitest files | 125 | 96 | 29 | 125 |
| Updated `router.test.tsx` | 18 | 5 | 13 | 18 |
| Recipe files plus router | 143 | 101 | 42 | 143 |
| Isolated PostgreSQL | 26 | 25 | 1 | 26 |

Counts expand parameter tables/loops, not assertion counts: domain groups `5+1+3+5+4+3+1+6+3+5+3+7+3+3=52`; service `13` individual cases plus parameter groups `4+3+2+2+2+2=15`; detail `16` individual plus `2+6`; editor `21` individual; router `5` individual plus `2+4+2+2+3`; DB `20` declarations, replacing its status-loop declaration with six cases and owner/admin-loop declaration with two gives `26`. DB invalid-create case includes **27** separate invalid-payload SQLSTATE checks; invalid-update case checks three failures against a complete nonempty original detail. SQL assertions are grouped inside Node cases; the reported count is Node cases.

Initial domain invalid-input cases are predicted to pass only because inert schemas reject everything. They establish neither working validation nor Green. Positive boundary/normalization cases must pass after implementation. Service assertions include transport calls or exact boundary-error identities so generic `NotImplemented` rejection cannot satisfy error scenarios. UI inert pages should fail observable missing control/content assertions. Router should fail four recipe routes plus authenticated editor restoration; existing routes should remain passing. DB baseline alone exercises legacy setup/JWT/roles/helpers without recipe capabilities; 25 feature cases should then fail the explicit missing-recipe-capability assertion. Infrastructure/import/compiler/fixture errors, a failing baseline, zero cases, skips or different unexplained counts are blockers, not verified behavioral Red.

## Inert declarations only

These new files make the agreed APIs importable without implementing capabilities:

- `src/types/recipes.ts`: exact interfaces only.
- `src/lib/recipe-rules.ts`: byte helper throws `NotImplemented`; typed Zod schemas reject every value.
- `src/services/recipes.ts`: typed methods all reject `NotImplemented`; committed-read exception declaration only.
- `src/pages/recipes/RecipesPage.tsx` and `RecipeEditorPage.tsx`: named components return null.

No product route/config/dependency/SQL behavior was changed by the test author. Component/router service mocks provide their own boundary exception type, so they never import a real Supabase client; actual service tests mock the SDK module.

## Owner commands

Working directory for every command: `/home/avmapdp/Private/Projects/f-cookbook`. Use the existing project Node/npm toolchain. Commands below have **not** been executed by the test author.

Existing affected baseline (record actual case counts/failures before interpreting new feature results):

```sh
npx vitest run tests/guards.test.tsx tests/navigation.test.tsx tests/AuthProvider.test.tsx tests/adminUsers.test.tsx
```

Test-package Red, then the same commands for Green after authorized implementation:

```sh
npx vitest run tests/recipeRules.test.ts tests/recipeService.test.ts tests/recipeEditor.test.tsx tests/recipePages.test.tsx tests/router.test.tsx
npx tsc -p tsconfig.test.json
```

Expected initial behavioral failures/counts are listed above. Type/import failures must first be fixed as test/scaffold problems. No separate Vitest test build is required. A single domain scenario can be selected with:

```sh
npx vitest run tests/recipeRules.test.ts -t 'normalizes surrounding whitespace'
```

Expected initial: one executed failing case, `NotImplemented` schema rejection. Expected Green: one executed passing case. Other deselected cases are not evidence of coverage.

Disposable DB provisioning (owner only; new dedicated container, no exposed ports/network, no production credentials):

```sh
docker run --detach --rm --name fcookbook-recipes-test-11 --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-11 pg_isready -U postgres -d recipes_test
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11
```

If readiness is not confirmed, repeat `pg_isready` after startup; do not classify a tooling/container/startup failure as Red. Initial DB prediction: baseline passes, 25 cases report `Recipe feature missing: expected authorized recipe and ingredient RPC capabilities`. Final prediction: all 26 pass. The runner validates the exact test-name prefix, dedicated label and disabled network before any database work; it then confirms/uses only `recipes_test` with explicit local `psql` arguments. It accepts no URL/host/database override, installs nothing and uses no real secrets. The fixture destructively recreates `public`/`auth` **inside this disposable test database only**. Recipe migration files matching `supabase/migrations/<digits>*recipe*.sql` are applied in lexical order when present; none are supplied by this test package. Absence proceeds to behavioral assertions, never a skipped success. Change the pattern only after reviewing a different migration naming contract.

Normal cases roll back individual transactions. Concurrent cases use separate `psql` sessions, held transactions/lock markers and observed `pg_stat_activity` lock waits before explicit release, plus cleanup; SQL has 10-second statement/5-second lock timeouts, lock-wait polling a 4-second bound, subprocesses a 15-second guard. The captured legacy fixture is not a full Supabase/Auth replay. It preserves captured profile column/enums/FKs/grants/RLS/helpers; real Supabase hard account deletion is a separate live acceptance check. Node DB cases intentionally use `.integration.mjs`, outside default Vitest discovery; this command is an explicit additional regression gate.

Cleanup only the created disposable container:

```sh
docker stop fcookbook-recipes-test-11
```

Required final owner regression after implementation:

```sh
npm test
npm run lint
npm run build
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11
```

Initial Red results are owner-confirmed; post-implementation Green and final regression remain pending. Owner also accepts live approved/denied backend operations, real Auth creator deletion, both themes, desktop modal at 60% of page content/mobile near-full width, internal long-content scroll, red/green aligned footer, category/ingredient colors and card hover/focus visuals. jsdom tests cannot establish those visual/live properties. No security claim is based on SQL source matching or mocked RLS.

## Review and remaining gates

Static review checked expected values against approved limits, mock boundaries, transport rejection false positives, mutable state resets, route regression preservation, nested-dialog accessibility, fixture isolation and subprocess bounds. Lightweight `git diff --check` was executed and returned exit 0; no tests/type/lint/build/DB commands were executed by agents. The owner's baseline/Red confirmation opens the implementation gate. A fully verified claim remains blocked until post-implementation Green, final regression, isolated DB results and manual/live acceptance are available.

### STATIC router test correction

The recipe-route parameterized test now checks that exactly one shell navigation remains mounted with `hidden: true`. For `/recipes/pie`, it additionally requires no navigation exposed in the accessibility tree while the approved blocking detail modal is open; nonmodal recipe routes still require one exposed navigation. This corrects a test expectation that conflicted with the approved modal contract without changing product behavior or weakening background blocking. Static inspection found no other conflicting navigation assertion. Test counts remain 18 router cases and 143 combined recipe/router cases. `git diff --check` returned exit 0. No tests, type checks, lint, build or DB checks were executed for this correction; owner Green remains pending.

Static compatibility review also identified the new recipe-service dependency in existing `tests/App.test.tsx` authentication/navigation cases. Their Supabase fixture supplies Auth only, so the test now mocks the recipe-service boundary with canonical recipe/category fixtures and the fixture saved-read error type. Read responses are reset explicitly in `beforeEach` after `vi.resetAllMocks()`. Existing `tests/adminUsers.test.tsx` likewise imports the route graph and now mocks the recipe-service module and saved-read error type, preventing an unrelated real SDK import or dependency on local Supabase environment configuration. All existing assertions and case counts, including 31 administration cases, are unchanged. These existing suites are outside the 143-case recipe/router package and remain pending future full regression; no product code was changed and no tests were executed for these fixture corrections. Bounded owner command from the repository root: `npx vitest run tests/App.test.tsx tests/adminUsers.test.tsx`.

## Implementation handoff — owner Green pending

Three implementators worked with disjoint ownership: database migration/setup record; domain rules/browser service; recipe pages/components/router. A separate test-review agent corrected the modal accessibility assertion and existing Auth/admin fixture boundaries. The coordinator independently inspected the actual SQL, domain/API, UI, routing and test changes and maintained canonical requirements/architecture/ADR/roadmap/debt. No agent ran tests, TypeScript, lint, builds, Docker or remote operations during implementation.

Prepared behavior covers approved shared reads/creation, creator/admin edits/deletion, UTF-8 validation, fixed colored categories, immediate reusable ingredient creation, ordered named links, canonical post-save reads, blocking details/deletion confirmation and account-keyed stale-response protection. UI card hover applies to the full link; form errors are Russian; measured content width supplies the desktop modal's 60% width. The migration preserves existing Auth/profile objects and adds six RLS-protected tables and authorized atomic RPCs. No dependencies or global CSS were changed. The migration has not been applied to the working Supabase project.

Static review assessed duplication, boundaries and clarity; shared pagination/save helpers, read state and small UI components avoid repetition. This is not a verified Green/refactor cycle. Remaining gates: the same 143-case recipe/router command and 26-case isolated PostgreSQL command; existing App/admin integration; full owner tests/types/lint/build; then visual and live acceptance. `git diff --check` passes; all executable post-implementation validation remains pending owner output.

## Owner Green attempt 1 — corrections

The owner reported recipe/router Vitest **17 failed / 126 passed (143)** and full Vitest **17 failed / 713 passed (730)**. The supplied PostgreSQL log lists five failures; its complete passed count was not supplied. New agents handled database, UI and test-platform corrections with disjoint files; the coordinator independently inspected their actual changes. The complete Green gate remains pending.

- Database: four existing update cases reached invalid `save_recipe.title`/`description` local-variable qualification. Variables now use unambiguous `v_` names. The concurrency fixture also selected an authentication UUID from psql output instead of the new recipe UUID; an explicit `RECIPE_ID:` marker fixes that test input. SQL authorization, locking and cascade assertions remain. No DB run was performed by agents. See [database correction evidence](recipes-database-2026-12-04.md#owner-green-attempt-1--corrective-changes-verification-pending).
- Editor/platform: the central save scenario reproduced `ReferenceError: ResizeObserver is not defined` in Radix `react-use-size`. This is a jsdom blocker, not behavioral Red. `tests/setup.ts` now supplies a no-op browser API boundary; it does not simulate layout or prove responsive geometry. The exact save scenario and ingredient keyboard scenario each subsequently executed and passed individually.
- Detail: the direct-modal test reproduced expected `aria-modal="true"`, received null. `RecipeDetail` now explicitly declares the modal semantics. The stale-detail test also reproduced an inaccessible background-button error: using that button contradicted approved background blocking. Its harness now drives the actual MemoryRouter navigation inside `act`, preserving canonical/new and obsolete/old response assertions. Both scenarios passed individually after correction. Focus trapping/restoration also passed individually after the final product change; confirmed deletion passed as a baseline characterization.

Focused commands used the existing Node 24 binary with `node_modules/vitest/vitest.mjs run <file> -t '<name>'`. In full, the executable prefix was `/tmp/node-v24.23.0-linux-x64/bin/node`. Editor names in `tests/recipeEditor.test.tsx`: `submits selected categories and ingredients and opens canonical saved detail` and `opens and closes the ingredient popover with keyboard and restores focus` (each 1 passed / 20 filtered). Detail names in `tests/recipePages.test.tsx`: `loads a direct detail URL as a blocking modal over the list`, `ignores an obsolete detail response after navigation to another recipe`, `traps focus in detail and restores card focus on closing`, `waits for confirmed deletion, blocks duplicates and refreshes the list` (each 1 passed / 23 filtered). All individual runs completed in less than one second of reported runner time. Other filtered cases are not treated as verified.

No assertions were weakened or test cases removed; counts remain 143 and 26. Static review/refactor assessment found no need for additional abstraction beyond the scoped variable/fixture/probe corrections. `git diff --check` passes. The owner must rerun the same complete feature/database commands and final tests/types/lint/build; agents did not execute full suites, DB/Docker, TypeScript, lint, build or remote changes in this correction cycle.

## Owner Green attempt 2 — Node setup correction

The owner reported failures in Node-environment suites after the shared ResizeObserver shim was added. A focused existing toolchain scenario reproduced `ReferenceError: window is not defined` at `tests/setup.ts:12` before any tests were collected. This was a test-infrastructure blocker, not behavioral Red or evidence about recipe behavior. The setup now installs both ResizeObserver assignments only when `window` exists, preserving the existing cleanup hook and the jsdom-only no-op geometry limitation.

Executed before and after the correction from the repository root: `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/toolchain.test.ts -t 'pins the verified Node 24 LTS patch for user-managed setup'`. Before: exit 1, one failed suite and zero executed tests due to the setup error. After: exit 0, one executed/passed test and two filtered cases reported as skipped. The filtered cases were not validated. Refactor assessment found the single environment guard sufficient; no product behavior or assertions changed. Full owner regression and browser/recipe revalidation remain pending; no full suite, type/lint/build or database commands were executed for this cycle.

## Owner manual acceptance and PR preparation

After the automated Green and migration instructions, the owner reported having checked the application and that everything works, then requested PR guidance. This records owner acceptance of the exercised recipe flow without inventing individual role/deletion/accessibility results. No executable changes followed that report; documentation was reconciled and `git diff --check` passed. The feature is ready for owner commit/push and PR review. Hosted CI, merge and release/deployment are separate steps; no remote mutation was performed by the coordinator.

## Owner automated acceptance

The owner subsequently reported “everything green” in response to the requested `npm test`, `npm run lint`, `npm run build` and `node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11` reruns. This confirms the automated gate by owner report; exact final logs/counts were not supplied. No additional product changes followed that report. Refactor assessment is complete: the scoped helpers/components and corrective changes require no further restructuring. Local browser appearance, live Supabase integration and migration application are not inferred from automated Green and remain separate acceptance steps. Starting Vite does not provision the recipe schema; use the database setup record for the project selected in `.env.local`.
