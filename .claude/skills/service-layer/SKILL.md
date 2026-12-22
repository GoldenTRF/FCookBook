---
name: service-layer
description: How to build and change the browser-side data layer in FCookBook (src/services, src/types, src/lib rules, AuthProvider contracts, Supabase SDK calls, RPC contracts, Edge Function clients). Use when a task changes data access or the UI/database contract.
---

# Service layer conventions

## Layers and ownership

| Layer | Path | Rule |
| --- | --- | --- |
| SDK client | `src/lib/supabase.ts` | The only place that creates the Supabase client. Publishable key only. |
| Services | `src/services/*.ts` | Typed async functions and one exported object per domain (`recipeService`). Only services import `supabase`. |
| Types | `src/types/*.ts` | Contracts shared by services and UI. Mirror the database result shape explicitly. No generated DB types exist, so keep types small and reviewed. |
| Rules | `src/lib/*-rules.ts`, `*-schemas.ts` | Pure validation (Zod) and constants. No I/O. |
| State | `src/contexts`, `src/hooks` | Orchestration the UI consumes through typed context hooks. |

Components never import `supabase` and never build queries. If the UI needs data, add or extend a service function.

## Contract-first work with the React developer

1. Define the TypeScript types and the service function signatures first (inputs, success value, which errors can be thrown), with stubs that throw `not implemented`. Hand this inert contract to the architect immediately, who gives it to the React developer; the UI is built against mocks of it in parallel. The UI developer must not need to know table names or RPC argument names.
2. Then implement under TDD: write service tests against the mocked SDK boundary (`vi.mock('../src/lib/supabase')`), see `tests/recipeService.test.ts`.
3. Do not change the handed-off contract silently. If it must change, stop and report the change to the architect first.

## Rules

- **Authorization lives in the database.** Services never check roles to grant access; they call RLS-protected tables and authorized RPCs. Client checks are presentation only.
- **Explicit results.** A function returns data or throws. Never return `undefined` to mean both "not found" and "failed". Use `null` for a legitimate "not found".
- **Complete reads.** Do not silently truncate. Use the existing counted-page pattern (`collectPages`) for lists and fail the whole read on a missing count or page error.
- **Distinguish committed from failed.** When a write may succeed but the follow-up read fail, throw a dedicated error that says so (`RecipeSavedReadError`), so the UI does not tell the user the save failed.
- **Validate at the boundary** with the shared Zod schema before sending. Trim and normalize in one place.
- **Errors.** Services throw; the UI maps errors to safe Russian text (`src/lib/auth-errors.ts` pattern). Never display raw Postgres or SDK messages.
- **Type safety.** Narrow RPC and query results with `overrideTypes` or a validating parser. No `any`, no unchecked `as` on external data.
- **Edge Functions.** Call them through a service function. Handle non-2xx explicitly. Never send secrets from the browser.
- **No new data-fetching library** (TanStack Query needs a concrete requirement and owner approval).
- Stale-response and account-switch protection belongs to the stateful caller (provider or page). Keep services stateless.

## Checklist

- Does the new function have one clear contract and a test for success, failure, empty and boundary cases?
- Is the database side (migration, RPC, grant) already specified, or does the task need the `supabase-migrations` skill first?
- Did any component start importing `supabase`? That is a defect.
- Do the docs (`docs/architecture.md` boundaries table, requirements) need an update?
