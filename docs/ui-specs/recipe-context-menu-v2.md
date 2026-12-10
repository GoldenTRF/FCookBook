# UI spec: Recipe context menu v2, «Опубликовать» / «Отозвать» item (supersedes parts of recipe-context-menu.md)

Status: FROZEN
Version: 2
Date: 2026-12-10
Task: GitHub issue #75 "Published/Private recipes"; owner decisions 3 and 6 of [ADR 0016](../decisions/0016-published-and-private-recipes.md)
Supersedes: only the parts named in each requirement below, in `docs/ui-specs/recipe-context-menu.md` (FROZEN). Every other requirement of that spec (trigger, position, container, item layout, colours, keyboard model, focus after dialogs, tokens, non-regression) stays in force and applies to the new item.
Source: Figma Desktop Bridge (figma-console-mcp), read-only. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section: "Dish Detail V3 — Страница блюда" (163:12068). Nodes read: component set "V3 / Dish Detail / Context Menu" (163:12777; properties Publication = Draft | Published, Hover = None | Edit | Publication | Delete; variants 163:12733 Draft/None, 163:12753 Published/None, 163:13519, 163:13539, 163:13559, 163:13579, 163:13603, 163:13627); frame "Dish Detail / Tablet / V3 / Menu Open / Draft" (163:12898, 768x1024); frame "Dish Detail / Mobile / V3 / Menu Open / Published" (163:13011, 390x844). Read route: REST-backed structure tools are unavailable (no FIGMA_ACCESS_TOKEN); geometry and colours were taken from plugin `exportAsync` SVG/PNG exports of the nodes above and the component description via the bridge. Version/last modified: unknown. Behaviour not shown in Figma (request, pending, success, failure) comes from ADR 0016 decisions 3 and 6 and the owner decisions passed by the architect on 2026-12-10.

## Scope

Covers the publication item of the recipe page "⋯" menu: when it is shown, its label and icon per status, what selecting it does, the pending state, the success notice, the failure message, focus, and the absence of any status badge. Mobile and desktop behave identically.

Does not cover: the create dialog's «Создать и опубликовать» button (`docs/ui-specs/create-dish-v2-v4.md`), list filtering of "Все рецепты" and visibility enforcement (data work per ADR 0016), the edit dialog (has no publish control, ADR 0016 decision 5), and the trigger, position, container and item styling already defined in recipe-context-menu.md.

Platforms: "mobile" means viewport below `sm` (640px); "desktop" means `sm` and wider (same breakpoint as recipe-context-menu.md).

Numbering continues from recipe-context-menu.md (last ID UI-018).

## Requirements

### UI-019 Item set and order
- Frame: Context Menu 163:12777 (all variants); Tablet 163:12898; Mobile 163:13011
- Applies to: both
- Requirement: The menu lists «Изменить», then the publication item, then «Удалить», and nothing else.
- Supersedes: recipe-context-menu UI-008 (two items, "The design's middle item «Опубликовать» / «Отозвать» is not shown", its acceptance "no menuitem «Опубликовать» or «Отозвать» exists"); the first bullet of its "Out of scope differences"; the resolved question "Publish / withdraw item: Out of scope".
- Details: Order as in every variant of 163:12777: item 1 «Изменить» (Pencil), item 2 publication item (UI-021), item 3 «Удалить» (Trash2). No separators. With three items the menu height hugs them: 5 + 3 x 44 + 5 = 142px (design 118px with 36px items; 44px minimum per recipe-context-menu UI-009). All other container values as recipe-context-menu UI-007.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`RecipeActions`); REUSE src/components/common/ActionMenu.tsx (`ActionMenuItem`)
- Acceptance: For the creator, opening the menu gives menuitems in this order: «Изменить», «Опубликовать» (or «Отозвать»), «Удалить».

