# Current architecture

2026-12-06 preparation: [Supabase environment and migration task](supabase-environments-task.md) records current source evidence and proposed delivery changes. Issue #19 work is stashed, including its SQL; the owner requests reversal of that manually applied migration in project `yzjuwjcurtxiqhfdmfsk`. Remote catalog/history, recovery and baseline are pending. Earlier remote inventory and delivery-status paragraphs below are historical evidence, not a fresh inspection.

Hosted update (2026-12-04): the owner integrated the application/workflows through PR #1 and merged the green `0.1.0` proposal PR #2. Hosted CI and proposals are accepted; publication is blocked by empty workflow-run PR associations and deployment is pending. Legacy Cloudflare Git deployment is disabled, with active version `ee7b853e-1b4b-4e10-9dee-9e2061eefd96` preserved. See the current [cutover record](github-cloudflare-setup.md); older local snapshot statements below describe preparation evidence.

Evidence snapshot: 2026-12-03, updated 2026-12-04 after local PR/CI integration; local master at cfa882a plus uncommitted work. Frontend claims are source-verified; hosted infrastructure below is owner-reported unless stated otherwise. See [requirements](requirements.md), [debt](technical-debt.md) and [ADRs](decisions/README.md).

## Frontend boundaries

`src/main.tsx`: StrictMode → ThemeProvider → AuthProvider → App/BrowserRouter. `src/app/router.tsx` composes guards, layouts and pages. No separate application server.

| Area | Responsibility |
| --- | --- |
| src/lib/supabase.ts | Single browser SDK client; two required Vite values |
| src/services/auth.ts | Username mapping, auth, own profile, complete paginated user listing, review RPC |
| src/services/admin-users.ts | Browser invocation of confirmed server-side account deletion |
| src/types/recipes.ts, src/lib/recipe-rules.ts, src/services/recipes.ts | Recipe contracts, UTF-8 validation, complete paginated reads and authorized RPC; distinguish committed saves from failed canonical reads |
| src/contexts/AuthProvider.tsx | Sessions, verified profile, derived access, loading/error and request revision protection |
| AuthContext / useAuth | Typed contract and provider-bound hook |
| src/lib/auth-rules.ts, auth-schemas.ts, auth-errors.ts | Shared rules, Zod validation, safe Russian messages |
| src/routes/auth-guards.tsx, src/lib/redirect.ts | Presentation access and validated return destinations |
| src/components/common, src/layouts | Shared cards/shell and responsive navigation |
| src/components/ui | Local shadcn components on Radix |
| src/pages/auth | Working login, registration, status/recovery |
| src/pages/admin/UsersPage.tsx | Status tabs, profile table, review/deletion actions and authoritative refresh |
| src/components/admin/DeleteUserButton.tsx | Confirmed deletion, pending/error states and rightmost trash action |
| supabase/functions/admin-delete-user | Server-only Auth deletion with caller-scoped profile reads |
| src/pages/recipes, src/components/recipes | Recipe editor, category picker, ingredient name entry, list and blocking detail/deletion dialogs; account-keyed state and stale response protection |
| supabase/migrations/20261204000100_recipes.sql | Prepared recipe/dictionary schema, approved-only RLS, creator/admin RPC and atomic writes; remote application pending |
| PlaceholderPage | News, Random Recipe and administration overview placeholders |

AuthProvider internally distinguishes initialization/profile/operation loading and exposes one isLoading. Request/auth/identity revisions prevent stale results from restoring superseded sessions/profiles. Profile ID must match the authenticated user. Auth callbacks are synchronous; profile requests defer beyond the SDK callback lock. Cleanup unsubscribes and invalidates work under StrictMode. Approved/admin flags require the current user's approved profile; role alone is insufficient.

getProfile verifies the user through auth.getUser, then selects its profile. getUsers collects bounded range pages with an exact count and stable `created_at DESC, id ASC` ordering, so a server page limit cannot silently truncate the directory. Missing count, stalled reads and page errors reject the whole result. This is not a transactional snapshot or Realtime subscription. reviewUser delegates to the existing review_user RPC. Service tests verify SDK contracts, not live RLS.

Issue #10 implements `/admin/users` in the existing protected shell. Radix Tabs provide status/keyboard navigation; all seven profile fields are displayed. The directory remounts on authenticated identity change and ignores obsolete requests; mutations disable conflicting actions until the authoritative reload settles. Failed reload clears stale rows and offers retry. Radix AlertDialog names the deletion target and requires confirmation. Actions support hover, keyboard focus and touch; the right column stays visible while scrolling the wide table.

`admin-delete-user` verifies the request token through Auth `getUser`, then reads the caller's current approved-admin profile and the target profile through a separate JWT-scoped client and existing RLS. The service-role client is used only for `auth.admin.deleteUser(id, false)`. The captured backend does **not** grant service_role profile SELECT, so no privileged profile-read grant is assumed or added. Member targets must be approved/rejected/blocked; pending and all administrator targets are denied. Success is acknowledged only after Auth deletion resolves; errors return safe HTTP responses. See [ADR 0006](decisions/0006-user-administration-and-deletion.md) and [verification/setup](verification/admin-users-preparation-2026-12-04.md). Backend deployment, real deletion/re-registration and Deno runtime verification remain owner checks.

