# UI spec: Phone and tablet top bar and ☰ menu sheet

Status: FROZEN
Version: 1
Date: 2026-12-23
Task: GitHub issue #133 (step 02 of the 0.5.0 implementation order)
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2; component descriptions and plugin screenshots, no REST access). File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX). Components on page `Design System`, section «Navigation — Sidebar, Top Bar»: `Top Bar` (343:168623; Theme × Device (Phone, Tablet) × Scrolled × Unread, e.g. Phone 343:168303 / 343:168322 / 343:168342 / 343:168354, Tablet 343:168367 / 343:168391 / 343:168416 / 343:168433, Dark 343:168451 … 343:168600), `Mobile Menu Sheet` (343:169484; Theme × Role (User, Admin, Admin area) × Current (None, News, Admin, Account), e.g. 343:169160, 343:169202, 343:169254, 359:172910, 359:172940, 359:173032, 359:173106, 359:173143), `Nav Item` (343:167990, `Size=Mobile` 343:167843 … 343:167982), `Account Button` (343:168081, `Trigger=Page` 356:171791 … 356:171872); section `Base — 0.5.0`: `Button 0.5` (318:141834; `Ghost / Icon Mobile` 318:141711 … 343:155120, `Primary / Icon Mobile` 318:141665 … 318:141829, `Primary / Mobile` 318:141618 …), `AppLogo 0.5` (318:141873, `Size=Compact` 318:141847 / 318:141865). Mockups on page `0.5.0 — Реализация`: section «02 · Каркас: верхняя панель и мобильная навигация (Top Bar)» (250:53980) and section «01 · Каркас: боковая панель, десктоп (Sidebar)» (304:136772), group «Мобильное меню (телефон)». Version/last modified: unknown (not exposed by the bridge). Where captions or the issue differ from component values, the component values win; owner answers of 2026-12-23 are listed under Resolved questions.

## Scope

Covers, below `lg` (viewport narrower than 1024 px): the top bar on phones (< 768 px) and tablets (768–1023 px) with its scroll states, buttons, unread dot and names; the ☰ menu sheet on phones (reduced, from the right) and tablets (full, from the left) for regular users, administrators and the admin area; current items; closing; the account link; «Добавить рецепт» in the tablet sheet; compatibility of the recipe page with the new bar height.

Does not cover: the phone bottom bar (`mobile-bottom-bar.md`), the `/account` page (`account-page.md`), the desktop sidebar and account menu (`sidebar-desktop.md`, unchanged), the recipe page's own bottom tab bar, «Наверх» and counters, data, services and authorization.

