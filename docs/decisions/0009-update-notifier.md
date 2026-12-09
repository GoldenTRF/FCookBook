# ADR 0009 — Update Notifier: account-wide News acknowledgement and in-session update prompt

Date 2026-12-09. Accepted by the owner (issue #19). Implemented on `feat/update-notifier` (uncommitted, unreleased); independent review accepted with recommendations, both applied. Visual and live acceptance pending. This replaces the earlier stashed #19 design (a dialog on every load), whose manually applied SQL was rolled back ([recovery](../operations/update-notification-recovery.md)); only its database contract is reused.

## Context

Members who missed one or more releases should notice the "Новости" page. Members who registered on the current version should not. Users work from several devices, so a per-browser record would show the same news again on each device (owner decision: store it in Supabase). A release can also be deployed while a tab is open; that tab keeps running the old bundle until it is reloaded.

Every release deploys `/version.json` (`{ version, commit, builtAt }`, `Cache-Control: no-store`), see `scripts/build-release-artifact.mjs`. The bundle knows its own version from `package.json`.

## Decision

1. **Account-wide acknowledgement.** `public.update_acknowledgements` holds one row per account (`user_id` → `auth.users` with cascade, plain `X.Y.Z` `version`). RLS on, no direct browser grants. Own-account, approved-only `SECURITY DEFINER` RPCs: `get_update_acknowledgement()` returns the stored version or `null`; `acknowledge_update(version)` upserts atomically and never lowers the stored version, so an old tab cannot undo a newer acknowledgement.
2. **Backfill.** The migration stores `0.3.0` for every account that is approved at migration time, so existing members see the indicator for the first release that ships this feature. Accounts approved later start without a row.
3. **Indicator.** For an approved user, a stored version below the bundle version shows a 10×10 `destructive` dot on the "Новости" navigation item and on the mobile menu button. No row means a new user: the client acknowledges the bundle version at once and shows no dot. Opening "Новости" acknowledges the bundle version and hides the dot. Read or write failures hide the indicator and never block the app.
4. **In-session update prompt.** The client reads `/version.json` every 10 minutes and when the tab becomes visible. A newer version than the bundle shows a persistent notice ("Вышла новая версия, обновите сайт", yellow warning icon, refresh icon button) that blocks the rest of the interface until the user reloads. A missing or invalid file (local development) shows nothing. After the reload the indicator follows rule 3.
5. **Home page.** All recipes become the home page: `/` redirects to `/recipes`, so the list keeps one canonical address and recipe dialogs close back to it. "Новости" moves to `/news`.

## Consequences

- Tier L change: migration, RPCs and a UI-to-database contract. The migration goes through the exact-release promotion of ADR 0010.
- A new semantic `--warning` token is added to both themes for the notice icon.
- The blocking notice prevents unsaved form input from being kept: reloading discards it. The owner accepted the blocking behaviour.
- A rollback to an older release does not lower acknowledgements and does not show the prompt (a lower deployed version is ignored).
- `/version.json` polling costs one small static request per open tab every 10 minutes.
- The prompt is a non-dismissable Radix `AlertDialog`; browser history navigation while it is shown reloads the page, so no route under it can be used on the stale bundle.
- `--warning` is #B8860B (light) and #F2C94C (dark); both meet 3:1 against the card surface (owner chose the darker light value for contrast).