### UI-020 Who sees the publication item
- Frame: owner decision (ADR 0016 decision 3); item set in 163:12777
- Applies to: both
- Requirement: The publication item is shown exactly when «Изменить» is shown: to the recipe's creator and to an approved administrator, and to nobody else.
- Supersedes: recipe-context-menu UI-004 only in that its item list now has three items; the rule "each item only with the right for its action; no item, no trigger; no trigger while loading, on error, on not found" stays.
- Details: Same right as «Изменить» (`canModifyRecipe` in src/components/recipes/recipe-state.ts). Presentation only; the backend (`set_recipe_published` checking `can_edit_recipe`) enforces it. Present on `/recipes/:id`, `/my-recipes/:id` and on their `/edit` routes behind the edit dialog, like the other items.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: As the creator or as an approved administrator on another user's recipe the menu contains the publication item; as another approved user there is no trigger «Действия с рецептом» and therefore no publication item.

### UI-021 Label and icon follow the status
- Frame: Context Menu variants Publication=Draft (163:12733) and Publication=Published (163:12753); Tablet 163:12898 (Draft), Mobile 163:13011 (Published)
- Applies to: both
- Requirement: For a recipe that is not published the item reads «Опубликовать» with a globe icon; for a published recipe it reads «Отозвать» with a crossed-out globe icon.
- Details: Icons: «Опубликовать" → lucide `Globe` (design: circle, meridian, equator; 20x20, stroke 1.67); «Отозвать» → lucide `GlobeOff` (design path set matches lucide `globe-off`: broken globe with a diagonal from top-left to bottom-right). Labels exactly as quoted, no trailing punctuation. Item type Default: label and icon `--foreground` (#302B25 in the design), highlight `--background` on hover and keyboard focus (recipe-context-menu UI-010; variants Hover=Publication 163:13539, 163:13603). Layout, size and typography as recipe-context-menu UI-009 (min height 44, icon 20 at 12px from the left, 8px gap, 14/20 regular). The status is the recipe's `is_published` value held by the page (ADR 0016 "Client").
- Components: REUSE src/components/common/ActionMenu.tsx (`ActionMenuItem`, type default); icons from lucide-react (`Globe`, `GlobeOff`, both present in the installed version)
- Acceptance: With `is_published: false` the second menuitem has the accessible name «Опубликовать» and contains the Globe icon; with `is_published: true` it is «Отозвать» with the GlobeOff icon; both have `--foreground` text at rest.

### UI-022 Selecting the item
- Frame: owner decisions (ADR 0016 decision 6; architect brief 2026-12-10)
- Applies to: both
- Requirement: Activating the publication item (click, tap, Enter or Space) closes the menu, sends one request to set the opposite status, and returns focus to the menu trigger.
- Details: «Опубликовать» requests published = true; «Отозвать» requests published = false (`recipeService.setRecipePublished(id, published)`, ADR 0016). No confirmation dialog. The page stays where it is (same URL, scroll position kept, no navigation, no re-read of the recipe). Focus goes to the button «Действия с рецептом» immediately after selection (same target as recipe-context-menu UI-014).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: Choosing «Опубликовать» closes the menu (no `menu` role in the document), `document.activeElement` is the button «Действия с рецептом», the URL is unchanged, and exactly one publication request with `true` was made.

### UI-023 Pending state: item disabled while the request runs
- Frame: owner decision (ADR 0016 decision 6); not designed
- Applies to: both
- Requirement: While the publication request runs, the publication item is disabled: reopening the menu shows it disabled with its pre-request label and icon, it cannot be activated, and no second request is sent.
- Supersedes: recipe-context-menu UI-010 sentence "No disabled state (items are hidden instead, UI-004)" for the publication item only.
- Details: Disabled state exposed to assistive technology (`aria-disabled="true"` / `data-disabled` on the menuitem). Look: the existing disabled style of `DropdownMenuItem` (50% opacity, no pointer interaction); no hover/focus highlight. Keyboard arrow navigation skips it (standard menu behaviour of disabled items). The label stays «Опубликовать» or «Отозвать» as before the request until the result arrives (UI-024). «Изменить» and «Удалить» stay enabled; the owner decision covers only the publication item.
- Components: EXTEND src/components/common/ActionMenu.tsx (`ActionMenuItem` needs a disabled prop); REUSE src/components/ui/dropdown-menu.tsx disabled style
- Acceptance: With the request pending, reopening the menu shows the menuitem «Опубликовать» with `aria-disabled="true"`; clicking it or pressing Enter on it sends no second request and does not close the menu for a new action.

