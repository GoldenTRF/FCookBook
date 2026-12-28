# UI spec: «Избранное» page and the stored ♥

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: issue #158 (implementation), design issue #157
Source: Figma Desktop Bridge. File: FCookBook — Design System & App (vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация» (386:153158), section «14 · Избранное (Favourites Page)» 462:377619, behaviour caption 462:379916.
- Favourites / Desktop / Light: Default 462:377620, Removed Toast 462:377639, Loading 463:380885, Empty 463:381002, Error 463:381109
- Favourites / Mobile / Light: Default 462:377658, Removed Toast 462:377675, Menu Open 462:379504, Loading 463:381359, Empty 463:381243, Error 463:381705
- Favourites / Tablet / Light: Default 463:379977, Menu Open 463:380524
- Favourite ♥ — States (board) 463:381792, failed-save group 463:381983
- Dark twins: Desktop 463:382154, 463:382831, 463:383525, 463:383778, 463:383930; Mobile 463:384134, 463:384739, 463:385280, 463:385958, 463:386102, 463:386192; Tablet 463:386320, 463:386912; board 463:387599
- Components: Sidebar 343:169159 (Active=Favourites), Mobile Menu Sheet 343:169484 (Current=Favourites), State Block 371:26525 (Kind=Empty 371:26453, Kind=No results 371:26472), Page Header 371:26626
Version/last modified: unknown (read 2026-12-28).

Supersedes (all other clauses of these IDs stay in force):
- sidebar-desktop.md UI-014: the item list and order of the primary group → UI-002. Together with it, groups-page.md UI-002 (the order it states) → UI-002.
- sidebar-desktop.md UI-021: the active rule gains `/favourites` and `/favourites/…` → UI-003.
- sidebar-desktop.md UI-026: the icon list gains «Избранное» `heart` → UI-002.
- mobile-top-bar-sheet.md UI-033: the current rule gains `/favourites` and `/favourites/…` → UI-003.
- mobile-top-bar-sheet.md UI-035, and groups-page.md UI-005: the phone sheet item list → UI-004.
- mobile-top-bar-sheet.md UI-041, only the order of the items above «Случайный рецепт» and «Случайный рецепт» itself; and groups-page.md UI-004, only «sits directly after «Мои рецепты» and before «Случайный рецепт»» → UI-005. Everything else of UI-041 (padding, label, pinned bottom items, account button) stays.
- mobile-bottom-bar.md UI-002 path list (as already extended by groups-page UI-006 and the 2026-12-27 owner decision for `/groups`): it also shows on `/favourites` → UI-006.
- recipe-card-0-5-0.md UI-016: the mock behaviour (starts off on every render, flips only local state, sends no request, stores nothing) and its Acceptance → UI-025 … UI-029. The toggle role, `aria-pressed`, the accessible names and «does not navigate» stay.
- recipe-page-0-5-0.md UI-018: only the clause «that behaves exactly like the card's mock favourite (… local state only, starts off on every render of the page, no request, nothing stored, no navigation)» → UI-025 … UI-029. The names «Добавить в избранное» / «Убрать из избранного», `aria-pressed`, «no navigation» and the ⋯ semantics stay.

## Scope

Covers, on phone (< 768 px), tablet (768–1023 px) and desktop (≥ 1024 px), light and dark: the route `/favourites` and the recipe routes under it; the navigation entries for «Избранное»; the page header, toolbar, recipe list and its loading, empty, no results and error states; removing a recipe from the page with the ♥; the ♥ on recipe cards and on the recipe page turning from a mock into a stored, per-user toggle, with its pending and failure behaviour everywhere.

Not covered: the 0.5.0 list toolbar (search, «Фильтры» sheet, sort «Новые / По алфавиту / Быстрые», grid/list view switch; issues #71, #109), drawn as reference only; the 0.5.0 toast look with ✕ (#178); showing a favourite whose recipe was hidden or deleted by its author (#201); unifying empty and no-results copy across pages (#206); the data and service contract for storing favourites (a service task this spec depends on). Observable UI only.

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| RecipeCard | REUSE | src/components/recipes/RecipeCard.tsx |
| RecipeCardGrid | REUSE | src/components/recipes/RecipeCardGrid.tsx |
| CategoryFilterSelect («Тип блюда») | REUSE | src/components/recipes/RecipePickers.tsx |
| SuccessToast / ErrorToast | REUSE | src/components/recipes/SuccessToast.tsx, unchanged |
| GroupStateBlock / GroupLoadError | REUSE | src/components/groups/GroupStateBlock.tsx |
| Skeleton | REUSE | src/components/common/Skeleton.tsx |
| Nav items | REUSE | src/components/common/nav-items.tsx (`NavItemLink`) |
| Navigation lists and current-path rules | EXTEND | src/components/common/navigation (item order, `/favourites` rule) |
| DesktopSidebar | EXTEND | src/components/common/DesktopSidebar.tsx: «Избранное» item, new order |
| MobileMenu (☰ sheet) | EXTEND | src/components/common/MobileMenu.tsx: «Избранное» on phone and tablet, tablet order |
| MobileBottomBar | EXTEND | src/components/common/MobileBottomBar.tsx: shown on `/favourites` |
| Card ♥ (`FavouriteButton`) | EXTEND | src/components/recipes/recipe-card-parts.tsx: stored state, pending, failure |
| Recipe page ♥ (`FavouriteToggle`) | EXTEND | src/components/recipes/RecipeAuthorRow.tsx: same |
| FavouritesPage | NEW | src/pages |

## Requirements

### Navigation and routes — Frames: Sidebar Active=Favourites (343:169159, in 462:377620), Menu Open 462:379504, Tablet Menu Open 463:380524, Mobile Default 462:377658 (Bottom Bar Active=None); caption 462:379916 item 4; applies to: both

#### UI-001 Routes
«Избранное» is at `/favourites`; a recipe opened from it at `/favourites/:id` and its editor at `/favourites/:id/edit`, all inside the app shell for approved users (same shell as «Мои рецепты»).
Acceptance: each path renders inside the shell; `/favourites/<id>` renders the recipe page.

#### UI-002 Sidebar primary group
Outside the admin area the desktop sidebar's primary group is, in order: label «Рецепты»; «Избранное» → `/favourites` with Lucide `heart`; «Мои рецепты» → `/my-recipes`; «Группы» → `/groups`; «Все рецепты» → `/recipes`; «Случайный рецепт» (disabled, «Скоро»). «Новости» stays pinned at the bottom. Icons are decorative (`aria-hidden`); items use the existing nav item look and states.
Frame / applies to: Sidebar Active=Favourites (463:390512); desktop
Acceptance: the links of the group, read in DOM order, are exactly the five labels above.

#### UI-003 Current item
«Избранное» is the current item (`aria-current="page"`, active look) on `/favourites` and on any `/favourites/…`, in the sidebar and in the ☰ sheet; no other item is current there.
Acceptance: tests for `/favourites`, `/favourites/abc`, `/favourites/abc/edit` (current = «Избранное») and `/recipes` (current ≠ «Избранное»).

#### UI-004 Phone ☰ sheet
Outside the admin area the phone sheet contains, from the top: «Избранное» → `/favourites` (Lucide `heart`); «Группы» → `/groups`; «Новости» → `/news`; «Администрирование» → `/admin` for approved administrators only; then the account button.
Frame / applies to: Menu Open 462:379504; phone
Acceptance: item order as stated for a user and for an administrator.

#### UI-005 Tablet ☰ sheet order
In the tablet sheet (mobile-top-bar-sheet UI-041) the items under the label «Рецепты» are, in order: «Избранное» → `/favourites` (Lucide `heart`), «Мои рецепты», «Группы», «Все рецепты», «Случайный рецепт». The rest of UI-041 is unchanged. The tablet variant of the Mobile Menu Sheet component in Figma (463:390348) is not followed where it differs.
Frame / applies to: Tablet Menu Open 463:380524; tablet

#### UI-006 Bottom bar
The bottom bar is unchanged (no «Избранное» item). It is shown on `/favourites` with none of its items current, and not shown on `/favourites/:id` or `/favourites/:id/edit`.
Frame / applies to: Bottom Bar Active=None in 462:377658; phone, tablet (wherever the bar is shown today)
Acceptance: on `/favourites` the bar is present and no tab has `aria-current`; on `/favourites/<id>` the bar is absent.

#### UI-007 Top bar title
Below 1024 px the top bar title behaves as on the other list pages (top-bar-title-scroll), with the page H1 «Избранное» as its text.
Frame / applies to: Tablet Default 463:379977 (Top Bar Title «Избранное»); phone, tablet

### Page header and layout — Frames: Desktop Default 462:377620, Mobile Default 462:377658, Tablet Default 463:379977; component Page Header 371:26626 (Size=Desktop / Mobile, Show Back = false, Title Action = None); applies to: both

#### UI-008 H1
The page has the H1 «Избранное» in the Page Header style used by the group page (groups-page UI-007: Lora semibold `--foreground`, 30/37.5 with −0.75 px letter spacing from 1024 px, 24/32 below). There is no back link above it and no action buttons beside it; the grid/list switch drawn in the Actions slot is reference only (#109).
Acceptance: `getByRole('heading', { level: 1, name: 'Избранное' })`; no link before it in the main content.

#### UI-009 Recipe count
Under the H1 the description «<N> рецептов» with Russian plural forms («1 рецепт», «3 рецепта», «5 рецептов», «21 рецепт»), Inter 14/20 `--muted-foreground`, 8 px (`space/8`) below the title row from 1024 px and 4 px (`space/4`) below 1024 px. N is the number of recipes in the user's «Избранное», regardless of the «Тип блюда» filter.
Acceptance: 12 favourites → «12 рецептов»; with a filter showing 2 of them the text stays «12 рецептов».

#### UI-010 Vertical rhythm
Header, toolbar and list (or state block) are stacked with 24 px (`space/24`) between them from 1024 px and 16 px (`space/16`) below 1024 px. Page padding follows app-shell-margins-v2.
Frame / applies to: Main 462:377622 (gap 24), 462:377660 and 463:379979 (gap 16); both

### Toolbar — Frames: Toolbar 462:377624, 462:377662 (reference for the 0.5.0 controls); owner decision 2026-12-28; applies to: both

#### UI-011 «Тип блюда» filter
Below the header «Избранное» shows the same list toolbar that «Все рецепты» shows at the time of implementation. Today this is only the «Тип блюда» filter, with the same width rules as on «Все рецепты» (full width below 640 px, a quarter of the list width from 640 px); it filters only the recipes in «Избранное». There is no «Группы» filter. Search, the «Фильтры» sheet, sort and the view switch drawn in the frames arrive with #71 and #109; when sort arrives, «Новые» on this page means date added to «Избранное».
Acceptance: the page has a «Тип блюда» filter and no «Группы» filter; selecting a type narrows the list to favourites of that type.

#### UI-012 Stored filter selection
The «Тип блюда» selection on «Избранное» is stored per user in the same way as on «Все рецепты», under its own name: it survives leaving and returning to the page and a reload, and it is independent of the selections on «Все рецепты», «Мои рецепты» and the group page.
Acceptance: select «Супы» on `/favourites`, open `/recipes` → its filter is unaffected; return to `/favourites` → «Супы» is still selected.

#### UI-013 Toolbar visibility by state
The toolbar is shown in the default, no results, loading and error states and is not shown in the empty state (UI-035).
Frame / applies to: Loading 463:380885, Error 463:381109 / 463:381705, Empty 463:381002 / 463:381243; both

### Recipe list — Frames: Desktop Default 462:377620, Mobile Default 462:377658, Tablet Default 463:379977; caption 462:379916 items 1, 2; applies to: both

#### UI-014 Order
The list shows the recipes in the user's «Избранное» ordered by the date they were added to it, the most recently added first.
Acceptance: liking A, then B, then C → the page lists C, B, A.

#### UI-015 Cards and grid
The recipes are shown with the same RecipeCard, card body and RecipeCardGrid columns and gaps as on «Все рецепты» (24 px gaps from 1024 px in 462:377629, 16 px on phones in 462:377665). The list contains the user's own recipes and other users' recipes alike.
Acceptance: cards render with the same component and columns as on `/recipes` at 390, 834, 1440 px.

#### UI-016 ♥ on every card
Every card on «Избранное» shows its ♥ on (`aria-pressed="true"`, accessible name «Убрать из избранного: <название>»).
Frame / applies to: Recipe Card instances Favourite=On in 462:377629; both

#### UI-017 Card link and ⋯
A card opens its recipe at `/favourites/:id`. The card ⋯ is the unified recipe menu with its items by role (recipe-action-menu, recipe-action-menu-v2), and its actions behave as on the other lists.
Acceptance: clicking a card title navigates to `/favourites/<id>`.

#### UI-018 Recipes not available
A recipe hidden or deleted by its author is not listed and is not counted; no placeholder card or «Скрыт» badge appears for it (#201).

#### UI-019 No like counts
No card, page or list shows how many users liked a recipe; whether a recipe is in «Избранное» is shown only to the user who marked it.

### Removing from «Избранное» on the page — Frames: Removed Toast 462:377639 / 462:377675, board failed-save group 463:381983; caption items 3, 6; applies to: both

#### UI-020 Immediate removal
Turning a card's ♥ off on «Избранное» removes that card from the list at once, the following cards move up into its place, and the count (UI-009) decreases by 1 at once; the save runs in the background.
Acceptance: with a pending save, after the click the card is gone and the count is N − 1.

#### UI-021 Success toast
When that save succeeds, the success toast «Рецепт убран из «Избранного»» appears (existing SuccessToast). No «Отменить» action.
Acceptance: mocked success → toast text exact.

#### UI-022 Failure
When that save fails, the card returns to its previous position in the list with ♥ on, the count is restored, the success toast does not appear, and the error toast «Не удалось обновить «Избранное»» appears (existing ErrorToast).
Acceptance: mocked failure → the card is back at its index, count N, error toast text exact, no success toast.

#### UI-023 Focus after removal
When the removed card's ♥ had keyboard focus, focus moves to the ♥ of the card that took its place (the previous card's ♥ when the removed card was last), and to the page H1 when no card remains; this follows the card-removal focus rule of recipe-action-menu (resolved question «After «Удалить» from a card»). A failed save does not move focus.
Acceptance: Tab to the second card's ♥, press Space → focus is on the ♥ of the card now second.

#### UI-024 Last card
Removing the last recipe of «Избранное» shows the empty state (UI-035); removing the last recipe that matches the «Тип блюда» filter shows the no results state (UI-036).

### ♥ toggle on all pages — Frames: board 463:381792 (card on photo, card without photo, recipe page Size=Desktop / Mobile), failed-save group 463:381983; caption items 3, 6; applies to: both

#### UI-025 Stored state
The ♥ on every recipe card (all lists, including «Все рецепты», «Мои рецепты», the group page and «Избранное») and on the recipe page shows whether the recipe is in the current user's «Избранное», and toggling it adds the recipe to or removes it from «Избранное» for that user only. The accessible names stay: card «В избранное: <название>» / «Убрать из избранного: <название>»; recipe page «Добавить в избранное» / «Убрать из избранного». The ♥ never navigates.
Acceptance: like a recipe on `/recipes`, reload → its ♥ is on, and it is listed on `/favourites`.

#### UI-026 Immediate state
On activation (click, Enter, Space) the ♥ shows its new state at once (`aria-pressed` and name flip) while the save runs in the background.
Acceptance: with a pending save, `aria-pressed` has already changed.

#### UI-027 Pending taps
While a save of a ♥ is in flight, further activations of that ♥ are ignored: no request is sent, its state does not change, and it shows no disabled, busy or spinner look. Other ♥ buttons stay usable.
Acceptance: two clicks during one pending save → one request, `aria-pressed` changed once, no `disabled` attribute.

#### UI-028 Save failure
When a save fails, the ♥ returns to its previous state and the error toast «Не удалось обновить «Избранное»» appears (existing ErrorToast), on every page that has a ♥.
Frame / applies to: failed-save group 463:381983; both
Acceptance: mocked failure on `/recipes` and on a recipe page → ♥ reverted, error toast text exact.

#### UI-029 Silent success elsewhere
A successful toggle outside the «Избранное» list (other lists and every recipe page, including `/favourites/:id`) shows no toast.
Acceptance: mocked success on `/recipes` → no toast.

#### UI-030 Look unchanged
The ♥ keeps its current look and states on cards and on the recipe page (off/on × default, hover, pressed, focus as on the board); only its behaviour changes.

### Recipe page opened from «Избранное» — Frames: none beyond the routes (owner decision 2026-12-28); recipe page per recipe-page-0-5-0; applies to: both

#### UI-031 Back link and ways out
On `/favourites/:id` the back link reads «Избранное» and returns to `/favourites`; editing opens `/favourites/:id/edit`; saving, cancelling and deleting leave and return as they do for a recipe opened from «Все рецепты».
Acceptance: `getByRole('link', { name: 'Избранное' })` on `/favourites/<id>` leads to `/favourites`.

#### UI-032 Unliking on that recipe page
Turning the ♥ off on `/favourites/:id` is a silent toggle (UI-029); on returning to `/favourites` the recipe is no longer listed. Turning it on again before returning keeps it listed.
Acceptance: unlike on `/favourites/<id>`, use the back link → the card is absent and the count decreased by 1; no toast at any point.

### States — Frames: Loading 463:380885 / 463:381359, Empty 463:381002 / 463:381243, Error 463:381109 / 463:381705; component State Block 371:26525; applies to: both

#### UI-033 State block
The empty, no results and error states use the centred state block of the group page states (GroupStateBlock, GroupLoadError): icon, title Inter 16/24 semibold `--foreground`, text 14/20 `--muted-foreground` centred, then the action, buttons 44 px high below 768 px and 40 px from 768 px, padding 0 16 (`space/16`), radius 5 (`--radius-control`), label 14/20 weight 500. Icons in the blocks are decorative (`aria-hidden`). The block's title is an h2 under the page H1.

#### UI-034 Loading
While «Избранное» loads: the H1 is shown; the count is a skeleton bar; the toolbar is shown; the list shows recipe card skeletons in the card grid; skeletons use `--muted`; no card link exists.
Frame / applies to: Loading 463:380885 / 463:381359; both
Acceptance: during a pending read, no card links render and the H1 «Избранное» exists.

#### UI-035 Empty
When «Избранное» has no recipes: the H1 without the count; no toolbar; the state block with Lucide `heart` 24 px in `--icon`, the title «В «Избранном» пока пусто», the text «Отмечайте рецепты сердечком на карточке или на странице рецепта — они появятся здесь.» and a primary button (`--primary`, `--primary-foreground`) with a leading Lucide `compass` 16 px and the label «Все рецепты», linking to `/recipes`.
Frame / applies to: Empty 463:381002 / 463:381243 (State Block 463:381040); both
Acceptance: copy exact; no «Тип блюда» filter; no count text; the button navigates to `/recipes`.

#### UI-036 No results
When «Избранное» has recipes but none matches the «Тип блюда» filter: the header with the full count and the toolbar stay; the state block shows Lucide `search-x` 24 px in `--icon`, the title «Ничего не найдено», the text «В «Избранном» нет рецептов по выбранным фильтрам.» and an outline button (`--card`, border `--input`, `--foreground`) «Сбросить фильтры», which clears the dish-type selection and shows the full list.
Frame / applies to: State Block Kind=No results 371:26472; both
Acceptance: copy exact; «Сбросить фильтры» empties the filter and all favourites render.

#### UI-037 Error
When the read fails: the H1 without the count; the toolbar stays; the error block (GroupLoadError) with the title «Не удалось загрузить «Избранное»», the text «Проверьте подключение к интернету и попробуйте ещё раз.» and the outline button «Повторить», which reads «Избранное» again; the block has `role="alert"`.
Frame / applies to: Error 463:381109 / 463:381705; both
Acceptance: mocked failure → texts exact, no count; «Повторить» triggers one new read; success then shows the list.

### Shared — Frames: all frames of section 14, light and dark rows; applies to: both

#### UI-038 Toasts
All toasts of this spec use the existing SuccessToast and ErrorToast unchanged (placement, timing, no ✕): «Рецепт убран из «Избранного»» (success, only on the «Избранное» list); «Не удалось обновить «Избранное»» (error, on any page). The ✕ and toast look drawn in the frames come with #178.

#### UI-039 Dark theme
Every colour on the page and on the ♥ resolves through the semantic tokens of the table below, so the dark frames are reproduced by switching the theme; no colour is hard-coded.
Acceptance: in `.dark` the page background is `--background` dark (#1E1C19) and the H1 `--foreground` dark.

#### UI-040 Touch targets and keyboard
On phones every control added by this spec (state block buttons, nav items, ♥) has at least a 44 × 44 target. All controls are reachable with Tab in visual order: header, toolbar, then cards in list order.

#### UI-041 «Любимые» group unrelated
The default group «Любимые» is not connected with «Избранное»: liking a recipe does not add it to any group, and changing a group's recipes does not change «Избранное».
Acceptance: liking a recipe leaves the recipe count of «Любимые» unchanged.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #F9F4EB page (dark #1E1C19) | --background | MAPPED |
| #F4EEE3 sidebar, top bar | --sidebar | MAPPED |
| #2F2A22 H1, state title, outline label | --foreground | MAPPED |
| #675F53 count, state text | --muted-foreground | MAPPED |
| #857B6D state icons (heart, search-x) | --icon | MAPPED |
| #857B6D outline button border | --input | MAPPED |
| #FFFCF7 outline button fill | --card | MAPPED |
| #FFFCF7 bottom bar | --popover | MAPPED |
| #21852B primary button | --primary | MAPPED |
| #FFFCF7 primary button label | --primary-foreground | MAPPED |
| error icon | --destructive | MAPPED |
| skeleton blocks | --muted | MAPPED |
| gaps 4 / 8 / 16 / 24, padding 16 / 24 / 32 | space/4 … space/32 (Tailwind 1, 2, 4, 6, 8) | MAPPED |
| radius 5 buttons | --radius-control | MAPPED |
| dark frames: fills from «Colors — Dark» with the same names | same tokens, `.dark` | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Name and route | «Избранное» everywhere; `/favourites`, recipe `/favourites/:id`, editor `/favourites/:id/edit` (UI-001, UI-031) | 2026-12-28 |
| Toolbar | Same toolbar as «Все рецепты» at implementation time: today only «Тип блюда», stored separately; sort «Новые» = date added when #71/#109 arrive (UI-011, UI-012) | 2026-12-28 |
| Order | By date added, newest first (UI-014) | 2026-12-28 |
| Count | «N рецептов» built now, full number even when filtered (UI-009) | 2026-12-28 |
| No results copy | «Ничего не найдено» / «В «Избранном» нет рецептов по выбранным фильтрам.» / «Сбросить фильтры»; unification later (#206) (UI-036) | 2026-12-28 |
| Empty and error | As UI-035, UI-037; error reuses GroupLoadError | 2026-12-28 |
| Hidden or deleted recipes | Disappear without a state; display later (#201) (UI-018) | 2026-12-28 |
| Likes visibility | Personal, no counts (UI-019) | 2026-12-28 |
| ♥ save behaviour | Immediate state, background save, pending taps ignored without visual change, revert + error toast on failure; success toast only when removing on «Избранное» (UI-020 … UI-029) | 2026-12-28 |
| Toast look | Existing SuccessToast/ErrorToast; ✕ and 0.5.0 look with #178 (UI-038) | 2026-12-28 |
| Accessible names | Unchanged (UI-025) | 2026-12-28 |
| Navigation | Sidebar and tablet sheet order; phone sheet «Избранное», «Группы», «Новости»; bottom bar unchanged, shown on `/favourites` with no active tab, not on recipe pages (UI-002 … UI-006) | 2026-12-28 |
| Unlike on `/favourites/:id` | Silent; card gone on return (UI-032) | 2026-12-28 |
| «Любимые» group | Unrelated (UI-041) | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `favourites-page-v2.md` that states what it supersedes.
