# UI spec: Recipe card 0.5.0 (grid view)

Status: FROZEN
Version: 1
Date: 2026-12-24
Task: GitHub issue #138 (recipe card redesign, card action menu, mock favourite toggle)
Source: Figma Desktop Bridge (read-only; no REST token, so node trees and effect styles were not readable; values come from component descriptions, text styles, variables and screenshots). File: «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX). Components (source of truth, win over mockups and captions): page `Design System`, section «Recipe Card — Карточка рецепта» (359:173633): `Recipe Card` (359:174318; variants Default 359:173902, Hover 359:173949, Focus 359:173996, Menu Open 359:174044, dark 359:174110..359:174252), `Recipe Card / Difficulty` (359:173676), `Recipe Card / Category Chip` (359:173685), `Recipe Card / Category Overflow` (359:187836), `Recipe Card / Hidden Badge` (359:173702), `Recipe Card / Photo Placeholder` (359:173709), `Recipe Card / Favourite Button` (359:173823, Placement=Photo only), `Recipe Card / Menu Button` (359:173856), `Action Menu` (359:173901, Context=Card; Context=Recipe page only for the «Поделиться» icon and wording), `Account Menu Item` (349:170066), `Alert Dialog` (371:25908). Mockups and behaviour: page `0.5.0`, section «Recipe Card — Карточка рецепта» (359:175147), caption «Caption — Карточка рецепта и строка списка» (359:184513); page `0.5.0 — Реализация`, section «04 · Все и Мои рецепты» (371:32421), caption (371:40433). Frame ids inside the sections were not readable; requirements cite the section or caption instead. Version/last modified: unknown.

## Scope

Covers the recipe card of the grid view on «Все рецепты» (`/recipes`) and «Мои рецепты» (`/my-recipes`) on phone, tablet and desktop, light and dark themes: the grid columns, card structure and content (photo, «Скрыт» badge, title, meta row, categories), the mock favourite ♥ toggle, the ⋯ action menu on the user's own recipes, the publish/hide confirmation dialog and its outcome, and «Изменить» from the card.

Does not cover: Recipe Row and the list view, the grid/list view switch, the page header, search, filters, sorting, skeletons, empty and error states of the list page, the recipe page and its ⋯ menu (stays visually unchanged), real favourites (data, persistence, filtering), «Поделиться» and «Группы…» functionality (both disabled here), the 0.5.0 `Toast` restyle of the success notice, data/service/SQL work (ingredient count, publish request) beyond what the UI displays.

## Requirements

### UI-001 Grid columns and spacing
- Frame: section 359:175147 (`Recipe List / … / Grid`), caption 359:184513 «Колонки»; owner decision 2026-12-23
- Applies to: both
- Requirement: The card grid uses viewport breakpoints: below 768 px one column, page side margins 16, gap 16; 768–1023 px two columns, margins 24, gap 24; 1024–1279 px two columns, from 1280 px three columns, margins 32, gap 24 (row and column gaps equal).
- Details: Every card is exactly one column wide (FILL); all cards in a row have the same width.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx: current grid uses container widths 42rem/64rem and gap 16/24 without the 1280 step.
- Acceptance: at widths 375, 800, 1100 and 1400 the grid shows 1, 2, 2 and 3 columns with the stated gaps and margins.

### UI-002 Card surface
- Frame: Recipe Card Default (359:173902)
- Applies to: both
- Requirement: The card is a `--card` surface on the page `--background`, with no border, corner radius 8 (raw, no token) and clipped content.
- Components: EXTEND src/components/recipes/RecipeCard.tsx: remove the border and hover border; radius 8.
- Acceptance: computed border width 0; background resolves to `--card`; corner radius 8 px.

### UI-003 Card link and separate buttons
- Frame: Recipe Card (359:174318) description; caption 359:184513 «Принятые решения», «Доступность»
- Applies to: both
- Requirement: The whole card is one link to `/recipes/:id` (from «Все рецепты») or `/my-recipes/:id` (from «Мои рецепты»), named by the title (`aria-labelledby`) and described by the category list (`aria-describedby`, only when categories exist). ♥ and ⋯ are separate `<button>`s over the card, not nested inside the link; activating them never follows the link. Tab order inside a card: link, ♥, ⋯.
- Details: Existing link behaviour (history state for opening from the list, focus return to the originating card when coming back) is kept.
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: the DOM has no button inside the anchor; Tab goes link → ♥ → ⋯; clicking ♥ or ⋯ does not change the URL; clicking elsewhere on the card opens the recipe.

