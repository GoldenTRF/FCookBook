# Issue #10: user administration — implementation and verification

Status: implemented locally on `feat/10-create-admin-dashboard`; focused checks passed. Owner full regression, build/lint, visual acceptance, Deno/runtime validation and live Supabase acceptance remain pending. No remote database objects or accounts have been changed and no function has been deployed by agents.

Latest owner evidence (2026-12-04): the owner deployed `admin-delete-user` and reported that deletion works in the application. This confirms the reported live path, not every isolated authorization/cascade/re-registration scenario below. The PR subsequently failed while importing the router tests without Supabase environment configuration; the local correction and remaining checks are recorded next.

## PR CI import-isolation correction

The router tests mocked `authService` but omitted the new `adminUsersService` dependency. Importing the route graph therefore constructed the real Supabase client. A local `.env.local` hid the mistake; hosted PR tests have no such configuration. This was a test-boundary error, not a requirement to supply production credentials to CI.

The primary agent handled this small correction directly. Baseline `tests/router.test.tsx` passed 17 tests with local configuration. A new executable regression, `loads the route graph without Supabase environment configuration`, clears both Vite Supabase values and resets the module cache before re-importing the actual route graph. Before the correction it failed with the exact hosted error, `Missing Supabase environment variables`, through `src/services/admin-users.ts` → `UsersPage.tsx`. Red command:

```sh
/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/router.test.tsx -t 'loads the route graph without Supabase environment configuration'
```

Result: **1 failed**, 17 unrelated cases filtered out. The test executed; this was not a zero-discovery/bootstrap failure. The correction mocks only the administrative service boundary alongside the existing auth service mock. Product code, environment validation and workflow credentials are unchanged.

Green command from the repository root:

```sh
env VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= /tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/router.test.tsx tests/adminUsers.test.tsx tests/adminUsersService.test.ts
```

Result: **54 passed, 3 files, 2.44 s**, including clean startup/imports without Supabase configuration, normal routes, admin actions and the independently tested deletion service. The final diff was reviewed; no further refactoring is warranted for the missing boundary mock. `git diff --check` passed. Owner `npm test`, `npm run lint`, `npm run build` and the subsequent hosted PR run remain pending after this correction; agents did not run them. Existing owner-generated `supabase/.temp/` files were not read, changed or staged.

## Existing evidence

- Working branch: `feat/10-create-admin-dashboard`; clean at task start.
- At baseline `/admin` and `/admin/users` were guarded placeholders. `/admin/users` now contains the implemented users page; `/admin` remains the overview placeholder.
- At baseline `authService.getUsers()` read only one ordered response. It now collects exact-count API pages. `reviewUser()` still calls the existing `review_user(p_user_id, p_status)`.
- The repository had no inspectable SQL baseline. The owner subsequently supplied the catalog results/full function bodies summarized below; this is not a complete replayable baseline.
- Baseline command: `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/authService.test.ts tests/guards.test.tsx tests/router.test.tsx` — 50 tests passed across 3 files.

## Approved acceptance and test scenarios

