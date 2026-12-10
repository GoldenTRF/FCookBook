# Authentication UI: owner acceptance

Status: **Core flows accepted by the owner on 2026-12-03.** The owner chose manual live verification and answered “Все работает как надо” to the requested wrong-password, successful-login, F5 restoration, logout and registration-to-pending checks. This is owner-reported evidence, not an agent-executed live integration test. Additional cases not explicitly reported remain unverified. The agent must not create accounts, change existing accounts, approve users, modify SQL or probe authenticated APIs using unrelated credentials.

## Candidate and environment

- Current local, uncommitted application; use the repository working tree, not HEAD alone.
- A temporary Node 24.23.0 Vite server was started at `http://127.0.0.1:5174/login`. Port 5173 was already occupied and its server was not stopped. This URL is local development, not a deployment. Server lifetime is temporary.
- `.env.local` exists and contains both required variable names; values were not included in this record. The browser uses the owner's configured Supabase project.
- If restarting with an already configured version manager: `nvm use`, then `npm run dev -- --host 127.0.0.1 --port 5174 --strictPort`. The agent's isolated Node binary is temporary and does not replace system Node; see [R1 evidence](node24-toolchain-2026-12-03.md).
- Use the same origin throughout a flow because sessions are stored per origin. Do not paste credentials, session tokens or unredacted authentication payloads into reports.

## Checklist

| ID | Owner action | Expected observable result | Result |
| --- | --- | --- | --- |
| A1 | Open `/login` as a guest | Russian login form; no protected application content | Pending |
| A2 | Submit empty or malformed username/password | Associated validation messages; no successful login | Pending |
| A3 | Submit one incorrect password for a known username | Safe understandable error; entered username retained; retry possible | Owner reports requested wrong-password flow works; individual visual details not separately enumerated |
| A4 | Sign in with valid credentials | Approved user enters the application; pending/rejected/blocked user sees the corresponding account status | Owner reports successful login works; full role/status matrix not individually reported |
| A5 | Reload after successful login | Session restored and access consistent with profile; no indefinite spinner | Passed, owner-reported F5 restoration |
| A6 | Open `/recipes/new` while signed out, then sign in as an existing approved user | Return to `/recipes/new`, which redirects to `/my-recipes` with the create dialog open (2026-12-10) | Pending |
| A7 | Sign out | Login shown; protected URL requires login again | Passed, owner-reported requested logout flow |
| A8 | Manually register one new account | New pending account/status page under the established no-confirmation configuration; no recipe access | Passed, owner-reported requested registration → pending flow |
| A9 | If checking registration without a returned session | UI returns to login with a creation notice; no false approved access. Record this difference for Auth-settings review | Pending |
| A10 | If manually checking an already registered username | No second identity/profile and no unauthorized access. Record the actual safe UI response; do not assume a specific SDK error without observing it | Pending |
| A11 | If existing admin/member accounts are available, open `/admin/users` | Approved admin sees the admin placeholder; member is redirected away. Current UI cannot approve users yet | Pending |
| A12 | If existing nonapproved accounts are available, inspect their access without changing status | Status page and recipe access denied; do not mutate account status just to complete this check | Pending |
| A13 | Check theme controls, keyboard and a narrow viewport | Usable forms, visible focus/errors, theme persistence, no obstructed controls | Pending |
| A14 | Compare the desktop account row with Navigation V2, then open the mobile drawer in light and dark modes | Desktop shows username, theme and icon-only sign-out in one row. The closed mobile header shows the hamburger as its only button. Open menu lists pages, labeled theme and labeled sign-out in that order. Switching theme keeps the drawer open. The loaded build version is below the account row at the bottom in both layouts. | Pending |

Only the owner performs live signup/signin here. The developer/architect may continue independent dependency work. Prior mocked browser verification does not mark any row passed. The owner's general success response does not establish duplicate-name handling, every role transition, remote RLS or email-update protection.

## Reporting and acceptance

Record passed IDs and any failures with the route, browser, expected/actual text and whether the issue reproduces. A sanitized screenshot is optional; credentials and private session data are unnecessary. Cases without appropriate existing accounts may remain unverified rather than changing remote data.

The architect records owner-reported results as such, reproduces bugs with an automated failing test before delegating any fix, and updates the roadmap/debt. This checklist covers frontend acceptance; it does not independently establish remote schema, RLS correctness or synthetic-email immutability. Those require separately authorized read-only schema inspection/isolated security tests.