Unless stated otherwise, every requirement applies to both themes (light and dark) and all colours are the named semantic tokens of `src/index.css`, used through token classes, never raw hex. Measurements are CSS pixels. "Phone" = narrower than 768 px; "tablet" = 768–1023 px. Text uses the current font tokens (`font-sans` Inter, `font-serif` Lora; #129 has landed). Where this spec cites `sidebar-desktop` IDs, the cited rule applies here unchanged except for the sizes stated here.

## Requirements

### Top bar: placement and layout

### UI-001 Where the top bar appears
- Frame: Top Bar (343:168623) description; issue #133 «Breakpoints», §1 «Where»
- Applies to: phone, tablet
- Requirement: Below 1024 px the top bar is rendered on every page of the app shell, admin pages included; at 1024 px and wider it is not rendered (the desktop sidebar is shown instead).
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: at 390 and 834 px the bar is present on `/recipes`, `/news`, `/admin`; at 1024 px it is absent.

### UI-002 Sticky and above content
- Frame: Top Bar (343:168623) «sticky top 0»
- Applies to: phone, tablet
- Requirement: The bar is sticky at the top of the viewport (top 0), spans the content width, and is drawn above page content and below the ☰ sheet overlay and dialogs.
- Acceptance: scrolling a long page keeps the bar at y = 0; page content passes beneath it; the open sheet's overlay covers it.

### UI-003 Bar surface and geometry
- Frame: Top Bar (343:168303 / 343:168367)
- Applies to: phone, tablet
- Requirement: The bar is 56 high with background `--sidebar`, no border on any side, items vertically centred and 8 apart; padding is 6 / 8 / 6 / 16 (top / right / bottom / left) on phones and 6 / 8 / 6 / 8 on tablets.
- Acceptance: bar height 56; `border-bottom-width` 0; background resolves to `--sidebar`; the first item starts at x = 16 (phone) or x = 8 (tablet).

### UI-004 Phone structure
- Frame: Top Bar Device=Phone (343:168303, 343:168342)
- Applies to: phone
- Requirement: On phones the bar holds, left to right: the logo or the page title, filling the free width; then the ☰ button. There is no «+» button.
- Acceptance: at 390 px the ☰ button is the right-most control; no button named «Добавить рецепт» inside the bar.

### UI-005 Tablet structure
- Frame: Top Bar Device=Tablet (343:168367, 343:168416)
- Applies to: tablet
- Requirement: On tablets the bar holds, left to right: the ☰ button; the logo or the page title, filling the free width; the «+» button.
- Acceptance: at 834 px ☰ is the left-most control and «+» («Добавить рецепт») the right-most.

### UI-006 No «+» on admin pages (tablet)
- Frame: Top Bar Device=Tablet (343:168367); owner decision 2026-12-23
- Applies to: tablet
- Requirement: On admin pages (`/admin`, `/admin/users`) the tablet bar has no «+» button and nothing is put in its place; ☰, the logo and the title keep the positions and sizes they have on other pages.
- Details: matches sidebar-desktop UI-028 and the tablet admin-area sheet (UI-042).
- Acceptance: at 834 px on `/admin` and `/admin/users` no button named «Добавить рецепт» exists in the bar; ☰ x and logo x equal those on `/recipes`.

### UI-007 Compact logo
- Frame: AppLogo 0.5 Size=Compact (318:141847 / 318:141865)
- Applies to: phone, tablet
- Requirement: The compact logo is a link to `/` with accessible name exactly «FCookBook»; it shows a 32 × 32 mark with radius 13 and background `--primary` containing the Lucide `cooking-pot` icon 20 px in `--primary-foreground`, then, 8 px after the mark, «FCookBook» at 17/24, weight 600, `--foreground`; there is no subtitle; the mark is hidden from assistive technology.
- Components: EXTEND src/components/common/AppLogo.tsx: a compact size (the full size stays as in sidebar-desktop UI-005–UI-007)
- Acceptance: `getByRole('link', { name: 'FCookBook' })` in the bar has `href="/"`; mark 32 × 32, `border-radius` 13 px, icon 20 × 20; text 17 px / 24 px weight 600; no «Семейные рецепты» text.

### Top bar: scroll states and title

### UI-008 Top-of-page state
- Frame: Top Bar Scrolled=No (343:168303 / 343:168367 / 343:168451 / 343:168519)
- Applies to: phone, tablet
- Requirement: While the page title condition of UI-009 is not met, the bar shows the compact logo and has no shadow and no border.
- Acceptance: at scroll 0 on `/recipes` the logo link is present and the bar's computed `box-shadow` is none.

### UI-009 When the title replaces the logo
- Frame: Top Bar Scrolled=Yes (343:168342 / 343:168416); architect default 2026-12-23
- Applies to: phone, tablet
- Requirement: The page title is the text of the first `h1` inside `#main-content`; the bar switches to the scrolled state when that `h1`'s bottom edge is at or above the bar's bottom edge (56 px from the viewport top) and switches back when it moves below; a page without such an `h1` always shows the top-of-page state.
- Acceptance: on `/recipes` at 390 px, scrolling until the `h1` bottom passes y = 56 shows the title «Все рецепты»; scrolling back shows the logo again.

### UI-010 Scrolled state look
- Frame: Top Bar Scrolled=Yes (343:168342 / 343:168354 / 343:168416 / 343:168433 and Dark)
- Applies to: phone, tablet
- Requirement: In the scrolled state the logo is replaced by the page title and the bar casts the `shadow-bar` shadow (UI-019) with still no border; the buttons, their positions and the bar height do not change between the two states.
- Acceptance: scrolled: no logo link, title text present, `box-shadow` equals `shadow-bar`; ☰ and «+» boxes identical in both states; height 56.

### UI-011 Title text
- Frame: Top Bar Scrolled=Yes (343:168342); section 02 row «320 · длинный заголовок обрезается многоточием» (250:53980)
- Applies to: phone, tablet
- Requirement: The title is plain text (not a link, not a heading) at 17/24, weight 600, `--foreground`, on one line, truncated with an ellipsis, taking all the width between the bar's padding/buttons; the full text remains in the page `h1`.
- Acceptance: at 320 px on a recipe with a long name the title is one line with `text-overflow: ellipsis`, does not overlap ☰; it has no link or heading role.

### UI-012 Title follows the `h1` text
- Frame: Top Bar description «on the recipe page the recipe name»; architect default 2026-12-23
- Applies to: phone, tablet
- Requirement: When the `h1` text changes (for example the recipe name arrives after loading, or the route changes) the title shows the new text; on the recipe page the title is the recipe name.
- Acceptance: a test renders the recipe page with a pending load, resolves it, scrolls, and sees the recipe name in the bar; navigating to another page shows that page's `h1` text.

### Top bar: buttons and unread dot

### UI-013 Icon button geometry
- Frame: Button 0.5 Ghost / Icon Mobile (318:141711), Primary / Icon Mobile (318:141665); section 02 caption
- Applies to: phone, tablet
- Requirement: ☰ and «+» each have a 44 × 44 hit area containing a 36 × 36 visible button inset 4 px on every side, radius 5 (`--radius-control`), with a Lucide icon 20 px (`menu` / `plus`) centred; the visible button is 12 px from the screen edge it is next to.
- Acceptance: hit area 44 × 44, visible box 36 × 36 with `border-radius` 5 px; icon 20 × 20; at 390 px the ☰ visible box's right edge is at x = 378; at 834 px ☰ visible left at x = 12 and «+» visible right at x = 822.

### UI-014 ☰ states
- Frame: Button 0.5 Ghost / Icon Mobile, State=Default, Hover, Pressed, Focus (318:141711 … 318:141726; Dark 343:155100 … 343:155115); section 02 row «☰ — состояния»
- Applies to: phone, tablet
- Requirement: Default has no fill and the icon is `--sidebar-foreground`; hover fills the visible button with `--sidebar-hover`; pressed fills it with `--accent-pressed`; keyboard focus (focus-visible only) draws a 2 px `--ring` ring along the edge of the 44 hit area (2 px clear of the visible button) with corner radius 7; no state changes size or position.
- Acceptance: computed fills resolve to the stated tokens; Tab focus shows the ring with outer box 44 × 44; a tap does not.

### UI-015 «+» states
- Frame: Button 0.5 Primary / Icon Mobile (318:141665 … 318:141680; Dark 318:141809 … 318:141824)
- Applies to: tablet
- Requirement: Default background `--primary` with icon `--primary-foreground`; hover and pressed background `--primary-hover`; keyboard focus draws the same ring as UI-014; no state changes size or position.
- Acceptance: computed colours resolve to the stated tokens; ring as UI-014.

### UI-016 ☰ name and action
- Frame: Top Bar (343:168623) description
- Applies to: phone, tablet
- Requirement: ☰ is a button named «Открыть меню», or «Открыть меню, есть новости» while the unread dot is shown; it opens the ☰ sheet (from the right on phones, from the left on tablets, UI-022).
- Acceptance: `getByRole('button', { name: 'Открыть меню' })` with no unread news; with unread news the name is «Открыть меню, есть новости»; clicking opens the dialog «Навигация».

### UI-017 Unread dot on ☰
- Frame: Top Bar Unread=Yes (343:168322 / 343:168391 / 343:168471 / 343:168548); issue #133 §1 «Sizes»
- Applies to: phone, tablet
- Requirement: While there are unread news (existing `useNewsIndicator`), the ☰ button shows a 10 × 10 circle in `--destructive` with a 2 px ring outside it in the button's current background (`--sidebar` at rest, `--sidebar-hover` on hover, `--accent-pressed` when pressed); the dot's box has its top-left at (23, 4) inside the 36 visible button, so its centre (28, 9) sits on the icon's top-right corner; it is the button's only absolutely positioned layer and is hidden from assistive technology. It is never shown while `/news` is open, and never on admin pages (as today).
- Components: REUSE src/hooks/useNewsIndicator; EXTEND src/components/common/NewsIndicator.tsx (ring)
- Acceptance: with unread news on `/recipes` the dot measures 10 × 10 (14 × 14 with ring), offset (23, 4) inside the visible button, `aria-hidden="true"`; absent on `/news` and on `/admin`.

### UI-018 «+» name and action
- Frame: Top Bar Device=Tablet description
- Applies to: tablet
- Requirement: «+» is a button named «Добавить рецепт» with `aria-haspopup="dialog"`; activating it opens the existing create-recipe dialog, and closing the dialog returns focus to «+».
- Components: REUSE src/hooks/useCreateRecipe / src/components/recipes/CreateRecipeProvider
- Acceptance: at 834 px clicking «Добавить рецепт» in the bar shows the create dialog; closing it focuses «+».

### UI-019 `shadow-bar` token
- Frame: Top Bar Scrolled=Yes; issue #133 «Other tokens»
- Applies to: phone, tablet
- Requirement: A theme shadow token `shadow-bar` exists in `src/index.css`: light `0 1px 3px rgb(47 42 34 / 0.08), 0 4px 12px rgb(47 42 34 / 0.06)`, dark `0 1px 3px rgb(0 0 0 / 0.4), 0 4px 12px rgb(0 0 0 / 0.3)`; the scrolled bar uses it.
- Acceptance: a token test asserts both theme values; the scrolled bar's computed `box-shadow` matches in each theme.

### UI-020 Recipe page with the 56 px bar
- Frame: Top Bar (343:168623) height 56; issue #133 §1 «Compatibility»
- Applies to: phone, tablet
- Requirement: Every place that assumes the old 69 px header (recipe page block below `sm`, recipe-page UI-003, the comment in `AppShell.tsx`) uses the 56 px bar height, so the recipe page block below `sm` fills the viewport under the bar (minimum height 100svh − 56) without a gap or overlap; the recipe page otherwise does not change.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (offset only)
- Acceptance: at 390 px on `/recipes/abc` the recipe block starts at y = 56 and its min-height is `calc(100svh - 56px)`; existing recipe page tests pass.

### Sheet: surface, header and closing

### UI-021 Sheet surface
- Frame: Mobile Menu Sheet (343:169484) description; issue #133 §2 «Look and size»
- Applies to: phone, tablet
- Requirement: The sheet is full height, `min(320px, 100vw − 16px)` wide, background `--sidebar`, no border on any side, shadow `shadow-menu` (sidebar-desktop UI-050); the overlay under it is `--overlay` (replacing today's `bg-foreground/25`).
- Components: EXTEND src/components/ui/sheet.tsx (overlay colour, no side border) and src/components/common/AppShell.tsx
- Acceptance: at 390 px the sheet is 320 wide, at 320 px it is 304 wide; computed border widths 0; shadow equals `shadow-menu`; overlay background resolves to `--overlay` in both themes.

### UI-022 Sheet side
- Frame: Mobile Menu Sheet description «slides in from the right (tablet: from the left)»
- Applies to: phone, tablet
- Requirement: On phones the sheet is attached to and slides in from the right edge; on tablets from the left edge.
- Acceptance: at 390 px the sheet's right edge = viewport right; at 834 px its left edge = 0.

### UI-023 Header row
- Frame: Mobile Menu Sheet → Brand (343:169160 etc.)
- Applies to: phone, tablet
- Requirement: The sheet starts with a header row 56 high, padding 6 / 8 / 6 / 16, holding the compact logo (UI-007) at the start and the ✕ button at the end; on tablets the same header row is used (architect default).
- Acceptance: header row height 56; logo mark at x = 16 inside the sheet; ✕ visible box right edge 12 from the sheet's right edge.

### UI-024 ✕ button
- Frame: Mobile Menu Sheet description; Button 0.5 Ghost / Icon Mobile (318:141711); owner answer 1 (2026-12-23)
- Applies to: phone, tablet
- Requirement: ✕ is a `Ghost / Icon Mobile` button (44 hit area, 36 visible, Lucide `x` 20 px, states as UI-014) with accessible name exactly «Закрыть меню»; it is the only close button in the sheet.
- Acceptance: exactly one `getByRole('button', { name: 'Закрыть меню' })` in the sheet; no button named «Закрыть»; clicking it closes the sheet.

### UI-025 Dialog semantics
- Frame: Mobile Menu Sheet description «A11y»; issue #133 §2 «Accessibility»
- Applies to: phone, tablet
- Requirement: The sheet is a modal dialog named «Навигация» with the description «Разделы семейной книги рецептов» (both visually hidden); the navigation inside is a `nav` named «Мобильная навигация».
- Acceptance: `getByRole('dialog', { name: 'Навигация' })` with that description; `getByRole('navigation', { name: 'Мобильная навигация' })` inside it.

### UI-026 Ways to close
- Frame: Mobile Menu Sheet description; owner decision 2026-12-21 (swipe)
- Applies to: phone, tablet
- Requirement: The sheet closes on ✕, a tap on the overlay, `Esc`, following any link in it (nav items, account button, logo), and on phones a swipe to the right (UI-027); after ✕, overlay, `Esc` or swipe, focus returns to ☰.
- Acceptance: tests close the sheet by each way and assert it is gone; after ✕ / `Esc` / overlay focus is on ☰; after a link the route has changed.

### UI-027 Swipe right to close (phone)
- Frame: Mobile Menu Sheet (phone, from the right); owner decision 2026-12-21; architect default 2026-12-23
- Applies to: phone
- Requirement: A touch swipe that starts inside the phone sheet and moves mainly horizontally to the right closes it; a mainly vertical gesture (scrolling) does not; no new dependency is added for this.
- Acceptance: a simulated touch moving 120 px right and 10 px down closes the sheet; one moving 120 px down and 10 px right leaves it open; `package.json` dependencies unchanged.

### UI-028 Closing on breakpoint change
- Frame: issue #133 «Breakpoints»; architect default 2026-12-23
- Applies to: phone, tablet
- Requirement: An open sheet closes when the viewport width crosses 768 px or 1024 px in either direction.
- Acceptance: open at 390 → resize to 834: closed; open at 834 → resize to 1024: closed; open at 834 → resize to 390: closed.

### UI-029 Overflow
- Frame: Mobile Menu Sheet (343:169484) full height; today's sheet behaviour
- Applies to: phone, tablet
- Requirement: When the sheet content is taller than the viewport, the header row and the account block stay visible and only the navigation region scrolls.
- Acceptance: at 834 × 400 the header row and the account button are both in view; the nav region has vertical overflow scrolling.

### UI-030 Safe area
- Frame: Mobile Menu Sheet property Safe area (34 px strip)
- Applies to: phone, tablet
- Requirement: The sheet adds `env(safe-area-inset-bottom)` below the account block, so the account button is never under the home indicator.
- Acceptance: with a simulated inset of 34 the account button's bottom is 12 + 34 above the sheet's bottom; with inset 0 it is 12.

### Sheet: navigation (shared)

### UI-031 Nav Item, mobile size
- Frame: Nav Item Size=Mobile (343:167843 … 343:167982)
- Applies to: phone, tablet
- Requirement: Each nav item in the sheet is full width (296 at a 320 sheet) × 44, radius 5 (`--radius-control`), padding 0 / 12, gap 10, icon 16, label 14/20 on one line with ellipsis; colours, states, active indicator, focus ring, disabled look and «Скоро» tag are those of sidebar-desktop UI-017 – UI-020, UI-022, UI-023; icons as sidebar-desktop UI-026.
- Acceptance: item box 296 × 44; icon 16 × 16 at x = 12; computed colours as in the cited IDs.

### UI-032 Unread dot on «Новости»
- Frame: Nav Item (343:167990); Mobile Menu Sheet Current=Account (359:173143); issue #133 §2
- Applies to: phone, tablet
- Requirement: The «Новости» item shows the unread dot and changes its name exactly as sidebar-desktop UI-024 and UI-025 (8 px, `--destructive`, last in the item, 12 from its right edge, `aria-hidden`; name «Новости, есть новости»; never while `/news` is open).
- Acceptance: tests with unread true/false and on `/news` assert the dot and the link name in the sheet.

### UI-033 Current item rules
- Frame: Mobile Menu Sheet Current=None / News / Admin / Account (343:169160, 359:172910, 359:173032, 343:169254, 359:173106)
- Applies to: phone, tablet
- Requirement: The current item has `aria-current="page"` and the active look; the rules are those of sidebar-desktop UI-021 («Все рецепты» on `/recipes` and `/recipes/…`, «Мои рецепты» on `/my-recipes` and `/my-recipes/…`, all others on an exact match: «Новости» on `/news`, «Администрирование» and «Обзор» on `/admin`, «Пользователи» on `/admin/users`), plus the account button on `/account` (UI-045); otherwise no item is current.
- Acceptance: tests for `/news`, `/admin`, `/admin/users`, `/account`, `/recipes/abc` (tablet) and `/random` (none).

### Sheet: phone contents

### UI-034 Phone navigation region
- Frame: Mobile Menu Sheet (359:172940, 343:169254)
- Applies to: phone
- Requirement: On phones the navigation region has padding 8 top, 12 right, 8 bottom, 12 left and fills the height between the header row and the account block; items are 4 apart.
- Acceptance: first item top = 56 + 8 = 64 inside the sheet; item x = 12; vertical distance between items 4.

### UI-035 Phone, regular user and administrator
- Frame: Mobile Menu Sheet Role=User (343:169160), Role=Admin (343:169202)
- Applies to: phone
- Requirement: Outside the admin area the phone sheet contains, from the top: «Новости» → `/news`; for approved administrators only, «Администрирование» → `/admin`; then the account button at the bottom (UI-043). No group label is shown.
- Acceptance: a regular user sees only «Новости» and the account button; an administrator sees «Новости», «Администрирование», account button.

### UI-036 Phone, admin area
- Frame: Mobile Menu Sheet Role=Admin area (343:169254 / 343:169416)
- Applies to: phone
- Requirement: In the admin area the phone sheet contains: the group label «Администрирование» (style of sidebar-desktop UI-013); «Обзор» → `/admin`; «Пользователи» → `/admin/users`; «Вернуться к рецептам» → `/recipes` pinned to the bottom of the navigation region; the account button.
- Acceptance: on `/admin` at 390 px the items appear in this order; «Вернуться к рецептам» bottom is 8 + 8 above the account button top.

### UI-037 Phone omissions
- Frame: Mobile Menu Sheet, all phone variants
- Applies to: phone
- Requirement: The phone sheet does not contain «Все рецепты», «Мои рецепты», «Добавить рецепт», «Случайный рецепт», the group label «Рецепты», the theme switcher, «Выйти» or the version text.
- Acceptance: queries for these names/texts return nothing in the phone sheet.

### Sheet: tablet contents

### UI-038 Tablet primary action block
- Frame: Sidebar (343:169159) primary action at mobile size; Button 0.5 Primary / Mobile (318:141618); owner answer 2 (2026-12-23)
- Applies to: tablet
- Requirement: Outside the admin area, directly below the header row, a block with padding 8 / 12 / 8 / 12 holds the «Добавить рецепт» button.
- Acceptance: button top = 56 + 8 = 64 inside the sheet; button x = 12.

### UI-039 Tablet «Добавить рецепт» appearance
- Frame: Button 0.5 Primary / Mobile (318:141618 …); sidebar-desktop UI-009, UI-010
- Applies to: tablet
- Requirement: The button is full block width (296) × 44, radius 5, padding 0 / 16, content centred: Lucide `plus` 20 px, gap 8, label «Добавить рецепт» 14/20 weight 500; background `--primary`, content `--primary-foreground`; hover and pressed `--primary-hover`; keyboard focus a 2 px `--ring` ring 2 px outside with radius 9; no state changes size or position.
- Acceptance: measured 296 × 44, radius 5 px, icon 20 × 20; colours and ring as stated.

### UI-040 Tablet «Добавить рецепт» behaviour
- Frame: issue #133 §2 «Tablet»; today's behaviour
- Applies to: tablet
- Requirement: The button has `aria-haspopup="dialog"`; activating it closes the sheet and opens the create-recipe dialog with focus inside the dialog (the closing sheet does not take focus back); closing the dialog returns focus to ☰.
- Components: REUSE src/hooks/useCreateRecipe (as today's `addFromMenu`)
- Acceptance: at 834 px a test opens the sheet, activates «Добавить рецепт», sees the sheet gone and focus inside the create dialog, closes the dialog, and asserts focus on ☰.

### UI-041 Tablet navigation, regular user and administrator
- Frame: Sidebar Role=User / Admin (343:169159) at Nav Item Size=Mobile
- Applies to: tablet
- Requirement: Below the primary action the navigation region (padding 0 / 12 / 8 / 12, items 4 apart) contains the group label «Рецепты» (sidebar-desktop UI-013), «Все рецепты» → `/recipes`, «Мои рецепты» → `/my-recipes`, «Случайный рецепт» (disabled, «Скоро», sidebar-desktop UI-022); pinned to its bottom: «Новости» → `/news`, then «Администрирование» → `/admin` for administrators only; then the account button.
- Acceptance: at 834 px item order matches; «Случайный рецепт» is skipped by Tab and has `aria-disabled="true"`.

### UI-042 Tablet admin area
- Frame: Sidebar Role=Admin area (343:169159) at Nav Item Size=Mobile
- Applies to: tablet
- Requirement: In the admin area the tablet sheet has no «Добавить рецепт» block; its navigation region (padding 8 / 12 / 8 / 12) contains the label «Администрирование», «Обзор», «Пользователи», and «Вернуться к рецептам» pinned to the bottom; no «Новости» and no unread dot; then the account button.
- Acceptance: at 834 px on `/admin` these items appear in order and no «Добавить рецепт» or «Новости» exists in the sheet.

### UI-043 No theme switcher or sign-out in the tablet sheet
- Frame: Sidebar at mobile size; issue #133 §2 «Tablet»
- Applies to: tablet
- Requirement: The tablet sheet contains no theme switcher, no «Выйти» and no version text (they are on `/account`).
- Acceptance: queries for «Выбрать тему», «Выйти» and the version return nothing in the tablet sheet.

### Sheet: account button

### UI-044 Account block and button geometry
- Frame: Account Button Trigger=Page (356:171791); Mobile Menu Sheet (343:169160)
- Applies to: phone, tablet
- Requirement: The account block (padding 8 / 12 / 12 / 12) holds the account button: 296 × 52, radius 5, padding 8, gap 10; avatar, identity column and role line exactly as sidebar-desktop UI-031 and UI-032 (role line «Администратор» for administrators only); trailing Lucide `chevron-right` 20 px in `--icon`.
- Acceptance: button 296 × 52 at x = 12; chevron 20 × 20; a regular user has no role line.

### UI-045 Account button states
- Frame: Account Button Trigger=Page, State=Default, Hover, Pressed, Focus, Current (356:171791 … 356:171872); Mobile Menu Sheet Current=Account (359:173106 / 359:173143)
- Applies to: phone, tablet
- Requirement: Default has no fill; hover and pressed fill `--sidebar-hover`; keyboard focus draws a 2 px `--ring` ring inside; on `/account` it is current: `aria-current="page"`, background `--sidebar-active-item`, avatar background `--card`, role line `--foreground`, chevron `--primary`; no state changes size or position.
- Acceptance: on `/account` (390 and 834 px) the link has `aria-current="page"` and the stated colours; elsewhere none of them.

### UI-046 Account button semantics
- Frame: Account Button (343:168081) description «Trigger=Page»
- Applies to: phone, tablet
- Requirement: The account button is a link to `/account` with accessible name «Аккаунт, <username>» (e.g. «Аккаунт, marina») and no `aria-haspopup`; activating it closes the sheet and opens `/account`.
- Acceptance: `getByRole('link', { name: 'Аккаунт, marina' })` has `href="/account"` and no `aria-haspopup`; clicking it closes the sheet and the route is `/account`.

### General

### UI-047 Keyboard order
- Frame: Top Bar, Mobile Menu Sheet (layout order)
- Applies to: phone, tablet
- Requirement: The skip link «К содержимому» keeps working; Tab order in the bar follows the visual order (phone: logo, ☰; tablet: ☰, logo, «+»; the title is not focusable); in the sheet: logo, ✕, then «Добавить рецепт» (tablet, when present), enabled nav items in visual order, account button.
- Acceptance: tests tab through the bar at 390 and 834 px and through the open sheet and assert the order.

### UI-048 Tokens only
- Frame: all frames above
- Applies to: phone, tablet
- Requirement: All colours come from the semantic tokens in the mapping below via token classes; radius 5 uses `--radius-control`; no raw hex or rgb literal appears outside `src/index.css`.
- Details: radius 13 (compact logo mark), 7 (icon button focus ring) and 9 («Добавить рецепт» focus ring) are local values.
- Acceptance: the diff contains no hex/rgb colour literals outside `src/index.css`.

### UI-049 Icon rendering
- Frame: Button 0.5, Nav Item, Account Button, AppLogo 0.5 Compact
- Applies to: phone, tablet
- Requirement: All Lucide icons use the default stroke width 2 at their rendered size (no absolute stroke width): 20 px for `menu`, `plus`, `x`, `chevron-right` and `cooking-pot`, 16 px in nav items.
- Acceptance: rendered SVG sizes match; no `absoluteStrokeWidth`.

### UI-050 Desktop unchanged
- Frame: not applicable; issue #133 «Out of scope»
- Applies to: desktop
- Requirement: At 1024 px and wider neither the top bar nor the ☰ sheet is shown, and the desktop sidebar and account menu behave exactly as in `sidebar-desktop.md`.
- Acceptance: existing desktop sidebar tests pass unchanged.

## Design-to-token mapping

Light / dark values as in `src/index.css` and the Figma component variables.

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #F4EEE3 / #24211D bar, sheet, dot ring at rest | --sidebar | MAPPED |
| #4F483E / #F2ECE2 ☰ and ✕ icons, inactive labels | --sidebar-foreground | MAPPED |
| #ECE4D5 / #3A352E hover of ☰, ✕, items, account button | --sidebar-hover | MAPPED |
| #E4DACA / #443E36 pressed ☰, ✕, items | --accent-pressed | MAPPED |
| #E4EED3 / #2D432E active item, current account button, avatar | --sidebar-active-item | MAPPED |
| #2F2A22 / #F2ECE2 «FCookBook», title, active label, username, current role line | --foreground | MAPPED |
| #675F53 / #A89D8C group label, role line | --muted-foreground | MAPPED |
| #857B6D / #A89D8C inactive icons, chevron | --icon | MAPPED |
| #21852B / #7BC076 «+», «Добавить рецепт», logo mark, active icons, indicator, current chevron | --primary | MAPPED |
| #1A7029 / #8ACB85 «+» and «Добавить рецепт» hover / pressed | --primary-hover | MAPPED |
| #FFFCF7 / #1E1C19 icons on primary, logo icon | --primary-foreground | MAPPED |
| #FFFCF7 / #27241F current account avatar | --card | MAPPED |
| #EBE0CE / #36322C «Скоро» tag | --secondary | MAPPED |
| #C03C1F / #F4896B unread dots | --destructive | MAPPED |
| #2F2A22 40 % / #000 50 % overlay | --overlay | MAPPED |
| #21852B / #7BC076 focus rings | --ring | MAPPED |
| scrolled bar shadow (UI-019 values) | shadow-bar (new) | MAPPED (new token defined by issue #133) |
| 0 20 64 #2F2A22 18 % / #000 50 % sheet shadow | shadow-menu (exists, sidebar-desktop UI-050) | MAPPED |
| radius 5 | --radius-control | MAPPED |
| radius 13, 7, 9 | local values | MAPPED (local) |

No UNMAPPED colours.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| ✕ accessible name: issue «Закрыть» vs Figma «Закрыть меню» | «Закрыть меню» (owner answer 1) | 2026-12-23 |
| Tablet sheet: gap between header row and «Добавить рецепт» | 8 px; block padding 8 / 12 / 8 / 12; the rest follows sidebar-desktop with 44 px items (owner answer 2) | 2026-12-23 |
| «+» on admin pages (tablet) | Hidden; nothing in its place (owner) | 2026-12-23 |
| Tablet sheet header | Same 56 px header row as the phone sheet (architect default; section 01 caption describes an older header) | 2026-12-23 |
| Title source and switch | First `h1` in `#main-content`; switches when its bottom passes the bar's 56 px bottom edge; follows text changes (architect default) | 2026-12-23 |
| Sheet on breakpoint change | Closes when crossing 768 or 1024 px (architect default) | 2026-12-23 |
| Swipe to close | Phone only, mainly horizontal rightward swipe, no new dependency (owner 2026-12-21, architect default) | 2026-12-23 |
| Logo link target: issue `/` vs component «Все рецепты» | `/` (as sidebar-desktop; `/` redirects to `/recipes`) | 2026-12-23 |
| Unread dot position «x 23, y 4» | Top-left of the 10 px dot in the 36 button; centre on the icon's top-right corner (Figma geometry) | 2026-12-23 |
| Current account button look | Component wins: avatar `--card`, role line `--foreground`, chevron `--primary` | 2026-12-23 |
| Admin-area label on the phone sheet | Shown («Администрирование»), as in the component | 2026-12-23 |
| ☰ dot in the admin area; sheet overflow | Kept as today: no dot in the admin area; nav region scrolls, header and account block stay | 2026-12-23 |
| Fonts | #129 has landed; current `font-sans` / `font-serif` tokens apply | 2026-12-23 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `mobile-top-bar-sheet-v2.md` that states what it supersedes.