### UI-004 Photo
- Frame: Recipe Card Default (359:173902); caption 359:184513 «Структура и размеры»
- Applies to: both
- Requirement: The photo sits at the top of the card, full card width, aspect ratio 4:3, `object-cover`, top corners radius 8, decorative (empty alt, hidden from assistive technology).
- Details: The existing signed-thumbnail load and one-time re-sign retry (ADR 0015) are kept; when there is no photo, or the photo fails finally, UI-005 shows.
- Components: EXTEND src/components/recipes/RecipeCard.tsx: fixed 214 px height becomes 4:3.
- Acceptance: at card width 354 the photo is 354 × 265.5; image is not announced by a screen reader.

### UI-005 Photo placeholder
- Frame: Recipe Card / Photo Placeholder (359:173709)
- Applies to: both
- Requirement: Without a photo the 4:3 photo area shows a `--muted` surface with a centred Lucide `utensils` icon 32 px in `--icon`, decorative.
- Components: NEW (replaces the current dark overlay with the text «Placeholder»)
- Acceptance: a recipe with no thumbnail shows the muted area with the icon and no text «Placeholder»; the icon is `aria-hidden`.

### UI-006 «Скрыт» badge
- Frame: Recipe Card / Hidden Badge, Placement=Photo (359:173686 light, 359:173694 dark)
- Applies to: both
- Requirement: An unpublished recipe shows the badge «Скрыт» in the top-left corner of the photo, 8 px from the top and left edges; published recipes show no badge.
- Details: Surface `--popover`, radius 5, height 20; Lucide `eye-off` 14 px in `--icon`, `aria-hidden`; text «Скрыт» in text-xsm (12/16, weight 500) `--popover-foreground`; the text is the accessible content.
- Components: NEW
- Acceptance: an unpublished card shows «Скрыт» at top-left of the photo and the accessibility tree contains «Скрыт»; a published card has no badge.

### UI-007 Card body layout
- Frame: Recipe Card Default (359:173902); caption 359:184513 «Структура и размеры»
- Applies to: both
- Requirement: Below the photo the body has padding 12 top, 16 right, 16 bottom, 16 left and stacks, 8 apart: the title row (UI-008), the meta row (UI-009) and the category row (UI-014).
- Details: A row with no content (no meta values, no categories) is not rendered and leaves no gap.
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: measured body padding and 8 px gaps match; a recipe without categories ends 16 px below the meta row.

### UI-008 Title row
- Frame: Recipe Card Default (359:173902); caption 359:184513
- Applies to: both
- Requirement: The title is an `h2` in text-lg font-semibold leading-6 (18/24, Inter 600), colour `--card-foreground`, at most 2 lines, cut with «…» after the second line; long words wrap. On the user's own recipes the ⋯ button (UI-019) sits at the right end of the row, 8 px after the title; otherwise the title takes the full row width.
- Details: No tooltip and no `title` attribute on a cut title; the full title stays in the `h2` text.
- Components: EXTEND src/components/recipes/RecipeCard.tsx (currently 22/27 bold, no clamp, above the title the categories)
- Acceptance: a three-line title renders as two lines ending with «…» and the `h2` text content is the full title; no `title` attribute exists.

### UI-009 Meta row
- Frame: Recipe Card Default (359:173902); caption 359:184513 «Мета», «Структура и размеры»
- Applies to: both
- Requirement: The meta row has a left group «time · servings» and a right group «ingredients · difficulty», pushed apart (space-between). Text is text-xs (12/16, weight 400) `--muted-foreground`; each value has a 14 px Lucide icon in `--icon`, `aria-hidden`, 4 px before its text; items within the row are 12 apart.
- Details: Icons: `clock` (time), `users` (servings), `carrot` (ingredients), difficulty per UI-013. A value that is absent is not shown with its icon; if all four are absent the row is not rendered.
- Components: NEW
- Acceptance: a recipe with all four values shows clock/time and users/servings on the left, carrot/count and difficulty on the right; a recipe without time shows no clock icon.

