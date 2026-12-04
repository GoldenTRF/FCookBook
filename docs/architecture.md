# Current architecture

Hosted update (2026-12-04): the owner integrated the application/workflows through PR #1 and merged the green `0.1.0` proposal PR #2. Hosted CI and proposals are accepted; publication is blocked by empty workflow-run PR associations and deployment is pending. Legacy Cloudflare Git deployment is disabled, with active version `ee7b853e-1b4b-4e10-9dee-9e2061eefd96` preserved. See the current [cutover record](github-cloudflare-setup.md); older local snapshot statements below describe preparation evidence.

Evidence snapshot: 2026-12-03, updated 2026-12-04 after local PR/CI integration; local master at cfa882a plus uncommitted work. Frontend claims are source-verified; hosted infrastructure below is owner-reported unless stated otherwise. See [requirements](requirements.md), [debt](technical-debt.md) and [ADRs](decisions/README.md).

## Frontend boundaries

`src/main.tsx`: StrictMode → ThemeProvider → AuthProvider → App/BrowserRouter. `src/app/router.tsx` composes guards, layouts and pages. No separate application server.

| Area | Responsibility |
| --- | --- |
| src/lib/supabase.ts | Single browser SDK client; two required Vite values |
| src/services/auth.ts | Username mapping, auth, own profile, user listing, review RPC |
| src/contexts/AuthProvider.tsx | Sessions, verified profile, derived access, loading/error and request revision protection |
| AuthContext / useAuth | Typed contract and provider-bound hook |
| src/lib/auth-rules.ts, auth-schemas.ts, auth-errors.ts | Shared rules, Zod validation, safe Russian messages |
| src/routes/auth-guards.tsx, src/lib/redirect.ts | Presentation access and validated return destinations |
| src/components/common, src/layouts | Shared cards/shell and responsive navigation |
| src/components/ui | Local shadcn components on Radix |
| src/pages/auth | Working login, registration, status/recovery |
| PlaceholderPage | Metadata-based recipe/admin placeholders |

AuthProvider internally distinguishes initialization/profile/operation loading and exposes one isLoading. Request/auth/identity revisions prevent stale results from restoring superseded sessions/profiles. Profile ID must match the authenticated user. Auth callbacks are synchronous; profile requests defer beyond the SDK callback lock. Cleanup unsubscribes and invalidates work under StrictMode. Approved/admin flags require the current user's approved profile; role alone is insufficient.

getProfile verifies the user through auth.getUser, then selects its profile. getUsers is one ordered, unpaginated query. reviewUser delegates to review_user. Production administration pages do not invoke these services yet. Service tests verify client delegation, not real RLS.

## Authentication and trust boundary

Client trims/lowercases `[a-z0-9_]{3,24}` usernames and maps them to `<username>@fcookbook.invalid`. Registration requires eight password characters; login requires a nonempty password. Real email/phone are not requested. Owner reports remote email confirmation disabled and new profiles created as pending members.

Forms preserve values across operations and prevent duplicate submissions. Missing/failed profiles use account/status for retry/manual refresh/logout. No Realtime status synchronization or recovery exists. Same-user token events do not guarantee fresh approval status. Backend must deny revoked access even if UI temporarily retains old profile state.

**Auth, PostgreSQL RLS, grants and authorized RPC are the security boundary.** Guards/types are presentation/client contracts. Synthetic-email invariant enforcement is an unresolved backend question; hidden email-edit UI is insufficient.

## Routing

| Access | Routes | Content |
| --- | --- | --- |
| Guest | /login, /register | Forms |
| Authenticated | /account/status | Pending/rejected/blocked, profile recovery, refresh/logout |
| Approved | /, /recipes, /recipes/new, /recipes/:id, /recipes/:id/edit, /random | Placeholders |
| Approved admin | /admin, /admin/users | Placeholders |
| Any | * | Not found |

AuthenticatedRoute → ApprovedRoute → AdminRoute compose with Outlet. Already verified access survives operation/token loading. Safe return validation accepts known internal destinations with query/hash and rejects external/protocol-relative URLs, backslashes, control characters, auth loops and unauthorized admin destinations. Hosting must support browser-history SPA fallback.

## Theme/UI

