# UI spec: empty and «Ничего не найдено» states on recipe lists

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: issue #206
Source: Figma Desktop Bridge. File: FCookBook — Design System & App (vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация», section «17 · Пустые состояния и «ничего не найдено» на списках (List States)» 470:405289. Frames: Правила #206 470:405790; Recipes All / Desktop / Light / Empty 470:405290 (State Block 470:405295); Recipes All / Mobile / Light / Empty 470:405382 (470:405387); Recipes Mine / Desktop / Light / Empty 470:405450 (470:405455); Recipes Mine / Mobile / Light / Empty 470:405539; Recipes All / Desktop / Light / No Results 470:405574 (470:405587); Recipes All / Mobile / Light / No Results 470:405590. Component: State Block 371:26525 (Kind=Empty 371:26453, Kind=No results 371:26472). Version/last modified: unknown.
Inherits: everything not stated here is unchanged: the Figma section «04 · Все и Мои рецепты» 371:32421 (from which the frames were cloned) as already implemented, and the specs in force for each page ([docs/ui-specs/README.md](README.md)). The state block look is favourites-page.md UI-033.
Supersedes (all other clauses of these IDs stay in force):
- favourites-page.md UI-036: only the text line «В «Избранном» нет рецептов по выбранным фильтрам.» → UI-003. Its behaviour, icon, title, button and Acceptance (except the copy) stay.
- groups-page-v2.md UI-055: whole → UI-001, UI-003…UI-006. The filters-only case becomes the shared block; the search-only and search-and-filters cases and the button that clears both are dropped (owner, 2026-12-28: the reset clears only the filters; search copy is left to #71/#109).
- my-recipes-groups-filter.md UI-011: the clause that a filter yielding no recipes shows the empty block → UI-001, UI-003…UI-005 (No results); the empty block it names for an empty list («У вас пока нет рецептов» + «Добавить рецепт») → UI-008, UI-009. The resolved-question row «Empty result» of that file goes with it.
- my-recipes-groups-filter.md UI-012: only «including when the list is empty» → UI-009 (no filters while the list is empty). Its loading and read-error clauses stay.
- my-recipes-groups-filter.md UI-001: only «or empty block» in «the recipe content (grid or empty block)» → UI-009.
- requirements.md, issue #93 bullet: only the sentence «An empty result shows the page's usual empty state under the visible filters.» → UI-001, UI-003…UI-005 (a filtered-out list shows No results; an empty list shows no filters, UI-009).

## Scope

Covers two states on four recipe lists, mobile and desktop, light and dark (dark follows the tokens; the board draws light only, frame 470:405790):
- **No results**: the page has at least one recipe, but none matches the active filters. Filters: «Тип блюда» and «Группы» on «Мои рецепты» (`/my-recipes`); «Тип блюда» on «Все рецепты» (`/recipes`), «Избранное» (`/favourites`) and the group page (`/groups/:groupId`).
- **Empty**: the page has no recipes at all. New content for «Все рецепты» and «Мои рецепты»; «Избранное» and the group page keep theirs.

Not covered: the groups list (`/groups`); loading and read-error states (unchanged); a search query and its no-results copy (#71, #109); the toolbar of section 04 (search field, «Фильтры» button, view switch, active-filter chips with «Сбросить») and the header count «24 рецепта» on «Все рецепты», which the No Results frames carry over from section 04 but are not part of this task (see UI-005).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| State block (GroupStateBlock, `groupStateTitleClass`) | REUSE | src/components/groups/GroupStateBlock.tsx |
| Button (default and outline variants) | REUSE | src/components/ui/button.tsx |
| Create-recipe dialog opener | REUSE | src/components/recipes/CreateRecipeProvider.tsx via `useCreateRecipe` (as the current My Recipes «Добавить рецепт») |
| Lucide icons `BookOpen`, `SearchX`, `Plus` | REUSE | lucide-react |
| «Все рецепты» / «Мои рецепты» page | EXTEND | src/pages/recipes/RecipesPage.tsx: plain paragraph → state block; No results state is missing |
| Group page | EXTEND | src/pages/groups/GroupPage.tsx: No results is a plain paragraph and button, not the state block |
| «Избранное» page | EXTEND | src/pages/favourites/FavouritesPage.tsx: No results text line only |

## Requirements

### State selection — Frames: 470:405290, 470:405574 and their mobile twins; applies to: both

#### UI-001 Which state shows
On each of the four pages, after a successful read: if the page has no recipes, the Empty state shows; if it has recipes and the active filters leave none, the No results state shows; otherwise the list shows. Loading and read-error states are unchanged and take precedence.
Acceptance: with recipes and a filter matching none → «Ничего не найдено» is shown and the page's empty title is not; with no recipes → the empty title is shown and «Ничего не найдено» is not.

#### UI-002 Shared block
Both states on all four pages use the same centred state block as «Избранное» (favourites-page.md UI-033): icon 24 px in `--icon`, decorative (`aria-hidden`); title Inter 16/24 semibold `--foreground` as an h2 under the page H1; text Inter 14/20 regular `--muted-foreground`, centred; then one button, 44 px high below 768 px and 40 px from 768 px, padding 0 16, radius `--radius-control`, label Inter 14/20 weight 500. Below the header (and the filters, when shown) on desktop and mobile alike.
Acceptance: on each page the state's title is a level-2 heading and its icon is hidden from assistive technology.

### No results — Frames: No Results 470:405574 (block 470:405587), 470:405590; State Block Kind=No results 371:26472; applies to: both

#### UI-003 No results content
The block shows Lucide `search-x`, the title «Ничего не найдено», the text «Нет рецептов по выбранным фильтрам.» and an outline button (`--card` fill, 1 px `--input` border, `--foreground` label, no icon) «Сбросить фильтры». The copy is identical on all four pages and names no page or group.
Acceptance: on `/recipes`, `/my-recipes`, `/favourites` and `/groups/:groupId` the texts are exact; the group name does not appear in the block.

#### UI-004 «Сбросить фильтры»
Activating the button empties every filter selection of the page («Тип блюда» and «Группы» on «Мои рецепты»; «Тип блюда» on the others), exactly as if the user had deselected every option, and the full list renders. It clears nothing else; a search query (once #71/#109 add one) is never cleared by it.
Acceptance: on «Мои рецепты» with both filters set and no match, the button leaves both filters with no selection and all the user's recipes render; on the other pages the «Тип блюда» selection is empty and all recipes render.

#### UI-005 Header and filters stay
While No results shows, the page header and the filter controls stay visible and usable. Where the page header shows a recipe count («Избранное», the group page), it stays the full, unfiltered count (for example «24 рецепта», never «0 из 24»); the header looks the same as without filters (frame 470:405790, rule 3). «Все рецепты» and «Мои рецепты» get no header count from this spec.
Acceptance: on «Избранное» and the group page the count text is unchanged before and after a filter that matches nothing; on `/recipes` and `/my-recipes` no count text is added.

#### UI-006 Group page uses the shared block
The group page No results is the block of UI-003 (centred, with icon and title), replacing the left-aligned paragraph and button.
Acceptance: on `/groups/:groupId` with recipes and a «Тип блюда» filter matching none, an h2 «Ничего не найдено» and the button «Сбросить фильтры» render.

### Empty — Frames: All Empty 470:405290 (block 470:405295), 470:405382 (block 470:405387); Mine Empty 470:405450 (block 470:405455), 470:405539; State Block Kind=Empty 371:26453; applies to: both

#### UI-007 «Все рецепты» empty
The block shows Lucide `book-open`, the title «Пока нет рецептов», the text «Добавьте первый рецепт — его увидят все участники.» and a primary button (`--primary` fill, `--primary-foreground` label) with a leading Lucide `plus` 16 px and the label «Добавить рецепт». The button opens the create-recipe dialog, as the current «Мои рецепты» button does.
Acceptance: copy exact; the button's accessible name is «Добавить рецепт», it has `aria-haspopup="dialog"`, and activating it opens the create-recipe dialog.

#### UI-008 «Мои рецепты» empty
As UI-007, with the title «У вас пока нет рецептов» and the text «Рецепты, которые вы добавите, появятся здесь.».
Acceptance: copy exact; the button opens the create-recipe dialog.

#### UI-009 Empty layout on «Все рецепты» and «Мои рецепты»
In the Empty state the header shows only the H1 (no count) and no filter controls are rendered (no «Тип блюда», no «Группы»); the block follows the header.
Acceptance: on `/recipes` and `/my-recipes` with no recipes, no filter trigger is in the document.

#### UI-010 «Избранное» and group page empty unchanged
The Empty states of «Избранное» (favourites-page.md UI-035) and of the group page (groups-page.md UI-054, as implemented) do not change.
Acceptance: their existing copy, icon and button target are unchanged.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #857B6D icon stroke (Light) | --icon | MAPPED |
| #2F2A22 title, outline label | --foreground | MAPPED |
| #675F53 text | --muted-foreground | MAPPED |
| #21852B primary button fill | --primary | MAPPED |
| #FFFCF7 primary label | --primary-foreground | MAPPED |
| #FFFCF7 outline button fill | --card | MAPPED |
| #857B6D outline button border | --input | MAPPED |
| radius 5 (`radius/5`) | --radius-control | MAPPED |
| block: padding 48/24, gap 8, action row padding-top 8, width 480 desktop / full width mobile | as the existing state block per favourites-page.md UI-033 | MAPPED (inherited) |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Pages in scope | «Все рецепты», «Мои рецепты», «Избранное», group page; not `/groups` | 2026-12-28 |
| No results copy | One neutral block on all pages: «Ничего не найдено», «Нет рецептов по выбранным фильтрам.», «Сбросить фильтры» (UI-003) | 2026-12-28 |
| What the reset clears | Only the filters, never a search query; search no-results copy left to #71/#109 (UI-004) | 2026-12-28 |
| Count while filtered | The full count where the header shows one (UI-005) | 2026-12-28 |
| Empty structure and buttons | Icon, title, hint, one primary button by page meaning; All/Mine copy variant A; «Избранное» and group page unchanged (UI-007…UI-010) | 2026-12-28 |
| Header count on «Все/Мои рецепты» | Not added by this task; the count and section-04 toolbar in the No Results frames are inherited from section 04, the board states the header does not change (UI-005) | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-list-states-v2.md` that states what it supersedes.