### UI-024 Success
- Frame: owner decision (ADR 0016 decision 6); not designed
- Applies to: both
- Requirement: On success the existing success toast shows «Рецепт опубликован» after publishing or «Рецепт отозван» after withdrawing, the page stays, and the item flips to the other label and icon.
- Details: Toast: REUSE src/components/recipes/SuccessToast.tsx unchanged (top centre, `role="status"`, 3 s, dismiss on click; same component and region the page already uses for "Успешно сохранено"). The item shows the stored value returned by the request (ADR 0016 "Client": the page updates `is_published` from the RPC result without reading the recipe again): after «Опубликовать» → «Отозвать» + GlobeOff; after «Отозвать» → «Опубликовать» + Globe. The item becomes enabled again. Any failure message from a previous attempt is gone (UI-025). No other content of the page changes.
- Components: REUSE src/components/recipes/SuccessToast.tsx; EXTEND src/components/recipes/RecipeDetail.tsx, src/pages/recipes/RecipesPage.tsx (notice text)
- Acceptance: After a successful «Опубликовать», `getByRole('status')` contains «Рецепт опубликован», the URL is unchanged, and reopening the menu shows an enabled «Отозвать»; after a successful «Отозвать» the toast reads «Рецепт отозван» and the item reads «Опубликовать».

### UI-025 Failure message
- Frame: owner decision (ADR 0016 decision 6; architect brief 2026-12-10); not designed
- Applies to: both
- Requirement: On failure an inline alert appears on the page directly below the header row ("Назад" and the trigger), the status and the item stay as before, and the message disappears when the next publication attempt starts.
- Details: Copy exactly: after a failed publish «Не удалось опубликовать рецепт. Попробуйте ещё раз.»; after a failed withdraw «Не удалось отозвать рецепт. Попробуйте ещё раз.». `role="alert"`. Style as the other inline errors of the recipe page (14px regular, `--destructive`, e.g. the delete dialog error), left-aligned within the block's side padding, above the photo and the title. No toast on failure. The item becomes enabled again with its unchanged label and icon. The message stays until the next publication attempt starts (it is removed at that moment, before the result) or the page is left; it is not shown on any other page. Opening the edit dialog or the delete confirmation does not change it.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: With the service rejecting, after «Опубликовать» `getByRole('alert')` reads «Не удалось опубликовать рецепт. Попробуйте ещё раз.», is placed after the header row and before the `h1`, and the menu still offers an enabled «Опубликовать»; choosing it again removes the alert while the request runs.

### UI-026 Late results are ignored
- Frame: ADR 0016 "Client"
- Applies to: both
- Requirement: A publication result that arrives after the user has left the recipe page shows no toast and no error message and changes nothing visible.
- Details: Leaving means navigating to the list, to another recipe or away from the route before the request finishes. The list revision is still raised so that the list is current when it is shown (ADR 0016 "Client"); this is data flow, not a visible element of this page.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: Starting «Опубликовать», clicking "Назад" before the request resolves, then resolving it, shows no «Рецепт опубликован» toast and no alert on the list page.

### UI-027 No status badge
- Frame: Desktop 163:12186, Tablet 163:12898, Mobile 163:13011 (no status marker); owner decision (ADR 0016 decision 6)
- Applies to: both
- Requirement: No published/unpublished badge, label or icon appears on the recipe page or on recipe cards; the status is visible only through the menu item's label.
- Details: Applies to "Все рецепты", "Мои рецепты" and the recipe page in all states.
- Components: none (non-addition)
- Acceptance: On the recipe page and in both lists there is no text «Опубликован», «Опубликовано», «Черновик», «Приватный» or similar status text outside the open menu.

