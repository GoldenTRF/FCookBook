# UI spec: Emoji reactions on recipes

Status: FROZEN
Version: 1
Date: 2026-12-25
Task: GitHub issue #77 "Emoji reactions on recipes" (issue body and comments as summarised in the architect's brief; owner answers of 2026-12-25)
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2, read-only). File: «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX). Page `0.5.0 — Реализация`, section «12 · Реакции на рецепт (Recipe Reactions)» 434:232427: Notes caption 433:214770 (owner decisions, authoritative for behaviour); Screens — Light 433:207058 (Recipe Card Desktop Menu Open 433:207598, Picker Open 433:207748; Recipe Page Desktop Menu Open 433:208510, Picker Open 433:208965; Recipe Page Mobile Default 433:209411, Menu Open 433:209779, Picker Open 433:210168); States — Light 433:214802 (picker desktop 433:214949, 433:214989, 433:215016, 433:215050; picker mobile 433:215084; summary Page Desktop Few Own 433:216814, Many 433:216849, Saving 433:216925, Save Error 433:216958, Unpublished Owner 433:217006; Page Mobile Few Own 433:217102; Card Desktop Save Error 433:215992); Screens — Tablet 433:219757 (Recipe List 433:219762, Recipe Page Picker Open 433:220571). Design System section «Reactions — 0.5.0» 434:223537: `Reactions / Chip` 433:214882, `Reactions / Picker Option` 433:214938 (Light variants read in depth, Dark variant 436:236600 checked for bindings), `Recipe Card` 359:174318 (property Reactions), `Action Menu` 359:173901 (property Reaction item), `Icon / smile-plus` 433:214777. The toast look in the Save Error frames is not used (being redrawn; owner answer Q4): the toast is specified from `src/components/recipes/SuccessToast.tsx`. Version/last modified: unknown (not exposed by the bridge).
Supersedes: see «Supersedes» below.

## Scope

Covers emoji reactions on the recipe card (grid view of «Все рецепты» / «Мои рецепты») and on the recipe page (`/recipes/:id`, `/my-recipes/:id`), phone, tablet and desktop, light and dark: the reaction summary row on the card (display only) and on the page (interactive chips), the «Поставить реакцию» menu item, the reaction picker (popover from 1024 px, bottom sheet below 1024 px), choosing, replacing and removing a reaction, the optimistic saving state and the save failure.

Not covered:
- ⋯ on cards of other users' recipes (card entry point for those recipes) — issue #177 (Figma first). recipe-card-0-5-0 UI-019 stays in force: on the card, the reaction entry point exists only in the own-recipe card menu; other users' recipes are reacted to from the recipe page. #177 will extend the card entry point.
- The 0.5.0 toast redesign (close button, lifetime) — issue #178.
- Data model, RPC, RLS (implementation issue); see «UI-to-data needs».

Width classes as in recipe-page-0-5-0.md: "Desktop size" ≥ 1024 px, "Mobile size" < 1024 px (phone < 768, tablet 768–1023).

## Supersedes

Exactly the following parts are superseded. Everything else stays in force.

- `recipe-card-0-5-0.md` UI-023: the item list and order, and its Acceptance (by UI-018). The item look (UI-024), the disabled rule for «Поделиться» and «Группы…» (UI-025) and closing (UI-026) stay in force; UI-019 is not changed.
- `recipe-card-0-5-0-v2.md` UI-035: the Requirement sentence on which body rows exist (by UI-012: a reactions row is added after the category row). Padding and the 8 px gap stay.
- `recipe-page-0-5-0.md` UI-002: the content list gains the reactions row right after the facts line (by UI-013).
- `recipe-page-0-5-0.md` UI-003 and UI-006: only the step «facts line → 16 → author row» of the vertical rhythm; with a reactions row it reads «facts line → 16 → reactions row → 16 → author row» (by UI-013). Without reactions it is unchanged.
- `recipe-page-0-5-0.md` UI-047: the item lists per ownership and its Acceptance (by UI-019). Icons, rights and roles stay.
- `recipe-page-0-5-0-v2.md` UI-086: in the Tab sequence, the reaction chips are inserted between the back link and ♥; the Acceptance clauses «Tab from the focused `h1` focuses ♥» and «Tab from the back link focuses ♥» apply only when the recipe has no reactions (by UI-036). Initial focus on the `h1` and Shift+Tab to the back link stay.

