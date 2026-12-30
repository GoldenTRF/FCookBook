# UI spec: Recipe lists — filters panel

Status: FROZEN
Version: 1
Date: 2026-12-30
Task: issue #225 «Recipe lists: filters panel on all list pages»
Source: Figma Desktop Bridge (read-only). File: «FCookBook — Design System & App». Components (Design System → «Recipe Lists — 0.5.0»): Filter Button 371:30220 (variants frame 371:30221; 371:30068…371:30214), Filter Chip 371:30553 (frame 371:30554; 371:30495…371:30545), Filter Section 371:30976 (frame 371:31002; 371:30576…371:30942), Filters Panel 371:31840 (frame 371:31841; 371:31028, 371:31101, 371:31206, 371:31304, 371:31434, 371:31507, 371:31612, 371:31710). Caption «5. Панель фильтров и меню сортировки» 383:127294 (filter parts only). Screens (page «0.5.0 — Реализация»): Recipes All / Desktop / Light / Default 371:32895, Recipes All / Desktop / Light / Filters Panel Open 371:33743, Recipes Mine / Desktop / Light / Filters Active 371:34570, Recipes Mine / Desktop / Light / Filters Panel Open 371:34988, Recipes Mine / Mobile / Light / Filters Active 371:36906, Recipes Mine / Mobile / Light / Filters Panel Open 371:37281, Recipes Mine / Desktop / Dark / Filters Panel Open 371:39024, Recipes Mine / Mobile / Dark / Filters Panel Open 371:39946, Group Page / Desktop / Light / Filters Open 430:161888, Group Page / Desktop / Dark / Filters Open 433:186084, Favourites / Desktop / Light / Loading 463:380885, «Избранное» caption 462:379918. Version/last modified: unknown.
Supersedes:
- my-recipes-groups-filter.md: UI-001, UI-002, UI-003, UI-004, UI-005, UI-006, UI-008, UI-014, UI-015 (all); UI-016 only the clause «keeps its current layout and spacing» (its «no groups dropdown on `/recipes`» rule stays true: no «Группы» section there). Register note: UI-007 is already obsolete since #197 (the recipe form it describes was removed); not superseded by this spec.
- groups-page.md: UI-051 the clause «Today this is only the «Тип блюда» filter, with the same width rules as on «Мои рецепты» (full width below 640 px, a quarter of the list width from 640 px)» and «The search field, «Фильтры» sheet and sort drawn in the frames are reference only» (the «Фильтры» part; search and sort remain out of scope); UI-060 the look/width clause «without the button it has the same width as «Тип блюда» (full width below 640 px, a quarter of the list width from 640 px)» and its Acceptance (the «Группы» filter and its behaviour stay, now as a panel section).
- favourites-page.md: UI-011 the clause «Today this is only the «Тип блюда» filter, with the same width rules as on «Все рецепты» (full width below 640 px, a quarter of the list width from 640 px)» and «the «Фильтры» sheet … arrive with #71 and #109» (the «Фильтры» part only). UI-013 is not superseded.
Inherits: my-recipes-groups-filter UI-009 (option loading, error and empty copy), UI-010 (OR within «Группы»), UI-012 (All/Mine filters only after a successful list read), UI-013 (per-user stored selection, unknown ids dropped); recipe-list-states UI-001…UI-005, UI-009; favourites-page UI-012, UI-013; groups-page UI-051 (toolbar shown during group loading, as implemented), UI-059, UI-061 and owner decision 2 (group page selection not stored); issue #89 GC-01, GC-02, GC-04 (group recipe counts); issue #93 AC-2 (AND between filters), AC-4.

## Scope

Covers «Все рецепты» (`/recipes`), «Мои рецепты» (`/my-recipes`), the group page (`/groups/:groupId`) and «Избранное» (`/favourites`), light and dark, phone and desktop: the «Фильтры» button that replaces the inline filter fields, the active-filter chip row with «Сбросить», and the Filters Panel (desktop side panel, phone full screen) with the sections «Группы» («Мои рецепты» only) and «Тип блюда» (all four pages).