## Authentication and trust boundary

Client trims/lowercases `[a-z0-9_]{3,24}` usernames and maps them to `<username>@fcookbook.invalid`. Registration requires eight password characters; login requires a nonempty password. Real email/phone are not requested. Owner reports remote email confirmation disabled and new profiles created as pending members.

Forms preserve values across operations and prevent duplicate submissions. Missing/failed profiles use account/status for retry/manual refresh/logout. No Realtime status synchronization or recovery exists. Same-user token events do not guarantee fresh approval status. Backend must deny revoked access even if UI temporarily retains old profile state.

**Auth, PostgreSQL RLS, grants and authorized RPC are the security boundary.** Guards/types are presentation/client contracts. Synthetic-email invariant enforcement is an unresolved backend question; hidden email-edit UI is insufficient.

## Routing

| Access | Routes | Content |
| --- | --- | --- |
| Guest | /login, /register | Forms |
| Authenticated | /account/status | Pending/rejected/blocked, profile recovery, refresh/logout |
| Approved | /, /random | News and Random Recipe placeholders |
| Approved | /recipes, /recipes/:id | Shared list and blocking detail dialog |
| Approved | /recipes/new, /recipes/:id/edit | Creation; editing additionally requires creator or approved admin |
| Approved admin | /admin | Overview placeholder |
| Approved admin | /admin/users | User administration |
| Any | * | Not found |

AuthenticatedRoute → ApprovedRoute → AdminRoute compose with Outlet. Already verified access survives operation/token loading. Safe return validation accepts known internal destinations with query/hash and rejects external/protocol-relative URLs, backslashes, control characters, auth loops and unauthorized admin destinations. Hosting must support browser-history SPA fallback.

News and Random Recipe appear as disabled items in the desktop navigation and mobile drawer. Approved users can still open both placeholder routes directly. News at `/` is the default destination after login.

## Theme/UI

public/theme-init.js runs before React; ThemeProvider persists light/dark/system in fcookbook-theme and subscribes to OS changes only in system mode, with cleanup/storage-failure tolerance. Semantic warm tokens live in src/index.css; Cyrillic-supporting system fonts need no external provider. AppShell shares desktop sidebar/mobile Radix Sheet. WCAG 2.2 AA is a target; selected checks are not full compliance.

The member navigation uses `Compass` for the shared recipe catalog and `BookOpen` for My Recipes. My Recipes is disabled and skipped in keyboard tab order in both the desktop sidebar and the mobile drawer.

Add Recipe is available to approved administrators in the desktop sidebar and mobile drawer. Other approved users can open the recipe editor directly at `/recipes/new`; their disabled navigation item is skipped in keyboard tab order.

The desktop sidebar places the username, theme trigger, and icon-only sign-out in the account row. The compact header uses a hamburger to open the drawer. Its links and labeled theme and sign-out buttons share the scroll area, and the username remains in the footer.

Issue #9 displays `AppVersion` below the account row in the desktop sidebar and mobile drawer, below the login button, and below the sign-out button on the account status page. Vite bundles the named `version` import from `package.json`. Release Please updates this value before release builds. The label identifies the loaded bundle, including when the server advances while a tab remains open. The server's `/version.json` remains deployment verification metadata. See [focused verification](verification/app-version-ui-2026-12-04.md).

## Backend inventory — owner-provided SQL inspection, not a migration baseline

Issue #10 adds an Edge Function under `supabase/functions`; issue #11 now adds the first prepared recipe migration. No generated DB types exist. On 2026-12-04 the owner supplied catalog screenshots and complete function definitions. Captured existing objects:

- public.user_role: admin/member; public.user_status: pending/approved/rejected/blocked.
- public.profiles: auth-linked UUID id, unique username, role, status, created_at, reviewed_at, reviewed_by.
- handle_new_user(), is_admin(), is_approved(), review_user(p_user_id,p_status); registration trigger independently creates member/pending.
- Own-profile reads, approved-admin profile reads, no direct role/status updates, authorized review RPC with admin-target protection.
- `profiles.id` references `auth.users(id) ON DELETE CASCADE`; `profiles.reviewed_by` references `profiles(id) ON DELETE SET NULL`; username has unique and format constraints.
- Profiles RLS enabled, not forced. `authenticated` has SELECT; two read policies use own id and `public.is_admin()`. The supplied grants show no profile SELECT for service_role.
- `is_admin()` requires the current stored profile to be approved/admin; `is_approved()` requires approved. `review_user` checks is_admin and updates only member status/review metadata. Functions are SECURITY DEFINER owned by postgres with an empty search_path and qualified references.
- `handle_new_user` checks the exact synthetic identifier and creates member/pending independently of client metadata. The shown registration trigger runs AFTER INSERT on auth.users.
- Supabase migration history relation is absent. No remote schema changes were made for issue #10.