Extended, not superseded: `recipe-page-0-5-0.md` UI-063 (the bottom bar is also hidden while the reaction picker is open, UI-025, UI-028); `recipe-card-0-5-0.md` UI-026 and `recipe-page-0-5-0.md` UI-049 (the picker opens where the menu opens and returns focus to ⋯, UI-021, UI-029).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Action menu (card and page) | EXTEND | src/components/common/ActionMenu.tsx — new item «Поставить реакцию» with `SmilePlus` |
| Recipe card | EXTEND | src/components/recipes/RecipeCard.tsx — reactions row, card menu order |
| Recipe page | EXTEND | src/components/recipes/RecipeDetail.tsx — reactions row in the header, page menu item |
| Reaction chip (Compact / Touch, own, saving) | NEW | |
| Reaction summary row | NEW | |
| Reaction picker popover (≥ 1024) | NEW | no popover in src/components/ui |
| Reaction picker bottom sheet (< 1024) | REUSE / EXTEND | src/components/ui/sheet.tsx (`side="bottom"`); look per UI-026 |
| Error toast | REUSE | src/components/recipes/SuccessToast.tsx `ErrorToast`, unchanged |
| Lucide icons | REUSE | `SmilePlus`, `Check`, a spinner icon (e.g. `LoaderCircle`) |

## Requirements

### Reaction set and summary rules — Frame: Notes 433:214770; applies to: both

#### UI-001 Fixed set and order
There are exactly five reactions, always in this order, with these accessible names: 👍 «Нравится», 👎 «Не нравится», ❤️ «Люблю», 💀 «Жуть», ⭐ «Звезда». The order is the same in the card row, the page row, the popover and the sheet.
Acceptance: with counts for all five, the rendered order of names is Нравится, Не нравится, Люблю, Жуть, Звезда in every place.

#### UI-002 What the summary shows
A summary row shows one chip per reaction whose count is greater than 0, in the order of UI-001, each with the emoji and its count. When all counts are 0 the row is not rendered and leaves no gap (no placeholder text). Only counts are shown; no list or name of who reacted appears anywhere, also not on hover or in accessible text.
Acceptance: counts {👍 12, ❤️ 3, ⭐ 1} render exactly three chips 👍, ❤️, ⭐; all zero renders no «Реакции» group; no user name appears in the summary or its accessible names.

#### UI-003 Count format
Visible count: below 1 000 the exact number; 1 000–9 999 one decimal, rounded down, «.0» dropped, suffix «K» («1K», «1.2K», «9.9K»); 10 000–999 999 whole thousands rounded down («12K», «999K»); from 1 000 000 the same two rules with «M» («1.2M», «12M»). Decimal separator is a point. The accessible label always uses the exact number.
Acceptance: 3 → «3», 12 → «12», 999 → «999», 1000 → «1K», 1250 → «1.2K», 9999 → «9.9K», 12345 → «12K», 1250000 → «1.2M»; the chip for 1250 likes has the accessible name «Нравится: 1250».

#### UI-004 Who sees reactions
The summary is shown wherever the recipe itself is shown to the viewer: published recipes for every approved user, unpublished recipes only for those who can read them (creator and approved administrators). No extra UI rule hides or shows it beyond the data received.
Frame / applies to: Unpublished Owner 433:217006; both
Acceptance: an unpublished recipe opened by its creator shows its summary next to the «Скрыт» badge as for a published one.

