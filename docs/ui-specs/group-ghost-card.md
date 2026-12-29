# UI spec: Group page — unavailable recipe card («призрак») and other users' recipes

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: issue #155 (extension 1 and unavailable recipes in groups); owner decisions in ADR 0014, «Amendment 2026-12-28»
Inherits: favourites-ghost-card.md (FROZEN). Every requirement of that spec applies to a ghost on the group page with «группа» for «Избранное», except where a requirement below replaces it. Group page base: groups-page.md, groups-page-v2.md as listed in docs/ui-specs/README.md.
Source: Figma Desktop Bridge (figma-console-mcp, read-only). File: «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация», section «17 · Призрак рецепта в группе (Group Ghost Card)»: Group Page / Desktop / Light / Ghost 470:406127; Group Page / Desktop / Light / Ghost — Confirm 470:406877 (scrim 470:406897, alert dialog 470:406898); Group Page / Mobile / Light / Ghost 470:406527; Caption #155 470:407270 (items 1–4). Mobile confirmation not drawn (caption item 3: as 466:394011 with this copy). Version/last modified: unknown (read 2026-12-28).
Supersedes:
- favourites-ghost-card.md, for group page ghosts only (still in force on «Избранное»): UI-001, UI-007, UI-008, UI-010, UI-011, UI-014, UI-015, UI-016 (H1 clause), UI-017 (link target), UI-025 (♥ clause), UI-023, UI-024 (♥ and button label) → UI-001 … UI-014 below.
- groups-page.md UI-043 (count), UI-054 (when the empty state shows), UI-010 / UI-011 (tile count) and UI-052 (which recipes are listed, order) → UI-001, UI-002, UI-003, UI-015.

## Scope