Not covered (owner decision 1): the search field, the «Сортировка» button and menu, the phone «Сортировка» panel section, the grid/list switch, and the «N рецептов» / «N из M рецептов» counter under the page title (#241). The «Настроить» button of the «Группы» section is not built (owner decision 2). The design update for group counts is #242.

Implementation constraint (not UI): the panel renders its sections from a per-page configuration, so a later filter adds a section entry only; button counter, chips, «Сбросить» and «Показать N рецептов» derive from that configuration.

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Sheet (Radix dialog, overlay, side) | REUSE | src/components/ui/sheet.tsx (right side on desktop; full screen on phones per UI-013 — EXTEND only if the existing sides cannot give it) |
| Checkbox | REUSE | src/components/ui/checkbox.tsx (20 px) |
| Button (outline, default/primary, link, ghost icon) | REUSE | src/components/ui/button.tsx |
| ReadError, formatRecipeCount | REUSE | src/components/recipes/recipe-ui.tsx, src/components/recipes/formatRecipeCount.ts |
| Filter button | NEW | «Фильтры» with icon and count badge |
| Active filter chips row | NEW | Filter Chip + «Сбросить» |
| Filter section | NEW | collapsible header + checkbox options |
| Filters panel | NEW | header, sections from config, footer |
| CategoryFilterToolbar | REMOVE | src/components/recipes/CategoryFilterToolbar.tsx |
| GroupFilterSelect, CategoryFilterSelect, MultiSelect, MultiSelectOptions | REMOVE | src/components/recipes/RecipePickers.tsx (no other users; the wizard uses WizardMultiSelect) |

## Requirements

### Toolbar and placement — Frames: 371:32895, 371:34570, 371:36906, 430:161888, 463:380885; applies to: both

#### UI-001 One «Фильтры» button replaces the filter fields
On all four pages the inline «Тип блюда» and «Группы» dropdown fields are gone; in their place one «Фильтры» button sits left-aligned directly below the page header. Nothing else is in the toolbar row.
Acceptance: no «Тип блюда, выбрано: N» or «Группы, выбрано: N» trigger exists on any of the four pages; a button with the visible text «Фильтры» is the first control after the header.

#### UI-002 Vertical rhythm
Header, toolbar, chip row (when shown) and list or state block are stacked with 24 px between them from 1024 px and 16 px below 1024 px.
Frame / applies to: Main 371:34630 (gap 24), Main 371:36919 (gap 16); both

#### UI-003 When the button is shown
The visibility rules of the filter controls do not change, per page: «Все рецепты» and «Мои рецепты» show the button only after the list read succeeded and the list has recipes (my-recipes-groups-filter UI-012, recipe-list-states UI-009): not while loading, not after a read error, not in Empty. The group page shows it while the group loads (groups-page UI-051, as implemented) and with recipes, not in its Empty state, as today. «Избранное» shows it in the default, no results, loading and error states and not in Empty (favourites-page UI-013). In No results it stays visible and usable on every page (recipe-list-states UI-005). Wherever shown it is enabled.
Acceptance: on `/recipes` with the read pending there is no «Фильтры» button; on `/favourites` with the read pending the button is present and enabled.

### Filter button — Component: Filter Button 371:30220 (371:30068…371:30214); applies to: both

#### UI-004 Look
Label «Фильтры» Inter 14/20 weight 500 `--foreground`, preceded by a 16 px filter icon (closest Lucide `sliders-horizontal`, stroke `--foreground`, `aria-hidden`) with an 8 px gap. Fill `--card`, 1 px `--input` border, radius 5 (`--radius-control`). Height 44 px below 768 px and 40 px from 768 px; padding left 16 px, and with the badge right 12 px (variant Count=N 371:30085); without the badge the padding follows variant Count=0 371:30068. The label is shown at every width (owner decision 3; the 44 px icon-only variant is not used).

#### UI-005 Count badge
When at least one option is selected across all sections, a badge follows the label after 8 px: min width 20 px, height 20 px, padding 0 4 px, radius 5, fill `--sidebar-active-item`, number Inter 12/16 weight 500 `--foreground`. The number is the total of selected options of all sections of the page (for example 1 group + 1 dish type = «2»). At 0 the badge is not rendered. While option reads are still pending the badge is not rendered.
Acceptance: on «Мои рецепты» with one group and one dish type selected the badge reads «2»; clearing both removes the badge.

#### UI-006 States
Hover: fill `--sidebar-hover`. Pressed: fill `--accent-pressed`. Keyboard focus: 2 px `--ring` focus ring; border stays `--input`. Text and icon colours do not change.

#### UI-007 Semantics
The button opens the panel, has `aria-haspopup="dialog"` and exposes `aria-expanded` (true while the panel is open). Its accessible name contains «Фильтры» and, when the badge is shown, its number.

### Active filters row — Frames: Active filters 371:34679, 371:36956; Component: Filter Chip 371:30553; applies to: both

#### UI-008 Row
When at least one option is selected, a row follows the toolbar: one Filter Chip per selected option, then a «Сбросить» link button; items wrap, 8 px gap in both directions. With no selection the row is not rendered. Chips are ordered by section order («Группы», then «Тип блюда») and, within a section, by option order, not by selection order (owner decision 2026-12-30).
Acceptance: on «Мои рецепты» selecting «Завтраки», then the group «Для детей» shows chips «Для детей», «Завтраки», then «Сбросить».

#### UI-009 Chip look
Hit area 44 px high containing a 36 px surface: fill `--muted`, radius 5, padding left 12 px, right 8 px, gap 4 px. Content: the section's 14 px icon (Lucide `folder` for «Группы», `utensils` for «Тип блюда», stroke `--icon`, `aria-hidden`), the option name Inter 14/20 weight 500 `--foreground`, a 16 px Lucide `x` (`aria-hidden`) in `--muted-foreground`. Hover: surface `--secondary`, `x` `--foreground`. Pressed: surface `--accent-pressed`, `x` `--foreground`. Keyboard focus: 2 px `--ring` ring around the surface.
Frame / applies to: 371:30495, 371:30502, 371:30509, 371:30516; both

#### UI-010 Chip removes its option
The whole chip is one button; activating it deselects that option (as unticking it in the panel), and the list, badge and row update immediately. Its accessible name is «Убрать фильтр «<option name>»», for example «Убрать фильтр «Для детей»». After removal focus moves to the next chip, or to «Сбросить» if it was the last chip.
Acceptance: activating «Убрать фильтр «Завтраки»» leaves «Завтраки» unticked in the panel and the badge one lower.

#### UI-011 «Сбросить»
Link button «Сбросить» (Button Link, Small: 36 px surface, padding 0 16 px, Inter 14/20 weight 500, text `--primary-hover` as the Link variant, no icon) clears every filter selection of the page with the same effect as recipe-list-states UI-004 («Сбросить фильтры»). After activation the row disappears and focus moves to the «Фильтры» button.
Frame / applies to: 371:34696; both

### Filters panel — Component: Filters Panel 371:31840; Frames: 371:33743, 371:34988, 371:37281, 430:161888; applies to: both

#### UI-012 Desktop placement (from 768 px)
The panel is a modal dialog fixed to the right edge, 400 px wide, full viewport height, fill `--popover`, shadow `--shadow-menu`; the page behind is covered by an `--overlay` layer.
Frame / applies to: 371:31028, 371:31101; desktop

#### UI-013 Phone placement (below 768 px)
The panel covers the whole viewport (full width and height, fill `--popover`), above the top and bottom bars.
Frame / applies to: 371:31206, 371:31304, 371:37281; mobile

#### UI-014 Structure and scrolling
Header, body (sections), footer stacked vertically. Header and footer stay fixed; only the body scrolls when the sections are taller than the space between them.

#### UI-015 Header
Title «Фильтры» as an h2, Inter 18/28 weight 600 `--foreground`, and at the right a ghost icon button with a 20 px Lucide `x` and the accessible name «Закрыть фильтры». Desktop: padding 16 px top, 24 px left, 16 px right, 8 px bottom; close button 40 × 40. Phone: padding 8 px top and bottom, 16 px left, 4 px right; close button 44 × 44 (header 60 px).
Frame / applies to: Header 371:31102 (desktop), 371:31305 (phone)

#### UI-016 Body
Sections stacked with 16 px gap; padding 8 px top, and 24 px left/right on desktop, 16 px on phones. «Мои рецепты» shows «Группы» then «Тип блюда»; «Все рецепты», the group page and «Избранное» show only «Тип блюда». No «Сортировка» section and no «Настроить» button (owner decisions 1, 2).
Frame / applies to: Sections 371:31108, 371:31312

#### UI-017 Footer
Two equal-width buttons with 8 px gap: outline «Сбросить» (`--card` fill, 1 px `--input` border, `--foreground` label) then primary «Показать N рецептов» (`--primary` fill, `--primary-foreground` label), labels Inter 14/20 weight 500. Desktop: buttons 40 px high, padding 16 px top, 24 px left, right and bottom. Phone: buttons 44 px high, padding 16 px on all sides.
Frame / applies to: Footer 371:31193 (desktop), 371:31421 (phone)

#### UI-018 «Показать N рецептов»
N is the number of recipes the page list shows under the current selection (including 0), written with formatRecipeCount: «Показать 1 рецепт», «Показать 2 рецепта», «Показать 6 рецептов», «Показать 0 рецептов». It updates on every change. Activating it only closes the panel.
Acceptance: on the group page with «Супы» matching 2 recipes the button reads «Показать 2 рецепта».

#### UI-019 Footer «Сбросить»
Clears every filter selection of the page (as UI-011 and recipe-list-states UI-004); the panel stays open, all badges disappear and N becomes the full count.

#### UI-020 Selection applies immediately
Ticking or unticking an option filters the list behind the panel at once; there is no apply step. Semantics stay: OR within a section (my-recipes-groups-filter UI-010), AND between sections (issue #93 AC-2); stored selections as before (my-recipes-groups-filter UI-013 and its «Тип блюда» equivalents on «Все рецепты» and «Мои рецепты»; favourites-page UI-012; group page not stored).

#### UI-021 Open, close and focus
Opening moves focus into the panel and traps it there while open; the page behind is inert. The panel closes on the close button, Esc, a click on the overlay (desktop), or «Показать N рецептов»; after closing, focus returns to the «Фильтры» button.
Acceptance: Esc closes the panel and `document.activeElement` is the «Фильтры» button; Tab from the last footer button wraps inside the panel.

#### UI-022 Dialog semantics
The panel has role dialog, `aria-modal="true"` and the accessible name «Фильтры» (its h2).

### Filter section — Component: Filter Section 371:30976 (371:30576…371:30942); Frames: 371:34988, 371:33743; applies to: both

#### UI-023 Header
A 44 px row whose toggle fills the width: padding 0 8 px, radius 5; left group (8 px gaps) = 16 px icon (Lucide `folder` for «Группы», `utensils` for «Тип блюда», stroke `--icon`, `aria-hidden`), title Inter 14/20 weight 600 `--foreground` («Группы» / «Тип блюда»), count badge as UI-005 showing the number selected in this section (not rendered at 0); a 16 px chevron (`aria-hidden`, `--muted-foreground`) at the right end, pointing up when expanded and down when collapsed. Header and options are 4 px apart.

#### UI-024 Header states and keyboard
The toggle is one button with `aria-expanded`; Enter and Space toggle it. Hover: fill `--sidebar-hover`. Keyboard focus: 2 px `--ring` ring. Tab order inside the panel: close button, then each section header followed by its options when expanded, then footer buttons.
Frame / applies to: 371:30609, 371:30642; both

#### UI-025 Expanded state on open
Every time the panel opens, the first section is expanded and the others collapsed (owner decision 2026-12-30); the user's toggles last until the panel closes. A collapsed section shows only its header.
Acceptance: on «Мои рецепты» opening the panel shows «Группы» expanded and «Тип блюда» collapsed even with a dish type selected; expanding «Тип блюда», closing and reopening shows it collapsed again.

#### UI-026 Options
An expanded section lists all its options (no «показать ещё») as checkbox rows, indented 32 px from the section's left edge: each row 44 px high, 20 px checkbox, 8 px gap, label Inter 14/20 regular `--foreground`; long names wrap. Unchecked: fill `--card`, 1.5 px `--input` border, radius 5. Checked: fill `--primary` with a 14 px check in `--primary-foreground`. Options: the user's groups in position order; dish types in the existing category order. The checkbox's accessible name is the option name.
Frame / applies to: Options 371:30594; both

#### UI-027 Group recipe count
Each «Группы» option shows its recipe count right after the name with an 8 px gap, Inter 12/16 weight 500 `--muted-foreground`, `aria-hidden`; the option's accessible description is the count in words via formatRecipeCount («3 рецепта»). The count covers the whole «Мои рецепты» listing regardless of either filter and follows re-reads (issue #89 GC-04). Deviation from the mockup, which shows no count (owner decision 4; design update #242).
Acceptance: with «Любимые» holding 3 of the user's recipes and a dish-type filter matching one of them, the option reads «Любимые 3» and is described as «3 рецепта».

#### UI-028 Option loading, error and empty
An expanded section whose options are still loading shows «Загрузка групп…» / «Загрузка типов блюд…» (role status); on a read error the existing ReadError with «Повторить»; «Группы» with no groups shows «Групп пока нет» (my-recipes-groups-filter UI-009). Text Inter 14/20, empty text `--muted-foreground`.

### Themes — Frames: 371:39024, 371:39946, 433:186084; applies to: both

#### UI-029 Dark theme
All colours above are the semantic tokens listed in the mapping; dark mode uses their `.dark` values with no other change. No hex or palette classes in new markup.
Acceptance: in dark mode the panel fill is `--popover` (#2F2B26), the overlay `rgb(0 0 0 / 0.5)`, the badge `--sidebar-active-item` (#2D432E).

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 button, checkbox, outline fill | --card | MAPPED |
| #857B6D borders | --input | MAPPED |
| #ECE4D5 hover (button, section header) | --sidebar-hover | MAPPED |
| #E4DACA pressed | --accent-pressed | MAPPED |
| #21852B focus ring | --ring | MAPPED |
| #E4EED3 count badge | --sidebar-active-item | MAPPED |
| #F1E7D5 chip surface | --muted | MAPPED |
| #EBE0CE chip hover | --secondary | MAPPED |
| icon strokes (type icons) | --icon | MAPPED |
| #675F53 chevron, chip ×, group count | --muted-foreground | MAPPED |
| #2F2A22 text | --foreground | MAPPED |
| #FFFCF7 panel fill | --popover | MAPPED |
| #21852B primary button, checked box | --primary | MAPPED |
| #FFFCF7 primary label, check | --primary-foreground | MAPPED |
| #1A7029 link «Сбросить» | --primary-hover | MAPPED |
| panel shadow 0 20 64 #2F2A22 18 % | --shadow-menu | MAPPED |
| page dim (caption «над --overlay») | --overlay | MAPPED |
| radius 5 | --radius-control | MAPPED |
| spacing 4/8/12/16/24/32 | Tailwind 1/2/3/4/6/8 | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Search, «Сортировка» (button, menu, phone section), grid/list switch and the header counter are drawn — build them? | No; out of scope. Header counter moved to #241. | 2026-12-30 |
| «Настроить» in the «Группы» section opens the removed «Мои группы» dialog. | Remove the button; header has title and counter only. | 2026-12-30 |
| Toolbar layout without search and sort. | «Фильтры» on the left under the title, with its text label on all widths. | 2026-12-30 |
| Group options have no recipe count in the mockup. | Keep the count (GC-04); design update #242. | 2026-12-30 |
| Unchanged filter behaviour (semantics, storage, visibility, no results, waiting for option reads). | Keep, by reference. | 2026-12-30 |
| Screen-reader name of an active chip. | «Убрать фильтр «<label>»». | 2026-12-30 |
| Which sections are expanded on open. | First expanded, others collapsed, on every open; toggles last while open. | 2026-12-30 |
| Group page frame 430:161888 has no counter and no chip row with a selection. | Stale; the group page gets the counter and chip row like the others. | 2026-12-30 |
| Height of the labelled button on phones (Figma has the label only at 40 px). | 44 px below 768 px, 40 px from 768 px. | 2026-12-30 |
| Where the group count goes in a checkbox row. | Right after the name, 8 px gap, Inter 12/16 medium `--muted-foreground`, aria-hidden; description «N рецептов». | 2026-12-30 |
| Button during page loading. | As each page does today: group page and «Избранное» shown and enabled, sections show loading/error/empty; «Все» and «Мои» hidden while loading or after a read error. | 2026-12-30 |
| Chip order. | Section order, then option order; «Сбросить» last. | 2026-12-30 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-filters-panel-v2.md` that states what it supersedes.