#### UI-005 Emoji rendering
Emoji are rendered as text with the system's colour emoji (Figma draws ❤️ as a monochrome Inter glyph). Every emoji glyph in chips and picker options is `aria-hidden="true"`.
Acceptance: the emoji elements have `aria-hidden="true"`; the chip and option names come from UI-001.

### Reaction chip look — Frame: Reactions / Chip 433:214882; applies to: both

#### UI-006 Compact chip
Compact chip: height 28, padding 4 top/bottom and 8 left/right, items 4 apart, radius 5, fill `--muted`; emoji 14/20 (Inter 400); count text-xs 12/16, weight 500, `--muted-foreground`. Width hugs content; chips never shrink.
Acceptance: a Compact «👍 12» chip measures 28 high with background resolving to `--muted` and count font 12 px / 500 in `--muted-foreground`.

#### UI-007 Touch chip
Touch chip: visible height 32, padding 6 top/bottom and 10 left/right; otherwise as UI-006. Its activation area is at least 44 × 44 (extended invisibly around the 32 px box; the chip is at least 44 wide by content) without changing the visible size.
Frame / applies to: 433:214843, Page Mobile Few Own 433:217102; mobile
Acceptance: a Touch chip's visible box is 32 high; its hit area (element or pseudo-element) measures at least 44 × 44.

#### UI-008 Own reaction chip
The chip of the viewer's own reaction has fill `--sidebar-active-item`, its count in weight 600 `--foreground`, and after the count a Lucide `check` 12 px (stroke 2) in `--foreground`, 4 px after the count, `aria-hidden`. Own is marked by the check and the bold count, not by colour alone.
Frame / applies to: 433:214818, 433:214855; both
Acceptance: the own chip's background resolves to `--sidebar-active-item`, its count has font-weight 600, and it contains a check icon; other chips have none of these.

#### UI-009 Interactive chip states (recipe page only)
On the recipe page (both sizes): not-own chip hover fill `--secondary`; pressed fill `--accent-pressed` with the count in `--foreground`. Own chip hover: `--primary` at 8 % opacity over `--sidebar-active-item`; pressed: `--primary` at 16 % over `--sidebar-active-item` (no new token). Keyboard focus only (`:focus-visible`): 2 px `--ring` ring 2 px outside the visible chip, corner radius 9. Card chips have no hover, pressed or focus state.
Frame / applies to: 433:214846, 433:214849, 433:214852, 433:214860, 433:214870; both
Acceptance: on the page, hovering a not-own chip changes its background to `--secondary`; pressing an own chip shows the 16 % `--primary` overlay; Tab focus shows the ring, a mouse click does not; on the card, hover changes nothing on the chips.

#### UI-010 Saving mark
While the viewer's change is being saved (UI-031), the own chip shows a spinner (12 px, stroke 2, `--muted-foreground`, `aria-hidden`, rotating; static with `prefers-reduced-motion: reduce`) in place of the check; the chip keeps its own look and is not dimmed.
Frame / applies to: 433:214838, Saving 433:216925; both
Acceptance: during saving the own chip contains the spinner and no check; after success it contains the check again.

### Card summary row — Frame: Recipe Card 359:174318 (Reactions), Card Picker Open 433:207748, Tablet list 433:219762; applies to: both

#### UI-011 Card row layout and semantics
On the card the reactions row is the last body row, under the category row: full body width, Compact chips (UI-006, UI-008, UI-010), 6 px between chips and 6 px between wrapped lines, left-aligned, wrapping onto new lines (no truncation, no horizontal scroll, also at 320 px). It is display only: chips are not buttons, not focusable and have no click behaviour of their own. The row is a group (`role="group"`) labelled «Реакции»; each chip's accessible text is «<Имя>: <число>», and for the own chip «<Имя>: <число>, ваша реакция».
Acceptance: a card with {👍 12, ❤️ 3 own, ⭐ 1} has `getByRole('group', { name: 'Реакции' })` containing the texts «Нравится: 12», «Люблю: 3, ваша реакция», «Звезда: 1»; the chips are not in the Tab order; at a 288 px card width the row wraps without overflow.