Covers, on the group page `/groups/:groupId`, phone, tablet and desktop, light and dark: a ghost (an entry of the user's group whose recipe the user can no longer read, because its author or an administrator hid or deleted it) — its card, its only action «Убрать из группы» with confirmation, its place, filter and counts; and other users' published recipes shown on the group page as normal cards.

Not covered: the data contract (ADR 0014 amendment 2026-12-28); the «Группы рецепта» dialog (recipe-groups-dialog.md); the list row view (#204 / #109) beyond the contract note of UI-014; the 0.5.0 toast with ✕ (#178).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Ghost card (grid), status label, confirmation | EXTEND | as built for favourites-ghost-card: action label, no ♥, confirmation copy are parameters |
| RecipeCard, RecipeCardGrid | REUSE | src/components/recipes/RecipeCard.tsx, RecipeCardGrid.tsx |
| SuccessToast / ErrorToast | REUSE | src/components/recipes/SuccessToast.tsx |
| GroupPage | EXTEND | src/pages/groups/GroupPage.tsx: merges ghosts, counts, empty rule, removal flow |
| Folder tile count | EXTEND | src/components/groups/FolderTile.tsx (data: available recipes only) |

## Requirements

### Place and counts — Frames: Ghost 470:406127, Mobile Ghost 470:406527; caption items 1, 4; applies to: both

#### UI-001 Which entries are listed
The group page lists every recipe of the group that the user can read as a normal card — the user's own recipes (published, or hidden with the «Скрыт» badge) and other users' published recipes (normal RecipeCard with ♥ and the ⋯ menu by role, recipe-action-menu) — and every unreadable entry as a ghost. An administrator who can read another user's hidden recipe sees it as a normal card with «Скрыт», not as a ghost.
Acceptance: a group holding the user's recipe A, another user's published recipe B and a deleted recipe C shows A and B as cards with links and C as a ghost with the status label.

#### UI-002 Order
Normal cards and ghosts are listed together by the recipe's creation time, newest first; a ghost whose creation time is unknown is listed after all entries with a known time.
Acceptance: recipes created on 10, 12 (ghost) and 11 December are listed 12, 11, 10; a ghost without a creation time is last.

#### UI-003 Ghosts are not counted
The group page description «N рецептов» (groups-page UI-043) and the folder tile count on the «Группы» page (groups-page UI-010, UI-011) count only normal cards, never ghosts.
Frame / applies to: Header 470:406880 («5 рецептов» with 5 available and 1 ghost); both
Acceptance: 5 normal cards and 1 ghost → the description reads «5 рецептов» and the tile «5 рецептов».

#### UI-004 Empty state and toolbar
The empty group state (groups-page UI-054) is shown only when the group has neither normal cards nor ghosts. A group with only ghosts shows the header with «0 рецептов», the toolbar (groups-page UI-051) and the ghosts.
Acceptance: a group with one ghost only shows «0 рецептов», the «Тип блюда» filter and the ghost; no «В группе пока нет рецептов».

#### UI-005 «Тип блюда» filter
favourites-ghost-card UI-002 applies on the group page: a ghost matches by its snapshot dish types; when no entry matches, the group page no-results state (groups-page-v2 UI-055) is shown.

### Ghost card — Frames: Ghost 470:406127, Mobile Ghost 470:406527; caption items 1, 2; applies to: both

#### UI-006 Card without ♥
The ghost card is the favourites ghost card (favourites-ghost-card UI-003 … UI-006, UI-009) without the ♥: the photo area shows only the status label «Рецепт удалён или скрыт автором», whether or not the user also liked the recipe.
Acceptance: the ghost contains no button with `aria-pressed`.

#### UI-007 «Убрать из группы» button
The ghost's only control is the Outline button of favourites-ghost-card UI-007 with the label «Убрать из группы» and the accessible name «Убрать из группы: <название>»; it opens the confirmation (UI-009).
Acceptance: `getByRole('button', { name: 'Убрать из группы: Блины на молоке' })` exists and is the only focusable element in the ghost.

#### UI-008 Semantics and Tab order
The ghost is an `article` described by its status label (favourites-ghost-card UI-010); its only Tab stop is «Убрать из группы», in its list position.

### Confirmation — Frames: Ghost — Confirm 470:406877 (dialog 470:406898); caption item 3; mobile as 466:394011; applies to: both

#### UI-009 Dialog copy
The button opens the alert dialog of favourites-ghost-card UI-011 (look, sizes, breakpoints, `--overlay`) with the title «Убрать из группы?», the text «Карточку «<название рецепта>» можно убрать из группы «<название группы>» или оставить. Если автор снова опубликует рецепт, она снова откроется.» and the buttons «Оставить» (Outline) and «Убрать» (Destructive): from 768 px «Оставить» left of «Убрать»; below 768 px «Убрать» on top, «Оставить» below, both full width 44 px.
Acceptance: for «Блины на молоке» in «Любимые» the `alertdialog` «Убрать из группы?» has exactly that text; at 375 px «Убрать» is above «Оставить».

#### UI-010 Keep
favourites-ghost-card UI-012 and UI-013 apply: focus on «Оставить» on open without a ring; «Оставить» and Escape close without a request; the scrim does not close; focus returns to «Убрать из группы».

#### UI-011 Remove
«Убрать» closes the dialog at once (no busy state); the ghost disappears and the following entries move up; the description «N рецептов» does not change (UI-003); the removal is saved in the background, and on success the success toast «Рецепт убран из группы «<название группы>»» appears (existing SuccessToast).
Acceptance: with a pending save, after «Убрать» no dialog and no ghost exist and the description is unchanged; mocked success → the toast reads «Рецепт убран из группы «Любимые»».

#### UI-012 Remove failure
When the save fails, the ghost returns to its position, no success toast appears and the error toast «Не удалось убрать рецепт из группы. Попробуйте ещё раз.» appears (existing ErrorToast); the dialog is not reopened.
Acceptance: mocked failure → the ghost is back at its index, error toast text exact, no `alertdialog`.

#### UI-013 Focus after removal
favourites-ghost-card UI-016 applies, with the group page `h1` (the group title) as the last fallback; when no entry remains, the empty group state (UI-004) is shown and focus is on that `h1`.

### Republished and list row — Frames: caption item 1; applies to: both

#### UI-014 Republished recipe and list row
favourites-ghost-card UI-017 applies: after republication the next read shows a normal card linking to `/groups/:groupId/:id`. The list row contract (favourites-ghost-card UI-023 … UI-026) applies to the group page when the «Список» view is built, with «Убрать из группы» for the button label and without the ♥.

### Shared — Frames: all frames of section 17; applies to: both

#### UI-015 Group page recipe read unchanged otherwise
Other parts of the group page (header, rename, ⋯ menu, toolbar, loading, load error, not found, recipe routes `/groups/:groupId/:recipeId`) stay as groups-page and groups-page-v2; the card grid columns stay groups-page UI-052. Dark theme, touch targets and contrast as favourites-ghost-card UI-018 … UI-020.

## Design-to-token mapping

Unchanged from favourites-ghost-card.md (the ghost card, label, button and dialog use the same tokens; section 17 frames are bound to the same variables: `--popover`, `--overlay`, `--destructive`, `--card`, `--input`, `--foreground`, `--muted-foreground`). No UNMAPPED colours. No new tokens.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Hidden or deleted recipe in a group | Stays as a ghost as in «Избранное»; owner removes it or keeps it until republication (UI-001, UI-006) | 2026-12-28 |
| Action and ♥ | Only «Убрать из группы» (aria-label «Убрать из группы: <название>»); no ♥ on a group ghost (UI-006, UI-007) | 2026-12-28 |
| Confirmation | «Убрать из группы?», caption text, «Оставить» / «Убрать»; mobile as favourites with this copy (UI-009) | 2026-12-28 |
| Toast | Usual SuccessToast «Рецепт убран из группы «<группа>»» (UI-011) | 2026-12-28 |
| Counting | Ghosts not in the limit, the folder tile, the page description, the dialog counter or the form menu (UI-003) | 2026-12-28 |
| Order | Among normal cards by recipe creation time, newest first, unknown last (UI-002) | 2026-12-28 |
| Other users' recipes on the group page | Shown as normal cards (extension 1) (UI-001) | 2026-12-28 |
| Removal failure toast text | Analyst default «Не удалось убрать рецепт из группы. Попробуйте ещё раз.», following the group page error toasts (UI-012) — reported to the architect | 2026-12-28 |
| Group with ghosts only | Analyst default: header «0 рецептов», toolbar and ghosts, not the empty state (UI-004) — reported to the architect | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `group-ghost-card-v2.md` that states what it supersedes.
