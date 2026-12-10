# UI spec: Recipe context menu ("⋯" actions menu on the recipe page)

Status: FROZEN
Version: 1
Date: 2026-12-10
Task: GitHub issue #69 "Add context menu for recipes"
Source: Figma Desktop Bridge (figma-console-mcp), read-only. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section: "Dish Detail V3 — Страница блюда" (163:12068). Nodes read: component set "V3 / Dish Detail / Context Menu" (163:12777, 8 variants: Publication Draft/Published x highlighted item none/1/2/3); component "V3 / Dish Detail / Context Menu Trigger" (163:12778, 42x42); frame "Dish Detail / Desktop / Light / V3" (163:12186, 1792x910, menu closed); frame "Dish Detail / Tablet / V3 / Menu Open / Draft" (163:12898, 768x1024); frame "Dish Detail / Mobile / V3 / Menu Open / Published" (163:13011, 390x844); component set "V3 / Dish Detail / Content Card" (163:12185, Wide and Compact layouts, used only for trigger placement in the header). Read route: REST-backed structure tools are unavailable (no FIGMA_ACCESS_TOKEN); geometry and colours were taken from plugin `exportAsync` SVG/PNG exports of the nodes above. Version/last modified: unknown.

## Scope

Covers only the "⋯" trigger button in the recipe page header and its dropdown menu with the items «Изменить» and «Удалить», on mobile and desktop, at `/recipes/:id`, `/my-recipes/:id` and their `/edit` routes (page behind the edit dialog).

Everything else on the recipe page stays as defined in the FROZEN `docs/ui-specs/recipe-page.md` (page block, mobile edge-to-edge block, desktop frame, navigation, notices, loading/error/not-found states) and `docs/ui-specs/dish-detail-v2.md` (card content). The V3 card layout differences (ingredient columns, publication variants, card width) are not part of this spec.

This spec supersedes, and only in the points named:
- recipe-page UI-007: the sticky action bar with «Удалить» / «Редактировать» is removed entirely. The rest of UI-007 stays: the block has no inner scroll area, the page scrolls as a whole and the header ("Назад", title, and now the trigger) scrolls away with the content.
- recipe-page UI-009: the focus point after the edit dialog closes is the menu trigger, not «Редактировать» (UI-014 here).
- recipe-page UI-012: the Tab order becomes "Назад", the menu trigger, content links (UI-016 here). All other parts of UI-012 stay.
- dish-detail-v2 UI-011, UI-012, UI-013: the action bar, the «Удалить» text button and the «Редактировать» outlined button no longer exist; their actions move to the menu (UI-011, UI-012 here). dish-detail-v2 UI-014 (delete confirmation) stays unchanged and is opened from the menu. In dish-detail-v2 UI-017 the keyboard run-through "back, delete, edit" now goes through the menu.

Does not cover: the edit dialog and the delete confirmation themselves (unchanged), menus on recipe cards or in the list (the menu exists only on the recipe page), recipe publication, and everything under "Out of scope differences".

Platforms: "mobile" means viewport below `sm` (640px); "desktop" means `sm` and wider, including the tablet frame (same breakpoint as recipe-page).

## Requirements

### UI-001 Trigger placement in the header
- Frame: Content Card 163:12185 (Wide and Compact), Desktop 163:12186, Tablet 163:12898, Mobile 163:13011
- Applies to: both
- Requirement: The trigger sits at the right end of the header row that holds "Назад", vertically centred with "Назад", above the title.
- Details: Header row spans the block's inner width (design: 672x42 Wide, 318x42 Compact); "Назад" at the left edge, trigger at the right edge; the trigger's right edge aligns with the content's right edge (block side padding 24 desktop / 20 mobile, the existing `recipeDialogSidePadding`). "Назад" and the trigger share a vertical centre (design: both centred on the same y). The title stays below the row as today (8px gap, recipe-page UI-005); a long title never overlaps the trigger because it is on the next row. The trigger is part of the header and scrolls away with it (not sticky).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (header row)
- Acceptance: At 390px and 1440px the trigger is at the top right of the block, its right edge aligned with the right edge of the section content, its centre level with the "Назад" control.