#### UI-012 Card body rows (supersedes the rows sentence of recipe-card-0-5-0-v2 UI-035)
The card body renders, 8 apart: the title row and the meta row always; the category row only when the recipe has dish types; the reactions row only when at least one count is above 0. An omitted row leaves no gap. Padding 12 / 16 / 16 / 16 unchanged.
Acceptance: a recipe with reactions and no dish types renders the reactions row 8 px below the meta row; a recipe with neither ends 16 px below the meta row.

### Page summary row — Frame: Page Desktop Few Own 433:216814, Page Mobile Few Own 433:217102, Page Mobile Default 433:209411; applies to: both

#### UI-013 Page row placement and layout
On the recipe page the reactions row is part of the «О рецепте» header, directly after the facts line: 16 px below the facts line and 16 px above the author row, full column width, chips centred and wrapping. Desktop size: Compact chips, 6 px between chips and between lines. Mobile size: Touch chips, 6 px between chips and 12 px between lines. Without reactions the row is absent and the facts line → author row gap stays 16.
Acceptance: at 1440 px the row's first chip top is 16 px below the facts line and the chips are 28 high; at 375 px they are 32 high, wrapped lines are 12 apart, and the author row starts 16 px below the row.

#### UI-014 Page chip semantics
Each page chip is a toggle button with `aria-pressed="true"` for the viewer's own reaction and `"false"` otherwise, and the accessible name «<Имя>: <число>» (exact number, UI-003). The row is a group labelled «Реакции». Chips are in the Tab order in row order.
Acceptance: `getByRole('button', { name: 'Люблю: 3' })` has `aria-pressed="true"` when ❤️ is the own reaction; `getByRole('group', { name: 'Реакции' })` exists.

#### UI-015 Page chip activation
Activating a chip (click, tap, Enter, Space) that is not the own reaction makes that reaction the viewer's reaction (replacing an existing one, UI-030); activating the own chip removes the viewer's reaction. Focus stays on the activated chip; if that chip disappears because its count became 0, focus moves to the page ⋯ button «Действия с рецептом».
Acceptance: with own ❤️ (3) and 👍 (12), clicking «Нравится: 12» shows «Нравится: 13» pressed and «Люблю: 2» not pressed, focus on the 👍 chip; with own ⭐ (1), clicking it removes the ⭐ chip and focuses «Действия с рецептом».

### Menu entry point — Frame: Action Menu 359:173901, Card Menu Open 433:207598, Page Desktop Menu Open 433:208510, Page Mobile Menu Open 433:209779; applies to: both

#### UI-016 «Поставить реакцию» item
The item reads «Поставить реакцию» with a Lucide `smile-plus` icon (`SmilePlus`), using the item look of the menu it is in (card: recipe-card-0-5-0 UI-024; page: recipe-page-0-5-0 UI-048), icon `aria-hidden`, `role="menuitem"`. It is always enabled.
Acceptance: the menu contains `getByRole('menuitem', { name: 'Поставить реакцию' })` with an `aria-hidden` icon.

