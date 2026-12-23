# UI spec: Account page `/account` (phone and tablet)

Status: FROZEN
Version: 1
Date: 2026-12-23
Task: GitHub issue #133 (step 08 of the 0.5.0 implementation order)
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2; component descriptions and plugin screenshots, no REST access). File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX). Components on page `Design System`, section «Navigation — Sidebar, Top Bar»: `Account Profile` (359:172784; 359:172776 / 359:172783), `Theme Switcher` (359:172907; Theme × Selected, 359:172802 … 359:172906), `Theme Option` (356:171982; Theme × State (Default, Hover, Pressed, Focus, Selected), 356:171940 … 356:171978); section `Base — 0.5.0`: `Button 0.5` (318:141834) `Variant=Destructive Outline` (Size=Default 356:171685 …, Size=Mobile 356:171711 … 356:171784). Mockups on page `0.5.0 — Реализация`, section «08 · Аккаунт (Account Page)» (356:171939): phone 390 light / dark, 320 light / dark («Long name»), scrolled phone, ☰ sheet open on the page, tablet 834 light / dark, panels «Вариант темы на странице «Аккаунт» — состояния» and «Выйти» states (light / dark), caption «Страница «Аккаунт» (/account) — телефон и планшет». Version/last modified: unknown (not exposed by the bridge). Where captions differ from component values, the component values win; owner answers of 2026-12-23 are listed under Resolved questions.

## Scope

Covers the new `/account` page below 1024 px: route and guard, the 404 rule at 1024 px and wider, layout on phones and tablets, the heading, the profile block, the theme radio group, the «Выйти» button with its pending and error states, the version line, and the new `Destructive Outline` button variant.

Does not cover: the top bar and ☰ sheet (`mobile-top-bar-sheet.md`; its UI-045/UI-046 define the account link), the phone bottom bar (`mobile-bottom-bar.md`), the desktop account menu (`sidebar-desktop.md`, unchanged), `/account/status` (unchanged), data, services and authorization.

