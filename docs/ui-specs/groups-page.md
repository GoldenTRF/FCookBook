# UI spec: «Группы» page and group page

Status: FROZEN
Version: 1
Date: 2026-12-25
Task: issue #150 «Группы» page
Source: Figma Desktop Bridge. File: FCookBook — Design System & App (vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация» (386:153158), section «06 · Страница групп (Groups Page)» (433:176942). Every Light frame has a Dark twin of the same name in the dark rows.
- Groups / Desktop / Light: Default 432:171048, Card Menu Open 432:171478, Create 432:171935, Create Toast 432:171976, Delete Confirm 432:172931, Delete Toast 432:172971, Delete Error 432:173002, Loading 433:191042, Empty 433:191288, Load Error 433:191397, Limit 433:191521, Create Limit 433:191969, Tile Hover 433:192162, Tile Focus 433:192301, Create Error 433:192441, Create Pending 433:192622
- Groups / Mobile / Light: Default 432:171276, Card Menu Open 432:171735, Create 432:173484, Nav Sheet Open 430:153648, Loading 433:193244, Empty 433:193431, Load Error 433:193486, Limit 433:193556; Groups / Mobile 320 / Light / Default 433:193981
- Group Page / Desktop / Light: Default 430:160784, Title Hover 432:170097, Edit 430:161257, Edit Error 430:161371, Menu Open 430:161778, Filters Open 430:161888, Delete Confirm 430:161988, Loading 433:194193, Empty 433:194614, Not Found 433:194739, Search No Results 433:194858, Rename Pending 433:195001, Rename Save Error 433:195336
- Group Page / Mobile / Light: Default 430:163325, Edit 430:163750, Menu Open 430:163876, Loading 433:195746, Empty 433:196105, Not Found 433:196162; Group Page / Mobile 320 / Light / Edit 430:163813
- Components (Design System, section 381:91579): Groups / Folder Tile 432:170875, Groups / Folder Menu 432:171046, Groups / Folder Color Menu 432:171047, Groups / Color Swatch 432:170506, Groups / Color Option 432:172594, Groups / Group Menu 431:165509, Groups / Group Create Dialog 431:169766, Page Header 371:26626 (Title Action Edit 431:168834 / Edit Hover 432:170063 / Editing 431:168853 / Editing Error / Editing Pending; Mobile Edit 431:168931, Mobile Editing 431:168952), Sidebar 343:169159 (Active=Groups), Mobile Menu Sheet 343:169484 (Current=Groups).
Version/last modified: unknown (read 2026-12-25).

Supersedes:
- docs/requirements.md «Recipe group management»: GM-01 … GM-09 and GM-12 (the «Мои группы» dialog and its «Настроить группы» button) → this spec; GM-10 copy → UI-062.
- docs/ui-specs/sidebar-desktop.md: UI-014 (primary group gains «Группы», UI-002), UI-021 (active rule gains `/groups…`, UI-003), UI-026 (icon list gains `folder`, UI-002). All other clauses of these IDs stay in force.
- docs/ui-specs/mobile-top-bar-sheet.md: UI-033 (current rule gains `/groups…`, UI-003), UI-035 (phone sheet gains «Группы», UI-005), UI-041 (tablet sheet gains «Группы», UI-004). All other clauses of these IDs stay in force.

## Scope

Covers, on phone, tablet and desktop, light and dark: the routes `/groups` and `/groups/:groupId`; navigation entries; the groups list with its folder tiles, folder menu and colour submenu, loading, empty, load error and limit states; the «Новая группа» dialog; the delete confirmation; the group page with its header, inline title rename, page menu, toolbar, recipe list and its loading, empty, no results, not found and load error states; the toasts of these pages; the removal of «Настроить группы» and the «Мои группы» dialog from «Мои рецепты»; the group colour tokens.

Not covered: the «Группы рецепта» dialog opened from the recipe menu (issue #172); the 0.5.0 list toolbar (search, filter sheet, sort; issues #71, #109), drawn on the group page as reference only; the 0.5.0 toast restyle (separate app-wide task); the data and service contract (storing the group colour, colour update, group create/rename/delete/read calls), which is a service/migration task this spec depends on; the create dialog's behaviour on a failure other than duplicate name or limit (see the architect's report).

Breakpoints used below: phone < 768 px, tablet 768–1023 px, desktop ≥ 1024 px. "Touch device" means a device without hover (`hover: none`).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Button | REUSE | src/components/ui/button.tsx |
| DropdownMenu | REUSE | src/components/ui/dropdown-menu.tsx (submenu parts for «Цвет» if not yet exported) |
| ActionMenu / ActionMenuItem | EXTEND | src/components/common/ActionMenu.tsx: group page ⋯ (ghost 40/44 trigger), folder ⋯ with hover-reveal, a «Цвет» submenu item, width hugging content |
| RecipeCard | REUSE | src/components/recipes/RecipeCard.tsx |
| CategoryFilterSelect («Тип блюда») | REUSE | as used in src/pages/recipes/RecipesPage.tsx |
| SuccessToast / ErrorToast | REUSE | src/components/recipes/SuccessToast.tsx, unchanged |
| Nav items | REUSE | src/components/common/nav-items.tsx (`NavItemLink`) |
| DesktopSidebar | EXTEND | src/components/common/DesktopSidebar.tsx: «Группы» item |
| MobileMenu (☰ sheet) | EXTEND | src/components/common/MobileMenu.tsx: «Группы» item on phone and tablet |
| Page header (back link, H1, description, actions) | NEW | no shared component exists; pages render their own `h1` |
| Inline title editor (dot, H1, pencil, field, ✕, ✓) | NEW | |
| Folder Tile | NEW | |
| Folder menu + colour submenu | NEW | built on DropdownMenu / ActionMenu |
| Colour radio swatch and «Цвет» radiogroup | NEW | |
| Group Create dialog | NEW | no dialog primitive in src/components/ui; RecipePublicationDialog (radix AlertDialog) is the existing modal pattern |
| Group delete dialog | NEW | same modal pattern |
| GroupsPage, GroupPage | NEW | src/pages |
| RecipeGroupsDialog («Мои группы») | REMOVE | src/components/recipes/RecipeGroupsDialog.tsx (UI-061) |

## Requirements

### Navigation and routes — Frames: Sidebar Active=Groups (343:169159), Mobile Menu Sheet Current=Groups (343:169484), Groups / Mobile / Light / Nav Sheet Open (430:153648), Groups / Mobile / Light / Default (432:171276); applies to: both

#### UI-001 Routes
The list is at `/groups` and a group at `/groups/:groupId`, both inside the app shell for approved users (same shell as «Мои рецепты»).
Acceptance: navigating to each path renders the page inside the shell with sidebar (desktop) or top bar and bottom bar (phone, tablet).

#### UI-002 Sidebar item
The desktop sidebar's primary group is: label «Рецепты»; «Все рецепты»; «Мои рецепты»; «Группы» → `/groups` with Lucide `folder` (decorative, `aria-hidden`); «Случайный рецепт». The item uses the existing nav item look and states (sidebar-desktop UI-016 … UI-020).
Frame / applies to: Sidebar Active=Groups (343:169159); desktop

#### UI-003 Active rule
«Группы» is the current item (`aria-current="page"`, active look) on `/groups` and on any `/groups/…`, in the sidebar and in the ☰ sheet; «Мои рецепты» is not current there.
Acceptance: tests for `/groups`, `/groups/abc` (current = «Группы») and `/my-recipes` (current ≠ «Группы»).

#### UI-004 Tablet ☰ sheet
In the tablet sheet outside the admin area, «Группы» → `/groups` (mobile nav item size, Lucide `folder`) sits directly after «Мои рецепты» and before «Случайный рецепт».
Frame / applies to: Mobile Menu Sheet (343:169484) at tablet; tablet

#### UI-005 Phone ☰ sheet
In the phone sheet outside the admin area the items are, from the top: «Группы» → `/groups`; «Новости» → `/news`; «Администрирование» → `/admin` for approved administrators only; then the account button.
Frame / applies to: Groups / Mobile / Light / Nav Sheet Open (430:153648); phone

#### UI-006 Bottom bar
The bottom bar is unchanged (no «Группы» item) and none of its items is current on `/groups` or `/groups/…`.
Frame / applies to: Bottom Bar Active=None in 432:171276; phone, tablet

### Groups list: header — Frames: Groups / Desktop / Light / Default (432:171048), Groups / Mobile / Light / Default (432:171276); applies to: both

#### UI-007 Header content
The header shows the H1 «Группы», under it the description «<N> из 20 групп» (N = number of the user's groups), and on the right of the H1 a primary button with Lucide `plus` and the label «Новая группа» (labelled on phones too). H1: Lora semibold, `--foreground`, 30/37.5 with −0.75 px letter spacing from desktop, 24/32 on phones; description 14/20 `--muted-foreground`; gap between H1 row and description 8 on desktop, 4 on phones.
Acceptance: `getByRole('heading', { level: 1, name: 'Группы' })`; description text «8 из 20 групп» with 8 groups; button named «Новая группа».

#### UI-008 «Новая группа» availability
«Новая группа» is disabled while the list loads and in the load error state; it is not rendered in the header in the empty state (UI-038 shows it in the body); in all other states, including 20 of 20 groups, it is enabled and opens the create dialog (UI-020; at 20 groups in the Limit state, UI-029).
Frame / applies to: Loading 433:191042 / 433:193244, Load Error 433:191397, Empty 433:191288, Limit 433:191521; both

### Groups list: grid and folder tile — Frames: Groups / Desktop / Light / Default (432:171048), Tile Hover (433:192162), Tile Focus (433:192301), Groups / Mobile / Light / Default (432:171276), Groups / Mobile 320 / Light / Default (433:193981); component Groups / Folder Tile (432:170875); applies to: both

#### UI-009 Grid
The tiles are a list (`ul`, accessible name «Группы», one `li` per group) in the stored group order. From 768 px: tiles 136 px wide in wrapping rows, 24 px apart horizontally and vertically, starting at the left edge of the content (main padding 32 on desktop). Below 768 px: two equal columns filling the content width, 12 px apart horizontally and vertically (main padding 16).
Acceptance: at 1440 px tile width 136 and gaps 24; at 390 px and 320 px exactly two tiles per row, gap 12, no horizontal scroll.

#### UI-010 Tile layout
A tile is a vertical stack, centred horizontally, padding 12 top/bottom and 8 left/right, gap 8, radius 8, no background at rest: folder glyph, then the name, then the recipe count. From 768 px (compact tile): glyph 56 × 44, name 14/20 weight 500, count 12/16. Below 768 px (phone tile): glyph 76 × 58, name 16/24 weight 500, count 14/20. Name `--foreground`, count `--muted-foreground`, both centred, Inter.
Acceptance: measured desktop tile 136 × 112 for a one-line name; text sizes as stated.

#### UI-011 Name and count text
The name wraps to at most 2 lines and is truncated with an ellipsis; the full name is exposed (`title`) when truncated. The count uses Russian plural forms: «0 рецептов», «1 рецепт», «3 рецепта», «5 рецептов», «21 рецепт».
Acceptance: a 30-character name shows at most 2 lines with an ellipsis; plural tests for 0, 1, 3, 5, 11, 21, 22.

#### UI-012 Folder glyph
The glyph is decorative (`aria-hidden`) and drawn entirely in the group's colour token `--group-N` (UI-063): a back layer (tab and back panel) at 55 % opacity and a front panel at full opacity. Corner radius 5 for all parts of the compact glyph; 8 for back and front of the phone glyph, 5 for its tab.
Acceptance: a group with colour 2 renders all glyph parts in `--group-2`; the back layer has opacity 0.55.

#### UI-013 Tile link
The tile (glyph, name, count) is one link to `/groups/:groupId` whose accessible name contains the group name and the count. The ⋯ button (UI-015) is not inside the link.
Acceptance: clicking the name navigates to `/groups/<id>`; the ⋯ button is a sibling of the link, not a descendant.

#### UI-014 Tile states
On hover with a pointer the tile background is `--accent`. Keyboard focus on the link (focus-visible only) draws a 2 px `--ring` ring 4 px outside the tile with radius 12; a mouse click shows no ring. No state changes the tile's size or position.
Frame / applies to: Tile Hover 433:192162, Tile Focus 433:192301; hover on desktop and tablet with a pointer, focus everywhere

#### UI-015 Tile ⋯ button
Each tile has a ghost icon button in its top-right corner with Lucide `ellipsis` 20 px and the accessible name «Действия с группой «<name>»». From 768 px it is 40 × 40, radius 5; on phones it is a 44 × 44 target with a 36 × 36 radius-5 visible surface. On devices with hover it is hidden at rest and shown while the tile is hovered or anything in the tile has keyboard focus; on touch devices (phone and tablet) it is always visible. Hidden-at-rest does not remove it from the tab order.
Acceptance: desktop test — not visible at rest, visible on tile hover and on Tab focus; `(hover: none)` — always visible; accessible name as stated.

### Folder menu and colour — Frames: Card Menu Open (432:171478, 432:171735); components Groups / Folder Menu (432:171046), Groups / Folder Color Menu (432:171047), Groups / Color Swatch (432:170506); applies to: both

#### UI-016 Folder menu content and look
Activating the tile ⋯ opens a menu (`role="menu"`) aligned to the trigger's end, 4 px below it, with: «Переименовать» (Lucide `pencil`); «Цвет» (a dot in the group's current colour before the label and Lucide `chevron-right` at the end, opens the colour submenu); «Удалить» (Lucide `trash-2`, `--destructive` text and icon). Surface `--popover`, radius 5, padding 4, `--shadow-menu`, no border; width hugs the longest item; items 44 px high below 1024 px and 32 px from 1024 px, highlight `--accent`; other icons `--icon`.
Acceptance: the three items in this order; item heights 44 at 834 px and 32 at 1440 px.

#### UI-017 Colour submenu
«Цвет» opens a submenu beside the menu (on hover, Enter, Space or ArrowRight; ArrowLeft or Esc returns to «Цвет») with 8 `menuitemradio` items in this order and with these names: «Жёлтый» (`--group-7`), «Красный» (`--group-1`), «Бирюзовый» (`--group-2`), «Оранжевый» (`--group-3`), «Фиолетовый» (`--group-4`), «Зелёный» (`--group-5`), «Розовый» (`--group-6`), «Синий» (`--group-8`). Each item shows a round dot in its colour before the name; the group's current colour has `aria-checked="true"` and Lucide `check` at the end. Item heights and surface as UI-016.
Acceptance: order and names match; exactly one item is checked and it is the group's colour.

#### UI-018 Changing the colour
Choosing a colour closes the menu and sends one colour change request. On success the tile shows the new colour and no toast appears. On failure the tile keeps its previous colour and the error toast «Не удалось изменить цвет. Попробуйте ещё раз.» appears (UI-064).
Acceptance: mocked success → glyph uses the new token, no toast; mocked failure → glyph unchanged, error toast text exact; one request per choice.

#### UI-019 «Переименовать» and «Удалить» from the folder menu
«Переименовать» navigates to `/groups/:groupId` with the title in edit mode, the field focused and its text selected (UI-047). «Удалить» opens the delete dialog for that group (UI-031).
Acceptance: after «Переименовать» the URL is the group page and `document.activeElement` is the field named «Название группы» with the full name selected.

### «Новая группа» dialog — Frames: Create (432:171935, 432:173484), Create Error (433:192441), Create Pending (433:192622), Create Limit (433:191969), Create Toast (432:171976); component Groups / Group Create Dialog (431:169766), Groups / Color Option (432:172594); applies to: both

#### UI-020 Dialog surface
The dialog is modal, centred over a `--overlay` backdrop, with the accessible name «Новая группа» from its title (h2, Lora 20/26 semibold, `--popover-foreground`). Surface `--popover`, radius 14 (`--radius`), padding 24, vertical gap 16, `--shadow-menu`; width 348 from 768 px; on phones it fits the viewport down to 320 px without horizontal scrolling. There is no close × button. On open, focus is in the name field.
Acceptance: `getByRole('dialog', { name: 'Новая группа' })`; no button named «Закрыть»; focused element is the name field.

#### UI-021 Name field
The field has the accessible name «Название группы» and no visible label; placeholder «Например, Супы на неделю» (`--muted-foreground`); a counter «<N>/30» (12/16, `--muted-foreground`) at the right inside the field; under it, 8 px below, the helper «От 1 до 30 символов, не повторяет другие группы» (12/16, `--muted-foreground`). Field box: height 40, radius 5, padding 0 12, background `--card`, border `--input`, value 14/20 `--foreground`; focus sets the border to `--ring`. Input is capped at 30 characters.
Acceptance: typing 35 characters leaves 30 in the field and the counter shows «30/30».

#### UI-022 Colour radiogroup
Under the field, a group labelled «Цвет» (14/20 weight 500, `--foreground`, 8 px above the swatches) with `role="radiogroup"` contains 8 radios in the order and names of UI-017; «Жёлтый» is checked by default. From 768 px the swatches are one row of 36 × 36 targets with a 24 px colour circle; on phones two centred rows of 4 with 44 × 44 targets and a 32 px circle. The checked radio shows a check mark and a ring (not colour alone); keyboard focus (focus-visible) adds a further focus ring; Tab enters the group on the checked radio and the arrow keys move both focus and selection.
Acceptance: `getByRole('radiogroup', { name: 'Цвет' })` with 8 radios; «Жёлтый» checked on open; ArrowRight checks «Красный».

#### UI-023 Footer
The footer, right-aligned with 8 px gap from 768 px, has «Отмена» (outline: `--card`, border `--input`, `--foreground`) then «Создать» (primary: `--primary`, `--primary-foreground`), each 40 high, padding 0 16, radius 5, 14/20 weight 500. On phones both buttons are full width, «Создать» above «Отмена». Enter in the name field submits like «Создать».
Acceptance: DOM/visual order as stated per breakpoint; Enter in the field triggers creation.

#### UI-024 Validation before sending
On submit the name is trimmed. Empty → «Введите название» in the field's error slot (replacing the helper), nothing is sent. A name equal to another group's name ignoring case (checked locally or returned by the server) → «Группа с таким названием уже есть» in the same slot. The error text is `--destructive` 12/16, the field border is `--destructive`, and the field has `aria-invalid="true"` and `aria-describedby` pointing to the error.
Frame / applies to: Create Error 433:192441; both
Acceptance: submit with «   » → error text, no request; submit «любимые» when «Любимые» exists → duplicate error.

#### UI-025 Pending
While the create request runs, «Создать» shows a spinner and the label «Создание…»; the field, the swatches and «Создать» are disabled and the form is dimmed; «Отмена» stays enabled; Esc and a click on the overlay do nothing.
Frame / applies to: Create Pending 433:192622; both

#### UI-026 Success
After a successful create the dialog closes, the new group appears as a tile in the grid with the chosen colour, the description count increases by one, and the success toast «Группа «<name>» создана» appears (UI-064).
Frame / applies to: Create Toast 432:171976; both

#### UI-027 Closing without creating
When no request is pending, «Отмена», Esc and a click on the overlay close the dialog without a request.
Acceptance: each of the three closes the dialog; no create call is made.

#### UI-028 Reopening
Each opening starts with an empty name, no error, the counter «0/30» and «Жёлтый» checked.
Acceptance: type a name, cancel, reopen → field empty, «Жёлтый» checked.

#### UI-029 Limit state
When the user already has 20 groups, the dialog opens with «Достигнут лимит: 20 групп» under the field and «Создать» disabled; nothing can be sent. A limit error returned by the server shows the same state.
Frame / applies to: Create Limit 433:191969; both

#### UI-030 Domain limits
The page enforces at most 20 groups and names of 1–30 characters, unique ignoring case (ADR 0014); the seeded defaults «Любимые» and «Попробую» are renamable and deletable like any other group.
Acceptance: the folder menu and page menu of «Любимые» offer «Переименовать» and «Удалить».

### Delete confirmation — Frames: Delete Confirm (432:172931, 430:161988), Delete Toast (432:172971), Delete Error (433:173002); applies to: both

#### UI-031 Delete dialog
A modal alert dialog with the title «Удалить группу «<name>»?», the description «Рецепты останутся, удалится только группа.», and the buttons «Отмена» (outline) and «Удалить» (destructive); surface, overlay and radius as UI-020; footer layout as UI-023 (full-width stacked on phones, «Удалить» first). «Отмена», Esc and the overlay close it without a request.
Acceptance: `getByRole('alertdialog', { name: 'Удалить группу «Дачное»?' })`; both buttons present.

#### UI-032 Delete pending
While the delete request runs, «Удалить» shows a spinner and «Удаление…», both buttons are disabled, and Esc and the overlay do nothing.

#### UI-033 Delete success
From the list: the dialog closes, the tile disappears, the description count decreases by one, and the success toast «Группа «<name>» удалена» appears. From the group page: the app navigates to `/groups` and the same toast appears there.
Acceptance: tests for both entry points assert the toast text and, for the group page, the URL `/groups`.

#### UI-034 Delete failure
On failure the dialog closes, the group stays, and the error toast «Не удалось удалить группу. Попробуйте ещё раз.» appears.
Frame / applies to: Delete Error 433:173002; both

### Groups list: states — Frames: Loading (433:191042, 433:193244), Empty (433:191288, 433:193431), Load Error (433:191397, 433:193486), Limit (433:191521, 433:193556); applies to: both

#### UI-035 Loading
While the list loads: the H1 is shown, the description is a skeleton bar, «Новая группа» is disabled, and the grid shows skeleton tiles (a glyph-sized block and two text bars each) in the grid layout of UI-009; skeleton blocks use `--muted`.
Acceptance: during a pending read, no tile links exist, the button is disabled and skeletons render.

#### UI-036 Empty
With no groups: the description is «0 из 20 групп», the header has no «Новая группа», and the body shows a centred block: Lucide `folder` (`--icon`, decorative), the heading «Групп пока нет», the text «Создайте группу, чтобы собирать рецепты по поводам: к празднику, на дачу, для детей.» (`--muted-foreground`), and a primary «Новая группа» button with Lucide `plus` that opens the create dialog.
Acceptance: copy exact; exactly one button named «Новая группа» exists and it opens the dialog.

#### UI-037 Load error
When the list read fails: the body shows «Не удалось загрузить группы», «Проверьте подключение к интернету и попробуйте ещё раз.» and the button «Повторить», which reads the list again; «Новая группа» is disabled.
Acceptance: mocked failure → texts exact; «Повторить» triggers one new read; success then shows the grid.

#### UI-038 Limit
With 20 groups the description is «20 из 20 групп» and «Новая группа» is enabled; it opens the dialog in the Limit state (UI-029).

### Group page: header and rename — Frames: Group Page / Desktop / Light / Default (430:160784), Title Hover (432:170097), Edit (430:161257), Edit Error (430:161371), Rename Pending (433:195001), Rename Save Error (433:195336), Menu Open (430:161778), Group Page / Mobile / Light / Default (430:163325), Edit (430:163750), Menu Open (430:163876), Group Page / Mobile 320 / Light / Edit (430:163813); component Page Header (371:26626); applies to: both

#### UI-039 Back link
Above the header a link «Группы» with a leading Lucide `arrow-left` 16 px (decorative), 14/20 `--muted-foreground`, links to `/groups`; its target is 24 px high from 1024 px and 44 px below.
Acceptance: `getByRole('link', { name: 'Группы' })` has `href="/groups"`.

#### UI-040 Title row
The title row is, left to right with 8 px gaps: a 12 × 12 dot in the group's colour token (`--group-N`, decorative) vertically centred in a 12 px slot as tall as the row; the H1 with the group name (style of UI-007); the rename button (UI-041); free space; the page ⋯ button (UI-042) at the row's end. The row is 40 high from 1024 px and 44 below.
Acceptance: H1 text equals the group name; the dot uses the group's token.

#### UI-041 Rename button
A ghost icon button with the accessible name «Переименовать группу» and Lucide `pencil` 16 px in `--icon`; from 1024 px 32 × 32, radius 5; below 1024 px a 44 × 44 target. On hover the background is `--sidebar-hover` and the icon `--foreground`. Activating it enters edit mode (UI-044).
Frame / applies to: Title Hover 432:170097 (Edit Hover 432:170063); both

#### UI-042 Page ⋯ menu
A ghost icon button with the accessible name «Действия с группой» and Lucide `ellipsis` 20 px in `--sidebar-foreground`; 40 × 40 from 1024 px, 44 × 44 below; always visible. It opens a menu (look of UI-016) with «Переименовать» (Lucide `pencil`, enters edit mode, UI-044) and «Удалить» (Lucide `trash-2`, destructive, opens UI-031).
Acceptance: menu items exactly «Переименовать», «Удалить».

#### UI-043 Description
Under the title row, the description «<N> рецептов» with Russian plural forms (UI-011), 14/20 `--muted-foreground`, 8 px below the row from 1024 px and 4 px below on phones.
Acceptance: «0 рецептов», «1 рецепт», «6 рецептов».

#### UI-044 Edit mode layout
In edit mode the H1, the rename button and the ⋯ button are replaced, after the dot, by: a text field with the accessible name «Название группы», prefilled with the name, 480 px wide from 1024 px and filling the free row width below 1024 px, 40 high from 1024 px and 44 below, radius 5, `--card`, focus border `--ring` with a 2 px `--ring` ring outside, no counter and no helper, capped at 30 characters; then ✕ — destructive ghost icon button «Отменить переименование» with Lucide `x` 20 px in `--destructive`; then ✓ — primary icon button «Сохранить название» with Lucide `check` 20 px in `--primary-foreground` on `--primary`. Both buttons 40 × 40 from 1024 px, 44 × 44 below, radius 5; gaps 8. The back link and description stay.
Acceptance: at 1440 px field width 480; at 320 px the row fits without horizontal scroll.

#### UI-045 Entering edit mode
Entering edit mode (rename button, page menu «Переименовать», or arriving from the folder menu, UI-019) focuses the field with its whole text selected.
Acceptance: `document.activeElement` is the field; `selectionStart = 0`, `selectionEnd = value.length`.

#### UI-046 Keys and cancel
Enter in the field saves (as ✓); Esc cancels (as ✕). Cancel leaves edit mode without a request and shows the previous name.
Acceptance: type, press Esc → H1 shows the old name, no request.

#### UI-047 Save rules
On save the value is trimmed. Empty → «Введите название» under the field, nothing sent. Equal to the current name → edit mode closes without a request. Equal to another group's name ignoring case → «Группа с таким названием уже есть» under the field. Error text `--destructive` 12/16, field border `--destructive`, `aria-invalid="true"`, `aria-describedby` to the error.
Frame / applies to: Edit Error 430:161371; both

#### UI-048 Rename pending
While the rename request runs, the field and both buttons are disabled and ✓ shows a spinner instead of the check.
Frame / applies to: Rename Pending 433:195001; both

#### UI-049 Rename success
After a successful rename edit mode closes, the H1 shows the new name, and no toast appears.

#### UI-050 Rename failure
When the rename fails for a reason other than a duplicate name, edit mode stays open with the entered value editable, and the error toast «Не удалось переименовать группу. Попробуйте ещё раз.» appears.
Frame / applies to: Rename Save Error 433:195336; both

### Group page: content and states — Frames: Default (430:160784, 430:163325), Loading (433:194193, 433:195746), Empty (433:194614, 433:196105), Search No Results (433:194858), Not Found (433:194739, 433:196162), Filters Open (430:161888, reference only); applies to: both

#### UI-051 Toolbar
Below the header the group page shows the same list toolbar that «Мои рецепты» shows at the time of implementation, without the «Группы» filter. Today this is only the «Тип блюда» filter, with the same width rules as on «Мои рецепты» (full width below 640 px, a quarter of the list width from 640 px); it filters the recipes of this group. The search field, «Фильтры» sheet and sort drawn in the frames are reference only and arrive with issues #71 and #109.
Acceptance: the page has a «Тип блюда» filter and no «Группы» filter; selecting a type narrows the group's recipes.

#### UI-052 Recipe list
The group's recipes are shown with the same RecipeCard, card actions and grid as «Мои рецепты»: one column, two from 768 px, three from 1280 px, four from 1600 px.
Acceptance: cards render with the same card component and columns as on `/my-recipes` at 390, 834, 1440 and 1680 px.

#### UI-053 Loading
While the group loads: the back link is shown; the title row and description are skeleton bars; the toolbar (UI-051) is shown; the list shows recipe card skeletons; skeletons use `--muted`.
Acceptance: during a pending read, the back link exists and no H1 text is shown.

#### UI-054 Empty group
When the group has no recipes: the header is complete (dot, title, rename, ⋯, «0 рецептов»); the toolbar is hidden; the body shows a centred block: Lucide `book-open` (`--icon`, decorative), the heading «В группе пока нет рецептов», the text «Откройте рецепт, нажмите ⋯ и выберите «Группы…», чтобы добавить его сюда.» (`--muted-foreground`), and a primary button «Перейти в Мои рецепты» with a trailing Lucide `arrow-right`, linking to `/my-recipes`.
Acceptance: copy exact; no «Тип блюда» filter; the button navigates to `/my-recipes`.

#### UI-055 No results
When the group has recipes but none matches: with filters only — «В группе «<name>» нет рецептов по запросу …» is not used; the text is «В группе «<name>» нет рецептов по выбранным фильтрам.» with the button «Сбросить фильтры», which clears the filters. Once a search query exists (#71, #109): search only — «В группе «<name>» нет рецептов по запросу «<q>».» with «Сбросить поиск», which clears the query; search and filters — the search text with a button that clears both.
Frame / applies to: Search No Results 433:194858; both
Acceptance: filter-only case shows the filters text and «Сбросить фильтры» restores the full list.

#### UI-056 Not found
When the group does not exist for the user (deleted, foreign or bad id): no back link and no page header; the body shows «Группа не найдена», «Возможно, её удалили или ссылка устарела.» and a button «Ко всем группам» linking to `/groups`; «Группы» stays current in the navigation.
Acceptance: mocked not-found → texts exact; no `h1` with a group name; button navigates to `/groups`.

#### UI-057 Load error
When the group read fails for another reason: the back link stays; the body shows «Не удалось загрузить группу», «Проверьте подключение к интернету и попробуйте ещё раз.» and «Повторить», which reads the group again.
Acceptance: mocked failure → texts exact; «Повторить» triggers one new read.

#### UI-058 Group colour on the page
The title dot and every tile always show the group's stored colour; a group with no stored colour (existing groups, defaults «Любимые» and «Попробую») shows yellow `--group-7`.
Acceptance: a group without a colour value renders `--group-7` in the tile and the title dot.

### «Мои рецепты» changes — Frames: none (owner decision 2, 25.12.2026; follows from section 06 replacing the «Мои группы» dialog); applies to: both

#### UI-059 Remove «Настроить группы»
«Мои рецепты» no longer has the «Настроить группы» button, and the «Мои группы» dialog no longer exists anywhere in the app.
Acceptance: on `/my-recipes` no button named «Настроить группы» and no dialog named «Мои группы».

#### UI-060 «Группы» filter stays
The «Группы» filter on «Мои рецепты» stays with its behaviour; without the button it has the same width as «Тип блюда» (full width below 640 px, a quarter of the list width from 640 px).
Acceptance: at 1440 px both filters have equal width.

#### UI-061 No dangling entry points
No text or control in the app refers to the «Мои группы» dialog; group creation, rename, colour and deletion happen only on the «Группы» pages.

#### UI-062 Recipe form empty group copy
Where the recipe form's group selector has no groups, it shows «Групп пока нет. Создайте их в разделе «Группы».» (replaces GM-10's «… в разделе «Мои рецепты».»).

### Shared — Frames: all frames of section 06 (light and dark rows); applies to: both

#### UI-063 Group colour tokens
The tokens `--group-1` … `--group-8` exist in both themes with the values in the token table below and are the only source of group colours (glyphs, dots, swatches); no hex values in components. A group's colour is one of these 8.
Acceptance: computed `--group-7` is #FFC727 in light and #FFD43B in dark.

#### UI-064 Toasts
All toasts on these pages use the existing SuccessToast and ErrorToast unchanged (top centre, no ✕, 3 s): «Группа «<name>» создана», «Группа «<name>» удалена» (success); «Не удалось удалить группу. Попробуйте ещё раз.», «Не удалось переименовать группу. Попробуйте ещё раз.», «Не удалось изменить цвет. Попробуйте ещё раз.» (error). The ✕ and top-right placement drawn in the frames are not implemented.
Acceptance: each toast uses the existing components with the exact text.

#### UI-065 Tablet
On tablets (768–1023 px) the list uses the compact tile of UI-010 in the 136 px wrapping grid with 24 px gaps; the tile ⋯ is always visible on touch devices; the group page uses the below-1024 sizes of UI-039 … UI-044.
Acceptance: at 834 px with `(hover: none)` tile width 136, gap 24, ⋯ visible.

#### UI-066 Dark theme
Every colour on these pages resolves through semantic tokens, so the dark frames are reproduced by switching the theme; no colour is hard-coded.
Acceptance: in `.dark` the tile name is `--foreground` dark (#F2ECE2) and glyphs use the dark `--group-N` values.

#### UI-067 Menus and dialogs keyboard
Menus open from their trigger with Enter, Space or ArrowDown, move with the arrow keys, close with Esc or Tab and return focus to the trigger; dialogs trap focus while open and return focus to the element that opened them when it still exists.
Acceptance: open the tile menu by keyboard, press Esc → focus on its ⋯.

#### UI-068 Touch targets
On phones every interactive control on these pages has at least a 44 × 44 target (tile ⋯, rename, ⋯, ✕, ✓, swatches, menu items, back link).

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #F9F4EB page | --background | MAPPED |
| #FFFCF7 dialog, menu | --popover | MAPPED |
| #FFFCF7 field, outline button | --card | MAPPED |
| #2F2A22 name, H1, labels | --foreground / --popover-foreground | MAPPED |
| #675F53 count, description, placeholder, helper | --muted-foreground | MAPPED |
| #857B6D field border, pencil icon | --input / --icon | MAPPED |
| #4F483E ⋯ icon | --sidebar-foreground | MAPPED |
| #F4EEE3 tile hover | --accent | MAPPED |
| #ECE4D5 pencil hover | --sidebar-hover | MAPPED |
| #21852B primary button, ✓, focus ring | --primary / --ring | MAPPED |
| #C03C1F ✕ icon, delete, errors | --destructive | MAPPED |
| 0 20 64 rgb(47 42 34 / 0.18) dialog shadow | --shadow-menu | MAPPED |
| radius 14 dialog | --radius | MAPPED |
| radius 5 controls | --radius-control | MAPPED |
| radius 8 tile, radius 12 tile focus ring | raw 8 / 12 (rounded-lg − 6, calc(var(--radius) − 2px)) | MAPPED (raw) |
| skeleton blocks | --muted (as RecipePageStates) | MAPPED |
| #F04438 / dark #FF5A4F «Красный» | --group-1 | NEW TOKEN (owner-approved) |
| #12B5A5 / dark #2DD4BF «Бирюзовый» | --group-2 | NEW TOKEN (owner-approved) |
| #FB8A1E / dark #FF9F43 «Оранжевый» | --group-3 | NEW TOKEN (owner-approved) |
| #8B5CF6 / dark #A78BFA «Фиолетовый» | --group-4 | NEW TOKEN (owner-approved) |
| #34C25A / dark #4ADE80 «Зелёный» | --group-5 | NEW TOKEN (owner-approved) |
| #EC4899 / dark #F472B6 «Розовый» | --group-6 | NEW TOKEN (owner-approved) |
| #FFC727 / dark #FFD43B «Жёлтый» (default) | --group-7 | NEW TOKEN (owner-approved) |
| #2F8CFF / dark #4DA3FF «Синий» | --group-8 | NEW TOKEN (owner-approved) |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Group page toolbar | Same list toolbar as «Мои рецепты», without the groups filter; the 0.5.0 toolbar comes from #71/#109; until then only «Тип блюда» (UI-051) | 2026-12-25 |
| «Настроить группы» and «Мои группы» | Removed; the «Группы» filter stays (UI-059, UI-060) | 2026-12-25 |
| Toast look | Existing SuccessToast/ErrorToast unchanged; restyle is a separate task (UI-064) | 2026-12-25 |
| Colour change flow | Menu closes, one request, no success toast, error toast on failure (UI-018) | 2026-12-25 |
| Filters-only and combined no results | Filters text + «Сбросить фильтры»; combined uses search text, button resets both (UI-055) | 2026-12-25 |
| Group read failure | Load Error block with «Повторить», back link stays (UI-057) | 2026-12-25 |
| Delete pending and failure | Spinner + «Удаление…», all disabled, no Esc/overlay; failure closes dialog with error toast (UI-032, UI-034) | 2026-12-25 |
| Empty name, duplicates, length, unchanged name | «Введите название»; «Группа с таким названием уже есть»; cap 30; unchanged closes without request (UI-024, UI-047) | 2026-12-25 |
| Tablet | Compact desktop tile, 136 px, wrap, 24 gaps; ⋯ always visible on touch; phones keep 2 columns (UI-065) | 2026-12-25 |
| Existing groups' colour | Yellow `--group-7`; storing the colour is a service/migration dependency (UI-058) | 2026-12-25 |
| Routes, deletion from the group page, rename keys, toasts, nav placement, empty group target, rename from folder menu | As UI-001, UI-003 … UI-006, UI-019, UI-033, UI-045, UI-046, UI-049, UI-054 | 2026-12-25 |
| Outdated Figma annotation on the tile ⋯ (inline rename row, #151) | Ignored; rename opens the group page in edit mode (UI-019) | 2026-12-25 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `groups-page-v2.md` that states what it supersedes.
