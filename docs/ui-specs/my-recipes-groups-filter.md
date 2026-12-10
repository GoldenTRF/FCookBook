# UI spec: Groups filter on My Recipes and folder icon in the groups selector

Status: FROZEN
Version: 1
Date: 2026-12-10
Task: GitHub issue #91 "Add groups list to My Recipes"
Source: Figma Desktop Bridge (read-only). File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section "My Recipes V3 — Мои рецепты" (174:13914). Frames: "My Recipes / Desktop / Light / V3" 174:14298 (1792×910), "My Recipes / Tablet / Light / V3" 174:14444 (768×1024), "My Recipes / Mobile / Light / V3" 174:14499 (390×844), "My Recipes / Mobile / Groups Open" 174:15110 (390×844). Icon component "V3 / Icon / Folder" 174:13915 (14×14). For comparison: "V2 / Dish / Groups" State=Open 159:11575. Values were read as exact hex and geometry from plugin SVG exports (`exportAsync`) and PNG screenshots; the REST-based tools were not available (no access token), so variable bindings and auto-layout properties were not read. Version/last modified: unknown.
Related frozen specs (not superseded, referenced): `docs/ui-specs/recipe-groups.md` (UI-055 to UI-057, UI-065), `docs/ui-specs/create-dish-v2-v2.md` (UI-034, UI-035 trigger states).

## Scope

Covers: the groups multiselect dropdown on the My Recipes list page (`/my-recipes`): position, width, trigger, menu, states, filtering behaviour, empty result, visibility, persistence of the selection and accessibility, on phone (below 640px) and on tablet/desktop (640px and wider). The optional leading icon in the shared multiselect trigger and its use in the "Группы" selector of the recipe create/edit form.

Does not cover and leaves unchanged: the "Все рецепты" page (`/recipes`); the category selector (no icon); the recipe card, grid columns and card gaps; the "FCookBook" eyebrow text above the h1 and every other difference between these mockups and the current page; the loading and error presentation of the list; group creation, renaming, deletion or reordering; the data contract (`MyRecipeListItem.group_ids` in `src/types/recipes.ts` and the group list read), which is a prerequisite and not UI work.

## Requirements

### UI-001 Dropdown position and spacing on My Recipes
- Frame: Desktop 174:14298, Tablet 174:14444, Mobile 174:14499, Mobile Groups Open 174:15110
- Applies to: both
- Requirement: On `/my-recipes`, when shown (UI-012), the groups dropdown sits between the h1 "Мои рецепты" and the recipe content (grid or empty block), left-aligned, with 32px between the h1 and the trigger and 32px between the trigger and the content below it.
- Details: Measured: Desktop heading block ends at y 121, trigger 153–191, grid starts 223; Tablet heading block ends 174, trigger 206–244, grid 276; Mobile heading block ends 155, trigger 187–225, grid 257. 32px = Tailwind spacing 8. The h1 and the grid themselves are unchanged. While the dropdown is not shown (loading, read error) the page keeps its current spacing between the h1 and the status or error.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx (My Recipes scope only)
- Acceptance: At 390px, 768px and 1280px with loaded recipes the DOM order is h1 → groups trigger → grid; the vertical distance h1 bottom → trigger top and trigger bottom → first card top is 32px each.

### UI-002 Dropdown width and breakpoint
- Frame: Desktop 174:14298, Tablet 174:14444, Mobile 174:14499
- Applies to: both (different widths)
- Requirement: At viewport widths 640px and wider the trigger is 25% of the width of the list block (the content column that holds the h1 and the grid); below 640px it is the full width of the list block. The open menu is always exactly as wide as the trigger.
- Details: Desktop: content column 1224px (x 420–1644), trigger 306px (= 25%). Tablet 768: content column 704px (x 32–736), trigger 176px (= 25%). Mobile 390: content column 350px (x 20–370), trigger 350px (100%); open menu 350px (174:15110). The frames only bound the switch between 390px and 768px; the breakpoint is fixed at 640px (Tailwind `sm`), the project's mobile/desktop split used in recipe-groups.md. Height as UI-004 (at least 44px).
- Components: EXTEND src/pages/recipes/RecipesPage.tsx; REUSE the MultiSelect menu width (trigger width)
- Acceptance: At 639px the trigger width equals the section width; at 640px, 768px and 1280px it equals 25% of the section width (±1px); the open menu width equals the trigger width in every case.