### UI-002 Trigger appearance
- Frame: Context Menu Trigger 163:12778; instances in 163:12186, 163:12898, 163:13011
- Applies to: both
- Requirement: The trigger is a square icon-only button with a 1px border, 5px radius, no fill and a horizontal three-dot icon, 44x44px on both platforms.
- Details: Design size is 42x42 in every frame (no separate mobile size exists in the file); extended to 44x44 as the project minimum target size (dish-detail-v2 UI-017; existing `Button` sizes `default`/`icon` are 44px). Border 1px `--border` (#E9E1D5); radius 5px; no fill (the block's `--card` surface shows through). Icon: lucide `Ellipsis` (horizontal dots), 20x20, lucide default stroke (2 on the 24 grid; 1.67 at 20px), centred, colour `--foreground` (#302B25). Same look on mobile and desktop.
- Components: REUSE src/components/ui/button.tsx (`variant="outline"`, `size="icon"`) with radius/fill/icon-size adjustments, as done for the former «Редактировать» button
- Acceptance: The trigger measures 44x44, has a 1px `--border` border and 5px corners, transparent background at rest, and shows a 20px horizontal ellipsis in `--foreground`.

### UI-003 Trigger states
- Frame: not designed (only the rest state exists in 163:12778)
- Applies to: both
- Requirement: Hover, open (expanded) and keyboard-focus states of the trigger follow the existing `Button` `outline` states and the global focus ring.
- Details: Same rule as dish-detail-v2 OP-4 for the former action buttons: hover and open state use the existing outline hover/expanded background (`--muted`), text/icon stays `--foreground`; keyboard focus shows the global `:focus-visible` ring (`--ring`). No disabled state: the trigger is either present or absent (UI-004).
- Components: REUSE src/components/ui/button.tsx (`outline` hover and `aria-expanded` styles)
- Acceptance: Hovering or opening the menu tints the trigger with `--muted`; Tab focus shows the `--ring` outline.

### UI-004 When the trigger and each item are shown
- Frame: owner decisions 3 and 4 (2026-12-10); Tablet 163:12898, Mobile 163:13011 for the item set
- Applies to: both
- Requirement: Each menu item is shown only to users who have the right for its action, and the trigger is rendered only when at least one item is available and the recipe is loaded.
- Details: «Изменить» and «Удалить» currently both follow `canModifyRecipe` (src/components/recipes/recipe-state.ts: the creator or an approved administrator). A user without either right sees no trigger at all (no empty menu, no disabled trigger). No trigger in the loading, error and not-found states (recipe-page UI-014). The trigger is present on `/recipes/:id`, `/my-recipes/:id`, and on their `/edit` routes behind the edit dialog. It does not appear anywhere else (recipe cards, lists). Presentation only: authorization stays enforced by the backend.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: As the creator or an approved administrator the trigger is present with both items; as another approved user there is no element named «Действия с рецептом»; while loading, on error and on "Рецепт не найден" no trigger exists.

### UI-005 Trigger accessibility
- Frame: Context Menu Trigger 163:12778 (icon-only control)
- Applies to: both
- Requirement: The trigger is a button with the accessible name «Действия с рецептом» that exposes menu-button semantics.
- Details: Accessible name exactly «Действия с рецептом»; the icon is hidden from assistive technology; `aria-haspopup="menu"`; `aria-expanded` is `false` when closed and `true` when open; the opened menu has role `menu` and its items role `menuitem`.
- Components: REUSE src/components/ui/dropdown-menu.tsx (`DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem` provide the semantics)
- Acceptance: `getByRole('button', { name: 'Действия с рецептом' })` has `aria-haspopup="menu"` and toggles `aria-expanded`; when open, `getByRole('menu')` contains menuitems «Изменить» and «Удалить».

### UI-006 Menu position
- Frame: Tablet 163:12898, Mobile 163:13011
- Applies to: both
- Requirement: The menu opens below the trigger with an 8px gap, its right (end) edge aligned with the trigger's right edge, and on mobile it stays fully inside the viewport.
- Details: Measured: Tablet trigger bottom 159, menu top 167, both right edges at x=712; Mobile trigger bottom 151, menu top 159, both right edges at x=354. The menu overlays the page content (title, sections) and is above it in stacking order; the page content does not move. On mobile the block is edge to edge with 20px side padding (recipe-page UI-003), so the menu's right edge sits 20px from the viewport edge; no part of the menu may be cut off by the viewport at widths from 320px up.
- Components: REUSE src/components/ui/dropdown-menu.tsx (`DropdownMenuContent`, end alignment, offset 8)
- Acceptance: With the menu open at 390px and 1440px, menu top = trigger bottom + 8px and menu right = trigger right; at 320px the whole menu is within the viewport.

### UI-007 Menu container appearance
- Frame: Context Menu 163:12777 (all variants), Tablet 163:12898, Mobile 163:13011
- Applies to: both
- Requirement: The menu is a 200px wide panel with a 1px border, 5px radius, card-coloured fill, a soft drop shadow and inner padding of 5px top/bottom and 3px left/right, with items stacked without gaps or separators.
- Details: Width 200px fixed in all frames (not the trigger width). Fill `--popover` (#FFFCF7, same value as `--card`); border 1px `--border` (#E9E1D5); radius 5px; padding 5px top and bottom, 3px left and right (design: items 194px wide inside a 200px panel; first item 5px below the top edge, last item 5px above the bottom edge); item gap 0; no dividers. Shadow: offset x 0, y 4, blur 8, spread 0, colour #302B25 at 13% opacity (no shadow token exists, see mapping; the same value is used in the dark theme). Height hugs the items (design 118px for three 36px items; here two items, see UI-009).
- Components: EXTEND src/components/ui/dropdown-menu.tsx usage: `DropdownMenuContent` defaults (trigger-width sizing, `rounded-lg`, `p-1`, `ring-1`, `shadow-md`) do not match and need recipe-menu-specific values without changing other menus (UI-018)
- Acceptance: Open menu measures 200px wide, has 5px corners, a 1px `--border` border, `--popover` fill, a y-offset shadow, 5px/3px padding, and no separators.

### UI-008 Menu items, order, copy and icons
- Frame: Context Menu 163:12777; Tablet 163:12898; Mobile 163:13011
- Applies to: both
- Requirement: The menu lists «Изменить» first and «Удалить» last, each with its icon, and nothing else.
- Details: «Изменить»: lucide `Pencil`, type Default. «Удалить»: lucide `Trash2` (bin with two inner lines), type Destructive. The design's middle item «Опубликовать» / «Отозвать» is not shown (owner decision 2). Each item is subject to UI-004; with only one permitted item the menu shows only that item. Labels exactly as quoted, no trailing punctuation.
- Components: REUSE src/components/ui/dropdown-menu.tsx (`DropdownMenuItem`), icons from lucide-react
- Acceptance: The menu's menuitems are, in order, «Изменить» then «Удалить»; no menuitem «Опубликовать» or «Отозвать» exists.

### UI-009 Menu item layout and typography
- Frame: Context Menu 163:12777
- Applies to: both
- Requirement: Each item spans the full inner width of the menu, with a 20px icon at 12px from the left, 8px gap to a single-line label in 14/20 regular, the content vertically centred, and a minimum height of 44px.
- Details: Design item: 194x36, left padding 12, icon 20x20 vertically centred (8px above and below), gap icon-to-label 8, label Inter Regular 14px / line height 20 (project `--font-sans`, owner-confirmed font rule OP-3 of dish-detail-v2), no wrapping, sentence case. Height extended from 36 to a minimum of 44px as the project minimum target size (dish-detail-v2 UI-017; same rule as the existing ThemeSwitcher items `min-h-11`); content stays vertically centred. Right padding is not measurable in the design (labels are short); labels must not be truncated at 200px. The highlighted background is a full-width rectangle with square corners (radius 0). Size, padding, typography and icon layout are identical for both item types (owner decision 5).
- Components: EXTEND src/components/ui/dropdown-menu.tsx `DropdownMenuItem` defaults (`px-1.5 py-1`, `gap-1.5`, `rounded-md`, icon `size-4`) differ; recipe-menu values needed without changing other menus (UI-018)
- Acceptance: Each item is at least 44px high and 194px wide; icon is 20px, its left edge 12px from the item's left edge; label is 14px regular, 8px after the icon; highlight has square corners.

### UI-010 Item types: Default and Destructive colours and states
- Frame: Context Menu 163:12777 (variants with item 1, 2 or 3 highlighted)
- Applies to: both
- Requirement: The item type changes only colours: Default items use `--foreground` for label and icon, Destructive items use `--destructive`, and the highlighted item (pointer hover or keyboard focus) of either type gets a `--background` fill while its label and icon colours stay unchanged.
- Details: Rest: Default label and icon #302B25 (`--popover-foreground` / `--foreground`); Destructive label and icon #A0352B (`--destructive`); fill none (panel `--popover`). Highlighted (hover, keyboard focus): fill #F8F5EF (`--background`) for both types, text and icon colours unchanged (the design's highlighted «Удалить» keeps red text on the same neutral fill). No focus outline inside the item; the highlight is the focus indicator. Pressed state is not designed and looks like the highlighted state. No disabled state (items are hidden instead, UI-004). «Изменить» = Default, «Удалить» = Destructive. The existing shadcn colours (`focus:bg-accent` terracotta with `accent-foreground` for Default, `bg-destructive/10` for Destructive) do not match the design.
- Components: EXTEND src/components/ui/dropdown-menu.tsx `DropdownMenuItem`: keep `variant: "default" | "destructive"`, change highlight colours to the values above for this menu
- Acceptance: In light theme, hovering or arrow-focusing «Изменить» gives background #F8F5EF with text #302B25; doing the same on «Удалить» gives background #F8F5EF with text and icon #A0352B; at rest neither item has a fill.

### UI-011 «Изменить» opens the edit dialog
- Frame: owner decision 6 (2026-12-10); item in 163:12777
- Applies to: both
- Requirement: Activating «Изменить» (click, tap, Enter or Space) closes the menu and navigates to the edit route of the same scope, where the existing edit dialog opens over the recipe page.
- Details: `/recipes/:id` to `/recipes/:id/edit`, `/my-recipes/:id` to `/my-recipes/:id/edit`; everything after that as recipe-page UI-009 and UI-010, except the focus point (UI-014).
- Components: REUSE existing navigation in src/components/recipes/RecipeDetail.tsx; REUSE src/components/recipes/RecipeEditor.tsx
- Acceptance: From `/my-recipes/<id>`, opening the menu and choosing «Изменить» lands on `/my-recipes/<id>/edit` with the edit dialog open and the menu closed.

### UI-012 «Удалить» opens the existing delete confirmation
- Frame: owner decision 6 (2026-12-10); item in 163:12777
- Applies to: both
- Requirement: Activating «Удалить» closes the menu and opens the existing delete confirmation dialog unchanged.
- Details: Dialog texts, busy, error and success behaviour exactly as dish-detail-v2 UI-014; after a successful delete navigation and notice as recipe-page UI-008. The dialog is modal over the page; the menu does not stay open behind it.
- Components: REUSE src/components/recipes/RecipeDetail.tsx (`DeleteRecipe` dialog content and logic), opened from the menu item instead of a button
- Acceptance: Choosing «Удалить» shows the dialog "Удалить «<название>»?" with "Отмена" and "Удалить"; no `menu` role remains in the document; confirming deletes and returns to the same-scope list with "Успешно удалено".

### UI-013 Menu keyboard and dismissal behaviour
- Frame: owner decision 7 (2026-12-10)
- Applies to: both
- Requirement: The menu behaves as a standard menu: Enter, Space or ArrowDown on the trigger opens it with the first item focused; ArrowUp/ArrowDown move between items; Enter or Space activates the focused item; Escape closes it and returns focus to the trigger; Tab closes it; a click or tap outside closes it without any action.
- Details: Escape while the menu is open only closes the menu (it does not navigate; recipe-page UI-012 "Escape does nothing" still holds for the page itself). Pointer hover highlights an item as in UI-010. Reopening the menu after closing works without reload.
- Components: REUSE src/components/ui/dropdown-menu.tsx (Radix DropdownMenu keyboard model)
- Acceptance: Keyboard-only: Tab to the trigger, Enter opens with «Изменить» focused, ArrowDown focuses «Удалить», Escape closes the menu with focus on the trigger and the URL unchanged; Tab with the menu open closes it.

### UI-014 Focus returns to the trigger after the dialogs
- Frame: owner decision 7 (2026-12-10)
- Applies to: both
- Requirement: When the edit dialog closes (cancel, Escape or save) or the delete confirmation is cancelled (Отмена or Escape), focus returns to the menu trigger.
- Details: Replaces the focus point of recipe-page UI-009 («Редактировать»). If the trigger is not present when the edit dialog closes, the existing fallback (the recipe title `h1`) applies. After a successful delete the recipe-page UI-008/UI-012 rules apply (the page is left). Opening `/edit` directly and closing the dialog also focuses the trigger.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (return-focus target passed to RecipeEditor and delete dialog)
- Acceptance: After "Отмена" in the edit dialog on `/recipes/<id>/edit`, `document.activeElement` is the button «Действия с рецептом»; the same after "Отмена" in the delete confirmation.

### UI-015 No action bar on the recipe page
- Frame: Desktop 163:12186, Tablet 163:12898, Mobile 163:13011 (no bottom action bar in any frame); owner decision
- Applies to: both
- Requirement: The recipe page has no bottom action bar and no standalone «Удалить» or «Редактировать» buttons; edit and delete are reachable only through the menu.
- Details: Supersedes recipe-page UI-007 (sticky action bar) and dish-detail-v2 UI-011..UI-013. The block ends after the last content section with the existing body bottom padding; the page still scrolls as a whole with no inner scroll area.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (remove the action bar container)
- Acceptance: On a recipe page there is no button named «Редактировать» and no button named «Удалить» outside the open menu and the delete dialog; scrolling a long recipe shows no sticky bar.

### UI-016 Tab order on the recipe page
- Frame: header layout in 163:12185; owner decision 7 (2026-12-10)
- Applies to: both
- Requirement: The Tab order on the recipe page is "Назад", the menu trigger (when present), then the content links.
- Details: Supersedes the Tab order sentence of recipe-page UI-012 ("Назад", content links, "Удалить", "Редактировать"). The title `h1` stays focusable by script only (not in the Tab order); initial focus on the title is unchanged.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: Starting from the focused title, Tab moves to "Назад", then to «Действия с рецептом», then to the first content link.

### UI-017 Tokens and dark theme
- Frame: all frames listed (light only; no dark frame exists)
- Applies to: both
- Requirement: The trigger and menu use only semantic tokens (except the shadow value in UI-007), so they work in the existing dark theme.
- Details: Dark values from `.dark` in src/index.css: panel `--popover` #2B2823, border `--border` #403A32, Default label/icon `--foreground` #EDE5D9, Destructive label/icon `--destructive` #F4A398, highlight `--background` #201E1A, trigger border `--border`, trigger icon `--foreground`, trigger hover/open `--muted` #363129. Shadow keeps the UI-007 value. Contrast (analyst estimate): light `--destructive` on `--background` about 6.3:1, `--foreground` on `--background` above 12:1; dark `--destructive` and `--foreground` on `--background` and `--popover` above 7:1.
- Components: REUSE tokens in src/index.css
- Acceptance: No hex or palette colour classes in the new markup except the shadow; the menu is readable in dark theme with the highlight visibly darker than the panel.

### UI-018 Other menus are not affected
- Frame: none (non-regression)
- Applies to: both
- Requirement: The look and behaviour of the existing menus that use src/components/ui/dropdown-menu.tsx (theme switcher, ingredient unit picker) do not change.
- Details: Any change to shared dropdown defaults must keep src/components/common/ThemeSwitcher.tsx and src/components/recipes/RecipePickers.tsx unchanged in appearance and behaviour.
- Components: REUSE src/components/common/ThemeSwitcher.tsx, src/components/recipes/RecipePickers.tsx (unchanged)
- Acceptance: Existing tests for the theme switcher and the unit picker keep passing; their menus look the same as before.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 (menu panel fill) | --popover (same value as --card) | MAPPED |
| #E9E1D5 (menu border, trigger border) | --border | MAPPED |
| #302B25 (Default item label and icon, trigger icon) | --foreground / --popover-foreground | MAPPED |
| #A0352B (Destructive item label and icon) | --destructive | MAPPED |
| #F8F5EF (highlighted item fill, both types) | --background | MAPPED |
| Trigger hover/open fill (not designed) | --muted (existing Button outline) | MAPPED |
| Trigger focus ring (not designed) | --ring (global :focus-visible) | MAPPED |
| Shadow 0 4 8 0, #302B25 at 13% | no shadow token; existing `shadow-md` differs | UNMAPPED (raw value used in both themes) |
| Radius 5 (trigger, menu) | no radius token (same 5px as the former action buttons, `rounded-[5px]`) | UNMAPPED (no token; existing precedent) |
| Item highlight radius 0 | square corners | MAPPED (raw) |
| Inter Regular 14/20 (item label) | --font-sans, `text-sm` (14/20) | MAPPED (family per owner font rule OP-3) |
| Size 42 (trigger) / 36 (item) | 44px (`size-11` / `min-h-11`), project minimum target | MAPPED (extended per dish-detail-v2 UI-017) |
| Menu width 200, padding 5/3, gap 8 below trigger | raw px | MAPPED (raw) |
| Icons: ellipsis, pencil, trash with lines | lucide `Ellipsis`, `Pencil`, `Trash2`, 20px | MAPPED |

## Out of scope differences
These differences between the mockup and the current code are not requirements of this spec.
- «Опубликовать» (globe) / «Отозвать» (globe-off) menu item and the Publication=Draft / Published variants (owner decision 2: no publication feature).
- V3 Content Card layout differences outside the trigger (ingredient quantity/unit columns, centred 720px desktop card, mobile card margins and radius); recipe-page decisions stay in force.
- Mockup sidebar and top-bar copy ("Все блюда", "Случайное блюдо", "Главная").

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Edit and delete item labels | «Изменить» (as in Figma) and «Удалить». | 2026-12-10 |
| Publish / withdraw item | Out of scope (no publication feature). | 2026-12-10 |
| Where the menu exists | Only on the recipe page (`/recipes/:id`, `/my-recipes/:id` and their `/edit` routes behind the edit dialog). | 2026-12-10 |
| Visibility | Each item only with the right for its action (both follow `canModifyRecipe` today); no item, no trigger; no trigger in loading/error/not-found. | 2026-12-10 |
| Item types | Default and Destructive differ only in colours (text, icon, highlight); Edit = Default, Delete = Destructive. | 2026-12-10 |
| Actions | «Изменить» navigates to the edit route; «Удалить» opens the existing delete confirmation unchanged. | 2026-12-10 |
| Focus and keyboard | Escape returns focus to the trigger; after the edit dialog closes or delete is cancelled focus returns to the trigger; standard menu keys; Tab closes; trigger name «Действия с рецептом». | 2026-12-10 |
| Menu position | Below the trigger, end-aligned, as in the frames; inside the viewport on mobile. | 2026-12-10 |
| Supersession | recipe-page UI-007 action bar removed, UI-009 focus point and UI-012 Tab order changed; dish-detail-v2 UI-011..UI-013 action bar references superseded. | 2026-12-10 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-context-menu-v2.md` that states what it supersedes.
