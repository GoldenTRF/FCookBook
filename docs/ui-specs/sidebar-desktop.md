# UI spec: Desktop sidebar and account menu

Status: FROZEN
Version: 1
Date: 2026-12-23
Task: GitHub issue #132 (step 01 of the 0.5.0 implementation order)
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2). File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX). Components on page `Design System`, section «Navigation — Sidebar, Top Bar»: `Sidebar` (343:169159; variants Theme × Role (User, Admin, Admin area) × Active (Page, None)), `Nav Item` (343:167990), `Account Button` (343:168081, `Trigger=Menu`), `Account Menu` (349:170559), `Account Menu Item` (349:170066), `AppLogo 0.5` (318:141873, `Size=Full`), `Button 0.5` (318:141834). Mockups on page `0.5.0 — Реализация`, section «01 · Каркас: боковая панель, десктоп (Sidebar)» (304:136772): «Sidebar / Desktop / Light / Account Menu Open» (304:137353), «… / Dark / Account Menu Open» (304:137974), Default (304:137045 / 304:137666), User (304:137112 / 304:137733), Long Name (304:137172 / 304:137793), Admin (304:137239 / 304:137860), Nav Item states (304:136773 / 304:137394), Control States (304:136880 / 304:137501); developer caption «Caption — Спецификация боковой панели» (305:138755). Version/last modified: unknown (not exposed by the bridge). Where the caption's hex values differ from the component variables, the component variables and issue #132 win.

## Scope

Covers the desktop layout (viewport width `lg`, 1024 px, and wider) of the application shell's side panel for three roles (regular user, approved administrator, administrator inside the admin area), the account button, the account menu that opens from it (theme choice, sign out, version), and the error toast for a failed sign out.

Does not cover: everything below `lg` (the top bar, the ☰ sheet, which keeps its current content and behaviour, the phone bottom bar, the `/account` page); the font family; «Случайный рецепт» functionality (stays disabled); data, services, routes and authorization.

Unless stated otherwise, every requirement applies to both themes (light and dark) and all colours are the named semantic tokens of `src/index.css`, used through token classes, never raw hex. Measurements are CSS pixels.

## Requirements

### Panel

### UI-001 Panel width and grid column
- Frame: Sidebar (343:169159); Default (304:137045 / 304:137666)
- Applies to: desktop
- Requirement: At `lg` and wider the side panel is 264 px wide and the shell grid's first column is 264 px; the main content keeps its current layout in the second column.
- Details: replaces today's 272 px (`17rem`).
- Components: EXTEND src/components/common/AppShell.tsx: panel width and grid column.
- Acceptance: at 1024, 1280 and 1440 px the panel measures 264 px; main content starts at x = 264.

### UI-002 Panel surface
- Frame: Sidebar (343:169159)
- Applies to: desktop
- Requirement: The panel spans the full viewport height, stays fixed while the page scrolls (sticky at top 0), lays out its blocks vertically, has background `--sidebar`, and has no border on any side and no separator above the account block.
- Details: only the background difference (`--sidebar` vs `--background`) separates it from the content.
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: computed `border-right-width` of the panel is 0; no separator element in the panel; background resolves to `--sidebar` in both themes; scrolling a long page keeps the panel in place.

### UI-003 Panel block order
- Frame: Sidebar (343:169159), all Role variants
- Applies to: desktop
- Requirement: From top to bottom the panel contains: Brand, Primary action (not in the admin area), Navigation (fills the remaining height), Account block.
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: DOM order and visual order match; the account block touches the bottom of the panel at any viewport height.

### Brand

### UI-004 Brand block spacing
- Frame: Sidebar (343:169159)
- Applies to: desktop
- Requirement: The brand block has padding 20 top, 16 right, 16 bottom, 16 left.
- Acceptance: logo mark top-left corner sits at (16, 20) inside the panel.