### UI-003 Trigger content and internal layout
- Frame: Desktop 174:14298 (trigger 420–726 × 153–191), Mobile Groups Open 174:15110 (20–370 × 187–225), Folder 174:13915
- Applies to: both
- Requirement: The My Recipes trigger shows, left to right, the folder icon (UI-005), the label "Группы", and at the right edge the number of selected groups ("0" when none).
- Details: Horizontal padding 16px; icon 14×14 vertically centred; 4px between the icon and the label (icon+label group 62×16 = 14 + 4 + 44); label and count 12/16 medium as the existing trigger; the count is right-aligned against the 16px right padding. Copy: "Группы". The count shows the number of currently selected existing groups (UI-013). Design count samples "0" (174:14298, 174:14444, 174:14499) and "2" (174:15110).
- Components: EXTEND src/components/recipes/RecipePickers.tsx (MultiSelect: optional leading icon, UI-006); REUSE the existing label/count layout
- Acceptance: The trigger renders an icon element before the text "Группы" and the count at the right; with no selection the count is "0"; the icon-to-label gap is 4px; padding 16px left and right.

### UI-004 Trigger states
- Frame: Default 174:14298 / 174:14444 / 174:14499 (border #E9E1D5), Open 174:15110 (border #AEA18E); other states from recipe-groups UI-055 and create-dish-v2-v2 UI-034
- Applies to: both
- Requirement: The My Recipes trigger looks and behaves exactly like the existing groups trigger of the recipe form (recipe-groups UI-055) in every state: rest, hover, keyboard focus, open and disabled.
- Details: At least 44px high (design 38), radius 5, fill `--card`, label and count `--muted-foreground`; rest border `--field-border`; hover border `--field-border-hover` with fill `--background`; keyboard focus a 1px `--ring` border without outline, halo or shadow, text `--foreground`; open border `--field-border-active`. The design draws label, count and icon in #302B25; mapped to the existing trigger colours under the owner-approved deviation recipe-groups Q1. No required and no error state.
- Components: REUSE src/components/recipes/RecipePickers.tsx (trigger classes)
- Acceptance: Computed styles of the My Recipes trigger equal those of the form's groups trigger at rest, on hover, on keyboard focus and when open.

### UI-005 Folder icon
- Frame: "V3 / Icon / Folder" 174:13915; its instances in 174:14298, 174:14444, 174:14499, 174:15110
- Applies to: both
- Requirement: The trigger icon is the lucide-react `Folder` icon at 14×14px with lucide's default stroke width 2 (1.1667px rendered at 14px), round caps and joins, decorative (hidden from assistive technology), drawn in the same colour as the trigger label in every state.
- Details: The Figma SVG is the lucide `Folder` path scaled 14/24 (e.g. `M20 20a2 2 0 0 0 2-2V8…` → `M11.666 11.6667…`, stroke 1.16667), so no SVG import is needed. Colour: Figma #302B25, identical to the label colour in the design; mapped to the label colour of UI-004: `--muted-foreground` at rest, on hover and when open, `--foreground` on keyboard focus; disabled by the trigger's opacity. No hex value in markup.
- Components: REUSE lucide-react `Folder`
- Acceptance: The trigger contains an `svg` with the lucide Folder geometry, 14px wide and high, `aria-hidden="true"`, whose stroke colour equals the computed text colour of the label at rest and on keyboard focus.

### UI-006 Shared multiselect: optional leading icon
- Frame: Folder 174:13915 in 174:15110; "V2 / Dish / Groups" 159:11575 (label without icon, 44×16)
- Applies to: both
- Requirement: The shared multiselect trigger accepts an optional icon shown before the label with the size, gap and colour of UI-003 and UI-005; without an icon the trigger renders exactly as today.
- Details: The icon is part of the left-hand label group; the count stays at the right. The accessible name stays "<label>, выбрано: N" and does not include the icon. Category selector: no icon (no design shows one).
- Components: EXTEND src/components/recipes/RecipePickers.tsx (MultiSelect, used by CategorySelect and GroupSelect)
- Acceptance: The category trigger renders no icon and its markup and styles are unchanged; a trigger given an icon renders it before the label, 14px, with a 4px gap.

### UI-007 Folder icon in the recipe form groups selector
- Frame: Folder 174:13915 (owner decision to use it on every "Группы" trigger); form selector per recipe-groups UI-055 (159:11638)
- Applies to: both
- Requirement: The "Группы" trigger in the recipe create and edit form shows the same folder icon (UI-005) before "Группы"; the category trigger "Категория" shows no icon.
- Details: Everything else in recipe-groups UI-054 to UI-060 and UI-065 stays as frozen there (heading "Положить в группу", full width, states, menu, accessible name "Группы, выбрано: N"). recipe-groups.md is not edited.
- Components: EXTEND src/components/recipes/RecipePickers.tsx (GroupSelect passes the icon)
- Acceptance: On `/my-recipes/new` and in edit of one's own recipe the groups trigger contains the 14px folder icon before "Группы"; the category trigger has no `svg` before "Категория".

### UI-008 Groups menu on My Recipes
- Frame: Mobile Groups Open 174:15110 (menu 20–370 × 233–387); recipe-groups UI-056
- Applies to: both
- Requirement: Opening the trigger shows the same groups menu as the recipe form (recipe-groups UI-056): below the trigger, as wide as the trigger, the user's real groups ordered by position, each with the round marker; selecting an option toggles it and keeps the menu open.
- Details: Fill `--popover` (#FFFCF7), border (#E9E1D5), radius 5, shadow y4 blur 8 #302B25 at 13%; rows 36px in design, at least 44px as implemented; unselected marker 13px ring and label `--muted-foreground` (#6D6559); selected marker filled `--primary` with a `--primary-foreground` dot (#61BC49 / white); hover/focus row fill `--background`. Vertical offset from the trigger is the existing menu offset of the shared multiselect (design shows 8px here and in 159:11575; unchanged). Options are data from the user's groups (currently "Любимые", "Попробую"); the mock's "На неделю", "Любимые", "Для гостей", "Попробовать" is obsolete sample data. Long names wrap.
- Components: REUSE src/components/recipes/RecipePickers.tsx (GroupSelect/MultiSelect menu)
- Acceptance: With the groups "Любимые", "Попробую" the menu lists exactly these in position order; selecting both leaves the menu open, both marked, count "2"; selecting "Любимые" again unmarks it, count "1".

### UI-009 Menu loading, error and empty states
- Frame: not designed; recipe-groups UI-057
- Applies to: both
- Requirement: The My Recipes groups menu shows "Загрузка групп…" while the group list loads, the existing `ReadError` with "Повторить" on a read error, and "Групп пока нет" when the user has no groups, exactly as in the form.
- Details: Same copy, roles and styles as recipe-groups UI-057. In these states the recipe list stays as filtered by the current selection.
- Components: REUSE src/components/recipes/RecipePickers.tsx, src/components/recipes/recipe-ui.tsx (`ReadError`)
- Acceptance: With the group read pending, rejecting or empty the open menu shows "Загрузка групп…", "Не удалось загрузить данные. Попробуйте ещё раз." with "Повторить", or "Групп пока нет" respectively.

### UI-010 Filter semantics
- Frame: Mobile Groups Open 174:15110 (count 2, grid below); owner decision 2026-12-10
- Applies to: both
- Requirement: With no group selected the page shows all of the user's recipes; with one or more groups selected it shows only recipes that belong to at least one selected group (OR), each recipe exactly once, in the existing list order; the list updates on each toggle.
- Details: Membership comes from the recipe's group IDs in the My Recipes list data. There is no apply button (none in the design). Recipes created, edited or deleted while a filter is active follow the same rule when the list reloads.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx
- Acceptance: Given recipe A in "Любимые", B in "Любимые" and "Попробую", C in none: no selection shows A, B, C; "Любимые" shows A, B; "Любимые" + "Попробую" shows A, B with B once; "Попробую" shows B; order matches the unfiltered order.

### UI-011 Empty filter result
- Frame: owner decision 2026-12-10 (empty block of the current My Recipes page)
- Applies to: both
- Requirement: When the filter (or the user's list) yields no recipes, the existing My Recipes empty block "У вас пока нет рецептов" with the button "Добавить рецепт" is shown below the dropdown, and the dropdown stays visible and usable.
- Details: Copy, styles and the button target (`/my-recipes/new`) are unchanged; 32px between the trigger and the block (UI-001).
- Components: REUSE the existing empty block in src/pages/recipes/RecipesPage.tsx
- Acceptance: Selecting a group that contains none of the user's recipes shows the trigger, then "У вас пока нет рецептов" and "Добавить рецепт"; unselecting it restores the cards.

### UI-012 When the dropdown is shown
- Frame: owner decision 2026-12-10
- Applies to: both
- Requirement: The dropdown is rendered only after the My Recipes list has loaded successfully, including when the list is empty; it is not rendered while the list is loading or when the list read failed.
- Details: Loading ("Загрузка рецептов…") and the read error with "Повторить" keep their current presentation directly under the h1. After a successful retry the dropdown appears.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx
- Acceptance: With the list read pending there is no "Группы" trigger; with it rejected there is none; with an empty list the trigger and the empty block are shown.

### UI-013 Selection stored per user
- Frame: owner decision 2026-12-10
- Applies to: both
- Requirement: The selected group IDs are stored in the browser's localStorage per signed-in user and restored when that user returns to or reloads `/my-recipes`; stored IDs of groups that no longer exist are dropped and neither filter nor count.
- Details: Another user in the same browser has an independent selection. A selection whose IDs are all dropped behaves as "no group selected". The trigger count equals the number of selected groups that exist. Unavailable or unreadable storage behaves as an empty selection without an error message.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx (and a hook/helper as assigned by the architect)
- Acceptance: Selecting "Любимые", reloading `/my-recipes` shows "Любимые" marked, count "1" and the filtered list; signing in as another user shows count "0"; a stored ID of a deleted group is ignored and removed from storage.

### UI-014 Accessibility
- Frame: whole scope; recipe-groups UI-056, UI-065
- Applies to: both
- Requirement: The My Recipes trigger has the accessible name "Группы, выбрано: N" and exposes its expanded state; the menu is a multiselect list named "Группы" with keyboard behaviour identical to the form; tab order is h1 → groups trigger → recipe cards (or "Добавить рецепт").
- Details: Arrow keys move between options, Space/Enter toggle, Escape and outside click close and return focus to the trigger; on keyboard opening the first option takes focus. The folder icon is `aria-hidden`. Touch target at least 44px high. No visible heading above the trigger (none in the design). Focus restore to the originating card or h1 after leaving a recipe page is unchanged.
- Components: REUSE src/components/recipes/RecipePickers.tsx
- Acceptance: A screen reader announces "Группы, выбрано: 0" for the trigger; Tab from the page start within the main content reaches the trigger before the first card; Escape closes the menu with focus on the trigger.

### UI-015 Dark theme and tokens
- Frame: none (light frames only)
- Applies to: both
- Requirement: All new markup, including the icon, uses semantic tokens so the dropdown works in dark theme without hex values.
- Details: Dark values follow `.dark` in src/index.css (`--card` #2B2823, `--field-border` #403A32, `--muted-foreground` #BFB4A4, …).
- Components: REUSE tokens
- Acceptance: No hex or palette colour classes in the new markup; trigger, icon and menu are readable in dark theme.

### UI-016 All Recipes unchanged
- Frame: owner decision 2026-12-10
- Applies to: both
- Requirement: The "Все рецепты" page (`/recipes`) shows no groups dropdown and keeps its current layout and spacing.
- Details: The dropdown, filter and stored selection apply to the My Recipes scope only.
- Components: none
- Acceptance: `/recipes` renders no "Группы" trigger; its h1-to-grid spacing is unchanged.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 (trigger fill, menu fill) | --card / --popover | MAPPED |
| #E9E1D5 (trigger border at rest, menu border) | --field-border / --border | MAPPED |
| #AEA18E (trigger border when open, 174:15110) | --field-border-active | MAPPED |
| #302B25 (label "Группы", count, folder icon stroke) | --muted-foreground at rest/hover/open, --foreground on keyboard focus, as the existing trigger | MAPPED (owner-approved deviation recipe-groups Q1) |
| #6D6559 (option labels, unselected marker) | --muted-foreground | MAPPED |
| #61BC49 + white (selected marker) | --primary + --primary-foreground | MAPPED (as recipe-groups) |
| #302B25 at 13%, y4 blur 8 (menu shadow) | existing menu shadow | UNMAPPED (as before) |
| Radius 5 (trigger, menu) | `rounded-[5px]` | UNMAPPED (as before) |
| Gaps 32 (h1 → trigger, trigger → content) | spacing 8 | MAPPED |
| Icon 14px, gap 4, padding 16 | size 3.5, gap 1, px 4 | MAPPED |
| Text 12/16 medium (label, count) | `text-xs font-medium` | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Filter semantics | No selection → all my recipes; several → recipes in at least one selected group (OR), each once (UI-010). | 2026-12-10 |
| Empty result | Existing empty block "У вас пока нет рецептов" + "Добавить рецепт" under the visible dropdown (UI-011). | 2026-12-10 |
| Visibility | Shown once the list has loaded (also empty); not while loading or on a read error (UI-012). | 2026-12-10 |
| Persistence | localStorage per user, restored on return/reload; non-existent group IDs dropped (UI-013). | 2026-12-10 |
| Menu and accessibility | Menu stays open while toggling; keyboard and screen reader as the existing MultiSelect; name "Группы, выбрано: N" (UI-008, UI-014). | 2026-12-10 |
| Options | The user's real groups from the database, not the mock's obsolete four (UI-008). | 2026-12-10 |
| Form icon | The folder icon also appears on the form's "Группы" trigger; category gets none (UI-007). | 2026-12-10 |
| All Recipes | No changes (UI-016). | 2026-12-10 |
| Width breakpoint | Frames bound it between 390px and 768px; fixed at 640px (`sm`), the project's mobile/desktop split (UI-002). | 2026-12-10 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `my-recipes-groups-filter-v2.md` that states what it supersedes.
