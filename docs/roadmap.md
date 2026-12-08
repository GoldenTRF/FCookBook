# Roadmap

2026-12-08 migration delivery update: staging and production share the verified baseline. The next release will exercise staging-to-production SQL in the normal release deployment before the site switches. Hosted acceptance and owner activation remain pending. See [production migration promotion](operations/supabase-production-promotion.md).

2026-12-06 priority: [Supabase environment separation and migration delivery](supabase-environments-task.md). Task branch created and issue #19 working changes preserved in stash. Prepare a tested reversal of its manually applied SQL, inspect the actual remote schema/history, establish the complete baseline, then add staging and controlled production migration delivery. Remote recovery, resource creation and activation remain pending; older status entries below retain their original evidence context.

Updated 2026-12-04. Targets are intentions, not released scope/date promises. Owner controls acceptance. Future traceability: Issue → branch → PR → commit → release → deployment; no remote issues were created during handover.

## Current release goal

Issue #11 recipe listing/create/edit/delete, fixed categories, shared ingredients and links are implemented locally after owner-confirmed test-package Red; see [requirements](recipe-feature-requirements.md). Owner reports automated Green and regression; visual/live acceptance and manual migration application remain pending. This supersedes the earlier creation-only feature plan below; no new release version is assigned. Owner SQL inventory shows only `public.profiles` and no migration-history relation before feature application.

The owner explicitly selected a usable **v1.0.0** with login, registration, an administration panel and adding dishes **without photographs**. See the [release boundary](requirements.md#v100-release-boundary). Recipe fields and minimal saved-dish verification still require design; full CRUD/search/discovery is not implied. All additional features move to later minor releases, with no exact version/date assigned yet. Publication/deployment remain separately authorized actions.

| Phase | Status | Scope / exit criteria |
| --- | --- | --- |
| Infrastructure | Owner reports operational | GitHub, Cloudflare, Supabase; exact remote settings still need inspection |
| Auth backend | Owner reports implemented/tested | Profiles/trigger/RLS/review RPC; independent schema capture pending |
| Auth core | Implemented locally; prior owner live acceptance | Service/context/provider, sessions/races and tests |
| UI foundation | Implemented locally, automated checks pass | Routes/guards/themes/shells/auth pages/placeholders |
| Issue #9: application version | Implemented on `feat/9-add-app-version-to-ui`; 34 focused tests pass; owner regression/build and visual acceptance pending | Loaded build version below login/logout, muted and left aligned; [evidence](verification/app-version-ui-2026-12-04.md) |
| Current acceptance | Owner accepted core live auth flows; additional roles/security/infrastructure evidence pending | [Acceptance checklist](verification/auth-ui-manual-acceptance.md); wrong password, login, F5, logout, registration → pending confirmed by owner |
| Release preparation / intermediate v0.1.0 | Hosted PR/master CI and first Release Please proposal passed; merged PR #2 publication blocked by empty workflow-run PR associations | Recover original verified candidate publication through corrected CI evidence/controller handling; hosted deployment acceptance, intentional rollback, UI version display and DB baseline remain |
| Administration for v1.0.0 / issue #10 | Implemented locally: four status tabs, complete profile table, review and confirmed server-side deletion; 151 focused tests passed | Owner regression/build/lint, visual acceptance, Deno check, function deployment and disposable-account RLS/deletion/re-registration acceptance remain; see [record](verification/admin-users-preparation-2026-12-04.md) |
| Issue #11 recipe database | Migration prepared; owner isolated Green confirmed; application pending | Six tables, shared dictionary, fixed categories, approved reads, creator/admin changes and atomic RPC; [setup](verification/recipes-database-2026-12-04.md) |
| Issue #11 recipe UI/API | Implemented locally; owner automated Green confirmed; visual/live acceptance pending | Listing, creation, prefilled editing, confirmed deletion, category/ingredient pickers and links; [verification](verification/recipes-tests-2026-12-04.md) |
| Issue #21 ingredient management | Shared catalog design superseded by issue #41 | Historical draft-only ingredient selection, atomic recipe save and shared catalog administration; [implementation](verification/ingredient-management-implementation-2026-12-04.md) |
| Issue #41 recipe-owned ingredients | Implemented locally; local browser acceptance pending | Per-recipe storage, typed ingredient entry, quantity and unit defaults, and removal of the prior catalog. Separate amount and unit controls remain a future UI change. [Local replay](operations/supabase-local-replay.md#recipe-owned-ingredients) |
| Further recipe management | Separate future scope | Features beyond issue #11; release inclusion remains an owner decision |
| Photos and discovery | Later minor releases | Images/Storage, search/tags/filter/sort; fixed categories are covered by issue #11 |
| Random meal | Later minor release | Random selection and separately approved constraints |
| Hardening | Assess throughout; dedicated phase planned | Security/deps/performance/accessibility, justified monitoring, backups/recovery; real blockers move earlier |
| Stable v1.0.0 | Owner-selected goal; implementation and acceptance pending | Login, registration, administration and adding dishes without photos; real-environment acceptance, security and operational release checks |

## Current acceptance checklist

- Actual Auth signup creates a pending member; validation, duplicate username and wrong-password cases work with real settings.
- Pending/rejected/blocked/approved/admin routes, failed profile retry, authorized refresh and safe return routes work. Existing account mutations need authorization.
- Session restoration/expiry, nested reload, logout and browser history work against live Supabase.
- Themes, mobile keyboard/drawer and deployed direct SPA URLs are accepted; prior browser checks used mocked HTTP.
- Review actual RLS/RPC and synthetic-email invariant before release approval.

## Immediate next step

R1/R2 and local R3/R4 changes were implemented by developer agents and independently reviewed and integrated by the architect. [PR/CI evidence](verification/pr-ci-foundation-2026-12-03.md) records observed TDD cycles, 289 tests/19 files plus strict TS, lint/build, actionlint, clean installation and dependency checks. A 2026-12-04 continuation reran tests/types/lint/build/tree/audit successfully after restoring the temporary Node 24 toolchain. System Node was not replaced.

Before hosted CI activation, inspect existing Cloudflare Builds triggers and prepare owner-approved integration of the dirty working tree; commits/pushes/settings changes are not authorized yet. Follow the [activation checklist](verification/pr-ci-foundation-2026-12-03.md#hosted-activation-and-owner-acceptance--outstanding). On GitHub Free/private, green-before-squash remains an owner procedure. Hosted scheduling/events/action execution, bot-PR approval and token/cache behavior are not verified locally.

The owner selected intermediate v0.1.0 on 2026-12-04 to exercise delivery, with automatic release deployment and manual deployment retry. Release Please proposals plus a separate exact-SHA publisher and the pre-1.0 patch/minor policy are approved for local preparation. See [account setup and cutover](github-cloudflare-setup.md); actual publication/deployment is not authorized. v1.0.0 remains the usable product target. Core live auth is owner-accepted; unreported roles/security, embedded Miniflare code and synthetic-email inspection remain open. Minimal administration and dish creation still need task/model design, implementation and acceptance before v1.0.0.

Do not treat feature scope selection as approval to implement an unspecified recipe schema or mutate infrastructure. Owner-controlled integration of dirty work and every commit/push/publication/deployment remain distinct authorized steps. Keep detailed tasks in the implementation plan and later authorized GitHub Issues/Milestones.