The captured inventory is targeted evidence, not a complete replayable baseline. Index inventory beyond shown constraints, unrelated objects, Auth update settings and real authorization/deletion execution are not established by it. Preserve the inspected FK/security contracts. Issue #11's owner SQL inventory lists only `public.profiles` and no migration-history relation. A versioned recipe migration is prepared: six RLS-protected tables, fixed categories, shared ingredients and four authorized RPCs for canonical reads, atomic writes and creator/approved-admin changes. Author deletion nulls the creator reference while preserving recipes. See [contracts](recipe-feature-requirements.md) and [database application/verification](verification/recipes-database-2026-12-04.md). Owner-confirmed isolated Red precedes implementation; Green and remote application are pending. Storage/Realtime remain unimplemented.

Issue #41 stores ordered ingredients in `recipe_ingredients` with separate name, quantity and unit. The recipe RPC reads them through shared recipe detail and writes them atomically under the target recipe lock. The editor adds typed names to its draft and uses database defaults on save. The follow-up migration removes the old catalog, archived memberships, empty lookup view and global catalog RPCs. See [ADR 0011](decisions/0011-recipe-owned-ingredients.md) and the [local acceptance runbook](operations/supabase-local-replay.md#recipe-owned-ingredients).

## Infrastructure and verification

Origin identifies GoldenTRF/FCookBook through a local SSH alias. A subsequent read-only SSH ref query confirmed remote master at cfa882a and no remote tags; three local setup commits and no local tags remain. Privacy, hosted-release API/settings and Cloudflare integration are not independently inspected; the owner subsequently confirmed GitHub Free for the private repository. Auth/UI files are largely untracked. Private-repository branch protection is not available on this plan, so green-CI-before-merge is an owner procedure and future publication needs explicit workflow gating.

Actual config is **wrangler.json**, not jsonc: fcookbook, workers_dev true, compatibility date 2026-12-03, dist assets, SPA fallback. Builds triggers/branch/history are separate remote settings. Vite values are build-time substitutions. Local CI and release preparation now include Release Please configuration, an exact-candidate publisher, retained-artifact deployment code and generated JSON metadata. The reusable/manual deploy workflow is implemented; hosted activation remains outstanding. Final verification evidence is in the [deployment report](verification/deploy-automation-2026-12-04.md). See [ADR 0005](decisions/0005-exact-candidate-publication.md) and [cutover](github-cloudflare-setup.md).

npm test runs Vitest/jsdom/Testing Library plus strict test TS; build runs project TS. Initial handover checks passed 224 tests/15 files; R1/R2 reached 235 tests/17 files. Local R3/R4 integration and the 2026-12-04 continuation independently passed 289 tests/19 files, strict TS, lint/build and dependency-tree/audit. All 50 AuthProvider tests remain. App integration mocks service/client boundaries; no DB/RLS test target exists.

Issue #11 supersedes that earlier test-target inventory: `node tests/recipes-db/run.mjs --container fcookbook-recipes-test-11` now runs real authorization/atomicity/concurrency assertions in a guarded disposable PostgreSQL container. The owner confirmed its initial 25-fail/1-pass Red; post-implementation 26-case Green is pending. The separate recipe/router Vitest package contains 143 cases, initial owner-confirmed Red 101-fail/42-pass. Existing Auth/admin integration fixtures mock the new recipe-service boundary; neither test layer substitutes for owner live Supabase and visual acceptance.

R1 pins Node 24.23.0 and records Node/npm engines without replacing system Node. R2 preserves application dependency versions, repairs AJV placement for its incompatible consumers and uses an exact-Miniflare override for external ws 8.23.1. Real protocol/backpressure regression tests run without sockets using controlled transport. Miniflare's embedded ws code remains a separate risk assessment; see [evidence and override removal condition](verification/dependency-remediation-2026-12-03.md).

R3/R4 add `scripts/validate-pr-title.mjs`, a concise PR template, `ci.yml` entry and reusable `verify.yml`. CI validates exact SHA inputs and uses pinned official actions, Node from `.nvmrc`, read-only permissions, inert build values and sequential locked install/lint/tests/build. It has no release/deploy job or production secret. Tests use the new dev-only YAML parser plus actual Node/npm/bash fixtures; CLI static checks are included in ESLint. Hosted Actions scheduling, actions, token/cache behavior and Release PR approval still need separately authorized validation.

Prior Chrome 158 QA artifacts were inspected: six widths 320–1920, intercepted Supabase HTTP, no recorded console errors/warnings. Harness resides in /tmp and is not durable repository test infrastructure. Browser QA was not rerun during handover. Subsequently the owner accepted core live UI login/registration/session/logout flows; [the record](verification/auth-ui-manual-acceptance.md) leaves unreported role/security cases explicit. Physical devices and full AT testing remain open.
