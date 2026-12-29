# UI specification register

This file lists which frozen UI specs and which of their requirement IDs are in force, and what superseded the rest. It is not a spec: the frozen files beside it never change, and this register is updated by the architect whenever a new spec, ADR or owner decision supersedes part of one (`AGENTS.md`, UI specifications). A brief names only IDs that are in force here.

How to read it:

- **In force**: no ID is superseded.
- **Partly superseded**: each listed ID is replaced in whole or in part by the document named next to it. Before using a listed ID, read that document's `Supersedes` line for it to see exactly which part is replaced. An ID that is not listed is in force unchanged.
- **Superseded**: nothing is in force except what the row names.
- A clause-level replacement ("only the sentence …") is summarized here. The exact wording is in the `Supersedes` section of the superseding spec, or in the named paragraph of [requirements.md](../requirements.md).

Cross-cutting replacements that apply to every spec written before them:

- **Fonts.** [ADR 0021](../decisions/0021-self-hosted-inter-and-lora.md) (issue #129): Inter and Lora replace every font family named in older specs.
- **Colour tokens and field borders.** [ADR 0020](../decisions/0020-redesign-color-tokens-and-field-borders.md) (issue #128): the 0.5.0 tokens replace the colour values of older specs. Field borders are on `--input`, and the colour parts of create-dish-v2-v2 UI-031…036 are replaced.
- **Dish types.** Issue #78 ([requirements.md](../requirements.md), Recipes): «Категории» reads «Тип блюда» everywhere, with the `Utensils` icon.

Updated 2026-12-28.

## Navigation and app shell

| Spec | Task | Status | Superseded IDs → by |
| --- | --- | --- | --- |
| [sidebar-desktop](sidebar-desktop.md) | #132 | Partly superseded | <ul><li>UI-054 (below `lg`) → [mobile-top-bar-sheet](mobile-top-bar-sheet.md), [mobile-bottom-bar](mobile-bottom-bar.md), [account-page](account-page.md) (#133)</li><li>UI-014, UI-021, UI-026, only for the «Группы» item → [groups-page](groups-page.md) UI-002, UI-003</li><li>UI-014 list and order, UI-021 active rule (adds `/favourites…`), UI-026 icon list (adds `heart`) → [favourites-page](favourites-page.md) UI-002, UI-003</li><li>UI-048 (all); UI-049 lifetime and dismissal clauses; the «Error toast design» resolved-row look and 3 s → [toasts](toasts.md) (#178)</li></ul> |
| [mobile-top-bar-sheet](mobile-top-bar-sheet.md) | #133 | Partly superseded | <ul><li>UI-011 «plain text» clause → [top-bar-title-scroll](top-bar-title-scroll.md)</li><li>UI-047 «title is not focusable» → [top-bar-title-scroll](top-bar-title-scroll.md)</li><li>UI-009 on recipe pages only → [recipe-page-0-5-0](recipe-page-0-5-0.md) UI-064</li><li>UI-033, UI-035, UI-041, only for the «Группы» item → [groups-page](groups-page.md) UI-003…005</li><li>UI-033 current rule (adds `/favourites…`), UI-035 phone list, UI-041 order of the «Рецепты» items only → [favourites-page](favourites-page.md) UI-003…005</li></ul> |
| [mobile-bottom-bar](mobile-bottom-bar.md) | #133 | Partly superseded | <ul><li>UI-002 path list → [groups-page](groups-page.md) UI-001, UI-006 and owner decision 2026-12-27 (#173): the bar is also shown on `/groups` and `/groups/:groupId` with no active tab, not on `/groups/:groupId/:recipeId` or its `/edit`</li><li>UI-002 path list: also `/favourites` with no active tab, not `/favourites/:id` or its `/edit` → [favourites-page](favourites-page.md) UI-006</li></ul> |
| [account-page](account-page.md) | #133 | In force | |
| [top-bar-title-scroll](top-bar-title-scroll.md) | #145 | Partly superseded | UI-012 «recipe section headings do not enter the bar» and its acceptance → [recipe-page-0-5-0](recipe-page-0-5-0.md) UI-064, UI-065 |
| [app-shell-margins](app-shell-margins.md) | #139 | Partly superseded | UI-002 → [app-shell-margins-v2](app-shell-margins-v2.md) UI-007 |
| [app-shell-margins-v2](app-shell-margins-v2.md) | #139 | In force | |
| [toasts](toasts.md) | #178, #210 | In force | One toast template for every notice (Success, Error, Info). Message texts and when a toast is shown stay with their owning specs. |

## Recipe lists and cards

| Spec | Task | Status | Superseded IDs → by |
| --- | --- | --- | --- |
| [recipe-card-0-5-0](recipe-card-0-5-0.md) | #138 | Partly superseded | <ul><li>UI-001 column count → [app-shell-margins-v2](app-shell-margins-v2.md) UI-008</li><li>UI-007 Details line, UI-009, UI-010, UI-011, UI-013 → [recipe-card-0-5-0-v2](recipe-card-0-5-0-v2.md) UI-035…039</li><li>UI-023, UI-026; the ⋯-on-own-recipes-only sentence of UI-008; the first sentence and «another user's recipe card has none» of UI-019; «width 200» and the placement sentence of UI-022 → [recipe-action-menu](recipe-action-menu.md) UI-003…005, UI-010, UI-012, UI-014, UI-015</li><li>UI-024 «weight 400», for the recipe ⋯ menu only; UI-028 hide text when the viewer is not the creator → [recipe-action-menu-v2](recipe-action-menu-v2.md) UI-025, UI-026</li><li>UI-016 mock-toggle behaviour and its Acceptance (role, `aria-pressed`, names, «does not navigate» stay) → [favourites-page](favourites-page.md) UI-025…029</li><li>UI-032 «(look unchanged in this task)»; the Scope exclusion and resolved-row clause on the Toast restyle → [toasts](toasts.md) (#178)</li></ul> |
| [recipe-card-0-5-0-v2](recipe-card-0-5-0-v2.md) | #146 | Partly superseded | UI-035 sentence on which body rows exist → [recipe-reactions](recipe-reactions.md) UI-012 |
| [favourites-page](favourites-page.md) | #157, #158 | Partly superseded | <ul><li>UI-036 text line only → [recipe-list-states](recipe-list-states.md) UI-003</li><li>UI-029 (all); UI-032 «silent toggle» clause and «no toast» in its Acceptance; UI-038 «(success, only on the «Избранное» list)»; the «♥ save behaviour» resolved-question clause → [favourites-page-v2](favourites-page-v2.md) UI-001…005 (owner, 2026-12-28: toasts on like and unlike everywhere)</li><li>Toolbar follows «Все рецепты» at implementation time (search, «Фильтры», sort, view switch with #71/#109). No-results copy unified by [recipe-list-states](recipe-list-states.md) (#206).</li><li>UI-018 (all) and the resolved-question row «Hidden or deleted recipes» → [favourites-ghost-card](favourites-ghost-card.md) (#202, ADR 0024). For ghost cards only (still in force for normal cards): UI-015 → UI-003…009, UI-017 → UI-004, UI-020 → UI-011…015, UI-023 → UI-016. The creator and approved administrators still read a hidden recipe, so for them it stays a normal card with the «Скрыт» badge (ADR 0023, ADR 0024)</li><li>UI-038 «unchanged (placement, timing, no ✕)»; resolved row «Toast look» → [toasts](toasts.md) (#178)</li></ul> |
| [favourites-page-v2](favourites-page-v2.md) | #158 | Partly superseded | UI-005 placement, lifetime, dismissal, «no queue, no stacking» and separate-ErrorToast clauses and its Acceptance; resolved row «Two quick successes» and the «toast look» part of the row before it → [toasts](toasts.md) (#178) |
| [favourites-ghost-card](favourites-ghost-card.md) | #201, #202 | In force | UI-023…026 (list rows) apply when the «Список» view is built (#204/#109). UI-005 label wrapping on narrow cards is an analyst default accepted by the architect. Group page ghosts: inherited with deltas by [group-ghost-card](group-ghost-card.md) (#155); «Избранное» unchanged. |
| [recipe-groups-dialog](recipe-groups-dialog.md) | #155, #164, #165 (design #172) | In force | Reading of UI-042 (architect, 2026-12-28): «it is skipped by nothing else» means a disabled option stays reachable with the arrow keys, as recipe-action-menu UI-014. Reading of UI-042 (architect, 2026-12-28, review): a full group that is already selected in the form stays enabled so it can be deselected; only selecting a full group is blocked. |
| [group-ghost-card](group-ghost-card.md) | #155 | In force | Inherits [favourites-ghost-card](favourites-ghost-card.md). |
| [recipe-action-menu](recipe-action-menu.md) | #203 | Partly superseded | UI-011 label weight; UI-018 Acceptance for an administrator on another user's card → [recipe-action-menu-v2](recipe-action-menu-v2.md) UI-025, UI-026. One ⋯ menu for the card, the list row and the recipe page; UI-022 (list row) applies with the «Список» view, #204. Reading of UI-008, UI-009 (architect, 2026-12-28): «no highlight» means no hover or pressed highlight, as in recipe-card-0-5-0 UI-025; a disabled item reached with the arrows (UI-014) keeps the `--accent` keyboard highlight as its focus indicator. UI-009 (all), its resolved-question row «Группы… in #203» and the first «Not covered» bullet → [recipe-groups-dialog](recipe-groups-dialog.md) UI-001…003 (#155). |
| [recipe-action-menu-v2](recipe-action-menu-v2.md) | #203 | In force | |
| [my-recipes-groups-filter](my-recipes-groups-filter.md) | #91 | Partly superseded | <ul><li>UI-011 (create route) → [requirements.md](../requirements.md), «Create a recipe from any page»</li><li>UI-011 empty-result clause and empty block, the «Empty result» resolved-question row; UI-012 «including when the list is empty»; UI-001 «or empty block» → [recipe-list-states](recipe-list-states.md) UI-001, UI-003…UI-005, UI-008, UI-009</li></ul> |
| [recipe-list-states](recipe-list-states.md) | #206 | In force | |

## Recipe groups

| Spec | Task | Status | Superseded IDs → by |
| --- | --- | --- | --- |
| [groups-page](groups-page.md) | #150 | Partly superseded | UI-008, UI-018, UI-019, UI-055, UI-064 → [groups-page-v2](groups-page-v2.md). Replaces [requirements.md](../requirements.md) GM-01…GM-09, GM-12 and the GM-10 copy (UI-062). Group colour stored per ADR 0014 amendment «group colours» (#173). Owner decisions 2026-12-27 (#173), not in the frozen files: a recipe opened from the group page lives at `/groups/:groupId/:recipeId` (editor `…/edit`) and returns to the group page; on those paths a missing group shows UI-056 instead of the recipe, a pending group read shows the group loading state and a failed one UI-057; the group page «Тип блюда» filter is not persisted between visits; bottom bar as noted for mobile-bottom-bar. Navigation order superseded by [favourites-page](favourites-page.md): UI-002 sidebar order → UI-002; UI-004 «directly after «Мои рецепты» and before «Случайный рецепт»» → UI-005; UI-005 phone sheet list → UI-004. Superseded: UI-064 «unchanged (top centre, no ✕, 3 s)» and «✕ … not implemented»; resolved row «Toast look» → [toasts](toasts.md) (#178) Group limit 20 → 100 in UI-007, UI-029, UI-030, UI-036, UI-038 → [recipe-groups-dialog](recipe-groups-dialog.md) UI-039, UI-040 (#164). Narrowed by [group-ghost-card](group-ghost-card.md): UI-010, UI-011, UI-043 counts exclude ghosts (UI-003); UI-052 listed recipes and order (UI-001, UI-002); UI-054 empty state only without cards and ghosts (UI-004) (#155). |
| [groups-page-v2](groups-page-v2.md) | #150 | Partly superseded | UI-055 (whole; search cases and the clear-both button dropped) → [recipe-list-states](recipe-list-states.md) UI-001, UI-003…UI-006; UI-064 «unchanged (top centre, no ✕, 3 s)» and «✕ … not implemented» → [toasts](toasts.md) (#178) UI-008, only «20 of 20» and «at 20 groups» → [recipe-groups-dialog](recipe-groups-dialog.md) UI-040 (#164). |

## Recipe page

| Spec | Task | Status | Superseded IDs → by |
| --- | --- | --- | --- |
| [recipe-page-0-5-0](recipe-page-0-5-0.md) | #147 | Partly superseded | <ul><li>Clauses of UI-026, UI-035, UI-036, UI-050, UI-072, and all of UI-038 → [recipe-page-0-5-0-v2](recipe-page-0-5-0-v2.md)</li><li>UI-002 content order; the «facts line → 16 → author row» step of UI-003 and UI-006 (only when reactions exist) → [recipe-reactions](recipe-reactions.md) UI-013</li><li>UI-047 (all); UI-051 fixed hint text and its Acceptance → [recipe-action-menu](recipe-action-menu.md) UI-002…006</li><li>UI-048 label weight, for the recipe ⋯ menu → [recipe-action-menu-v2](recipe-action-menu-v2.md) UI-025</li><li>UI-018 only the «behaves exactly like the card's mock favourite» clause → [favourites-page](favourites-page.md) UI-025…029</li><li>UI-052 «(phone/tablet: under the top bar)» and its toast-surface Details sentence; the Scope clause on the 0.5.0 Toast restyle → [toasts](toasts.md) (#178)</li></ul> |
| [recipe-page-0-5-0-v2](recipe-page-0-5-0-v2.md) | #147 | Partly superseded | UI-086 Tab sequence (chips between the back link and ♥; «Tab … focuses ♥» Acceptance only without reactions) → [recipe-reactions](recipe-reactions.md) UI-036; UI-084 only «through the same toast as «Ссылка скопирована»» (now an Error toast) → [toasts](toasts.md) UI-026 (#178) |
| [recipe-reactions](recipe-reactions.md) | #77 | Partly superseded | UI-017, UI-018, UI-019 → [recipe-action-menu](recipe-action-menu.md) UI-003, UI-004, UI-007; UI-033 look, lifetime and «no button» clauses; Components row «Error toast» → [toasts](toasts.md) (#178) |
| [recipe-page](recipe-page.md) | #70 | Partly superseded | <ul><li>UI-006, UI-008, UI-009 → [recipe-page-v2](recipe-page-v2.md)</li><li>UI-002, UI-003, UI-005, UI-007, UI-014, UI-016, parts of UI-001 and UI-012 → [recipe-page-0-5-0](recipe-page-0-5-0.md)</li><li>UI-011 (create route) → requirements.md, «Create a recipe from any page»</li><li>In force: UI-004, UI-010, UI-013, UI-015, the rest of UI-001 and UI-012</li><li>UI-010 only «Same SuccessToast look and behaviour as today» → [toasts](toasts.md) (#178)</li></ul> |
| [recipe-page-v2](recipe-page-v2.md) | #82 | Partly superseded | UI-017 «look of the control unchanged» clause → [recipe-page-0-5-0](recipe-page-0-5-0.md) UI-008, UI-009 |
| [recipe-context-menu](recipe-context-menu.md) | #69 | Partly superseded | <ul><li>UI-008, UI-004 item count → [recipe-context-menu-v2](recipe-context-menu-v2.md)</li><li>UI-001…010, UI-016, UI-017, the dialog look of UI-012 → [recipe-page-0-5-0](recipe-page-0-5-0.md)</li><li>In force: UI-011, UI-012 behaviour, UI-013, UI-014, UI-015, UI-018</li></ul> |
| [recipe-context-menu-v2](recipe-context-menu-v2.md) | #75 | Partly superseded | <ul><li>UI-019, UI-021, UI-027, UI-029 → [recipe-page-0-5-0](recipe-page-0-5-0.md)</li><li>Clauses of UI-024, UI-025 → [recipe-page-0-5-0](recipe-page-0-5-0.md)</li><li>UI-024 Details only «3 s» → [toasts](toasts.md) (#178)</li></ul> |
| [dish-detail-v2](dish-detail-v2.md) | #46 | Superseded | <ul><li>UI-001, UI-002, UI-005, the dialog parts of UI-017 → [recipe-page](recipe-page.md)</li><li>UI-011…013 → [recipe-context-menu](recipe-context-menu.md)</li><li>The rest → [recipe-page-0-5-0](recipe-page-0-5-0.md) (only what its UI-057 restates stays in force)</li></ul> |
| [dish-detail-v3-ingredient-columns](dish-detail-v3-ingredient-columns.md) | #76 | Partly superseded | UI-019…029 → [recipe-page-0-5-0](recipe-page-0-5-0.md) UI-028…031 |

## Recipe form (create and edit)

The 0.5.0 create-recipe wizard (epic #185) is defined by three specs: [create-recipe-wizard](create-recipe-wizard.md) (shell, «Основное», «Готово», validation, local draft, saving), [create-recipe-ingredients](create-recipe-ingredients.md) («Состав») and [create-recipe-steps](create-recipe-steps.md) («Шаги»). The wizard is built unrouted and replaces recipe creation in #195; editing moves to it in #197 (its edit mode is designed in #196). Until #195 ships, the current form keeps the create-dish chain below; after it, the IDs listed here are superseded **for creating a recipe only**, and they stay in force for editing until #197:

- → create-recipe-wizard: create-dish-v2 UI-001, 002, 004…012, 019…026, 029, 030; create-dish-v2-v2 UI-032, 034; create-dish-v2-v3 UI-040; create-dish-v2-v4 UI-051, 053…059, 061 («Успешно создано» becomes «Рецепт создан», wizard UI-054), 063; create-dish-v2-v5 UI-064…070, 072…074; recipe-groups UI-053…056, 060.
- → create-recipe-ingredients: create-dish-v2 UI-013…018; create-dish-v2-v2 UI-033, 035 (non-colour parts); create-dish-v2-v3 UI-038 (ingredient-name part), 041, 045; create-dish-v2-v6 UI-075…079.
- create-recipe-steps supersedes nothing (the old form has no steps).

Each later file of the chain replaces only the IDs, or the parts of them, that it names; the rows list them, and the exact wording is in each file's `Supersedes` lines.

| Spec | Task | Status | Superseded IDs → by |
| --- | --- | --- | --- |
| [create-recipe-wizard](create-recipe-wizard.md) | #186 | In force (unrouted until #195) | |
| [create-recipe-ingredients](create-recipe-ingredients.md) | #186 | In force (unrouted until #195), partly withdrawn | Withdrawn, not implemented (owner decision 2026-12-29: ingredients are added one at a time; #192 closed as not planned): UI-046…UI-054 («Вставить списком» panel, preview and group lines), the «Вставить списком» button and «or paste» clauses of UI-001, UI-002, UI-014, UI-018, UI-035, and the Components rows «Paste panel» and «Paste Preview Row». The parser IDs UI-040…UI-045 apply to Quick Entry only. |
| [create-recipe-steps](create-recipe-steps.md) | #186 | In force (unrouted until #195) | |
| [create-dish-v2](create-dish-v2.md) | #47 | Partly superseded | <ul><li>UI-007, UI-011, UI-014, UI-015, UI-029, OP-9 → [v2](create-dish-v2-v2.md)</li><li>UI-007, UI-008, UI-009, UI-010, UI-013, UI-014, UI-016, UI-019, UI-022, OP-8, OP-10 → [v3](create-dish-v2-v3.md)</li><li>UI-021, UI-024, UI-029 → [v4](create-dish-v2-v4.md)</li><li>UI-021, UI-023, UI-024 → [v5](create-dish-v2-v5.md)</li><li>UI-014, UI-015, UI-018, UI-029, OP-9 → [v6](create-dish-v2-v6.md)</li><li>UI-006, UI-011, UI-022, UI-029 → [recipe-groups](recipe-groups.md)</li><li>UI-003, UI-026 (create route) → requirements.md, «Create a recipe from any page»</li><li>UI-006, UI-009, UI-020, UI-029 → requirements.md, «Recipe form and recipe page clean-up» (CU-01…05)</li></ul> |
| [create-dish-v2-v2](create-dish-v2-v2.md) | #47 | Partly superseded | Colour parts of UI-031…036 → ADR 0020 (v3's header names v2, but no requirement of v3 replaces a v2 ID) |
| [create-dish-v2-v3](create-dish-v2-v3.md) | #47 | Partly superseded | UI-043 → requirements.md, CU-01…05 (v4's header names v3, but no requirement of v4 replaces a v3 ID) |
| [create-dish-v2-v4](create-dish-v2-v4.md) | #75 | Partly superseded | <ul><li>UI-052, UI-060, UI-062, the Notes estimate for 320 px → [create-dish-v2-v5](create-dish-v2-v5.md)</li><li>Scope line (create route) → requirements.md, «Create a recipe from any page»</li><li>UI-061 refined: «Рецепт сохранён, но фото не загружено» uses the Info tone → [toasts](toasts.md) UI-026 (#178)</li></ul> |
| [create-dish-v2-v5](create-dish-v2-v5.md) | #75 | Partly superseded | UI-071 and the scope line (create route) → requirements.md, «Create a recipe from any page» |
| [create-dish-v2-v6](create-dish-v2-v6.md) | #81 | In force | |
| [recipe-groups](recipe-groups.md) | #49 | Partly superseded | <ul><li>UI-061, UI-062, UI-063, and detail clauses of UI-058, UI-065, UI-066 → [recipe-page-0-5-0](recipe-page-0-5-0.md) UI-044 and [recipe-page-0-5-0-v2](recipe-page-0-5-0-v2.md) UI-085</li><li>UI-052, UI-065 → requirements.md, CU-01…05</li><li>Other form requirements stay in force</li></ul> UI-056 «selecting toggles» for a full group that does not hold the recipe → [recipe-groups-dialog](recipe-groups-dialog.md) UI-042 (#165); requirements.md GC-01, GC-02 (recipe form menu only) and GC-03 «stored number» → UI-041. |

## Other pages

| Spec | Task | Status | Superseded IDs → by |
| --- | --- | --- | --- |
| [news-v2](news-v2.md) | #61 | In force (colours and fonts per ADR 0020, ADR 0021) | |
| [login-register](login-register.md) | #181 | In force | UI-001…007 are the shared auth shell (also `AccountStatusPage`, `NotFoundPage`). Derived frames → Figma in #182. |
| [account-status](account-status.md) | #181 | In force | Uses the shell of login-register UI-001…007. Derived frames → Figma in #182. |