### UI-005 Logo link
- Frame: AppLogo 0.5 / Full (318:141873)
- Applies to: desktop
- Requirement: The logo is a link to `/` whose accessible name is exactly «FCookBook».
- Details: the decorative icon is hidden from assistive technology; the subtitle «Семейные рецепты» does not form part of the accessible name.
- Components: EXTEND src/components/common/AppLogo.tsx: sizes/colours below and the accessible name.
- Acceptance: `getByRole('link', { name: 'FCookBook' })` exists in the desktop panel and has `href="/"`.

### UI-006 Logo mark
- Frame: AppLogo 0.5 / Full (318:141873)
- Applies to: desktop
- Requirement: The logo mark is 40 × 40 with radius 16 and background `--primary`, containing the Lucide `cooking-pot` icon at 24 px in `--primary-foreground`; the gap between mark and text is 12.
- Acceptance: mark box 40 × 40, `border-radius` 16 px, icon 24 × 24, horizontal gap 12.

### UI-007 Logo text
- Frame: AppLogo 0.5 / Full (318:141873)
- Applies to: desktop
- Requirement: «FCookBook» is 18/28, weight 600, `--foreground`; «Семейные рецепты» is 12/16, weight 400, letter spacing +0.3 px, `--muted-foreground`; the two lines are stacked.
- Acceptance: computed font size, line height, weight, letter spacing and colour match.

### Primary action

### UI-008 Primary action block
- Frame: Sidebar Role=User, Role=Admin (343:169159)
- Applies to: desktop
- Requirement: For regular users and administrators outside the admin area, a block with padding 0 top, 12 right, 8 bottom, 12 left directly below the brand contains the «Добавить рецепт» button; the block is absent in the admin area.
- Acceptance: button left edge at x = 12 of the panel, width 240; no such button in the admin-area panel.

### UI-009 «Добавить рецепт» appearance
- Frame: Button 0.5 (318:141834); Sidebar (343:169159)
- Applies to: desktop
- Requirement: The button is full block width (240) × 36, radius 5 (`--radius-control`), horizontal padding 16, content centred: Lucide `plus` icon 20 px, gap 8, label «Добавить рецепт» 14/20 weight 500; background `--primary`, icon and label `--primary-foreground`.
- Components: EXTEND src/components/ui/button.tsx (default variant; the 36 px height, 16 padding, 20 px icon and `--radius-control` radius are not an existing size)
- Acceptance: measured 240 × 36, `border-radius` 5 px, icon 20 × 20, text style and colours match.

### UI-010 «Добавить рецепт» states
- Frame: Control States (304:136880 / 304:137501); Button 0.5 (318:141834)
- Applies to: desktop
- Requirement: Hover and pressed change the background to `--primary-hover`; keyboard focus (focus-visible only) draws a 2 px `--ring` ring 2 px outside the button with corner radius 9; focus and press never change the button's size or position.
- Acceptance: hover background resolves to `--primary-hover`; Tab focus shows the outer ring; button box is identical in default, hover, pressed and focus states.

### UI-011 «Добавить рецепт» behaviour
- Frame: Sidebar (343:169159); issue #132 «Structure»
- Applies to: desktop
- Requirement: Activating the button opens the existing create-recipe dialog; the button has `aria-haspopup="dialog"`; closing the dialog returns focus to the button.
- Components: REUSE src/hooks/useCreateRecipe / src/components/recipes/CreateRecipeProvider (unchanged behaviour)
- Acceptance: test clicks «Добавить рецепт», sees the create dialog, closes it and asserts focus on the button.

### Navigation and Nav Item