### UI-028 Keyboard and screen reader behaviour of the item
- Frame: recipe-context-menu UI-005, UI-013 (unchanged model); item in 163:12777
- Applies to: both
- Requirement: The publication item is a `menuitem` that is reached with ArrowUp/ArrowDown between «Изменить» and «Удалить» and activated with Enter or Space, and its accessible name is exactly its visible label.
- Details: The icon is hidden from assistive technology. The success toast and the failure alert are announced through their existing live regions (`role="status"`, `role="alert"`). Escape, Tab and outside click behave as recipe-context-menu UI-013.
- Components: REUSE src/components/ui/dropdown-menu.tsx (Radix model)
- Acceptance: Keyboard-only: Tab to the trigger, Enter opens with «Изменить» focused, ArrowDown focuses «Опубликовать», Enter activates it and focus is on the trigger.

### UI-029 Tokens and dark theme
- Frame: all frames listed (light only; no dark frame exists)
- Applies to: both
- Requirement: The publication item, the failure alert and the disabled look use only semantic tokens and opacity, so they work in the dark theme.
- Details: Item text/icon `--foreground` (dark #EDE5D9), highlight `--background` (dark #201E1A), alert text `--destructive` (dark #F4A398) on `--card` (dark #2B2823). Contrast (analyst estimate): light `--destructive` #A0352B on `--card` #FFFCF7 about 6.7:1; dark #F4A398 on #2B2823 above 7:1.
- Components: REUSE tokens in src/index.css
- Acceptance: No hex or palette colour classes in the new markup; in dark theme the item and the alert are readable.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #302B25 (publication item label and icon) | --foreground / --popover-foreground | MAPPED |
| #F8F5EF (publication item highlight, Hover=Publication) | --background | MAPPED |
| #FFFCF7, #E9E1D5, shadow, radius 5 (menu container) | as recipe-context-menu UI-007 (--popover, --border, raw shadow, `rounded-(--radius-control)`) | MAPPED (unchanged) |
| Globe icon 20x20, stroke 1.67 | lucide `Globe`, `size-5` | MAPPED |
| Crossed-out globe icon 20x20 | lucide `GlobeOff`, `size-5` | MAPPED |
| Disabled item look (not designed) | existing `DropdownMenuItem` `data-disabled:opacity-50` | MAPPED (existing style) |
| Failure alert text (not designed) | `text-sm`, --destructive | MAPPED |
| Item height 36 | 44px minimum (`min-h-11`), as recipe-context-menu UI-009 | MAPPED (unchanged rule) |

## Notes
- The design shows only rest and highlighted states of the publication item. Pending (disabled), success and failure come from ADR 0016 decision 6 and the architect brief; their visual treatment reuses existing project styles (disabled menu item, SuccessToast, inline destructive text) rather than a Figma frame.
- Keeping «Изменить» and «Удалить» enabled during a pending publication request is the literal reading of the owner decision ("the item is disabled"). If the architect wants the whole menu locked, that is a v3 change.
- The failure alert's exact typography and spacing are not designed; this spec fixes only placement (directly below the header row, before photo and title), copy, role and colour.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Is the publication item part of the menu | Yes (issue #75, ADR 0016); replaces the 2026-12-10 "out of scope" decision of recipe-context-menu.md | 2026-12-10 |
| Who sees it | Same right as «Изменить»: the creator or an approved administrator (ADR 0016 decision 3) | 2026-12-10 |
| Labels and icons | «Опубликовать» + globe when not published, «Отозвать» + crossed-out globe when published; lucide `Globe` / `GlobeOff` | 2026-12-10 |
| Behaviour on selection | Menu closes, request is sent, focus returns to the trigger, page stays | 2026-12-10 |
| Pending | Item disabled while the request runs, also when the menu is reopened (ADR 0016 decision 6) | 2026-12-10 |
| Success | Existing success toast «Рецепт опубликован» / «Рецепт отозван»; item label and icon flip; no re-read | 2026-12-10 |
| Failure | Inline `role="alert"` below the header row, «Не удалось опубликовать рецепт. Попробуйте ещё раз.» / «Не удалось отозвать рецепт. Попробуйте ещё раз.»; status unchanged; cleared on the next attempt | 2026-12-10 |
| Status badge | None on cards or on the page (ADR 0016 decision 6) | 2026-12-10 |
| Platforms | Identical behaviour on mobile and desktop | 2026-12-10 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-context-menu-v3.md` that states what it supersedes.