### UI-010 Time format
- Frame: caption 359:184513 «Новое — нужны данные»
- Applies to: both
- Requirement: Cooking time in minutes is shown as «N мин» below 60, «N ч» for whole hours, «N ч M мин» otherwise.
- Details: Examples: 20 → «20 мин», 120 → «2 ч», 90 → «1 ч 30 мин».
- Components: NEW
- Acceptance: 20, 60, 90, 120 render «20 мин», «1 ч», «1 ч 30 мин», «2 ч».

### UI-011 Servings format
- Frame: caption 359:184513 «Новое — нужны данные»
- Applies to: both
- Requirement: Servings are shown as the number with the Russian plural of «порция»: «1 порция», «2 порции», «6 порций» (standard rule: 1, 21, 31… порция; 2–4, 22–24… порции; otherwise and 11–14 порций).
- Components: NEW
- Acceptance: 1, 2, 5, 11, 21, 22 render «1 порция», «2 порции», «5 порций», «11 порций», «21 порция», «22 порции».

### UI-012 Ingredient count
- Frame: Recipe Card (359:174318) property «Show ingredients»; caption 359:184513 «Узкие ширины», «Доступность»; owner decision 2026-12-23
- Applies to: both
- Requirement: The ingredient count shows visually as «N ингр.» and is read as «N ингредиентов» with the Russian plural («1 ингредиент», «2 ингредиента», «5 ингредиентов»); the visual abbreviation is hidden from assistive technology. The count (with its icon) is not shown when the card is narrower than 320 px, and not shown when it is absent or 0.
- Components: NEW
- Acceptance: count 12 shows «12 ингр.» and the accessible text is «12 ингредиентов»; count 1 reads «1 ингредиент»; at card width 288 the count is absent; at 343 it is present; count 0 shows nothing.

### UI-013 Difficulty
- Frame: Recipe Card / Difficulty (359:173676)
- Applies to: both
- Requirement: Difficulty shows a Lucide `flame` 14 px in `--icon` followed by three 6 px dots, 3 apart: easy = 1 dot `--primary`, medium = 2 dots `--warning`, hard = 3 dots `--destructive`; unfilled dots `--accent-pressed`. Icon and dots are `aria-hidden`; the accessible text is «Сложность: легко», «Сложность: средне» or «Сложность: сложно». Without a difficulty nothing is shown.
- Components: NEW
- Acceptance: medium renders two `--warning` dots and one `--accent-pressed` dot and the accessible text «Сложность: средне»; null difficulty renders no flame.

### UI-014 Categories
- Frame: Recipe Card / Category Chip (359:173685), Recipe Card / Category Overflow (359:187836); caption 359:184513 «Категории»
- Applies to: both
- Requirement: The category row shows at most the first 2 categories as chips; with more than 2 it adds «+N», where N is the number not shown. Chips: text-xsm (12/16, weight 500) `--muted-foreground` on `--muted`, padding 2 vertical / 8 horizontal, radius 5, 4 apart. «+N»: plain text-xsm `--muted-foreground`, no background, padding 0/4. Neither is interactive. A recipe without categories has no row.
- Details: The list referenced by the link's `aria-describedby` (UI-003) names all categories; «+N» is hidden from assistive technology.
- Components: EXTEND src/components/recipes/recipe-ui.tsx `NamePills` look differs (pill, 13 px, `--background`); card uses the chip look above
- Acceptance: 5 categories render 2 chips and «+3»; the accessible description lists all 5 names and does not contain «+3»; 2 categories render 2 chips and no «+N».

### UI-015 Favourite ♥ button look
- Frame: Recipe Card / Favourite Button, Placement=Photo (359:173719..359:173793)
- Applies to: both
- Requirement: ♥ sits in the top-right corner of the photo, 8 px from the top and right edges; visible size 32 × 32, radius 5, surface `--card`, Lucide `heart` 16 px in `--secondary-foreground`. Hover `--accent`, pressed `--accent-pressed`. When on, the heart is filled and stroked `--destructive`.
- Details: On touch screens (`hover: none`) the tap area is 44 × 44 without changing the visible size.
- Components: NEW
- Acceptance: computed visible box 32 × 32 at 8/8 from the photo's top-right; on a touch emulation the hit area is 44 × 44; on-state heart fill resolves to `--destructive`.

