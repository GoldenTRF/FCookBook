# UI spec: «Избранное» — unavailable recipe card («призрак»)

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: issue #202 (implementation), design issue #201 (accepted 2026-12-28)
Source: Figma Desktop Bridge. File: FCookBook — Design System & App (vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация», section «15 · Избранное — недоступный рецепт (Favourites Ghost Card)» 464:391456.
- Ghost recipe — Grid / Light / Default 465:391717; Grid / Dark / Default 465:391773
- Ghost recipe — List / Desktop / Light / Default 465:391869; List / Mobile / Light / Default 465:391938
- Favourites / Desktop / Light / Ghost 465:391988; Favourites / Mobile / Light / Ghost 465:392397
- Ghost — Confirm: desktop 466:393963 (scrim 466:393987, dialog 466:393988), mobile 466:394011; Remove from favourites — Confirm Dialog / Dark / Default 466:394058
- Remove from favourites — States (Light) 465:393832; Caption #201 465:393903
- Component: Recipe Card / Status Label (set 468:394749; Theme=Light 468:394743, Theme=Dark 468:394748)
Version/last modified: unknown (read 2026-12-28).

Supersedes:
- favourites-page.md UI-018 «Recipes not available», whole requirement → UI-001 … UI-028.
- favourites-page.md Resolved questions, row «Hidden or deleted recipes» → Resolved questions below.

Narrows for unavailable entries only (these IDs stay in force for every available entry, unchanged):
- favourites-page.md UI-015 (same RecipeCard) → UI-003 … UI-009; UI-017 (card link and ⋯) → UI-004; UI-020 (♥ removes at once) → UI-011 … UI-015; UI-023 (focus after removal) → UI-016.

## Scope

Covers, on «Избранное» (`/favourites`), phone (< 768 px), tablet (768–1023 px) and desktop (≥ 1024 px), light and dark: how an entry of the user's «Избранное» whose recipe was hidden or deleted (by its author or by an administrator) is shown in the card grid, its only action (removing it from «Избранное» after a confirmation), its place in the list, count and «Тип блюда» filter, and what happens when the recipe is published again. The list row form (UI-023 … UI-026) is a contract for when the «Список» view is built (#204, #109) and is not implemented now.

Not covered: the data contract and the snapshot/photo copy (ADR of #202, service task); the 0.5.0 toolbar (search, «Фильтры», sort, view switch; #71, #109); the 0.5.0 toast look with ✕ (#178); any page other than «Избранное» (no other list or page shows unavailable recipes). Observable UI only.

Data naming (types only): an entry of `FavoriteListEntry` (`src/types/recipes.ts`) with `is_unavailable: true` is an `UnavailableFavoriteRecipe` («ghost» below); it carries the card fields as `RecipeListItem`, `categories`, and `thumb_url`, which is `null` when there is no photo copy. An entry with `is_unavailable: false` is an available entry («normal card»).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Card body parts (`CardMeta`, `CardCategories`, `PhotoPlaceholder`) | REUSE | src/components/recipes/recipe-card-parts.tsx |
| Card ♥ (`FavouriteButton`) | EXTEND | src/components/recipes/recipe-card-parts.tsx: on a ghost it opens the confirmation instead of toggling |
| RecipeCardGrid | EXTEND | src/components/recipes/RecipeCardGrid.tsx: items keep their own height in a row (UI-009) |
| Button (Outline, Destructive) | REUSE | src/components/ui/button.tsx |
| Alert dialog look | REUSE | as src/components/recipes/RecipeDeleteDialog.tsx (recipe-page-0-5-0 UI-056) |
| SuccessToast / ErrorToast | REUSE | src/components/recipes/SuccessToast.tsx, unchanged |
| Status label | NEW | Figma «Recipe Card / Status Label» 468:394749 |
| Ghost card (grid) | NEW | |
| Remove-from-favourites confirmation | NEW | texts and button pair differ from the delete dialog |
| FavouritesPage | EXTEND | src/pages: renders ghost entries, confirmation, removal and focus rules |

## Requirements

### Place in the list — Frames: Favourites / Desktop / Light / Ghost 465:391988, Mobile 465:392397; caption 465:393903 items 1, 3; applies to: both

#### UI-001 Ghost stays in place
A ghost is listed in «Избранное» at its position by the date it was added to «Избранное» (favourites-page UI-014), among the normal cards, and is counted in «<N> рецептов» (favourites-page UI-009). One state covers hidden and deleted recipes alike, whoever hid or deleted them.
Acceptance: favourites A (normal), B (ghost), C (normal) by date added → the page lists them in that order and reads «3 рецепта».

#### UI-002 «Тип блюда» filter
The existing «Тип блюда» filter (favourites-page UI-011) matches a ghost by the dish types of its snapshot (`categories`) exactly as a normal card by its dish types; no results (favourites-page UI-036) and favourites-page UI-024 apply including ghosts: removing the last matching card, ghost or normal, shows «Ничего не найдено». When search and sort arrive (#71, #109) they also work on the ghost's last known data.
Acceptance: a ghost with «Завтраки» is shown for «Завтраки» and hidden for «Супы»; with only that ghost matching, removing it shows the no results state.

### Grid card — Frames: Ghost recipe — Grid / Light / Default 465:391717, Grid / Dark / Default 465:391773, page frames 465:391988, 465:392397; caption items 2, 4, 6; applies to: both (phone, tablet, desktop)

#### UI-003 Composition
A ghost in the grid is a card of the normal card's size and look (`--card`, radius 8, same column in RecipeCardGrid) showing, top to bottom: the photo area (4:3) with the ♥ in its usual place and the status label (UI-005) over it; the normal card body (padding 12 top, 16 sides and bottom, gap 8) with the title (Inter 18/24 semibold `--card-foreground`, one line with ellipsis), the facts line (time, servings, ingredient count, difficulty) and the dish type pills exactly as a normal card; then the action area (UI-007). All data comes from the snapshot. There is no «Скрыт» badge, no reactions and no ⋯.
Acceptance: for a ghost «Блины на молоке» with «30 мин», «4 порции», «7 ингр.», «Завтраки», «Выпечка» all these texts render; no element named «Действия: Блины на молоке» exists.

#### UI-004 Not a link
The ghost does not open the recipe: it contains no link, the card itself is not focusable and has no card hover or focus look; clicking anywhere on it except the ♥ and the button does nothing.
Acceptance: the ghost has no `link` role inside it; clicking its title leaves the URL at `/favourites`.

#### UI-005 Status label
Centred horizontally and vertically on the photo area: the status label «Рецепт удалён или скрыт автором», a pill with fill `--foreground`, text and Lucide `eye-off` 16 px icon in `--card`, Inter 14/20 weight 600, padding 4 px vertical and 12 px horizontal, 8 px between icon and text, fully rounded (28 px high, radius 14). The icon is `aria-hidden`; the text is plain text read by screen readers. The label is never wider than the photo area minus 16 px on each side; a longer line wraps and stays centred.
Frame / applies to: Status Label 468:394752 in 465:391717; both

#### UI-006 Dimmed photo
The photo (the snapshot photo copy) is shown at 40 % opacity on the `--card` background, `object-cover`, decorative (`alt=""`), with no scrim or overlay colour between photo and label. The ♥ and the status label are not dimmed. When `thumb_url` is `null`, the photo area shows the accepted photo placeholder (`PhotoPlaceholder`, as a normal card without a photo) in its normal look, with the status label centred on it.
Acceptance: the ghost image has `alt=""` and opacity 0.4; with `thumb_url: null` the placeholder and the label render and no `img` exists in the card.

#### UI-007 «Убрать из избранного» button
Below the body, in an area with padding 0 16 px 16 px: an Outline button (`--card`, border `--input`, label `--foreground` Inter 14/20 weight 500, radius 5 `--radius-control`) at full card width, label «Убрать из избранного», accessible name «Убрать из избранного: <название>». Height 44 px below 768 px and 40 px from 768 px. It has the shared Outline states (hover, focus, pressed as in 465:393832).
Frame / applies to: Remove button 465:391762; Remove from favourites — States (Light) 465:393832; both

#### UI-008 ♥ on the ghost
The ghost shows the normal card ♥ in the on state (`aria-pressed="true"`, accessible name «Убрать из избранного: <название>», look per favourites-page UI-030). Activating it (click, Enter, Space) does not toggle it: it opens the confirmation (UI-011) and keeps `aria-pressed="true"` while the dialog is open.
Acceptance: clicking the ghost ♥ shows the `alertdialog` «Убрать из избранного?» and sends no request; `aria-pressed` stays `"true"`.

#### UI-009 Taller card in a grid row
The ghost is taller than its neighbours by the action area. Cards in a grid row align to the top and keep their own height; neighbours are not stretched to the ghost's height.
Frame / applies to: Favourites / Desktop / Light / Ghost 465:391988; both
Acceptance: in a row with a ghost, a normal card's height equals its height in a row without one.

#### UI-010 Semantics and order
The ghost is an `article` described by its status label text (`aria-describedby`); its title keeps the text semantics of a normal card title without being a link. Inside it the Tab order is ♥, then «Убрать из избранного». In the page Tab order the ghost sits in its list position (favourites-page UI-040).
Acceptance: Tab from the previous card's last control lands on the ghost ♥, then on its button; the article's description is «Рецепт удалён или скрыт автором».

### Confirmation — Frames: Ghost — Confirm desktop 466:393963 (dialog 466:393988, scrim 466:393987), mobile 466:394011, Dark 466:394058; caption item 5; applies to: both

#### UI-011 Dialog
Both the button (UI-007) and the ♥ (UI-008) open an alert dialog with the title «Убрать из избранного?» and the text «Карточку можно убрать из избранного или оставить. Если автор снова опубликует рецепт, она снова откроется.», with the look, sizes, layout and breakpoints of recipe-page-0-5-0 UI-056 (440 px wide from 768 px with buttons in a row at the right; screen − 32 px below 768 px with full-width 44 px buttons stacked), on `--overlay`. Buttons: «Оставить» (Outline) and «Удалить» (Destructive, `--destructive` fill, `--primary-foreground` label); from 768 px «Оставить» left of «Удалить»; below 768 px «Удалить» on top and «Оставить» below.
Acceptance: at 1440 px the dialog is 440 wide with «Оставить» left of «Удалить»; at 375 px 343 wide with «Удалить» above «Оставить»; texts exact.

#### UI-012 Dialog accessibility
The dialog has `role="alertdialog"`, is labelled by its title and described by its text, and traps focus. On open, focus is on «Оставить» without a visible focus ring (ADR 0017); keyboard Tab inside the dialog shows the normal focus look.
Acceptance: after opening, `document.activeElement` is «Оставить»; Tab cycles only between «Оставить» and «Удалить».

#### UI-013 Keep
«Оставить» and Escape close the dialog without any change or request; a click on the scrim does not close it. After closing without removal, focus returns to the control that opened the dialog (the ghost's ♥ or its «Убрать из избранного» button).
Acceptance: open from the ♥, press Escape → no request, the ghost is still listed, the ♥ is focused; open from the button, click the scrim → the dialog stays open.

#### UI-014 Remove
«Удалить» closes the dialog at once (no busy state, no disabled buttons in the dialog) and removes the entry exactly as turning a ♥ off on «Избранное» does (favourites-page UI-020 … UI-022): the ghost disappears and the following cards move up, the count decreases by 1, the save runs in the background, and on success the success toast «Рецепт убран из «Избранного»» appears (existing SuccessToast, favourites-page UI-038).
Acceptance: with a pending save, after «Удалить» no dialog exists, the ghost is gone and the count is N − 1; mocked success → toast text exact.

#### UI-015 Remove failure
When that save fails, the ghost returns to its previous position as a ghost, the count is restored, no success toast appears and the error toast «Не удалось обновить «Избранное»» appears (existing ErrorToast). The dialog is not reopened.
Acceptance: mocked failure → the ghost is back at its index, count N, error toast text exact, no `alertdialog`.

#### UI-016 Focus after removal
After «Удалить», focus moves to the first focusable element (in DOM order) of the card that followed the ghost; if the ghost was last, to the first focusable element of the previous card; if no card remains, to the page H1 «Избранное» (the empty state, favourites-page UI-035, is shown). A failed save (UI-015) does not move focus again. favourites-page UI-023 stays unchanged for normal cards.
Acceptance: cards A, ghost B, C → removing B focuses C's first focusable element; removing a last ghost focuses the previous card's first focusable element; removing the only entry focuses the H1.

### Republished recipe — Frames: caption item 3; applies to: both

#### UI-017 Back to normal
When the recipe of a ghost is published again, the next read of «Избранное» shows it as a normal card (favourites-page UI-015 … UI-017, link, ⋯, data of the recipe) at the same position; no ghost remains for it. A ghost already on screen does not change until the next read.
Acceptance: a read returning the entry with `is_unavailable: false` renders a normal card with a link to `/favourites/<id>` and no status label.

### Shared — Frames: all frames of section 15; applies to: both

#### UI-018 Dark theme
Every colour of the ghost, the status label and the dialog resolves through the semantic tokens of the table below; in `.dark` the label is `--foreground` dark (#F2ECE2) with `--card` dark (#27241F) text and icon, and the photo dims on `--card` dark. No colour is hard-coded.
Frame / applies to: Grid / Dark 465:391773; Status Label Theme=Dark 468:394748; Confirm Dialog / Dark 466:394058; both

#### UI-019 Touch targets
Below 768 px the ghost's button and the dialog buttons are 44 px high; the ♥ keeps its accepted target (favourites-page UI-040).

#### UI-020 Contrast
The status label text on its pill and the dialog texts meet 4.5:1 in both themes (light #FFFCF7 on #2F2A22; dark #27241F on #F2ECE2).

#### UI-021 No other routes
A ghost never links to or renders a recipe page; `/favourites/:id` behaviour for available recipes stays as favourites-page UI-031, UI-032 and v2 UI-004.

#### UI-022 Toasts unchanged
The toasts of this spec are the existing SuccessToast and ErrorToast as in favourites-page UI-038 and favourites-page-v2 UI-005; the ✕ drawn in the caption comes with #178.

### List row (contract; applies when the «Список» view is built, #204 / #109; not implemented now) — Frames: Ghost recipe — List / Desktop / Light / Default 465:391869, List / Mobile / Light / Default 465:391938; caption items 4, 6; applies to: both

#### UI-023 Desktop row
From 768 px a ghost row is one `--card` row, radius 8, gap 16, padding right 12: the normal Recipe Row (padding 12, gap 16) with a 104 px square photo at 40 % opacity (radius 5, decorative), title, dish type pills and facts as a normal row, without ⋯ and without its own ♥; then a status column 300 px wide (padding 16 top and bottom, gap 8) with a heading row (Lucide `eye-off` 16 px `--icon`, `aria-hidden`, 8 px gap, «Рецепт удалён или скрыт автором» Inter 14/20 weight 600 `--card-foreground`) and the Outline button «Убрать из избранного» (40 px, hug width); then the ♥ (on, surface placement) last.
Frame / applies to: 465:391869; desktop and tablet

#### UI-024 Mobile row
Below 768 px a ghost row is one `--card` block, radius 8: the normal Recipe Row Mobile (padding 10, gap 12, 88 px square photo at 40 % opacity, title and time / difficulty, the ♥ on at the top right, no ⋯), then a status area (padding 0 10 px 10 px, gap 8) with the heading row of UI-023 and the Outline button «Убрать из избранного» at full width, 44 px high.
Frame / applies to: 465:391938; phone

#### UI-025 Row behaviour
A ghost row is not a link and behaves as the grid ghost: UI-001, UI-002, UI-004, UI-006 (placeholder when no photo, without the label on it, since the status is in the status column), UI-008, UI-010 (Tab order: ♥, then button in DOM order of the row) and UI-011 … UI-017.

#### UI-026 Row without the label pill
The list row does not use the Status Label pill; the status text is the heading row of UI-023, and the row's `article` is described by it.

## Design-to-token mapping

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 / #27241F card, photo background, button fill, label text and icon | --card | MAPPED |
| #2F2A22 / #F2ECE2 status label fill, button label | --foreground | MAPPED |
| #2F2A22 / #F2ECE2 title, list status heading | --card-foreground | MAPPED |
| #675F53 / #A89D8C dialog text, pill labels | --muted-foreground | MAPPED |
| #F1E7D5 dish type pills | --muted | MAPPED |
| #857B6D button border | --input | MAPPED |
| #857B6D / #A89D8C list `eye-off` | --icon | MAPPED |
| #C03C1F / #F4896B ♥, «Удалить» fill | --destructive | MAPPED |
| #FFFCF7 «Удалить» label | --primary-foreground | MAPPED |
| #FFFCF7 / #2F2B26 dialog | --popover, --popover-foreground | MAPPED |
| rgb(47 42 34 / 0.4) / rgb(0 0 0 / 0.5) scrim | --overlay | MAPPED |
| image fill opacity 0.4 | opacity 40 % | MAPPED |
| radius 8 card, 5 controls, 14 pill and dialog | card radius, --radius-control, --radius | MAPPED |
| gaps and padding 4 / 8 / 10 / 12 / 16 / 24 | space/4 … space/24 (Tailwind 1, 2, 2.5, 3, 4, 6) | MAPPED |
| dialog shadow 0 20 64 rgba(47 42 34 / 0.18) | --shadow-menu (as recipe-page-0-5-0 UI-056) | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Hidden or deleted recipes (replaces the favourites-page row) | Stay listed as a ghost with the last known data; one shared state; status label only, no hint on the card (UI-001, UI-003, UI-005) | 2026-12-28 |
| Look | Photo dimmed to 40 % on `--card`, label centred, no scrim; frames win over the component description, which mentions a scrim (UI-005, UI-006) | 2026-12-28 |
| No photo copy | Accepted placeholder with the label centred (UI-006) | 2026-12-28 |
| Actions | Only removal; button and ♥ both open the confirmation; not a link, no ⋯ (UI-004, UI-007, UI-008) | 2026-12-28 |
| Confirmation | «Убрать из избранного?», text as UI-011, «Оставить» / «Удалить»; focus on «Оставить» without ring; Esc closes; scrim does not; focus back to the opener (UI-011 … UI-013) | 2026-12-28 |
| After «Удалить» | Closes at once, removal as the ♥ on «Избранное», no busy state; failure returns the card with the error toast (UI-014, UI-015) | 2026-12-28 |
| Focus after removal | Next card's first focusable element, else previous, else H1; failed save does not move focus (UI-016) | 2026-12-28 |
| Filter | «Тип блюда» by the snapshot dish types, including no results (UI-002) | 2026-12-28 |
| Republished | Normal card on the next read (UI-017) | 2026-12-28 |
| Administrator hides or deletes | Same ghost (UI-001) | 2026-12-28 |
| List rows | Contract only, built with the «Список» view (UI-023 … UI-026) | 2026-12-28 |
| Label on narrow cards | Frames show the label on one line only; analyst default: max width = photo − 2 × 16 px, text wraps centred (UI-005) — reported to the architect | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `favourites-ghost-card-v2.md` that states what it supersedes.
