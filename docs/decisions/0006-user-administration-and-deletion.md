# ADR 0006: User administration and account deletion

Date: 2026-12-04. Status: Accepted by the owner; local implementation prepared. Deployment and live acceptance are pending.

## Context

Issue #10 replaces the users placeholder with a profile table and status actions. Deleting only a profile would leave a login-capable Auth identity. Administrative Auth credentials cannot be shipped to the browser. The owner approved a Supabase Edge Function, protected administrator targets and explicit confirmation.

## Decision

- Keep the existing approved-admin route protection, AuthProvider/session behavior, RLS and review_user RPC. Add no role-editing capability.
- Implement Approved/Pending/Rejected/Blocked tabs and the exact owner-approved action matrix in [requirements](../requirements.md#administration--issue-10). English tabs/actions are approved; other UI remains Russian.
- Read all existing profile fields, not Auth passwords/hashes/tokens. Collect server range pages with exact counts to avoid silent truncation.
- The browser calls `admin-delete-user` with the target UUID and its session JWT. The server verifies the JWT through Auth getUser and uses current stored profile role/status, never client-supplied claims, for administrator authorization.
- Use a JWT-scoped client for profile reads through existing RLS. The inspected grants do not give service_role SELECT on profiles. Use a separate, non-persistent server-only service-role client for hard Auth deletion.
- Protect every administrator target and self; delete only member targets currently read as approved/rejected/blocked. Pending has no Delete action. Require confirmation naming the target.
- Delete the Auth identity first through the administrative API, with no separate profile DELETE. Inspected `profiles.id → auth.users.id ON DELETE CASCADE` removes the profile in that deletion; `reviewed_by → profiles.id ON DELETE SET NULL` preserves other profiles.
- Keep this function separate from static Cloudflare assets and their release artifact. The owner deploys the function after local checks; this does not authorize database migrations, production-account mutation, commits or pushes by agents.

## Consequences and limits

No additional frontend dependency, server hosting provider or database migration is needed for the inspected schema. The Edge SDK is pinned to the installed/tested Supabase SDK version via function-local deno.json; transitive Deno resolution and runtime checks remain owner validation.

HTTP checks, SDK interactions and UI races have focused automated coverage. Mocked boundaries cannot establish live RLS, cascade execution or re-registration. Validate these in an authorized isolated project/disposable account before feature acceptance. Existing issued JWTs can outlive deletion; stored-profile checks must continue denying access when the profile is absent. This feature does not promise immediate removal of already rendered data in another browser.

Authorization reads and Auth deletion are separate API operations, not one transaction. The inspected application cannot promote/demote roles or mutate administrator targets. Out-of-band owner SQL/administrative changes must be coordinated; future role-management features require a fresh concurrency/security design. The full directory is paginated at the API boundary but is neither a transactional snapshot nor a Realtime view.

Sources: [Supabase administrative deletion](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser), [user deletion/session behavior](https://supabase.com/docs/guides/auth/managing-user-data), [function secrets](https://supabase.com/docs/guides/functions/secrets), [function-local dependencies](https://supabase.com/docs/guides/functions/dependencies). Actual schema evidence and verification are recorded in [issue #10 preparation/verification](../verification/admin-users-preparation-2026-12-04.md).