public/theme-init.js runs before React; ThemeProvider persists light/dark/system in fcookbook-theme and subscribes to OS changes only in system mode, with cleanup/storage-failure tolerance. Semantic warm tokens live in src/index.css; Cyrillic-supporting system fonts need no external provider. AppShell shares desktop sidebar/mobile Radix Sheet. WCAG 2.2 AA is a target; selected checks are not full compliance.

Issue #9 adds `AppVersion` below the login button and within the shared logout component (desktop/mobile, member/admin and account status). Vite bundles the named `version` import from `package.json`; Release Please already updates this value before release builds. The label identifies the loaded bundle, including when the server advances while a tab remains open. It does not fetch `/version.json`, which remains deployment verification metadata. See [focused verification](verification/app-version-ui-2026-12-04.md).

## Backend inventory — owner-reported, not a migration baseline

No supabase directory, migrations or generated DB types exist. Known objects:

- public.user_role: admin/member; public.user_status: pending/approved/rejected/blocked.
- public.profiles: auth-linked UUID id, unique username, role, status, created_at, reviewed_at, reviewed_by.
- handle_new_user(), is_admin(), is_approved(), review_user(p_user_id,p_status); registration trigger independently creates member/pending.
- Own-profile reads, approved-admin profile reads, no direct role/status updates, authorized review RPC with admin-target protection.

Inspect actual SQL, grants, policies, function ownership/search_path, indexes, trigger placement (including auth schema), Auth settings and migration history before baselining. Do not reconstruct SQL from this summary. Future recipes are shared; recipe schema/Storage/Realtime are not implemented.

## Infrastructure and verification

Origin identifies GoldenTRF/FCookBook through a local SSH alias. A subsequent read-only SSH ref query confirmed remote master at cfa882a and no remote tags; three local setup commits and no local tags remain. Privacy, hosted-release API/settings and Cloudflare integration are not independently inspected; the owner subsequently confirmed GitHub Free for the private repository. Auth/UI files are largely untracked. Private-repository branch protection is not available on this plan, so green-CI-before-merge is an owner procedure and future publication needs explicit workflow gating.

Actual config is **wrangler.json**, not jsonc: fcookbook, workers_dev true, compatibility date 2026-12-03, dist assets, SPA fallback. Builds triggers/branch/history are separate remote settings. Vite values are build-time substitutions. Local CI and release preparation now include Release Please configuration, an exact-candidate publisher, retained-artifact deployment code and generated JSON metadata. The reusable/manual deploy workflow is implemented; hosted activation remains outstanding. Final verification evidence is in the [deployment report](verification/deploy-automation-2026-12-04.md). See [ADR 0005](decisions/0005-exact-candidate-publication.md) and [cutover](github-cloudflare-setup.md).

npm test runs Vitest/jsdom/Testing Library plus strict test TS; build runs project TS. Initial handover checks passed 224 tests/15 files; R1/R2 reached 235 tests/17 files. Local R3/R4 integration and the 2026-12-04 continuation independently passed 289 tests/19 files, strict TS, lint/build and dependency-tree/audit. All 50 AuthProvider tests remain. App integration mocks service/client boundaries; no DB/RLS test target exists.

R1 pins Node 24.23.0 and records Node/npm engines without replacing system Node. R2 preserves application dependency versions, repairs AJV placement for its incompatible consumers and uses an exact-Miniflare override for external ws 8.23.1. Real protocol/backpressure regression tests run without sockets using controlled transport. Miniflare's embedded ws code remains a separate risk assessment; see [evidence and override removal condition](verification/dependency-remediation-2026-12-03.md).

R3/R4 add `scripts/validate-pr-title.mjs`, a concise PR template, `ci.yml` entry and reusable `verify.yml`. CI validates exact SHA inputs and uses pinned official actions, Node from `.nvmrc`, read-only permissions, inert build values and sequential locked install/lint/tests/build. It has no release/deploy job or production secret. Tests use the new dev-only YAML parser plus actual Node/npm/bash fixtures; CLI static checks are included in ESLint. Hosted Actions scheduling, actions, token/cache behavior and Release PR approval still need separately authorized validation.

Prior Chrome 158 QA artifacts were inspected: six widths 320–1920, intercepted Supabase HTTP, no recorded console errors/warnings. Harness resides in /tmp and is not durable repository test infrastructure. Browser QA was not rerun during handover. Subsequently the owner accepted core live UI login/registration/session/logout flows; [the record](verification/auth-ui-manual-acceptance.md) leaves unreported role/security cases explicit. Physical devices and full AT testing remain open.