### UI-016 Favourite ♥ mock toggle
- Frame: Recipe Card / Favourite Button (359:173823) description; owner decision 2026-12-23
- Applies to: both
- Requirement: ♥ is a toggle button with `aria-pressed`. It starts off on every render of the list; each activation (click, Enter, Space) flips only local state. It sends no request, stores nothing, and does not navigate. Accessible name: «В избранное: <title>» when off, «Убрать из избранного: <title>» when on.
- Components: NEW
- Acceptance: clicking ♥ changes `aria-pressed` false → true → false and the name accordingly; no network call and no URL change happen; reloading the list shows it off again.

### UI-017 Favourite ♥ visibility
- Frame: Recipe Card (359:174318) description; caption 359:184513 «Избранное», «Поведение»; owner decision 2026-12-23
- Applies to: both
- Requirement: On devices with hover (`hover: hover`), an off ♥ has opacity 0 until the pointer is over the card or focus is inside the card, and stays in the tab order while invisible; an on ♥ is always visible. While the card's ⋯ menu is open, ♥ is hidden on hover devices. On touch screens (`hover: none`) ♥ is always visible. The rule depends on hover capability, not width.
- Components: NEW
- Acceptance: with a mouse, a resting card's off ♥ has opacity 0 and becomes visible on card hover and when Tab reaches the card link; an on ♥ is visible at rest; with the menu open ♥ is not visible; on touch emulation ♥ is visible at rest.

### UI-018 Favourite ♥ focus
- Frame: Recipe Card / Favourite Button, State=Focus (359:173728)
- Applies to: both
- Requirement: Keyboard focus only (`:focus-visible`) shows a 2 px `--ring` ring 2 px outside ♥, with the 2 px gap filled `--card` so the ring reads on any photo; ring corner radius 9 (raw).
- Acceptance: Tab focus shows the ring with a `--card` gap; mouse click shows no ring.

