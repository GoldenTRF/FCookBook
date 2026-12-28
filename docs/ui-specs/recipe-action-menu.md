# UI spec: Unified recipe ⋯ menu (cards, list rows, recipe page)

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: GitHub issue #203 «Unified recipe ⋯ menu on cards, list rows and the recipe page» (design issue #177, closed); owner decisions 2026-12-27 and 2026-12-28 as given in the architect's brief
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2, read-only). File: «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX). Page `0.5.0 — Реализация`, section «13 · Единое меню рецепта (Recipe Action Menu)» 461:361988: Caption — Единое меню ⋯ рецепта 461:367021 (rules, authoritative for behaviour together with the owner decisions); board Recipe Action Menu / Variants 461:367950. Component set `Recipe / Action Menu` 461:367757 (Design System page, section 359:173633; properties Role=Viewer|Manager, Recipe=Published|Hidden|Hidden foreign, Theme, Size=Desktop|Mobile; read in depth: case 4 Light Desktop 461:367549, case 1 Dark Desktop 461:367087; cases 1–3 Light Desktop 461:367033, 461:367141, 461:367341 from the board). Frames: Recipe List Foreign / Desktop / Light / Menu Open 461:361989, Tablet / Light 461:362450, Mobile / Light 461:362835, Desktop / Dark 461:363222, Mobile / Dark 461:363683, Tablet / Dark 461:364710; Recipe Card Foreign / Desktop / Light / ⋯ States 461:365349, Desktop / Dark 461:365762, Mobile / Light 461:366175; Recipe Groups / Desktop / Light / Opened From Foreign Card 461:366483 (future target only); Recipe List Own / Desktop / Light / Menu Open 461:368720, Desktop / Dark 461:368964, Mobile / Light 461:369208, Mobile / Dark 461:369355; Recipe List Own Hidden / Desktop / Light / Menu Open 461:370254; Recipe List Own / Desktop / Light / Delete Confirm 461:370520; Recipe Page / Desktop / Light / Menu Open 461:371121, Desktop / Dark 461:371622, Mobile / Light 461:372123, Mobile / Dark 461:372493; Recipe Page Manager / Desktop / Light / Menu Open 461:372863; Recipe Page Creator Hidden / Desktop / Light / Menu Open 461:373310; Recipe Page Admin Hidden Foreign / Desktop / Light / Menu Open 461:373759, Mobile / Light 461:374219; Recipe List Row Foreign / Desktop / Light / Menu Open 462:375395, Row Own / Desktop / Light 462:375825, Row Foreign / Desktop / Dark 462:376290, Row Foreign / Mobile / Light 462:377047. Components touched: Recipe Card (State=Menu Open variants, property «Show ⋯» #359:838), Recipe Row 359:175094 and Recipe Row / Mobile 359:185133 («Show ⋯»). Version/last modified: unknown (not exposed by the bridge).
Supersedes: see «Supersedes» below.

## Scope

Covers the one recipe ⋯ menu and its trigger on the recipe card (grid of «Все рецепты», «Мои рецепты» and the group page, everywhere the card is shown), on the recipe page (`/recipes/:id`, `/my-recipes/:id`, `/groups/:groupId/:recipeId`) and, as a contract for later, on the list row; phone, tablet and desktop, light and dark: who gets which items, item order and icons, the hidden-recipe hints, disabled items, menu size, position and stacking, keyboard and closing, and what «Удалить», «Изменить», the publication item and «Поставить реакцию» do from a card.

Implemented in #203: the card and the recipe page. Specified as a contract only (applies when the «Список» view is built in a separate task): the list row (UI-022).

Not covered (stays disabled or out of scope here):
- «Группы…» behaviour and the «Группы рецепта» dialog (frame 461:366483) — issue #155; for an approved administrator on another user's hidden recipe also #199.
- «Поделиться» behaviour — issue #154 (target behaviour recipe-page-0-5-0 UI-050, UI-052 with recipe-page-0-5-0-v2 changes).
- The trigger looks (card ⋯ recipe-card-0-5-0 UI-019, page ⋯ recipe-page-0-5-0 UI-016), the reaction picker (recipe-reactions), the publication and delete dialogs' look and texts: unchanged and referenced.
- Data, RLS, RPC: rights are enforced by the database; the UI only presents (UI-024).

Width classes: "Desktop size" = viewport ≥ 1024 px (component Size=Desktop), "Mobile size" = viewport < 1024 px (phone and tablet, Size=Mobile).

## Supersedes

Exactly the following parts are superseded. Everything else stays in force.

- `recipe-card-0-5-0.md` UI-008: only the sentence «On the user's own recipes the ⋯ button (UI-019) sits at the right end of the row, 8 px after the title; otherwise the title takes the full row width» (by UI-015: ⋯ on every card).
- `recipe-card-0-5-0.md` UI-019: only the first sentence (⋯ only on the current user's own recipes, not for administrators) and the Acceptance clause «another user's recipe card has none» (by UI-015). Look, states, touch area, semantics and name stay.
- `recipe-card-0-5-0.md` UI-022: «width 200» and the Acceptance «200 wide» (by UI-010); the placement sentence (by UI-012, same rule with the bottom-bar and no-overlap clauses). Opening keys, surface, radius, padding, shadow and `role="menu"` stay.
- `recipe-card-0-5-0.md` UI-023: all of it (its item list was already replaced by recipe-reactions UI-018; the rest by UI-003…UI-005).
- `recipe-card-0-5-0.md` UI-026: all of it (by UI-014, one closing and keyboard rule for every place).
- `recipe-reactions.md` UI-017, UI-018, UI-019: all of them (by UI-003, UI-004, UI-007).
- `recipe-page-0-5-0.md` UI-047: all of it (its item lists were already replaced by recipe-reactions UI-019; the rest by UI-002…UI-005 and UI-024).
- `recipe-page-0-5-0.md` UI-051: only the hint text being always «Рецепт скрыт — ссылка откроется только у вас» and its Acceptance for that reason (by UI-006: the text depends on the role). Look, placement and `aria-describedby` stay.

Not superseded, now applying to every place: `recipe-card-0-5-0.md` UI-024 (item look) and UI-025 (disabled items); `recipe-page-0-5-0.md` UI-048 (container and item look; its 288 width now also on the card) and UI-049 (position; extended by UI-012, UI-013); `recipe-context-menu.md` UI-013 (keyboard; extended to the card by UI-014). `recipe-page-0-5-0-v2.md`: nothing superseded.

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Action menu | EXTEND | src/components/common/ActionMenu.tsx — `card` variant width 200 → 288; position with the bottom bar as limit (UI-012); disabled items, hint and separator exist |
| Card ⋯ menu | EXTEND | src/components/recipes/RecipeCardActions.tsx — items by role (UI-003, UI-004), hint (UI-006), «Удалить» with the delete confirmation (UI-019) |
| Recipe card | EXTEND | src/components/recipes/RecipeCard.tsx — ⋯ on every card (UI-015) |
| Recipe page ⋯ menu | EXTEND | src/components/recipes/RecipeDetail.tsx (`RecipeActions`) — order, «Группы…», hint by role; `DeleteRecipe` reused from the card |
| List pages | EXTEND | src/pages/recipes/useRecipeListRoutes.ts (card actions for every card, delete from a card, focus after delete), src/pages/recipes/RecipesPage.tsx, src/pages/groups/GroupPage.tsx |
| Publication confirmation | REUSE | src/components/recipes/RecipePublicationDialog.tsx |
| Reaction picker | REUSE | src/components/recipes/ReactionPicker.tsx |
| Success / error notice | REUSE | src/components/recipes/SuccessToast.tsx |
| Rights check | REUSE | src/components/recipes/recipe-state.ts `canModifyRecipe` |
| Lucide icons | REUSE | `SmilePlus`, `Link`, `Pencil`, `Folder`, `Eye`, `EyeOff`, `Trash2` |
| Recipe Row (list view) | NEW | not in #203; separate task (UI-022) |
| «Группы рецепта» dialog | NEW | not in #203; issue #155 |

## Requirements

### Menu content — Frame: Caption 461:367021; Recipe / Action Menu 461:367757 (board 461:367950); applies to: both

#### UI-001 One menu everywhere
The card, the recipe page and the list row show the same menu: the same items, order, icons, hints, disabled states, look and position rules. Its content depends only on the viewer's role towards the recipe (UI-002) and the recipe's publication state, never on the place (list, group page, recipe page) or the list it is opened from.
Acceptance: for the same recipe and viewer, the menuitem names, their order, the `separator` and the hint text are identical in the card menu on «Все рецепты», on «Мои рецепты», on the group page and in the recipe page menu.

#### UI-002 Roles
"Manager" is the recipe's creator or an approved administrator (an approved administrator has the creator's rights), as `canModifyRecipe` returns it. "Viewer" is every other approved user.
Acceptance: an approved administrator who is not the creator gets the Manager menu (UI-004) on another user's card and recipe page.

#### UI-003 Viewer items
For a Viewer the menu lists, in order: «Поставить реакцию», «Поделиться», «Группы…». No separator, no hint.
Frame / applies to: case 1 461:367033; Recipe List Foreign 461:361989, Recipe Page 461:371121; both
Acceptance: as another user on a published recipe the menuitems are exactly «Поставить реакцию», «Поделиться», «Группы…» and the menu has no `separator`.

#### UI-004 Manager items
For a Manager the menu lists, in order: «Поставить реакцию», «Поделиться», the hint (UI-006, only for an unpublished recipe), «Изменить», «Группы…», «Опубликовать» (unpublished recipe) or «Скрыть» (published recipe), a separator, «Удалить».
Frame / applies to: cases 2–4 461:367141, 461:367341, 461:367549; Recipe List Own 461:368720, Recipe Page Manager 461:372863, Creator Hidden 461:373310; both
Acceptance: as the creator of a published recipe the menuitems are «Поставить реакцию», «Поделиться», «Изменить», «Группы…», «Скрыть», «Удалить» with one `separator` directly before «Удалить»; for an unpublished one the fifth item is «Опубликовать».

#### UI-005 Icons and roles
Icons (Lucide, 16 px, `aria-hidden`): «Поставить реакцию» `smile-plus`, «Поделиться» `link`, «Изменить» `pencil`, «Группы…» `folder`, «Опубликовать» `eye`, «Скрыть» `eye-off`, «Удалить» `trash-2`. «Удалить» is the destructive item (label and icon `--destructive`, recipe-page-0-5-0 UI-048). The menu is `role="menu"`, items `role="menuitem"`, the separator `role="separator"`.
Acceptance: each menuitem contains its icon with `aria-hidden="true"`; «Удалить» text colour resolves to `--destructive`.

#### UI-006 Hidden-recipe hint
For an unpublished recipe and a Manager, a hint is shown directly under «Поделиться»: «Рецепт скрыт — ссылка откроется только у вас» when the viewer is the creator (also when the creator is an administrator), «Рецепт скрыт — ссылка откроется только у автора и администраторов» when the viewer is an approved administrator who is not the creator. Published recipes have no hint. The hint is text-xs (12/16, weight 400) `--muted-foreground`, padding 0 8 4 32 (aligned with the item label), wrapping; it is the `aria-describedby` description of «Поделиться» and not a menu item. It is shown although «Поделиться» is disabled (UI-008).
Frame / applies to: case 3 461:367341, case 4 461:367549 (hint 461:367569); Recipe List Own Hidden 461:370254, Recipe Page Creator Hidden 461:373310, Admin Hidden Foreign 461:373759, 461:374219; both
Acceptance: the creator of an unpublished recipe sees «Поделиться» with the accessible description «Рецепт скрыт — ссылка откроется только у вас»; an administrator on another user's unpublished recipe sees «Рецепт скрыт — ссылка откроется только у автора и администраторов»; neither hint is a `menuitem`.

#### UI-007 «Поставить реакцию»
«Поставить реакцию» is enabled for every role and every publication state, on the card and the page; selecting it closes the menu and opens the reaction picker anchored to the same ⋯, exactly as recipe-reactions UI-020…UI-033 (choosing, saving, failure, focus back to ⋯).
Acceptance: on another user's card, selecting «Поставить реакцию» at 1440 px shows the `radiogroup` «Реакция»; at 375 px a `dialog` «Реакция».

#### UI-008 «Поделиться» disabled in this task
«Поделиться» is shown disabled for every role, on the card and the page, with the disabled look and behaviour of recipe-card-0-5-0 UI-025 (normal position, icon and label, `aria-disabled="true"`, 50 % opacity, no highlight, activation does nothing and the menu stays open). Enabling it (target: recipe-page-0-5-0 UI-050, UI-052 as amended by recipe-page-0-5-0-v2) is issue #154.
Acceptance: in every menu «Поделиться» has `aria-disabled="true"` and opacity 0.5; clicking it leaves the menu open and starts no share or copy.

#### UI-009 «Группы…» disabled in this task
«Группы…» is shown disabled for every role and publication state, on the card and the page, with the look and behaviour of recipe-card-0-5-0 UI-025. The design's enabled item for cases 1–3, which opens the «Группы рецепта» dialog (frame 461:366483), is the target of issue #155; for an approved administrator on another user's unpublished recipe (case 4, disabled in the design) enabling also needs issue #199, and the code marks that case with `TODO(#199)`.
Frame / applies to: case 4 item 461:367578 (opacity 0.5); both
Acceptance: in every menu «Группы…» has `aria-disabled="true"` and opacity 0.5; clicking it, Enter and Space leave the menu open and open no dialog.

### Look, position and stacking — Frame: Caption 461:367021; Recipe / Action Menu 461:367757; list and page frames; applies to: both

#### UI-010 Menu container
The menu is 288 px wide in every place (card, row, page) and at every width; surface `--popover`, radius 5, padding 4, shadow `--shadow-menu`, no border.
Acceptance: the card menu and the page menu each measure 288 px wide at 375, 834 and 1440 px; background resolves to `--popover`, shadow to `--shadow-menu`.

#### UI-011 Items
Item look as recipe-card-0-5-0 UI-024 and recipe-page-0-5-0 UI-048 in every place: 32 px high at Desktop size, 44 px at Mobile size (the width decides, not the place); padding 0 8, icon 16 px `--icon` (destructive `--destructive`), gap 8, label text-sm (14/20) `--popover-foreground`, one line; highlight (hover, pressed, keyboard) `--accent`, no ring; separator 1 px `--border` with 4 px above and below.
Frame / applies to: Size=Desktop and Size=Mobile variants; both
Acceptance: at 1280 px card menu items are 32 high and at 834 px and 375 px 44 high; the same on the recipe page.

#### UI-012 Position
The menu opens 4 px below ⋯ with its right edge aligned to ⋯'s right edge. When it does not fit below, it opens 4 px above ⋯ with the same right alignment. "Fits below" is measured to the top edge of a bottom bar that stays visible while the menu is open (the app bottom bar on list pages on phone and tablet), otherwise to the viewport bottom (the recipe page bottom bar hides while the menu is open, recipe-page-0-5-0 UI-063). The menu never covers ⋯ and stays inside the viewport from 320 px.
Frame / applies to: Recipe List Foreign 461:361989 (below), Recipe List Own / Mobile 461:369208 (above, the 281 px menu does not fit above the bottom bar), Recipe Page Admin Hidden Foreign / Mobile 461:374219 (above, 317 px); both
Acceptance: at 1440 px the menu top is ⋯ bottom + 4 and the right edges coincide; at 375 px on «Все рецепты» with ⋯ less than the menu height above the bottom bar, the menu bottom is ⋯ top − 4 and no part of it is under the bottom bar.

#### UI-013 Stacking
The open menu is drawn above all page content, including the following cards or rows, the ♥ and ⋯ of other cards, the sticky top bar and the app bottom bar; it is not clipped by the card's rounded, clipped surface or by the list grid.
Frame / applies to: Recipe List Foreign 461:361989, Recipe List Row Foreign 462:375395, Recipe List Own / Mobile 461:369208; both
Acceptance: with the menu open on a card in the first grid row, `document.elementFromPoint` at the centre of its last item returns that item (not the card below); the menu is fully visible with none of its 288 px cut off by the card.

### Keyboard and closing — Frame: Caption 461:367021; recipe-context-menu UI-013; applies to: both

#### UI-014 Keyboard and closing
In every place: click, tap, Enter, Space or ArrowDown on ⋯ opens the menu with focus on the first item («Поставить реакцию»); ArrowUp / ArrowDown move through the items, disabled ones included; Enter or Space activates an enabled item. Escape closes the menu and returns focus to ⋯; Tab closes it; a click or tap outside closes it without any action; selecting an enabled item closes it and focus returns to ⋯ unless the item opens a dialog, the picker or navigates (then that flow's focus rules apply: UI-007, UI-017…UI-020). Activating a disabled item keeps the menu open.
Acceptance: on a card, Enter on ⋯ focuses «Поставить реакцию»; ArrowDown twice focuses «Группы…» for a Viewer; Escape closes with ⋯ focused; Tab with the menu open closes it.

### Triggers — applies to: both

#### UI-015 ⋯ on every card
Every recipe card shows ⋯ for every approved viewer — the creator, other users and administrators — on «Все рецепты», «Мои рецепты» and the group page. ⋯ sits at the right end of the title row, 8 px after the title, on every card; its look, states, touch area and name «Действия: <title>» stay as recipe-card-0-5-0 UI-019.
Frame / applies to: Recipe Card «Show ⋯» = true; Recipe Card Foreign ⋯ States 461:365349 (Default, Hover, Focus, Menu Open), 461:365762, 461:366175; Recipe List Foreign 461:361989; both
Acceptance: as another user, the card of someone else's recipe has `getByRole('button', { name: 'Действия: Шарлотка с яблоками' })` with `aria-haspopup="menu"`; as an administrator the same; the title row of every card ends with ⋯.

#### UI-016 ⋯ on the recipe page
The recipe page keeps its ⋯ «Действия с рецептом» (look recipe-page-0-5-0 UI-016) for every viewer of a loaded recipe; only its menu content changes (UI-003, UI-004).
Frame / applies to: Recipe Page 461:371121, 461:372123, Manager 461:372863; both
Acceptance: as another user the page menu reads «Поставить реакцию», «Поделиться», «Группы…».

### Actions from a card — Frame: Caption 461:367021; Recipe List Own 461:368720, Delete Confirm 461:370520; applies to: both

#### UI-017 «Изменить» from a card
«Изменить» on a card behaves as recipe-card-0-5-0 UI-027 for every Manager, including an administrator on another user's card (edit form in the current section, back to the list, focus to that card's ⋯). On the recipe page it stays recipe-page-0-5-0 UI-053.
Acceptance: as an administrator, «Изменить» on another user's card opens `<list>/<id>/edit`; «Отмена» returns to the list with focus on that card's ⋯.

#### UI-018 Publication from a card
«Опубликовать» / «Скрыть» on a card opens the card confirmation and behaves as recipe-card-0-5-0 UI-028…UI-033 for every Manager, including an administrator on another user's card. On the recipe page the publication item stays recipe-page-0-5-0 UI-054, UI-055 (no confirmation).
Acceptance: as an administrator, «Скрыть» on another user's published card opens the alert dialog «Скрыть рецепт?»; confirming shows «Скрыт» on the card and the notice «Рецепт скрыт».

#### UI-019 «Удалить» from a card
«Удалить» on a card closes the menu and opens the same delete confirmation as the recipe page: look, texts («Удалить «<title>»?», «Рецепт будет удалён, вы уверены?», «Отмена», «Удалить») and initial focus as recipe-page-0-5-0 UI-056; busy and failure behaviour as recipe-page-0-5-0 UI-057 («Удаление…», «Не удалось удалить рецепт. Попробуйте ещё раз.», closing blocked while busy). «Отмена» or Escape closes it without a change and returns focus to that card's ⋯.
Frame / applies to: Delete Confirm 461:370520 (menu closed, dialog over the list); both
Acceptance: on «Все рецепты», «Удалить» on the card «Шарлотка с яблоками» shows `alertdialog` «Удалить «Шарлотка с яблоками»?» with focus on «Отмена»; Escape closes it, nothing is deleted and that card's ⋯ is focused.

#### UI-020 After a delete from a list
After a confirmed, successful delete from a card the URL does not change (the user stays on the list or group page), the deleted recipe's card disappears from the list, and the success notice «Успешно удалено» is shown (the same notice as after deleting from the recipe page). Focus goes to the ⋯ of the card that followed the deleted one in the shown order; if the deleted card was the last one, to the ⋯ of the previous card; if the list is now empty, to the page heading (`h1`: «Все рецепты», «Мои рецепты» or the group title) — the last fallback is an architect decision.
Acceptance: with cards A, B, C, deleting B leaves A, C, shows `role="status"` «Успешно удалено» and focuses «Действия: C»; deleting C then focuses «Действия: A»; deleting the only card focuses the list `h1`.

#### UI-021 Delete from the recipe page unchanged
Deleting from the recipe page keeps recipe-page-0-5-0 UI-056, UI-057 (navigation to the list with «Успешно удалено»).
Acceptance: existing recipe page delete tests pass unchanged.

### List row (contract; applies when the «Список» view is built, not implemented in #203) — Frame: Recipe List Row Foreign 462:375395, 462:376290, 462:377047, Row Own 462:375825; Recipe Row 359:175094, Recipe Row / Mobile 359:185133; applies to: both

#### UI-022 ⋯ and menu on the list row
Every list row (Recipe Row on Desktop size, Recipe Row / Mobile below) has ⋯ for every viewer («Show ⋯» = true, also on other users' recipes) at the row's right end; it opens the same menu (UI-001…UI-014) with items 32 / 44 px by viewport width (UI-011), positioned and stacked by UI-012, UI-013 (4 px below ⋯, right edges aligned, above following rows). Actions behave as from a card (UI-017…UI-020, with «row» for «card»).
Acceptance (for the list-view task): on a row of another user's recipe at 1440 px the menu reads «Поставить реакцию», «Поделиться», «Группы…», is 288 wide, 4 px below ⋯ and drawn over the next row.

### Themes and rights — applies to: both

#### UI-023 Dark theme
In the dark theme the menu, items, hint, separator and «Удалить» use the same semantic tokens (`.dark` values), including `--shadow-menu`; no raw colours.
Frame / applies to: Theme=Dark variants (461:367087 …); Recipe List Foreign / Desktop / Dark 461:363222, Mobile / Dark 461:363683, Tablet / Dark 461:364710; Recipe List Own Dark 461:368964, 461:369355; Recipe Page Dark 461:371622, 461:372493; Row Foreign Dark 462:376290; Card Dark 461:365762
Acceptance: in dark theme the menu background resolves to `--popover` (#2F2B26) and its shadow to `0 20px 64px rgb(0 0 0 / 0.5)`; no hex colours in the changed markup.

#### UI-024 Rights are presentation only
Which items a viewer sees is presentation only (`canModifyRecipe`); the database authorizes every change. A Viewer's menu never contains «Изменить», «Опубликовать», «Скрыть» or «Удалить», and the presence of ⋯ on another user's card grants nothing.
Acceptance: as a Viewer no menuitem «Изменить», «Опубликовать», «Скрыть» or «Удалить» exists in any card or page menu.

## Design-to-token mapping

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 / #2F2B26, menu surface | --popover | MAPPED |
| #2F2A22 / #F2ECE2, item labels | --popover-foreground | MAPPED |
| #857B6D, item icons | --icon | MAPPED |
| #675F53, hint text | --muted-foreground | MAPPED |
| #C03C1F, «Удалить» label and icon | --destructive | MAPPED |
| #EBE0CE, separator | --border | MAPPED |
| item highlight | --accent | MAPPED |
| 0 20px 64px rgb(47 42 34 / 0.18) / 0 20px 64px rgb(0 0 0 / 0.5) (effect not variable-bound in Figma) | --shadow-menu | MAPPED |
| radius 5 | --radius-control | MAPPED |
| padding 4, gap 8, hint padding 0 8 4 32 | spacing scale | MAPPED |
| opacity 0.5 (disabled items) | opacity-50 | MAPPED |

No UNMAPPED colours. No new tokens.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| One menu or per-place menus | One component; items by role and publication state only | 2026-12-27 |
| Items and order | «Поставить реакцию», «Поделиться», [hint], «Изменить», «Группы…», «Опубликовать»/«Скрыть», separator, «Удалить»; Viewer only the first, second and «Группы…» | 2026-12-27 |
| Administrator rights | Same as the creator; ⋯ on every card, also for administrators | 2026-12-27 |
| «Группы…» in #203 | Disabled for every role (recipe-card UI-025 look); enabling and the dialog in #155, admin on foreign hidden also #199 (`TODO(#199)`) | 2026-12-28 |
| «Поделиться» in #203 | Stays disabled; enabling in #154; hints shown already | 2026-12-28 |
| List row | Only in the spec; implemented with the list view (separate task) | 2026-12-28 |
| After «Удалить» from a card | Stay on the list, card disappears, «Успешно удалено», focus to the next card's ⋯ (previous if last); empty list → page `h1` (architect) | 2026-12-28 |
| Menu width and position | 288 everywhere; 32 / 44 px items at 1024 px; 4 px under ⋯, right-aligned; above when no room (above the bottom bar); drawn above following cards | 2026-12-27 |
| Publish/hide and «Изменить» from a card | Card confirmation (recipe-card UI-028…033) and UI-027, also for administrators on foreign cards; picker as recipe-reactions UI-020 | 2026-12-27 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-action-menu-v2.md` that states what it supersedes.