#### UI-017 Who gets the item
The item is in the page ⋯ menu for every viewer of a loaded recipe (own or other users', published or not). On the card it is in the existing own-recipe ⋯ menu only (UI-019 of recipe-card-0-5-0 unchanged; other users' cards get it with issue #177).
Acceptance: the page menu of another user's published recipe contains «Поставить реакцию»; a card of another user's recipe has no ⋯.

#### UI-018 Card menu order (supersedes the item list of recipe-card-0-5-0 UI-023)
The own-recipe card menu lists, in order: «Поставить реакцию» (`smile-plus`), «Поделиться» (`link`, disabled per UI-025), «Изменить» (`pencil`), «Группы…» (`folder`, disabled per UI-025), then «Опубликовать» (`eye`) for an unpublished recipe or «Скрыть» (`eye-off`) for a published one. No separator, no «Удалить».
Acceptance: a published own recipe's card menu reads «Поставить реакцию», «Поделиться», «Изменить», «Группы…», «Скрыть»; an unpublished one ends with «Опубликовать».

#### UI-019 Page menu order (supersedes the item lists of recipe-page-0-5-0 UI-047)
For another user (not creator, not approved administrator): «Поделиться», «Поставить реакцию». For the creator or an approved administrator: «Поделиться», «Поставить реакцию», «Изменить», «Опубликовать» or «Скрыть», separator, «Удалить». For an unpublished recipe the hint «Рецепт скрыт — ссылка откроется только у вас» (UI-051) stays directly under «Поделиться», so «Поставить реакцию» follows the hint.
Acceptance: as the creator of an unpublished recipe the menuitems are «Поделиться», «Поставить реакцию», «Изменить», «Опубликовать», «Удалить», with the hint text between «Поделиться» and «Поставить реакцию» and a separator before «Удалить»; as another user, «Поделиться», «Поставить реакцию».

#### UI-020 Selecting the item
Selecting «Поставить реакцию» (click, tap, Enter, Space) closes the menu and opens the picker anchored to the same ⋯: the popover (UI-021…UI-025) at viewport width ≥ 1024 px, the bottom sheet (UI-026…UI-028) below 1024 px. The choice depends on viewport width, not on pointer type.
Acceptance: at 1440 px selecting the item shows the `radiogroup` «Реакция» in a popover and no dialog; at 834 px and 375 px it shows a `dialog` «Реакция».

### Picker popover — Frame: Picker Desktop 433:214949, 433:214989, Page Desktop Picker Open 433:208965, Card Picker Open 433:207748; applies to: desktop

#### UI-021 Popover position
The popover opens where the ⋯ menu opens: 4 px below ⋯ with its right edge aligned to ⋯'s right edge, and above ⋯ when there is not enough room below (as recipe-card-0-5-0 UI-022, recipe-page-0-5-0 UI-049).
Acceptance: at 1440 px on the recipe page the popover's top equals the top the open ⋯ menu would have (4 px below ⋯) and the right edges coincide.

#### UI-022 Popover container
One row of the five options: fill `--popover`, padding 4, 2 px between options, radius 5, shadow `--shadow-menu`, no border, size hugging the options (216 × 48). No visible title.
Acceptance: the popover background resolves to `--popover`, its shadow to `--shadow-menu`, and it is 216 × 48.

#### UI-023 Popover option look and states
Option 40 × 40, radius 5, emoji 18/28 (weight 500) centred. Not own: no fill; hover `--accent`; pressed `--accent-pressed`. Own: fill `--sidebar-active-item` plus a 16 × 2 bar (radius 1) in `--primary`, horizontally centred, 3 px above the option's bottom edge; own hover / pressed are the 8 % / 16 % `--primary` overlays of UI-009. Keyboard focus only: 2 px `--ring` ring 2 px outside, radius 9.
Frame / applies to: 433:214888…433:214905; desktop
Acceptance: with own ❤️ the ❤️ option's background resolves to `--sidebar-active-item` and it contains the `--primary` bar; hovering 👍 gives `--accent`.

#### UI-024 Popover semantics and keyboard
The popover content is `role="radiogroup"` named «Реакция»; each option is `role="radio"` named per UI-001 with `aria-checked="true"` only for the own reaction. Roving tabindex: one Tab stop. On open, focus goes to the own reaction's option, otherwise to 👍. ArrowRight / ArrowDown move focus to the next option and ArrowLeft / ArrowUp to the previous one, wrapping at the ends; moving focus does not choose. Enter, Space, click or tap chooses (UI-029).
Acceptance: opening with own ❤️ focuses `radio` «Люблю»; ArrowRight focuses «Жуть» without changing `aria-checked`; ArrowRight from «Звезда» focuses «Нравится»; Enter on «Жуть» chooses it.

#### UI-025 Closing the popover without a choice
Escape, a click or tap outside, or Tab out of the popover closes it without any change; Escape and outside click return focus to ⋯. While the popover is open the recipe page bottom bar is hidden (extends recipe-page-0-5-0 UI-063).
Acceptance: open the popover, press Escape: no radiogroup, no request, focus on ⋯.

### Picker bottom sheet — Frame: Picker Mobile 433:215084, Page Mobile Picker Open 433:210168, Tablet Picker Open 433:220571; applies to: mobile

#### UI-026 Sheet structure
A bottom sheet fixed to the viewport bottom over an `--overlay` scrim: fill `--popover`, top corners radius 14, shadow `--shadow-bar-up`, padding 8 top / 16 bottom (plus the bottom safe area). Top to bottom: handle 36 × 4 (radius 2, `--border`, `aria-hidden`); header (padding 4/16/8/16) with the title «Реакция» and under it the recipe title as subtitle (the existing Bottom Sheet title and subtitle styles); the options row (padding 0 16); footer (padding 8 16 0) with an outline button «Отмена» full width, 44 high (fill `--card`, 1 px `--input`, radius 5). The recipe page bottom bar is hidden while it is open (UI-063).
Acceptance: at 375 px the sheet is 375 wide, the dialog contains the heading «Реакция», the recipe title, five radios and a button «Отмена» 343 × 44; the overlay background resolves to `--overlay`.

#### UI-027 Sheet option look and states
The five options share the row width equally (no gaps; 69 px each at 375, equal shares at 768–1023), each 80 high, radius 5, padding 8 top/bottom and 2 left/right, stacked and centred: emoji 18/28 (weight 500), 4 px, caption text-xs 12/16 weight 400 `--muted-foreground`, centred, wrapping to at most two lines (e.g. «Не / нравится»). Not own: no fill; hover `--accent`; pressed `--accent-pressed` with the caption in `--foreground`. Own: fill `--sidebar-active-item`, caption weight 600 `--foreground`, and under the caption a 20 × 2 bar (radius 1) in `--primary`; own hover / pressed as UI-009 overlays. Keyboard focus only: 2 px `--ring` ring, radius 9.
Frame / applies to: 433:214908…433:214932, 433:215088; mobile
Acceptance: at 375 px each option is 69 × 80 and «Не нравится» fits in two lines inside 80; with own ❤️ its caption has weight 600 and the `--primary` bar; at 834 px the five options have equal widths spanning the row.

#### UI-028 Sheet semantics and keyboard
The sheet is a modal `role="dialog"` labelled «Реакция» (described by the recipe title), with focus trapped inside. The options are a `role="radiogroup"` named «Реакция» with `role="radio"` options as UI-024 (names, `aria-checked`, roving focus, arrows, Enter / Space / tap chooses); captions are the visible names. On open, focus goes to the own reaction's option, otherwise to 👍. «Отмена», Escape or a tap on the overlay closes the sheet without a change and returns focus to ⋯.
Acceptance: opening with no own reaction focuses `radio` «Нравится»; Tab moves to «Отмена»; activating «Отмена» closes the dialog with no request and focuses ⋯.

### Choosing, saving and failure — Frame: Picker 433:215016 (замена), 433:215050 (снятие), Saving 433:216925, Save Error 433:216958 / 433:215992 (state only); Notes 433:214770; applies to: both

#### UI-029 Choosing in the picker
Choosing an option that is not the own reaction sets it as the viewer's reaction (replacing any other); choosing the own reaction removes it. The picker closes at once (the choice is saved without a confirm step) and focus returns to ⋯. There is no separate «Убрать реакцию» control.
Acceptance: with own ❤️, choosing 👍 closes the picker, focuses ⋯ and starts one save; choosing ❤️ again removes it; no element named «Убрать реакцию» exists.

#### UI-030 Optimistic summary
On every choice (picker or page chip) the summary updates immediately, before the save completes: replace — the old reaction's count −1 and the new one's +1, own mark moves; set — the new count +1 and own mark; remove — that count −1 and no own mark. A chip whose count reaches 0 disappears; a reaction going from 0 to 1 gets a chip in its UI-001 position; when all counts are 0 the row disappears (UI-002).
Acceptance: own ❤️ 3, 👍 12 → choose 👍: «👍 13» own and «❤️ 2»; own ⭐ 1 → remove: no ⭐ chip.

#### UI-031 Saving state
While a save is pending: the own chip (if any) shows the saving mark (UI-010) and has `aria-busy="true"`; after a removal (no own chip) the «Реакции» group has `aria-busy="true"`. Further reaction changes on that recipe (page chips, picker options) are ignored until the save settles; controls keep their normal look, are not `disabled` and not `aria-disabled`, and the menu item still opens the picker.
Acceptance: with a pending save, clicking another page chip changes nothing and sends no second request; the chips have no `disabled` attribute and unchanged opacity; the own chip has `aria-busy="true"`.

#### UI-032 Save success
When the save succeeds the summary keeps the new state, the spinner becomes the check again and `aria-busy` is removed. No success toast is shown.
Acceptance: after the save resolves, the own chip shows the check, no element has `aria-busy="true"`, and no `role="status"` toast appears.

#### UI-033 Save failure
When the save fails the summary returns exactly to its state before the change (counts, own mark, chips present), `aria-busy` is removed, and the existing error toast shows «Не удалось сохранить реакцию»: `ErrorToast` from src/components/recipes/SuccessToast.tsx unchanged — top centre, `role="alert"`, `circle-alert` icon in `--destructive`, 3 s lifetime, dismissed by a tap, no close button and no action button. The user retries by choosing again.
Acceptance: with the save rejecting, own ❤️ 3 → choose 👍 → the summary shows «❤️ 3» own and «👍 12» again, and `getByRole('alert')` contains «Не удалось сохранить реакцию» with no button inside it.

### Cross-cutting — applies to: both

#### UI-034 Narrow widths
At 320 px (card and page) the reactions row wraps and causes no horizontal scroll; the sheet options still fit five across with captions of at most two lines.
Frame / applies to: Narrow 320 page 433:217359, card 433:217400; mobile
Acceptance: at 320 px with all five reactions, `document.documentElement.scrollWidth` equals the viewport width on the list and on the recipe page.

#### UI-035 Themes and tokens
All colours use the semantic tokens of the mapping table; dark theme uses the same token names (`.dark` values in src/index.css), including the 8 % / 16 % `--primary` overlays. No hex or palette colour classes.
Frame / applies to: Dark states 433:217478, Chip Theme=Dark 436:236600; both
Acceptance: in dark theme the own chip background resolves to #2D432E (`--sidebar-active-item`) and the popover to `--popover`; no hex colours in the changed markup.

#### UI-036 Focus order on the recipe page (supersedes part of recipe-page-0-5-0-v2 UI-086)
On a loaded recipe page with reactions the Tab sequence is: back link, the reaction chips in row order, ♥, ⋯, then the rest as recipe-page-0-5-0-v2 UI-086. Initial focus stays on the `h1`; Tab from the `h1` focuses the first chip; Shift+Tab from the `h1` focuses the back link. Without reactions UI-086 applies unchanged.
Acceptance: with chips 👍, ❤️, Tab from the focused `h1` visits «Нравится: …», «Люблю: …», ♥, ⋯ in that order.

## Design-to-token mapping

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #F1E7D5 / dark value, chip fill | --muted | MAPPED |
| #675F53, chip count, sheet caption, saving spinner | --muted-foreground | MAPPED |
| #2F2A22, emoji, own count, own check, pressed count/caption | --foreground | MAPPED |
| #E4EED3 / #2D432E, own chip and own option fill | --sidebar-active-item | MAPPED |
| #21852B at 8 % / 16 % over own fill (own hover / pressed) | --primary with opacity | MAPPED |
| #21852B, own option bar | --primary | MAPPED |
| #EBE0CE, not-own chip hover | --secondary | MAPPED |
| #F4EEE3, option hover | --accent | MAPPED |
| #E4DACA, pressed | --accent-pressed | MAPPED |
| focus ring | --ring | MAPPED |
| #FFFCF7, popover and sheet surface | --popover | MAPPED |
| 0 20px 64px rgb(47 42 34 / 0.18), popover | --shadow-menu | MAPPED |
| 0 -1px 3px / 0 -4px 12px, sheet | --shadow-bar-up | MAPPED |
| rgb(47 42 34 / 0.4), scrim | --overlay | MAPPED |
| sheet handle | --border | MAPPED |
| «Отмена» fill / border | --card / --input | MAPPED |
| error toast icon | --destructive (existing ErrorToast) | MAPPED |
| radius 5 (chips, options, popover), 14 (sheet top), 9 (focus ring) | --radius-control, --radius, local | MAPPED |

No UNMAPPED colours. No new tokens.

## UI-to-data needs (note, not requirements)

The UI needs, per readable recipe in the card list and on the recipe page: the count of each of the five reactions and the viewer's own reaction (or none). It needs one operation that sets or replaces the viewer's reaction and one that removes it (or a single set-or-clear operation), with a success / failure result; returned counts may be used to reconcile the optimistic state. Visibility follows the recipe's read rules (published: all approved users; unpublished: creator and approved administrators); no reactor identities are ever returned to the client. Schema, RPC and RLS are defined in the implementation issue.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| ⋯ on cards of other users' recipes | Separate issue #177 (Figma first; others' menu «Поделиться», «Группы…», «Поставить реакцию»). This spec keeps recipe-card UI-019; other users' recipes react from the recipe page menu | 2026-12-25 |
| Card menu order | «Поставить реакцию», «Поделиться» (disabled), «Изменить», «Группы…», publication item | 2026-12-25 |
| Chip size on the page | Desktop size (≥ 1024) interactive Compact; < 1024 Touch, 32 visible / 44 hit area | 2026-12-25 |
| Error toast | Reuse the existing ErrorToast unchanged with «Не удалось сохранить реакцию»; toast redesign is issue #178 | 2026-12-25 |
| Count format edge cases | Below 1 000 exact; one decimal rounded down below 10K/10M, «.0» dropped; whole units above; point separator; exact number in accessible name | 2026-12-25 (default accepted) |
| Own reaction on the card for assistive technology | «<Имя>: <число>, ваша реакция» | 2026-12-25 (default accepted) |
| Saving indication on removal | No spinner; the «Реакции» group is `aria-busy`; repeated changes ignored | 2026-12-25 (default accepted) |
| Initial focus in the picker | Own reaction's option, else 👍; Escape / outside / «Отмена» close without change; focus back to ⋯ | 2026-12-25 (default accepted) |
| Sheet option size (frame labels «64×84», «64×64») | DS component: equal-width fill, 80 high | 2026-12-25 (default accepted) |
| Popover position | Same place as the ⋯ menu (4 px below ⋯, right-aligned, flips above) | 2026-12-25 (default accepted) |
| Gaps around the page row | 16 px above and below on all widths (full page screens); chip gap 6 (DS component; an older screen instance shows 8) | 2026-12-25 (default accepted) |
| Focus after removing the own chip that disappears | Moves to ⋯ «Действия с рецептом» | 2026-12-25 (owner: everything else by default) |
| Page focus order | Chips in DOM order after the back link, before ♥ | 2026-12-25 (default accepted) |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-reactions-v2.md` that states what it supersedes.