The owner approved an Edge Function, protected administrator targets, explicit deletion confirmation, and English status/action labels. Exact matrix: Approved → Revoke/Block/Delete; Pending → Approve/Reject/Block (no Delete); Rejected → Revoke/Block/Delete; Blocked → Revoke/Delete. Revoke always selects pending. See [requirements](../requirements.md#administration--issue-10) and [ADR 0006](../decisions/0006-user-administration-and-deletion.md).

| Area | Required scenarios | Test level |
| --- | --- | --- |
| Listing | Correct status in each of four tabs; all seven existing profile columns; null review fields; empty/loading/error/retry states; complete server pagination | Component and service |
| Tabs | Labels, selected state, keyboard navigation and associated panel | Component |
| Layout | Borderless table, subtle alternating semantic backgrounds; actions on hover/focus and accessible on touch; rightmost outlined red delete button with white-on-red hover | Component contracts plus owner browser acceptance |
| Review | Exact approved matrix, including Reject and restored rejected members; duplicate-submit protection; backend denial and refresh failure | Component/service and isolated database integration |
| Async access | Superseded loads and mutations cannot restore another account's list; losing admin access removes privileged UI | Component integration |
| Deletion | Cancel does nothing; confirmation identifies target; successful hard Auth deletion removes profile and releases username; failures retain user and show safe error | Component, handler and isolated Auth/DB integration |
| Authorization | Anonymous, pending, rejected, blocked and member callers denied; only current approved admin permitted; administrator targets protected; direct API bypass and concurrent role changes covered | Handler and isolated database/Auth integration |
| Regression | Existing auth/session races, route guards, mobile shell and version label preserved | Relevant existing suites; full owner checks |

Focused tests followed observed Red → Green → Refactor. Mocked SDK tests cannot establish deployed RLS or deletion behavior. The owner runs lengthy commands, full regression, backend deployment and real account operations.

## Captured backend evidence

Source: owner-provided Supabase SQL Editor catalog screenshots and full JSON function definitions, 2026-12-04. No independent DB connection was made.

- Seven fields match `UserProfile`: non-null uuid id, text username, enum user_role role (member default), enum user_status status (pending default), timestamptz created_at (now default); nullable timestamptz reviewed_at and uuid reviewed_by.
- Primary key id, unique username, username format check `^[a-z0-9_]{3,24}$`.
- `profiles.id` references Auth user id with ON DELETE CASCADE; `reviewed_by` references profiles id with ON DELETE SET NULL. Shown Auth identity/session relationships also cascade; the shown SCIM relationship nulls its user reference.
- RLS enabled, not forced. `profiles_select_own`: id = auth.uid(). `profiles_select_admin`: public.is_admin(). Both SELECT policies target authenticated.
- Authenticated has profile SELECT only. The supplied service_role table grants show REFERENCES/TRIGGER/TRUNCATE, **no profile SELECT**. Server reads therefore use the caller JWT/RLS client; no grant expansion is introduced.
- `is_admin`: stored profile matches auth.uid(), role admin, status approved. `is_approved`: stored profile matches auth.uid() and status approved.
- `review_user`: checks is_admin (42501 on denial), rejects null args (22023), updates member-only status/reviewed_at/reviewed_by, and rejects missing/protected targets. It does not expose role mutation.
- `handle_new_user`: validates exact `<username>@fcookbook.invalid` syntax/format; inserts member/pending independently of supplied metadata. The shown trigger is AFTER INSERT on auth.users.
- All four functions are SECURITY DEFINER owned by postgres with empty search_path; inspected bodies qualify relation/function references. Authenticated has EXECUTE on is_admin/is_approved/review_user; handle_new_user is not granted to it.
- `supabase_migrations.schema_migrations` is absent. No migration is proposed for this feature. The targeted capture does not establish unrelated schema, complete indexes, Auth email-update settings, runtime authorization, or a clean replay.

## Implementation and responsibility

- Developer agent `admin_users_ui`: users page, deletion confirmation, route integration and 31 component tests.
- Developer agent `admin_backend_analysis`: schema-independent HTTP/Auth authorization handler and 39 tests.
- Primary agent: inspected owner SQL evidence; implemented browser deletion service, paginated listing, caller/privileged SDK separation and Edge entry with tests; independently reviewed developer source/tests and ran the combined focused checks. AuthProvider and route-guard implementations were preserved.
- Shared existing Radix primitives, Lucide and the installed Supabase SDK are used; no frontend dependency or global Node change was made. Function-local deno.json pins the SDK to installed/tested 2.120.0. No secrets are added to frontend env files or artifacts.
- Refactoring assessment: directory identity/reset state and confirmation are separate components; handler JSON/CORS responses share a helper; SDK adaptation is separate from HTTP authorization. No further abstraction was justified.

## TDD evidence and acceptance mapping

Commands below ran from the repository root with `/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run` followed by the specified test files. Missing-module bootstrap runs collected zero tests and were **not** counted as behavioral Red; inert declarations were added before observing executable failures.

| Tests | Observed Red before implementation | Verified result |
| --- | --- | --- |
| `tests/adminUsers.test.tsx` | Missing route table/loading/error handling; absent review actions; mutable admin rows; old-account list retained; missing deletion/confirmation; refresh left stale rows or completed confirmation early | 31 passed: all fields/tabs, keyboard, exact transitions/actions, confirmation/cancel/failure, duplicate-submit and identity/access races |
| `tests/adminDeleteUser.test.ts` | Inert handler 501 instead of 401/403/400/404/200; thrown dependency error instead of safe 500; missing CORS/method/content-type responses | 39 passed: approved-admin authorization, malformed requests, protected/eligible targets, awaited deletion, safe errors and HTTP/CORS |
| `tests/adminUsersService.test.ts` | Inert service rejected Not implemented; SDK errors/unconfirmed responses initially resolved as success | 5 passed: correct server invocation and explicit success acknowledgement |
| `tests/adminDeleteUserAdapter.test.ts` | Inert verification returned null; profile read returned null; Auth deletion absent; SDK read/delete errors initially swallowed | 6 passed: verified JWT, caller-scoped reads, hard Auth deletion, no separate profile delete, error propagation |
| `tests/adminDeleteUserEntry.test.ts` | Inert entry never registered serve; missing credentials initially served; empty import config lacked tested SDK pin | 5 passed: entry/real-handler/adapter composition at SDK boundary, separate request credentials, fail-closed config and isolated SDK pin. An intermediate jsdom URL fixture error was corrected and not accepted as Red |
| `tests/adminUsersListing.test.ts` | Old single response omitted second user; incomplete count/stalled response initially accepted as complete | 5 passed: server-capped pages, no partial directory on error, confirmed empty result and completeness failures |

Existing listing assertions in `tests/authService.test.ts` now exercise the same authorized full-field/newest-first contract with range/count/stable-id ordering. Router tests replace only the users placeholder expectation; the other route/shell/guard behavior stays covered.

Final independently executed bounded command:

```sh
/tmp/node-v24.23.0-linux-x64/bin/node node_modules/vitest/vitest.mjs run tests/adminUsers.test.tsx tests/adminUsersService.test.ts tests/adminUsersListing.test.ts tests/adminDeleteUser.test.ts tests/adminDeleteUserAdapter.test.ts tests/adminDeleteUserEntry.test.ts tests/authService.test.ts tests/guards.test.tsx tests/router.test.tsx tests/navigation.test.tsx
```

Result: **151 passed, 10 files, 2.63 s**. This is the feature/affected-area regression, not the full suite. `git diff --check` passed. Full type/lint/build and actual Deno execution were not run by agents.

## Owner checks and activation

Run the full checks from `/home/avmapdp/Private/Projects/f-cookbook` using the project Node/npm version:

```sh
npm test
npm run lint
npm run build
```

Expected: full tests plus strict TS, ESLint and production build succeed. Report failures before integration. For local visual acceptance, run `npm run dev`, sign in as an approved administrator and open `/admin/users` (Administration → Users in the existing shell). Check light/dark themes, narrow/wide layouts, horizontal scrolling with pinned actions, zebra rows without borders, hover/focus/touch, all fields, dialog focus/cancel and exact status actions. Until the function is deployed, Delete must show a safe failure and retain the account.

The Deno and Supabase CLIs are not installed in the inspected agent environment. With owner-managed Deno available, run:

```sh
deno check --config supabase/functions/admin-delete-user/deno.json supabase/functions/admin-delete-user/index.ts
```

Expected: the function entry and SDK imports type-check in the actual runtime toolchain. This may download dependencies and generate a Deno lockfile; inspect and include that lockfile in the branch before acceptance. The local Node tests do not replace this check.

After checks pass, the owner can deploy **only this function**, using an authenticated Supabase CLI from the repository root, replacing YOUR_PROJECT_REF with the intended project reference:

```sh
supabase functions deploy admin-delete-user --project-ref YOUR_PROJECT_REF
```

This command changes the selected remote project. It does not publish a GitHub release, deploy the Cloudflare frontend or apply database migrations. The checked-in function-local deno.json supplies its dependencies. Retain default gateway JWT verification; if the project requires a different gateway/JWT configuration, inspect that explicit failure and signing configuration before changing it. The handler independently verifies every bearer token through Auth getUser. Do not remove application authorization checks to resolve gateway errors.

The function reads platform-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Verify their presence in the function runtime without sharing values; keep service credentials server-side. See [Supabase secrets](https://supabase.com/docs/guides/functions/secrets), [deployment](https://supabase.com/docs/guides/functions/deploy) and [per-function dependencies](https://supabase.com/docs/guides/functions/dependencies).

Use an explicitly authorized isolated project/disposable accounts for real integration acceptance:

1. Member/guest/non-approved callers cannot list others, review or invoke privileged deletion directly. An administrator cannot review/delete an administrator, including self.
2. Exercise all eight review transitions; reload confirms stored status and review metadata. Pending has no Delete action and direct deletion is denied.
3. Cancel confirmation: no deletion. Confirm an eligible disposable account: Auth identity and profile disappear; no unrelated profile is removed and any referencing reviewed_by becomes null.
4. Old credentials cannot sign in; the deleted username can register again, with a new identity and member/pending profile.
5. A failed server deletion retains the account; a failed subsequent list reload shows retry and does not retain actionable stale rows.

No command above has been executed remotely by agents. Runtime/auth/cascade/re-registration acceptance remains pending until the owner supplies actual results. The inspected schema supports the intended path but is not execution evidence.

## Read-only backend inspection

Run these queries in **Supabase Dashboard → SQL Editor**, in the application's project. They read catalog metadata and function definitions; they do not select account rows or mutate the database. Return the results for all queries. Do not include tokens, environment values or account passwords. Review any custom function definitions before sharing if they contain embedded secrets.

```sql
-- 1. Actual public profile fields and defaults.
select column_name, data_type, udt_schema, udt_name,
       is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
order by ordinal_position;

-- 2. Profile constraints and all foreign keys involving profiles/Auth users.
select n.nspname as schema_name, t.relname as table_name,
       c.conname, c.contype, pg_get_constraintdef(c.oid, true) as definition
from pg_constraint c
join pg_class t on t.oid = c.conrelid
join pg_namespace n on n.oid = t.relnamespace
where c.conrelid = to_regclass('public.profiles')
   or c.confrelid in (to_regclass('public.profiles'), to_regclass('auth.users'))
order by n.nspname, t.relname, c.conname;

-- 3. RLS enabled/forced flags and policies.
select relrowsecurity, relforcerowsecurity
from pg_class where oid = to_regclass('public.profiles');

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'profiles'
order by policyname;

-- 4. Grants, including column-level grants.
select grantee, privilege_type, is_grantable
from information_schema.table_privileges
where table_schema = 'public' and table_name = 'profiles'
order by grantee, privilege_type;

select grantee, column_name, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'profiles'
order by grantee, column_name, privilege_type;

-- 5. Existing authorization/registration function bodies and privileges.
select n.nspname as schema_name, p.proname,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_userbyid(p.proowner) as owner,
       p.prosecdef as security_definer, p.proconfig, p.proacl,
       pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
  and p.proname in ('review_user', 'is_admin', 'is_approved', 'handle_new_user')
order by p.proname, p.oid;

-- 6. Custom triggers on Auth users and profiles (no Auth user records).
select n.nspname as schema_name, t.relname as table_name,
       g.tgname, g.tgenabled, pg_get_triggerdef(g.oid, true) as definition
from pg_trigger g
join pg_class t on t.oid = g.tgrelid
join pg_namespace n on n.oid = t.relnamespace
where not g.tgisinternal
  and g.tgrelid in (to_regclass('public.profiles'), to_regclass('auth.users'))
order by n.nspname, t.relname, g.tgname;

-- 7. Whether a Supabase migration-history table exists (do not repair it).
select to_regclass('supabase_migrations.schema_migrations') as migration_history;
```

These queries are a targeted inventory, not a complete replayable schema baseline. Additional custom trigger functions or constraints discovered here need inspection before migrations are designed.

## Remaining limits

Owner checks and live acceptance above remain unexecuted. This feature does not add transactional directory snapshots, Realtime status updates, role editing, search, a general DB test/replay target or a migration baseline. Do not claim full verification or production readiness from mocked SDK boundaries alone.