### UI-019 ⋯ menu button
- Frame: Recipe Card / Menu Button (359:173856)
- Applies to: both
- Requirement: ⋯ appears only on recipes whose creator is the current user (not on other users' recipes, including for administrators). Visible 28 × 28, radius 5, Lucide `ellipsis` 16 px in `--secondary-foreground`, no surface at rest; hover and open `--accent`, pressed `--accent-pressed`; on touch screens tap area 44 × 44 without changing the visible size. It is a button with `aria-haspopup="menu"`, `aria-expanded` and the name «Действия: <title>». Keyboard focus shows a 2 px `--ring` ring 2 px outside.
- Components: EXTEND src/components/common/ActionMenu.tsx: trigger is currently a 44 px outline button named by a fixed label
- Acceptance: own recipe card has the button named «Действия: Борщ с говядиной»; another user's recipe card has none; open state background resolves to `--accent`.

### UI-020 Card hover
- Frame: Recipe Card State=Hover (359:173949 light, 359:174157 dark); caption 359:184513 «Наведение»
- Applies to: desktop (devices with hover)
- Requirement: On devices with hover only, pointer over the card adds a soft shadow: light theme `--shadow-card-hover` (new token, `0 2px 8px rgb(47 42 34 / 0.08)`), dark theme `--shadow-bar`. No lift, no background or border change. Touch devices show no hover shadow.
- Components: NEW token in src/index.css `:root`
- Acceptance: light hover computed box-shadow equals `0 2px 8px rgb(47 42 34 / 0.08)`; dark hover equals `--shadow-bar`; card position and background unchanged.

### UI-021 Card keyboard focus
- Frame: Recipe Card State=Focus (359:173996 light, 359:174204 dark); caption 359:184513 «Поведение»
- Applies to: both
- Requirement: When the card link has keyboard focus (`:focus-visible` only), a 2 px `--ring` ring is drawn 2 px outside the card with corner radius 12 (raw), and ♥ is visible (UI-017). Mouse or touch activation shows no ring.
- Acceptance: Tab to a card shows the ring and ♥; clicking a card shows no ring.

### UI-022 Action menu container
- Frame: Action Menu Context=Card (359:173857, 359:187927, dark 359:173879, 359:187947); Recipe Card State=Menu Open (359:174044); caption 359:184513 «Структура и размеры»
- Applies to: both
- Requirement: ⋯ opens the menu on click, Enter, Space or ArrowDown. The menu opens below ⋯ with a 4 px gap, its right edge aligned with ⋯'s right edge, moving above when there is no room below. Surface `--popover`, radius 5, padding 4, shadow `--shadow-menu`, width 200, `role="menu"`.
- Components: EXTEND src/components/common/ActionMenu.tsx: card menu look differs (current padding 3/5, custom shadow); the recipe page menu stays visually unchanged
- Acceptance: menu content is 200 wide, 4 px below ⋯, right edges aligned; computed shadow resolves to `--shadow-menu`.

### UI-023 Action menu items and order
- Frame: Action Menu Context=Card (359:173901); «Поделиться» wording and icon from Action Menu Context=Recipe page (373:73201); owner decision 2026-12-23
- Applies to: both
- Requirement: The menu lists, in order: «Поделиться» (Lucide `link`, disabled), «Изменить» (`pencil`), «Группы…» (`folder`, disabled), then «Опубликовать» (`eye`) for an unpublished recipe or «Скрыть» (`eye-off`) for a published one. No separator and no «Удалить». Items are `role="menuitem"`, icons `aria-hidden`.
- Acceptance: a published own recipe's menu reads «Поделиться», «Изменить», «Группы…», «Скрыть»; an unpublished one ends with «Опубликовать».

### UI-024 Action menu item look
- Frame: Account Menu Item (349:170066); owner decision 2026-12-24 (touch height)
- Applies to: both
- Requirement: Each item: height 32 from 1024 px viewport width and 44 below 1024 px; horizontal padding 8, icon-label gap 8, radius 5; icon 16 px in `--icon`; label text-sm (14/20, weight 400) `--popover-foreground`, one line. Hover, pressed and keyboard highlight are `--accent` background with no ring.
- Components: EXTEND src/components/common/ActionMenu.tsx: card items currently 44 high at all widths, 20 px icons, `--background` highlight
- Acceptance: at 1280 px items measure 32 high, at 800 px 44 high; highlight background resolves to `--accent` for hover and arrow keys.

### UI-025 Disabled menu items
- Frame: Account Menu Item (349:170066), GAP: no Disabled state; owner decision 2026-12-23
- Applies to: both
- Requirement: «Поделиться» and «Группы…» render with the normal item position, icon, label and size, with `aria-disabled="true"`, 50 % opacity and no hover or pressed highlight. Activating them (click, Enter, Space) does nothing and the menu stays open. Keyboard arrows may still move past them.
- Acceptance: the two items have `aria-disabled="true"` and opacity 0.5; clicking «Группы…» leaves the menu open and changes nothing.

### UI-026 Closing the menu
- Frame: caption 359:184513 «Поведение»
- Applies to: both
- Requirement: Esc, selecting an enabled item, or clicking outside closes the menu; Esc and selecting an item return focus to ⋯ (unless the item opens a dialog or navigates, see UI-027, UI-028).
- Acceptance: open with Enter, press Esc: menu closed and ⋯ focused.

### UI-027 «Изменить» from the card
- Frame: caption 359:184513 «Действия с рецептом»; owner decision 2026-12-24
- Applies to: both
- Requirement: «Изменить» opens the existing edit form for that recipe in the current section (`/recipes/:id/edit` or `/my-recipes/:id/edit`). Closing it with cancel and finishing with save both return to the list (not to the recipe page); focus goes to the ⋯ of that recipe's card; after a save the list shows the existing success notice.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx (edit currently closes to the recipe page)
- Acceptance: from the list, «Изменить» → cancel lands on the list URL with focus on that card's ⋯; «Изменить» → save lands on the list with the success notice and the updated card.

### UI-028 Publish/hide confirmation content
- Frame: Alert Dialog Tone=Default (371:25796 desktop, 371:25811 mobile); owner decision 2026-12-24
- Applies to: both
- Requirement: «Опубликовать» opens an alert dialog with Title «Опубликовать рецепт?», Text «Рецепт будет доступен всем.» and buttons «Отмена» and «Опубликовать». «Скрыть» opens one with Title «Скрыть рецепт?», Text «Рецепт станет доступен только вам.» and buttons «Отмена» and «Скрыть». `role="alertdialog"`, labelled by the title and described by the text.
- Components: NEW (no shared alert dialog in src/components/ui; existing dialogs use radix-ui AlertDialog directly); REUSE src/components/ui/button.tsx for the buttons
- Acceptance: the dialog's accessible name and description equal the stated texts for each action.

### UI-029 Confirmation dialog layout
- Frame: Alert Dialog (371:25908); architect decision 2026-12-24 (breakpoint, tone)
- Applies to: both
- Requirement: Card `--popover`, radius 14 (raw), padding 24, shadow `--shadow-menu`, on the existing `--overlay`. Title text-lg font-semibold (18/28) `--popover-foreground`; Text text-sm (14/20) `--muted-foreground`, 8 below the title. From 768 px: width 440, buttons in one row at the right, 8 apart, «Отмена» (outline) then the confirm button (primary). Below 768 px: width = screen − 32 (343 at 375), buttons full width, 44 high, stacked 8 apart, confirm first and «Отмена» below. Both actions use the Default tone (primary confirm).
- Components: NEW; REUSE src/components/ui/button.tsx (outline, default variants)
- Acceptance: at 1280 px the dialog is 440 wide with buttons side by side; at 375 px it is 343 wide with the confirm button above «Отмена», each 44 high; confirm background resolves to `--primary`.

### UI-030 Cancelling the dialog
- Frame: Alert Dialog (371:25908) description; owner decision 2026-12-23
- Applies to: both
- Requirement: Initial focus is on «Отмена». «Отмена» or Esc closes the dialog without any change and returns focus to the card's ⋯. A click outside does not close it.
- Acceptance: open, press Esc: no request, status unchanged, ⋯ focused; clicking the overlay leaves the dialog open.

### UI-031 Confirm pending
- Frame: owner decision 2026-12-23
- Applies to: both
- Requirement: Confirming starts the publish or hide request; while it runs both buttons are disabled, the confirm button shows the pending state, and the dialog cannot be dismissed (Esc and outside click ignored). A second confirm cannot start a second request.
- Acceptance: with a pending request, the buttons are disabled, Esc leaves the dialog open, and exactly one request is sent after repeated clicks.

### UI-032 Confirm success
- Frame: owner decisions 2026-12-23, 2026-12-24
- Applies to: both
- Requirement: On success the dialog closes, the card updates in place (the «Скрыт» badge appears or disappears and the menu item flips between «Опубликовать» and «Скрыть»), focus returns to the card's ⋯, and the page's existing success notice shows «Рецепт опубликован» or «Рецепт скрыт».
- Components: REUSE src/components/recipes/SuccessToast.tsx (look unchanged in this task)
- Acceptance: hiding a published recipe closes the dialog, shows «Скрыт» on the card, shows the notice «Рецепт скрыт» and focuses ⋯; the next menu shows «Опубликовать».

### UI-033 Confirm failure
- Frame: Alert Dialog (371:25908), GAP: no error state; architect decision 2026-12-24
- Applies to: both
- Requirement: On failure the dialog stays open, the buttons are enabled again, the recipe state on the card is unchanged, and an error line appears between the text and the buttons: «Не удалось опубликовать рецепт. Попробуйте ещё раз.» or «Не удалось скрыть рецепт. Попробуйте ещё раз.», text-sm `--destructive`, `role="alert"`. Closing the dialog clears the error.
- Acceptance: a rejected request shows the matching error text as an alert, the card keeps its badge state, and confirm can be tried again.

### UI-034 Dark theme
- Frame: Recipe Card Theme=Dark (359:174110..359:174252), dark variants of all listed components
- Applies to: both
- Requirement: In the dark theme every element uses the same semantic tokens as in light (resolved from `.dark`), except the card hover shadow, which is `--shadow-bar` (UI-020).
- Acceptance: switching to dark changes no token names, only resolved values; no raw colours appear.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Card surface | --card | MAPPED |
| Page behind cards | --background | MAPPED |
| Title | --card-foreground | MAPPED |
| Meta text, chip text, «+N» | --muted-foreground | MAPPED |
| Meta icons, placeholder icon, «Скрыт» icon, menu item icons, flame | --icon | MAPPED |
| Chip surface, placeholder surface | --muted | MAPPED |
| ♥ and ⋯ icons | --secondary-foreground | MAPPED |
| ♥ surface on photo, ♥ focus gap | --card | MAPPED |
| Hover / open / menu highlight | --accent | MAPPED |
| Pressed; unfilled difficulty dots | --accent-pressed | MAPPED |
| «Скрыт» surface, menu, dialog surface | --popover | MAPPED |
| «Скрыт» text, menu labels, dialog title | --popover-foreground | MAPPED |
| Easy dot, primary confirm | --primary | MAPPED |
| Medium dot | --warning | MAPPED |
| Hard dot, ♥ on, dialog error | --destructive | MAPPED |
| Focus rings | --ring | MAPPED |
| Dialog backdrop | --overlay | MAPPED |
| shadow-menu/light, /dark | --shadow-menu | MAPPED |
| shadow-bar/dark (card hover, dark) | --shadow-bar | MAPPED |
| shadow-card-hover/light `0 2px 8px rgb(47 42 34 / 0.08)` | --shadow-card-hover (new, :root) | NEW TOKEN |
| Radius 5 (chips, badge, ♥, ⋯, menu, items) | --radius-control | MAPPED |
| Card radius 8, ring radii 9 / 12, dialog radius 14 | raw values | NO TOKEN (raw, per design) |
| text-lg font-semibold leading-6 18/24 | text-lg font-semibold leading-6 | MAPPED |
| text-xs 12/16 400 | text-xs | MAPPED |
| text-xsm 12/16 500 | text-xs font-medium | MAPPED |
| text-sm 14/20 | text-sm | MAPPED |

## GAPs
- Account Menu Item has no Disabled state; decided look in UI-025.
- Alert Dialog has no error state; decided wording and placement in UI-033.
- Action Menu Context=Card has no touch size; 44 px items below 1024 px decided in UI-024.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| ♥ behaviour | Mock: local aria-pressed toggle, initial off, not persisted, no navigation; visibility per design | 2026-12-23 |
| Card menu items | «Поделиться» (disabled), «Изменить», «Группы…» (disabled), «Опубликовать»/«Скрыть»; disabled items look per UI-025 | 2026-12-23 |
| «Отозвать» (Action Menu description) vs «Скрыть» (component, caption) | «Скрыть» | 2026-12-23 |
| Grid columns | <768 1 col (16/16); 768–1023 2 cols (24/24); ≥1024 2 cols to 1279, 3 from 1280 (32/24) | 2026-12-23 |
| Ingredient count display | «N ингр.», read «N ингредиентов», hidden below 320 px card width; absent values not shown | 2026-12-23 |
| Dialog title/text | Title «Опубликовать рецепт?» / «Скрыть рецепт?», Text «Рецепт будет доступен всем.» / «Рецепт станет доступен только вам.» | 2026-12-24 |
| Toast after success | «Рецепт опубликован» / «Рецепт скрыт» via the existing success notice; 0.5.0 Toast restyle out of scope | 2026-12-24 |
| Menu item height on touch | 44 px below 1024, 32 px from 1024, width 200 | 2026-12-24 |
| «Изменить» from a card | Cancel and save return to the list; focus to the card's ⋯; success notice after save | 2026-12-24 |
| Dialog error wording | «Не удалось опубликовать/скрыть рецепт. Попробуйте ещё раз.» (architect) | 2026-12-24 |
| Dialog size and tone | Mobile below 768, Desktop from 768; Default tone for both (architect) | 2026-12-24 |
| Card menu vs recipe page menu | Only the card menu gets the 0.5.0 look; recipe page menu unchanged (architect) | 2026-12-24 |
| Light hover shadow value | `0 2px 8px rgb(47 42 34 / 0.08)` as `--shadow-card-hover`; dark `--shadow-bar` (architect, read from Figma) | 2026-12-24 |
| Tooltip on cut title | None (architect) | 2026-12-24 |
| Ingredient plurals, count 0 | Standard Russian plurals; 0 not shown (architect) | 2026-12-24 |

## Component-vs-mockup differences resolved for the component
- Menu label weight: the caption says items are text-sm font-medium; the `Account Menu Item` component is weight 400 → 400 (UI-024).
- ♥ in Menu Open: the component variant shows ♥; the caption and owner decision hide it on hover devices while the menu is open → hidden (UI-017).
- «Отозвать» in the Action Menu description vs «Скрыть» in the component → «Скрыть» (UI-023).

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-card-0-5-0-v2.md` that states what it supersedes.