### UI-012 Navigation container
- Frame: Sidebar (343:169159)
- Applies to: desktop
- Requirement: The navigation is a `nav` landmark named «Основная навигация» with padding 0 top, 12 right, 8 bottom, 12 left; it fills the height between the primary action (or brand) and the account block; its primary group sits at the top and its secondary group is pinned to the bottom; items within a group are 4 apart.
- Details: gap 4 is owner decision 3 (overrides the caption's 2).
- Acceptance: `getByRole('navigation', { name: 'Основная навигация' })`; vertical distance between consecutive items in a group is 4; the last secondary item's bottom is 8 above the account block.

### UI-013 Group label
- Frame: Sidebar (343:169159)
- Applies to: desktop
- Requirement: The group label has padding 12 top, 12 right, 4 bottom, 12 left and is 12/16, weight 400, `--muted-foreground`, sentence case, no letter spacing, no text transform.
- Details: label text «Рецепты» (user/admin) or «Администрирование» (admin area). Replaces «МОЯ КНИГА РЕЦЕПТОВ» / «АДМИНИСТРИРОВАНИЕ».
- Acceptance: visible text is exactly «Рецепты» / «Администрирование»; computed `text-transform: none`, `letter-spacing: normal`/0.

### UI-014 Primary group (user and administrator)
- Frame: Sidebar Role=User, Role=Admin (343:169159); Default (304:137045)
- Applies to: desktop
- Requirement: Outside the admin area the primary group is, in order: label «Рецепты»; «Все рецепты» → `/recipes`; «Мои рецепты» → `/my-recipes`; «Случайный рецепт» (disabled, with «Скоро» tag).
- Acceptance: order of items in the nav matches; links have the stated `href`.

### UI-015 Secondary group (user and administrator)
- Frame: Sidebar Role=User, Role=Admin (343:169159); Admin (304:137239)
- Applies to: desktop
- Requirement: Outside the admin area the secondary group, pinned to the bottom of the navigation, is «Новости» → `/news`, then «Администрирование» → `/admin` for approved administrators only.
- Acceptance: a regular user sees only «Новости» at the bottom; an administrator sees «Новости» then «Администрирование».

### UI-016 Nav Item geometry and typography
- Frame: Nav Item (343:167990)
- Applies to: desktop
- Requirement: Each nav item is 240 × 36, radius 5 (`--radius-control`), horizontal padding 12, gap 10 between icon and label; icon 16 px; label 14/20 on one line, truncated with an ellipsis when too long.
- Acceptance: measured item box 240 × 36, icon 16 × 16 at x = 12 inside the item, label `white-space: nowrap` with `text-overflow: ellipsis`.

### UI-017 Nav Item default state
- Frame: Nav Item (343:167990); Nav Item states (304:136773 / 304:137394)
- Applies to: desktop
- Requirement: An inactive item has no background, label `--sidebar-foreground` weight 400, icon `--icon`.
- Acceptance: computed colours resolve to the stated tokens in both themes.

### UI-018 Nav Item hover and pressed
- Frame: Nav Item (343:167990); Nav Item states (304:136773 / 304:137394)
- Applies to: desktop
- Requirement: Hover sets the background to `--sidebar-hover`; pressed sets it to `--accent-pressed`; label and icon colours do not change.
- Acceptance: hover/pressed backgrounds resolve to the stated tokens.

### UI-019 Nav Item active state
- Frame: Nav Item (343:167990); Sidebar Active=Page (343:169159)
- Applies to: desktop
- Requirement: The active item has `aria-current="page"`, background `--sidebar-active-item`, label `--foreground` weight 500, icon `--primary`, and an indicator bar 2 × 16, radius 1, `--primary`, at the item's left edge, vertically centred; the icon stays 12 from the item's left edge.
- Details: only the active item has a `--primary` icon.
- Acceptance: exactly one link has `aria-current="page"` when a rule in UI-021 matches; indicator measured 2 × 16 at x = 0; icon x unchanged versus inactive.

### UI-020 Nav Item keyboard focus
- Frame: Nav Item (343:167990); Nav Item states (304:136773 / 304:137394)
- Applies to: desktop
- Requirement: Keyboard focus (focus-visible only) draws a 2 px `--ring` ring inside the item's bounds; background, label and icon keep the colours of the item's current state; focus never changes the item's size or position.
- Acceptance: Tab onto an item shows the inner ring; mouse click does not; item box unchanged.

### UI-021 Active item rules
- Frame: Sidebar Active=Page / Active=None (343:169159)
- Applies to: desktop
- Requirement: «Все рецепты» is active on `/recipes` and any `/recipes/…`; «Мои рецепты» is active on `/my-recipes` and any `/my-recipes/…`; every other item is active only on an exact path match; when no item matches, no item is active.
- Acceptance: tests for `/recipes`, `/recipes/abc`, `/my-recipes/abc`, `/news`, `/admin`, `/admin/users` and a non-matching path (no `aria-current`).

### UI-022 Disabled «Случайный рецепт»
- Frame: Nav Item disabled state (343:167990); Default (304:137045)
- Applies to: desktop
- Requirement: «Случайный рецепт» has `role="link"` and `aria-disabled="true"`, is not focusable, does not navigate, and shows no hover or pressed change; its icon and label render at 50 % opacity while its «Скоро» tag stays at full opacity.
- Acceptance: element is skipped by Tab; `aria-disabled="true"`; hover leaves the background transparent; icon/label opacity 0.5, tag opacity 1.

### UI-023 «Скоро» tag
- Frame: Nav Item disabled state (343:167990)
- Applies to: desktop
- Requirement: The tag reads «Скоро», is the last element of the item (pushed to the right end), height 24, padding 4 vertical / 6 horizontal, radius 4, background `--secondary`, text 12/16 weight 400 `--muted-foreground`.
- Acceptance: measured height 24, radius 4 px, right edge 12 from the item's right edge.

### UI-024 Unread dot appearance
- Frame: Sidebar (343:169159); Nav Item (343:167990)
- Applies to: desktop
- Requirement: The unread dot is a circle 8 × 8 in `--destructive`, the last element of the «Новости» item, in flow, vertically centred, with its right edge 12 from the item's right edge, and hidden from assistive technology (`aria-hidden`).
- Details: replaces today's 10 px dot positioned 16 from the edge.
- Acceptance: dot measured 8 × 8; right gap 12; `aria-hidden="true"`.

### UI-025 Unread dot behaviour and name
- Frame: Sidebar (343:169159); issue #132 «Unread dot»
- Applies to: desktop
- Requirement: The dot is shown while there are unread news (existing `useNewsIndicator`) and never while `/news` is open; while it is shown the «Новости» link's accessible name is «Новости, есть новости», otherwise «Новости».
- Components: REUSE src/hooks/useNewsIndicator
- Acceptance: tests with unread true/false and on `/news`, asserting the dot and the link name.

### UI-026 Navigation icons
- Frame: Nav Item (343:167990); Sidebar (343:169159)
- Applies to: desktop
- Requirement: Nav items use Lucide icons: «Все рецепты» `compass`, «Мои рецепты» `book-open`, «Случайный рецепт» `shuffle`, «Новости» `newspaper`, «Администрирование» `shield-check`, «Обзор» `layout-dashboard`, «Пользователи» `users`, «Вернуться к рецептам» `arrow-left`; all are decorative (`aria-hidden`).
- Details: «Вернуться к рецептам» changes from `book-open` to `arrow-left`.
- Acceptance: each item renders the stated Lucide icon.

### Admin area

### UI-027 Admin area navigation
- Frame: Sidebar Role=Admin area (343:169159)
- Applies to: desktop
- Requirement: In the admin area (`/admin`, `/admin/users`) the primary group is label «Администрирование», «Обзор» → `/admin`, «Пользователи» → `/admin/users`; the secondary group, pinned to the bottom, is «Вернуться к рецептам» → `/recipes`.
- Acceptance: admin-area panel shows exactly these items in this order.

### UI-028 Admin area omissions
- Frame: Sidebar Role=Admin area (343:169159)
- Applies to: desktop
- Requirement: The admin-area panel has no «Добавить рецепт», no «Новости» and no unread dot; its brand, account button and account menu are the same as elsewhere.
- Acceptance: queries for these elements return nothing in the admin-area panel; account button present.

### Account button

### UI-029 Account block spacing
- Frame: Sidebar (343:169159)
- Applies to: desktop
- Requirement: The account block has padding 8 top, 12 right, 12 bottom, 12 left.
- Acceptance: account button at x = 12, bottom edge 12 above the panel's bottom.

### UI-030 Account button geometry
- Frame: Account Button Trigger=Menu (343:168081)
- Applies to: desktop
- Requirement: The account button is 240 × 52, radius 5 (`--radius-control`), padding 8, gap 10; it contains, left to right: avatar, identity column (fills the remaining width), Lucide `chevrons-up-down` 20 px in `--icon`.
- Components: NEW
- Acceptance: measured 240 × 52; chevrons 20 × 20 at the right edge with 8 padding.

### UI-031 Avatar
- Frame: Account Button (343:168081)
- Applies to: desktop
- Requirement: The avatar is a 32 × 32 circle with background `--sidebar-active-item`, showing the first character of the username in upper case, 14/20 weight 500 `--foreground`, centred; it is hidden from assistive technology.
- Acceptance: user «marina» shows «M»; avatar `aria-hidden="true"`; computed background resolves to `--sidebar-active-item`.

### UI-032 Identity column and role line
- Frame: Account Button (343:168081); Long Name (304:137172 / 304:137793); User (304:137112)
- Applies to: desktop
- Requirement: The identity column shows the username (14/20, weight 500, `--foreground`) and, for approved administrators only, a second line «Администратор» (12/16, weight 400, `--muted-foreground`); each line stays on one line and truncates with an ellipsis; regular users get the username line alone.
- Acceptance: administrator sees «Администратор»; regular user does not; a long username truncates without widening the button.

### UI-033 Account button states
- Frame: Account Button (343:168081); Control States (304:136880 / 304:137501); Account Menu Open (304:137353 / 304:137974)
- Applies to: desktop
- Requirement: Default has no background; hover, pressed and menu-open set the background to `--sidebar-hover`; keyboard focus (focus-visible only) draws a 2 px `--ring` ring inside the button; no state changes the button's size or position.
- Acceptance: background resolves to `--sidebar-hover` while the menu is open even without hover; Tab focus shows the inner ring.

### UI-034 Account button semantics
- Frame: Account Button (343:168081); issue #132 «Behaviour and accessibility»
- Applies to: desktop
- Requirement: The button's accessible name is «Меню аккаунта, <username>» (e.g. «Меню аккаунта, marina»); it has `aria-haspopup="menu"` and `aria-expanded="true"` while the menu is open (`false` otherwise).
- Acceptance: `getByRole('button', { name: 'Меню аккаунта, marina' })` with the stated attributes before and after opening.

### Account menu

### UI-035 Menu placement and surface
- Frame: Account Menu (349:170559); Account Menu Open (304:137353 / 304:137974)
- Applies to: desktop
- Requirement: The menu opens above the account button (side top, aligned to the start), its left edge aligned with the button's left edge, its bottom edge 12 above the button's top edge, width 240 (equal to the button); padding 4, radius 5 (`--radius-control`), background `--popover`, no border or outline ring, shadow `shadow-menu` (UI-050).
- Components: REUSE src/components/ui/dropdown-menu.tsx (DropdownMenu, Content, RadioGroup, Item, Label, Separator; overriding the default `ring-1`, `shadow-md`, `rounded-lg` and offset 4 per instance; no new dependency)
- Acceptance: in the open state the menu's bounding box is x equal to the button's, width 240, bottom = button top − 12; computed border and outline/ring are none; shadow equals `shadow-menu`.

### UI-036 Menu content order
- Frame: Account Menu (349:170559)
- Applies to: desktop
- Requirement: Menu content top to bottom: label «Тема»; «Светлая»; «Тёмная»; «Системная»; separator; «Выйти»; separator; version text.
- Acceptance: DOM and visual order match.

### UI-037 «Тема» label
- Frame: Account Menu (349:170559)
- Applies to: desktop
- Requirement: The label «Тема» has padding 8 top, 8 right, 4 bottom, 8 left and is 12/16, weight 400, `--muted-foreground`; it is not selectable.
- Acceptance: computed style matches; arrow keys never highlight it.

### UI-038 Menu item appearance
- Frame: Account Menu Item (349:170066)
- Applies to: desktop
- Requirement: Each menu item is 32 high, horizontal padding 8, gap 8, radius 5 (`--radius-control`), left icon 16 px in `--icon`, label 14/20 weight 400 in `--popover-foreground`; menu icons are Lucide `sun` («Светлая»), `moon` («Тёмная»), `monitor` («Системная»), `log-out` («Выйти»), all decorative.
- Acceptance: measured item height 32, icon 16 × 16 at x = 8 inside the item; colours resolve to the stated tokens.

### UI-039 Menu item highlight
- Frame: Account Menu Item (349:170066); Account Menu Open (304:137353)
- Applies to: desktop
- Requirement: Hover, pressed and keyboard highlight look the same: background `--accent`; text and icon colours unchanged; there is no focus ring inside the menu, and this applies to «Выйти» too.
- Acceptance: highlighted item background resolves to `--accent` for mouse hover and for arrow-key highlight; computed outline/ring is none.

### UI-040 Theme radio group
- Frame: Account Menu (349:170559); Account Menu Item selected state (349:170066)
- Applies to: desktop
- Requirement: «Светлая», «Тёмная», «Системная» form a radio group with the accessible name «Тема», each item `menuitemradio` with `aria-checked` reflecting the current theme from the existing `useTheme`; the selected item's label is weight 500 and it shows a Lucide `check` 16 px in `--primary` at the right end; unselected items are weight 400 with no check.
- Components: REUSE src/hooks/useTheme
- Acceptance: with theme «system» the «Системная» item has `aria-checked="true"`, weight 500 and the check; the other two have `aria-checked="false"`, weight 400, no check.

### UI-041 Choosing a theme
- Frame: Account Menu (349:170559); owner decision A (2026-12-23)
- Applies to: desktop
- Requirement: Choosing a theme item (click or Enter/Space) applies that theme immediately and the menu stays open with the new item checked.
- Acceptance: test chooses «Тёмная»: theme becomes dark, menu still open, «Тёмная» `aria-checked="true"`.

### UI-042 Menu separators
- Frame: Account Menu (349:170559)
- Applies to: desktop
- Requirement: Each separator is a 1 px line in `--border` with 4 space above and 4 below.
- Acceptance: separator height 1, colour `--border`, margins 4.

### UI-043 Version text
- Frame: Account Menu (349:170559)
- Applies to: desktop
- Requirement: The last row is plain text «Версия {version}», where `{version}` is the application version already shown by `AppVersion` (e.g. «Версия 0.5.0»); padding 4 top, 8 right, 6 bottom, 8 left; 12/16 weight 400 `--muted-foreground`; it is not a menu item, not focusable and never highlighted.
- Details: `AppVersion` elsewhere (including the ☰ sheet) is unchanged.
- Components: REUSE the version value used by src/components/common/AppVersion.tsx
- Acceptance: text matches «Версия » + package version; no `menuitem` role; arrow keys skip it.

### UI-044 «Выйти» item appearance
- Frame: Account Menu Item destructive (349:170066)
- Applies to: desktop
- Requirement: «Выйти» is a `menuitem` whose label and `log-out` icon are `--destructive`, with the same `--accent` highlight as other items (UI-039).
- Acceptance: computed label and icon colour resolve to `--destructive`; highlight background `--accent`.

### UI-045 Sign out in progress
- Frame: Account Menu (349:170559); owner decisions 2 and B (2026-12-23)
- Applies to: desktop
- Requirement: Choosing «Выйти» starts the existing sign-out flow (`signOut`); while it is pending the menu stays open, the item reads «Выходим…» and is disabled (`aria-disabled`/`data-disabled`), and the menu cannot be closed: Esc, a click outside and the account button are ignored.
- Components: REUSE the flow of src/components/common/SignOutButton.tsx (`signOut`, `authErrorMessage`)
- Acceptance: with `signOut` held pending, the item text is «Выходим…» and disabled; pressing Esc, clicking outside and clicking the account button leave the menu open.

### UI-046 Sign out result
- Frame: owner decisions 2 and B (2026-12-23)
- Applies to: desktop
- Requirement: On success the session ends exactly as today; on failure the menu closes, focus returns to the account button, the item reverts to «Выйти», and the message `authErrorMessage(cause)` is shown in the error toast (UI-048, UI-049).
- Acceptance: rejected `signOut` → menu closed, error toast with the mapped message; resolved `signOut` → existing signed-out behaviour.

### UI-047 Menu open, close and keyboard
- Frame: Account Menu (349:170559); issue #132 «Account menu»; owner decision A
- Applies to: desktop
- Requirement: Activating the account button (click, Enter, Space) opens the menu; arrow keys move the highlight between the theme items and «Выйти»; Esc, a click outside or activating the account button again close it (except while signing out, UI-045), and closing returns focus to the account button.
- Acceptance: tests open by click and by keyboard, move with ArrowDown/ArrowUp, close by Esc and by outside click, and assert focus on the account button after closing.

### Error toast

### UI-048 Error toast surface and motion
- Frame: not in Figma; owner decision C (2026-12-23), modelled on the existing `SuccessToast`
- Applies to: desktop (it is triggered only from the desktop account menu in this spec)
- Requirement: The error toast uses the same card surface, top-centre position, enter animation and exit animation as `SuccessToast`.
- Components: EXTEND src/components/recipes/SuccessToast.tsx and src/components/common/toast-surface.ts (shared surface; an error variant does not exist yet)
- Acceptance: the error toast card has the same surface, region and animation classes/values as the success toast.

### UI-049 Error toast content and lifetime
- Frame: not in Figma; owner decision C (2026-12-23)
- Applies to: desktop
- Requirement: The error toast shows a Lucide `circle-alert` icon (same size as the success icon, 20 px) in `--destructive`, followed by the message text; it is announced with `role="alert"`; it disappears after 3 s or when clicked.
- Acceptance: `getByRole('alert')` contains the `authErrorMessage` text; it is gone after 3 s (fake timers) and immediately after a click (plus exit animation).

### Tokens

### UI-050 `shadow-menu` token
- Frame: Account Menu (349:170559); issue #132 «Other tokens»
- Applies to: desktop
- Requirement: A theme shadow token `shadow-menu` exists in `src/index.css`: light `0 20px 64px rgb(47 42 34 / 0.18)`, dark `0 20px 64px rgb(0 0 0 / 0.5)`; the account menu uses it.
- Acceptance: token test asserts both theme values; the menu's computed `box-shadow` matches in each theme.

### UI-051 Tokens only
- Frame: all frames above
- Applies to: desktop
- Requirement: All colours in the new and changed shell code come from the semantic tokens listed in the mapping below via token classes; radius 5 uses `--radius-control`; no raw hex or rgb literal appears outside `src/index.css`.
- Details: radius 16 (logo mark), 4 («Скоро» tag), 1 (indicator) and 9 (focus ring of «Добавить рецепт») are local component values; no new radius tokens.
- Acceptance: diff contains no hex/rgb colour literals outside `src/index.css`.

### UI-052 Icon rendering
- Frame: Nav Item (343:167990); Account Menu Item (349:170066); Account Button (343:168081); Button 0.5 (318:141834)
- Applies to: desktop
- Requirement: All Lucide icons use the default stroke width 2 at their rendered size (no absolute stroke width): 16 px in nav and menu items (including `check`), 20 px in «Добавить рецепт» and for `chevrons-up-down`, 24 px in the logo mark.
- Acceptance: rendered SVG sizes match; no `absoluteStrokeWidth`.

### Accessibility

### UI-053 Skip link and keyboard order
- Frame: Sidebar (343:169159); issue #132 «Unchanged»
- Applies to: desktop
- Requirement: The skip link «К содержимому» keeps working, and the Tab order in the panel is: logo → «Добавить рецепт» (when present) → enabled nav items in visual order (primary group, then secondary group) → account button.
- Details: 36 px items and the 32 px menu items are below 44 px; this is the accepted desktop (pointer) design of issue #132.
- Acceptance: test tabs through the panel and asserts the order; «Случайный рецепт» is skipped.

### UI-054 Below `lg` unchanged
- Frame: not applicable (out of scope); issue #132 «Out of scope»
- Applies to: mobile
- Requirement: Below `lg` the top bar and the ☰ sheet keep their current content and behaviour (theme switcher, «Выйти», version inside the sheet, current navigation), and the new desktop panel, account button and account menu are not shown.
- Acceptance: existing sheet tests pass unchanged; the desktop panel stays hidden below 1024 px.

## Design-to-token mapping

Light / dark values as in `src/index.css` and the Figma component variables.

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #F4EEE3 / #24211D panel | --sidebar | MAPPED |
| #4F483E / #F2ECE2 inactive label | --sidebar-foreground | MAPPED |
| #ECE4D5 / #3A352E item hover, account button hover/pressed/open | --sidebar-hover | MAPPED |
| #E4DACA / #443E36 item pressed | --accent-pressed | MAPPED |
| #E4EED3 / #2D432E active item, avatar | --sidebar-active-item | MAPPED |
| #2F2A22 / #F2ECE2 active label, username, avatar letter, «FCookBook» | --foreground | MAPPED |
| #675F53 / #A89D8C group label, role, «Скоро», subtitle, «Тема», version | --muted-foreground | MAPPED |
| #857B6D / #A89D8C inactive and menu icons, chevrons | --icon | MAPPED |
| #21852B / #7BC076 active icon, indicator, button, logo mark, theme check | --primary | MAPPED |
| #1A7029 / #8ACB85 button hover/pressed | --primary-hover | MAPPED |
| #FFFCF7 / #1E1C19 button content, logo icon | --primary-foreground | MAPPED |
| #EBE0CE / #36322C «Скоро» tag | --secondary | MAPPED |
| #C03C1F / #F4896B unread dot, «Выйти», error toast icon | --destructive | MAPPED |
| #FFFCF7 / #2F2B26 menu surface | --popover | MAPPED |
| #2F2A22 / #F2ECE2 menu labels | --popover-foreground | MAPPED |
| #F4EEE3 / #3A352E menu highlight | --accent | MAPPED |
| #EBE0CE / #36322C menu separators | --border | MAPPED |
| #21852B / #7BC076 focus rings | --ring | MAPPED |
| 0 20 64 #2F2A22 18 % / 0 20 64 #000 50 % menu shadow | shadow-menu (new, UI-050) | MAPPED (new token defined by issue #132) |
| radius 5 | --radius-control | MAPPED |

No UNMAPPED colours.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Menu placement | `side="top"`, `align="start"`, offset 12, width 240 = button width | 2026-12-23 |
| Right border of the panel | None | 2026-12-23 |
| Font weights | Group label 400; «Тема» 400; version 400; «Добавить рецепт» 500; nav default 400, active 500; username 500; avatar letter 500; menu labels 400, selected theme 500 (owner decision 1) | 2026-12-23 |
| Logo link name and mark | Link to `/`, name «FCookBook» (issue wins over the component description); mark 40 × 40 radius 16; `cooking-pot` 24 | 2026-12-23 |
| Avatar content | First character of the username, upper case, `aria-hidden` | 2026-12-23 |
| Version text in menu | «Версия {AppVersion value}», plain text; `AppVersion` elsewhere unchanged | 2026-12-23 |
| Active rules | «Все рецепты», «Мои рецепты» also on nested paths; others exact; no match → none | 2026-12-23 |
| Icon–label gap, focus, stroke | Gap 10; focus is a ring only and never changes size; Lucide default strokeWidth 2 | 2026-12-23 |
| Nav item gap; «Скоро» tag | Gap 4 (owner decision 3, overrides caption's 2); tag padding 4/6, height 24 | 2026-12-23 |
| Menu after choosing a theme | Theme applies at once; menu stays open; Esc / outside click close and focus returns to the account button (decision A) | 2026-12-23 |
| Sign out from the menu | Menu stays open, «Выходим…», disabled, menu cannot be closed while pending; success as today; failure closes the menu and shows `authErrorMessage(cause)` as an error toast (decisions 2, B) | 2026-12-23 |
| Error toast design | Same surface, position, animation as `SuccessToast`; `circle-alert` in `--destructive`; `role="alert"`; 3 s or click (decision C) | 2026-12-23 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `sidebar-desktop-v2.md` that states what it supersedes.