Unless stated otherwise, every requirement applies to both themes (light and dark) and all colours are the named semantic tokens of `src/index.css`, used through token classes, never raw hex. Measurements are CSS pixels. "Phone" = narrower than 768 px; "tablet" = 768–1023 px. Text uses the current font tokens (`font-sans` Inter, `font-serif` Lora; #129 has landed).

## Requirements

### Route

### UI-001 Route and guard
- Frame: section 08 caption (356:171939); issue #133 §4 «Route»
- Applies to: phone, tablet
- Requirement: A route `/account` exists inside the approved-member app shell with the same guard as `/recipes`; signed-out and not-approved users are handled exactly as for `/recipes`; `/account/status` is unaffected.
- Components: EXTEND src/app/router.tsx; NEW account page under src/pages
- Acceptance: an approved user at 390 px opening `/account` sees the page inside the shell; a signed-out user is redirected as for `/recipes`; `/account/status` renders as today.

### UI-002 404 at 1024 px and wider
- Frame: section 08 caption; owner decisions 2026-12-18 and 2026-12-23 (answer 4)
- Applies to: desktop (and the transition from tablet)
- Requirement: While the viewport is 1024 px or wider, `/account` renders the full-screen 404 page identical to the one for unknown addresses (no sidebar, no shell), both on direct entry and when the window is widened to 1024 px or more while the page is open; when the viewport narrows below 1024 px again, the account page is shown again.
- Components: REUSE src/pages/NotFoundPage.tsx
- Acceptance: at 1280 px `/account` shows «Страница не найдена» and no `nav` «Основная навигация»; resizing 834 → 1024 shows the 404; resizing back to 834 shows the h1 «Аккаунт».

### Frame and layout

### UI-003 Phone frame
- Frame: section 08 phone frames 390 / 320 (356:171939)
- Applies to: phone
- Requirement: On phones the page has the phone top bar (title «Аккаунт» in the scrolled state, per mobile-top-bar-sheet UI-009) and the bottom bar with no active tab (mobile-bottom-bar UI-002, UI-011).
- Acceptance: at 390 px the bottom bar is present with no `aria-current` tab; scrolling the `h1` under the bar shows «Аккаунт» in the top bar.

### UI-004 Tablet frame
- Frame: section 08 tablet frames 834 light / dark
- Applies to: tablet
- Requirement: On tablets the page has the tablet top bar (with «+») and no bottom bar.
- Acceptance: at 834 px the top bar has «Добавить рецепт»; no `nav` «Нижняя навигация».

### UI-005 Page background
- Frame: section 08 phone and tablet frames
- Applies to: phone, tablet
- Requirement: The page background is `--background`.
- Acceptance: computed background behind the content resolves to `--background` in both themes.

### UI-006 Phone layout
- Frame: section 08 phone frames 390 / 320
- Applies to: phone
- Requirement: On phones the content column is inset 16 px from the left and right viewport edges and starts 16 px below the top bar; its bottom clearance is that of mobile-bottom-bar UI-017.
- Acceptance: at 390 px the profile block spans x = 16 … 374; the `h1` box top is at y = 56 + 16.

### UI-007 Tablet layout
- Frame: section 08 tablet frames 834; caption «колонка 720 по центру, отступы 24 / 32 / 40 / 32»
- Applies to: tablet
- Requirement: On tablets the content column is `min(720px, viewport − 64px)` wide and horizontally centred (at least 32 px from each edge), starts 24 px below the top bar and leaves 40 px below its last element.
- Acceptance: at 834 px the profile block is 720 wide starting at x = 57; at 768 px it is 704 wide starting at x = 32; the `h1` box top is at y = 56 + 24.

### UI-008 Content order and spacing
- Frame: section 08 phone and tablet frames; owner answer 3 (2026-12-23)
- Applies to: phone, tablet
- Requirement: Top to bottom the column contains: `h1`, profile block, theme block, «Выйти», version line, 24 px apart; when the sign-out error is shown it sits 8 px under «Выйти» and the version line is 24 px below the error.
- Acceptance: vertical gaps measure 24 between consecutive elements; in the error state button → error gap 8 and error → version gap 24.

### Heading and profile

### UI-009 Heading
- Frame: section 08 frames; issue #133 §4 «Content»
- Applies to: phone, tablet
- Requirement: The page's only `h1` reads «Аккаунт», 30/37.5, weight 600, letter spacing −0.75 px, `font-serif`, `--foreground`, the same size on phones and tablets.
- Acceptance: exactly one `h1` in `#main-content`, text «Аккаунт», computed 30 px / 37.5 px, weight 600, letter spacing −0.75 px, serif family.

### UI-010 Profile block
- Frame: Account Profile (359:172776 / 359:172783)
- Applies to: phone, tablet
- Requirement: The profile block fills the column width, has background `--sidebar`, no border, radius 12 (`--radius-md`), padding 16 and gap 16; it shows a 56 × 56 circular avatar with background `--sidebar-active-item` containing the first character of the username in upper case, 18/28 weight 600 `--foreground`, hidden from assistive technology; then an identity column (gap 4). The block is plain text, not interactive.
- Acceptance: block radius 12 px, padding 16; avatar 56 × 56, `aria-hidden="true"`; user «marina» shows «M»; no focusable element in the block.

### UI-011 Username and role
- Frame: Account Profile (359:172784); section 08 «Long name» frame
- Applies to: phone, tablet
- Requirement: The identity column shows the username at 16/24 weight 600 `--foreground` and below it the role at 14/20 weight 400 `--muted-foreground`: «Администратор» for approved administrators, «Пользователь» otherwise; each on one line, truncated with an ellipsis.
- Acceptance: an administrator sees «Администратор», a regular user «Пользователь»; at 320 px a long username truncates without widening the block.

### Theme

### UI-012 Theme label
- Frame: Theme Switcher (359:172802)
- Applies to: phone, tablet
- Requirement: The theme block starts with the visible label «Тема», 14/20 weight 500 `--muted-foreground`; the tile row sits 8 px below it.
- Acceptance: label text and style match; label bottom → tiles top = 8.

### UI-013 Theme tiles layout
- Frame: Theme Switcher (359:172907); Theme Option (356:171940)
- Applies to: phone, tablet
- Requirement: A row of three equal-width tiles, 8 apart, fills the column: «Светлая» (Lucide `sun`), «Тёмная» (`moon`), «Системная» (`monitor`); each tile is 70 high, radius 5 (`--radius-control`), padding 12 / 4, no border, with a 20 px icon above a 14/20 label, 6 apart, centred; at 320 px all three labels fit on one line without an ellipsis.
- Components: NEW (theme radio group); REUSE src/components/common/theme-options.ts (labels, icons, order)
- Acceptance: three tiles of equal width, height 70, gap 8; at 320 px no label is truncated.

### UI-014 Theme tile states
- Frame: Theme Option State=Default, Hover, Pressed, Selected, Focus (356:171940 … 356:171978)
- Applies to: phone, tablet
- Requirement: Default: background `--sidebar`, icon `--icon`, label `--foreground` weight 400. Hover: background `--sidebar-hover`. Pressed: background `--accent-pressed`. Selected: background `--sidebar-active-item`, icon `--primary`, label `--foreground` weight 600; hover does not change the selected look. Keyboard focus (focus-visible only): a 2 px `--ring` ring 2 px outside the tile, radius 9. No state changes a tile's size or position.
- Acceptance: computed colours and weights match per state in both themes; Tab focus shows the outer ring; a tap does not.

### UI-015 Radio group semantics
- Frame: Theme Switcher (359:172907) and Theme Option (356:171982) descriptions
- Applies to: phone, tablet
- Requirement: The tile row is a `radiogroup` named «Тема»; each tile has `role="radio"` and `aria-checked` reflecting the current theme from the existing `useTheme`; tile icons are hidden from assistive technology.
- Components: REUSE src/hooks/useTheme
- Acceptance: with theme «system», `getByRole('radio', { name: 'Системная' })` has `aria-checked="true"` and the other two `false`, inside `getByRole('radiogroup', { name: 'Тема' })`.

### UI-016 Choosing a theme
- Frame: Theme Switcher description «the choice applies immediately and is saved»
- Applies to: phone, tablet
- Requirement: Choosing a tile (tap, click, Space, or arrow key per UI-017) applies that theme immediately and stores it through `useTheme` as today.
- Acceptance: clicking «Тёмная» makes the theme dark and marks the tile checked; the stored theme value is «dark».

### UI-017 Keyboard in the radio group
- Frame: Theme Switcher and Theme Option descriptions; ADR 0017
- Applies to: phone, tablet
- Requirement: Tab enters the group on the checked tile and the next Tab leaves the group; Right/Down move to the next tile and Left/Up to the previous one, wrapping at the ends, and select the tile they move to.
- Acceptance: with «Светлая» checked, Tab focuses «Светлая»; ArrowRight focuses and checks «Тёмная»; ArrowLeft from «Светлая» checks «Системная»; Tab then leaves the group.

### Sign out

### UI-018 «Выйти» button appearance
- Frame: Button 0.5 Destructive Outline / Mobile (356:171711 / 356:171763); section 08 frames
- Applies to: phone, tablet
- Requirement: «Выйти» is a native button, full column width × 44, radius 5, padding 0 / 16, content centred: Lucide `log-out` 16 px, gap 8, label 14/20 weight 500, in the `Destructive Outline` look (UI-019).
- Acceptance: `getByRole('button', { name: 'Выйти' })` measures column width × 44, radius 5 px, icon 16 × 16.

### UI-019 `Destructive Outline` button variant
- Frame: Button 0.5 Variant=Destructive Outline, States Default, Hover, Pressed, Focus, Disabled (356:171685 … 356:171784)
- Applies to: phone, tablet (shared component)
- Requirement: The shared button gains a `Destructive Outline` variant: default background `--card`, 1 px inside border `--destructive`, text and icon `--destructive`; hover background `--destructive-soft`; pressed background `--destructive-soft` with border, text and icon `--destructive-hover`; keyboard focus a 2 px `--ring` ring 2 px outside; disabled 50 % opacity. Existing variants are unchanged.
- Components: EXTEND src/components/ui/button.tsx
- Acceptance: a test renders the variant and asserts the token classes per state; existing button tests pass.

### UI-020 Sign-out action
- Frame: section 08 caption; issue #133 §4 «Sign out»
- Applies to: phone, tablet
- Requirement: Activating «Выйти» starts the existing sign-out flow with no confirmation; on success the user ends up on the login page as today.
- Components: REUSE src/components/common/useSignOut.ts
- Acceptance: with `signOut` resolving, the user is signed out and the login page is shown.

### UI-021 Sign-out pending
- Frame: section 08 «Выйти» states panel (Pending)
- Applies to: phone, tablet
- Requirement: While sign-out is pending the button reads «Выходим…» (icon kept), is disabled and shows the disabled look (50 % opacity).
- Acceptance: with `signOut` held pending, the button text is «Выходим…» and it is `disabled`.

### UI-022 Sign-out failure
- Frame: section 08 «Выйти» states panel (Error); owner answer 3 (2026-12-23)
- Applies to: phone, tablet
- Requirement: On failure the button returns to «Выйти» and enabled, and a message with `role="alert"` showing `authErrorMessage(cause)` appears 8 px under the button at 14/20 `--destructive`; the version line stays last, 24 px below the message; starting a new attempt removes the previous message.
- Acceptance: with `signOut` rejecting, `getByRole('alert')` contains the mapped message, placed between the button and the version; a second click removes it while pending.

### UI-023 Version line
- Frame: section 08 frames «Версия 0.5.0»
- Applies to: phone, tablet
- Requirement: The last element is plain text «Версия {version}», where `{version}` is the value `AppVersion` uses (e.g. «Версия 0.5.0»), at 12/16 weight 400 `--muted-foreground`; it is not a link and not focusable.
- Components: REUSE the version value used by src/components/common/AppVersion.tsx
- Acceptance: text equals «Версия » + package version; it is the column's last element.

### General

### UI-024 Tokens only
- Frame: all frames above
- Applies to: phone, tablet
- Requirement: All colours come from the semantic tokens in the mapping below via token classes; radius 5 uses `--radius-control` and radius 12 `--radius-md`; no raw hex or rgb literal appears outside `src/index.css`.
- Details: radius 9 (tile focus ring) is a local value.
- Acceptance: the diff contains no hex/rgb colour literals outside `src/index.css`.

### UI-025 Icon rendering
- Frame: Theme Option, Button 0.5 Destructive Outline
- Applies to: phone, tablet
- Requirement: Lucide icons use the default stroke width 2 at their rendered size: 20 px for `sun`, `moon`, `monitor`; 16 px for `log-out`; all are decorative (`aria-hidden`).
- Acceptance: rendered SVG sizes match; no `absoluteStrokeWidth`.

### UI-026 Keyboard order
- Frame: section 08 layout order
- Applies to: phone, tablet
- Requirement: Inside the page, Tab reaches the theme radio group (one stop) and then «Выйти»; the heading, profile and version are not focusable.
- Acceptance: tabbing from the top bar through `#main-content` visits the checked theme tile, then «Выйти», then leaves the page content.

## Design-to-token mapping

Light / dark values as in `src/index.css` and the Figma component variables.

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #F9F4EB / #1E1C19 page | --background | MAPPED |
| #F4EEE3 / #24211D profile block, default tile | --sidebar | MAPPED |
| #ECE4D5 / #3A352E tile hover | --sidebar-hover | MAPPED |
| #E4DACA / #443E36 tile pressed | --accent-pressed | MAPPED |
| #E4EED3 / #2D432E avatar, selected tile | --sidebar-active-item | MAPPED |
| #2F2A22 / #F2ECE2 h1, username, avatar letter, tile labels | --foreground | MAPPED |
| #675F53 / #A89D8C role, «Тема», version | --muted-foreground | MAPPED |
| #857B6D / #A89D8C tile icons | --icon | MAPPED |
| #21852B / #7BC076 selected tile icon | --primary | MAPPED |
| #FFFCF7 / #27241F «Выйти» background | --card | MAPPED |
| #C03C1F / #F4896B «Выйти» border, text, icon; error text | --destructive | MAPPED |
| #FBEAE4 / #44241F «Выйти» hover / pressed | --destructive-soft | MAPPED |
| #A3331A / #F69F86 «Выйти» pressed border, text, icon | --destructive-hover | MAPPED |
| #21852B / #7BC076 focus rings | --ring | MAPPED |
| radius 5 | --radius-control | MAPPED |
| radius 12 | --radius-md | MAPPED |
| radius 9 | local value | MAPPED (local) |

No UNMAPPED colours.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| `/account` at ≥ 1024 px | Full-screen 404 identical to unknown addresses, on entry and on resize (owner 2026-12-18, 2026-12-23) | 2026-12-23 |
| Narrowing below 1024 px after the 404 | The account page comes back (owner answer 4) | 2026-12-23 |
| Position of the sign-out error | 8 px under «Выйти»; version 24 px below the error (owner answer 3) | 2026-12-23 |
| Tablet column | Content `min(720, viewport − 64)`, centred; 24 top, 40 bottom (section 08 caption and frame geometry) | 2026-12-23 |
| Profile role for regular users | «Пользователь» (component; the sheet's account button shows a role only for administrators) | 2026-12-23 |
| Fonts | #129 has landed; current `font-sans` / `font-serif` tokens apply | 2026-12-23 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `account-page-v2.md` that states what it supersedes.
