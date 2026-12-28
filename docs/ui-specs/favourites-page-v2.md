# UI spec: «Избранное» ♥ success toasts (v2)

Status: FROZEN
Version: 2
Date: 2026-12-28
Task: issue #158 (implementation); owner change of 2026-12-28 to favourites-page.md
Source: no new Figma design. Owner decisions of 2026-12-28; the toast is the existing SuccessToast (`src/components/recipes/SuccessToast.tsx`) already used by favourites-page.md UI-021, UI-038. Figma not read for this version.

Supersedes (all other clauses of favourites-page.md stay in force, including UI-020 … UI-022, UI-027, UI-028):
- favourites-page.md UI-029 «Silent success elsewhere», whole requirement and its Acceptance → UI-001, UI-002.
- favourites-page.md UI-032: only «is a silent toggle (UI-029)» and «no toast at any point» in its Acceptance → UI-004. «On returning to `/favourites` the recipe is no longer listed» and «turning it on again before returning keeps it listed» stay.
- favourites-page.md UI-038: only «(success, only on the «Избранное» list)» → UI-005. The rest of UI-038 (existing SuccessToast/ErrorToast unchanged, no ✕ until #178) stays.
- favourites-page.md Resolved questions, row «♥ save behaviour»: only «success toast only when removing on «Избранное»» → UI-001, UI-002.

## Scope

The success feedback of the ♥ on every page that has one, phone, tablet and desktop, light and dark: recipe cards on «Все рецепты», «Мои рецепты», the group page and «Избранное», and the recipe page on all its routes (`/recipes/:id`, `/my-recipes/:id`, the group recipe route, `/favourites/:id`). Not covered (unchanged from v1): the immediate state, pending taps, failure revert and the error toast «Не удалось обновить «Избранное»» (UI-026 … UI-028), removal from the «Избранное» list (UI-020 … UI-024), the toast look and ✕ (#178).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| SuccessToast / ErrorToast | REUSE | src/components/recipes/SuccessToast.tsx, unchanged |
| Card ♥ (`FavouriteButton`) | EXTEND | src/components/recipes/recipe-card-parts.tsx: success toasts on all lists |
| Recipe page ♥ (`FavouriteToggle`) | EXTEND | src/components/recipes/RecipeAuthorRow.tsx: success toasts on all recipe routes |

## Requirements

### ♥ success toasts — Frames: none (owner decision 2026-12-28); applies to: both

#### UI-001 Added toast
When a save that turns a ♥ on succeeds, on any card list or any recipe page route listed in Scope, the existing SuccessToast shows «Рецепт добавлен в «Избранное»». It does not appear when the save fails (the ♥ reverts and only the error toast appears, v1 UI-028) and not for an activation ignored while a save is pending (v1 UI-027). On the «Избранное» list a ♥ cannot be turned on (every card is on, v1 UI-016), so this toast does not occur there.
Acceptance: mocked success of turning ♥ on, on `/recipes` (card) and on a recipe page → success toast text exact; mocked failure → no success toast, error toast «Не удалось обновить «Избранное»».

#### UI-002 Removed toast outside the «Избранное» list
When a save that turns a ♥ off succeeds on a card of «Все рецепты», «Мои рецепты» or the group page, or on any recipe page route (including `/favourites/:id`), the existing SuccessToast shows «Рецепт убран из «Избранного»». The card stays in those lists (only the «Избранное» list removes it, v1 UI-020 … UI-022, unchanged). No «Отменить» action. Not on failure, as in UI-001.
Acceptance: mocked success of turning ♥ off on `/my-recipes` (card) and on `/recipes/<id>` → success toast text exact.

#### UI-003 Text follows the stored result
The toast text names the state the successful save reports as stored: on → «Рецепт добавлен в «Избранное»», off → «Рецепт убран из «Избранного»».

#### UI-004 Unliking on `/favourites/:id`
Turning the ♥ off on `/favourites/:id` shows «Рецепт убран из «Избранного»» on success (UI-002); turning it on again there shows «Рецепт добавлен в «Избранное»» (UI-001). On returning to `/favourites` the recipe is absent or listed as in v1 UI-032.
Acceptance: unlike on `/favourites/<id>` → removed toast; use the back link → the card is absent and the count decreased by 1.

#### UI-005 Toast behaviour unchanged
Both success texts use the existing SuccessToast exactly as it behaves today (placement, 3 s lifetime, exit, dismiss on click, no ✕, `role="status"` region). A newer success replaces the success toast being shown and restarts its timer, as SuccessToast already does for a new notice (no queue, no stacking); two quick successes therefore leave only the latest text visible. The error toast stays the separate existing ErrorToast. A save that settles after the user has left the page that started it shows no toast (as in v1).
Acceptance: two successful toggles of different recipes in quick succession → one success toast with the second text.

## Design-to-token mapping

No new colours; the toast uses the existing SuccessToast tokens.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Toast on like | «Рецепт добавлен в «Избранное»» wherever a ♥ exists (UI-001) | 2026-12-28 |
| Toast on unlike outside the «Избранное» list | «Рецепт убран из «Избранного»», same as on «Избранное» (UI-002, UI-004) | 2026-12-28 |
| Failure, pending taps, toast look, no stale toast | Unchanged from v1 (UI-005) | 2026-12-28 |
| Two quick successes | Existing SuccessToast behaviour: the newer replaces the shown toast and restarts the timer (UI-005) | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `favourites-page-v3.md` that states what it supersedes.
