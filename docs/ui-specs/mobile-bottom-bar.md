# UI spec: Phone bottom bar

Status: FROZEN
Version: 1
Date: 2026-12-23
Task: GitHub issue #133 (step 02 of the 0.5.0 implementation order)
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2; component descriptions and plugin screenshots, no REST access). File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX). Components on page `Design System`, section «Navigation — Sidebar, Top Bar»: `Bottom Bar` (343:168302; variants Theme × Active (All recipes 343:168164 / 343:168227, My recipes 343:168185 / 343:168252, None 343:168206 / 343:168277), property Safe area), `Bottom Bar Tab` (343:168163; Theme × Active × State (Default, Focus)); section `Base — 0.5.0`: `Button 0.5` (318:141834) `Variant=Primary, Size=Icon Large` (343:167624 … 343:167669). Mockups on page `0.5.0 — Реализация`: section «02 · Каркас: верхняя панель и мобильная навигация (Top Bar)» (250:53980), rows «Нижняя панель — телефон 390 / 320 — светлая / тёмная», «Центральная кнопка «Добавить рецепт» … приподнята на 10 px — состояния», screens «Все рецепты» and «Новости» 390 / 320; section «08 · Аккаунт (Account Page)» (356:171939), phone frames with `Active=None`. Version/last modified: unknown (not exposed by the bridge). Where captions or the issue differ from component values, the component values win.

## Scope

Covers the bottom navigation bar on phones (viewport narrower than 768 px): where it is shown, its surface and geometry, the two tabs, the raised centre «Добавить рецепт» button, states, accessibility, and the clearance it needs from page content.

Does not cover: the top bar and the ☰ sheet (`mobile-top-bar-sheet.md`), the `/account` page (`account-page.md`), the recipe page's own bottom tab bar, the «Наверх» button and recipe page counters (recipe page step), the desktop sidebar (`sidebar-desktop.md`), data, services and authorization.

Unless stated otherwise, every requirement applies to both themes (light and dark) and all colours are the named semantic tokens of `src/index.css`, used through token classes, never raw hex. Measurements are CSS pixels. "Phone" means a viewport narrower than 768 px.

## Requirements

### Visibility and position

### UI-001 Phone only
- Frame: Bottom Bar (343:168302); issue #133 «Breakpoints»
- Applies to: mobile (phone)
- Requirement: The bottom bar is rendered only while the viewport is narrower than 768 px; at 768 px and wider (tablet and desktop) it is not rendered, and it appears or disappears when the window is resized across 768 px.
- Components: NEW
- Acceptance: at 320, 375 and 390 px the bar is present on `/recipes`; at 768, 834 and 1024 px it is absent; resizing 390 → 834 → 390 removes and restores it.

### UI-002 Pages that show the bar
- Frame: Bottom Bar (343:168302); section 02 screens «Все рецепты», «Новости» (250:53980); section 08 phone frames (356:171939); issue #133 §3 «Where»
- Applies to: mobile (phone)
- Requirement: On a phone the bar is shown exactly on the paths `/recipes`, `/my-recipes`, `/news` and `/account`, and on no other path: not on recipe detail (`/recipes/:id`, `/my-recipes/:id`), not on recipe edit (`…/:id/edit`), not on `/random`, not on admin pages (`/admin`, `/admin/users`), not on the 404 page.
- Details: the old create URLs (`/recipes/new`, `/my-recipes/new`) land on `/my-recipes` with the create dialog open, so the bar is present behind the dialog there.
- Acceptance: route tests at 390 px for each listed path (bar present) and for `/recipes/abc`, `/recipes/abc/edit`, `/my-recipes/abc`, `/random`, `/admin`, `/admin/users` (bar absent).

### UI-003 Fixed to the bottom
- Frame: Bottom Bar (343:168302); section 02 screens (250:53980); issue #133 §3 «Behaviour»
- Applies to: mobile (phone)
- Requirement: The bar spans the full viewport width, is fixed to the bottom edge of the viewport and stays in place while the page scrolls; it is drawn above page content and below the ☰ sheet overlay and dialogs.
- Acceptance: scrolling a long `/recipes` list leaves the bar's bounding box unchanged (bottom = viewport bottom, width = viewport width); with the ☰ sheet or the create dialog open, the overlay covers the bar.

### Surface and geometry

### UI-004 Bar surface
- Frame: Bottom Bar (343:168302), all variants
- Applies to: mobile (phone)
- Requirement: The bar background is `--popover`, it casts the `shadow-bar-up` shadow (UI-019), and it has no border.
- Acceptance: computed background resolves to `--popover` in both themes; computed `box-shadow` equals `shadow-bar-up` of the active theme; `border-top-width` is 0.

### UI-005 Row and safe area
- Frame: Bottom Bar (343:168302), property Safe area; section 02 rows «390 (safe area 34)» and «320 (iPhone SE: safe area 0)» (250:53980)
- Applies to: mobile (phone)
- Requirement: The bar consists of a content row 56 high with padding 4 on all sides, followed by a strip whose height is `env(safe-area-inset-bottom)` in the same `--popover` background; the strip is 0 high on devices without a bottom inset.
- Details: the 34 px strip in the 390 mockups is the iPhone safe area; the 320 mockups show none.
- Acceptance: with `env(safe-area-inset-bottom)` = 0 the bar is 56 high; with a simulated inset of 34 it is 90 high and the row stays at the top 56.

### UI-006 Horizontal layout
- Frame: Bottom Bar (343:168302) description «width 390 … 320 (tabs FILL; 149 / 114 px)»; Theme=Light, Active=All recipes (343:168164)
- Applies to: mobile (phone)
- Requirement: Left to right the row holds the «Все рецепты» tab, the centre «Добавить рецепт» button and the «Мои рецепты» tab; the two tabs have equal width and fill the remaining space; the centre button's 60 px tap area is horizontally centred in the bar; each tab is 149 wide at a 390 px viewport and 114 wide at 320 px (12 px between each tab and the centre tap area).
- Details: the component's stated tab widths win over the issue's "gap 8" (see Resolved questions).
- Acceptance: at 390 px both tabs measure 149 × 48 and start at x = 4 and x = 237; at 320 px both measure 114 × 48; the centre tap area's centre x equals the viewport centre.

### Tabs

### UI-007 Tab geometry and content
- Frame: Bottom Bar Tab (343:168163)
- Applies to: mobile (phone)
- Requirement: Each tab is 48 high, radius 8, and shows only a Lucide icon 28 × 28 centred horizontally and vertically, with no visible text: «Все рецепты» uses `compass`, «Мои рецепты» uses `book-open`.
- Acceptance: tab height 48, computed `border-radius` 8 px; one SVG 28 × 28 centred in each tab; no visible text node inside the tab.

### UI-008 Tab links and names
- Frame: Bottom Bar Tab (343:168163) description; Bottom Bar (343:168302) description
- Applies to: mobile (phone)
- Requirement: Each tab is a link: «Все рецепты» → `/recipes`, «Мои рецепты» → `/my-recipes`; its accessible name is exactly «Все рецепты» / «Мои рецепты» (via `aria-label`), and its icon is hidden from assistive technology.
- Acceptance: `getByRole('link', { name: 'Все рецепты' })` has `href="/recipes"` and `getByRole('link', { name: 'Мои рецепты' })` has `href="/my-recipes"` inside the bottom bar; both icons have `aria-hidden="true"`.

### UI-009 Tab default state
- Frame: Bottom Bar Tab Active=No, State=Default (343:168133 / 343:168153)
- Applies to: mobile (phone)
- Requirement: An inactive tab has no background and its icon is `--sidebar-foreground`; hover and press do not change its look (the design defines no hover or pressed state).
- Acceptance: computed background transparent; icon colour resolves to `--sidebar-foreground`; hovering leaves both unchanged.

### UI-010 Tab active state
- Frame: Bottom Bar Tab Active=Yes, State=Default (343:168123 / 343:168143); Bottom Bar Active=All recipes / My recipes
- Applies to: mobile (phone)
- Requirement: The active tab has `aria-current="page"`, background `--sidebar-active-item` and icon `--primary`.
- Acceptance: on `/recipes` the «Все рецепты» tab has `aria-current="page"`, background `--sidebar-active-item`, icon `--primary`; «Мои рецепты» has no `aria-current`.

### UI-011 Active tab rules
- Frame: Bottom Bar Active=All recipes / My recipes / None (343:168164 … 343:168277); section 08 phone frames (356:171939)
- Applies to: mobile (phone)
- Requirement: On `/recipes` «Все рецепты» is active; on `/my-recipes` «Мои рецепты» is active; on `/news` and `/account` no tab is active (`Active=None`).
- Acceptance: tests on the four paths assert which tab, if any, has `aria-current="page"`.

### UI-012 Tab keyboard focus
- Frame: Bottom Bar Tab State=Focus (343:168128 / 343:168138 / 343:168148 / 343:168158)
- Applies to: mobile (phone)
- Requirement: Keyboard focus (focus-visible only) draws a 2 px `--ring` ring inside the tab's bounds with radius 8; the tab keeps the background and icon colour of its current state; focus never changes the tab's size or position.
- Acceptance: Tab onto a tab shows the inner ring; a tap or mouse click does not; tab box unchanged.

### Centre button

### UI-013 Centre button geometry and raise
- Frame: Button 0.5 Variant=Primary, Size=Icon Large (343:167624 / 343:167649); Bottom Bar (343:168164); section 02 row «Центральная кнопка … приподнята на 10 px» (250:53980)
- Applies to: mobile (phone)
- Requirement: The centre button's visible part is a 52 × 52 square, radius 5 (`--radius-control`), background `--primary`, with a Lucide `plus` icon 24 × 24 in `--primary-foreground` centred; it sits inside a 60 × 60 tap area (4 px on every side) that has no fill of its own; the visible square's top edge is 10 px above the bar's top edge (the tap area's top edge 14 px above it).
- Components: EXTEND src/components/ui/button.tsx or local classes (no existing size gives a 52 square in a 60 tap area with radius 5)
- Acceptance: visible square 52 × 52, `border-radius` 5 px, icon 24 × 24; its top = bar top − 10; the element that receives the tap measures 60 × 60 and is transparent around the square.

### UI-014 Centre button states
- Frame: Button 0.5 Primary / Icon Large, State=Hover, Pressed, Focus (343:167629, 343:167634, 343:167639 and Dark 343:167654 … 343:167664); section 02 row «Центральная кнопка … состояния (focus только с клавиатуры)»
- Applies to: mobile (phone)
- Requirement: Hover and pressed set the square's background to `--primary-hover`; keyboard focus (focus-visible only) draws a 2 px `--ring` ring along the edge of the 60 tap area (2 px from the square, corner radius 9); no state changes the button's size or position.
- Acceptance: hover/pressed background resolves to `--primary-hover`; Tab focus shows the ring with outer box 60 × 60; a tap does not show it; button box identical in all states.

### UI-015 Centre button behaviour and name
- Frame: Bottom Bar (343:168302) description; issue #133 §3 «Accessibility»
- Applies to: mobile (phone)
- Requirement: The centre control is a `<button>` (not a tab and not a link) with accessible name «Добавить рецепт» and `aria-haspopup="dialog"`; activating it opens the existing create-recipe dialog, and closing the dialog returns focus to this button.
- Components: REUSE src/hooks/useCreateRecipe / src/components/recipes/CreateRecipeProvider (unchanged behaviour)
- Acceptance: `getByRole('button', { name: 'Добавить рецепт' })` inside the bottom bar has `aria-haspopup="dialog"`; clicking it shows the create dialog; closing the dialog puts focus back on the button.

### Accessibility and content clearance

### UI-016 Landmark and order
- Frame: Bottom Bar (343:168302) description
- Applies to: mobile (phone)
- Requirement: The bar is a `nav` landmark named «Нижняя навигация»; its DOM and keyboard order match the visual order: «Все рецепты», «Добавить рецепт», «Мои рецепты».
- Acceptance: `getByRole('navigation', { name: 'Нижняя навигация' })` exists on a phone; tabbing inside it visits the three controls in that order.

### UI-017 Content is never covered
- Frame: section 02 screens «Все рецепты» / «Новости» 390 and 320 (250:53980); issue #133 §3 «Behaviour»
- Applies to: mobile (phone)
- Requirement: On every page that shows the bar, the page reserves enough bottom space that, when scrolled to the end, the last content element ends above the bar including the raised centre button, i.e. at least 66 px plus `env(safe-area-inset-bottom)` above the viewport bottom; pages without the bar keep their current bottom spacing.
- Acceptance: at 390 px on `/news` scrolled to the end, the bottom of the last content element is ≤ viewport height − 66 (safe-area inset 0); on `/recipes/abc` the bottom spacing is unchanged from today.

### Tokens

### UI-018 Tokens only
- Frame: all frames above
- Applies to: mobile (phone)
- Requirement: All colours of the bar come from the semantic tokens listed in the mapping below via token classes; radius 5 uses `--radius-control`; no raw hex or rgb literal appears outside `src/index.css`.
- Details: radius 8 (tabs and their focus ring) and 9 (centre focus ring) are local component values.
- Acceptance: the diff contains no hex/rgb colour literals outside `src/index.css`.

### UI-019 `shadow-bar-up` token
- Frame: Bottom Bar (343:168302); issue #133 «Other tokens»
- Applies to: mobile (phone)
- Requirement: A theme shadow token `shadow-bar-up` exists in `src/index.css`: light `0 -1px 3px rgb(47 42 34 / 0.12), 0 -4px 12px rgb(47 42 34 / 0.10)`, dark `0 -1px 3px rgb(0 0 0 / 0.5), 0 -4px 12px rgb(0 0 0 / 0.4)`; the bottom bar uses it.
- Acceptance: a token test asserts both theme values; the bar's computed `box-shadow` matches in each theme.

### UI-020 Icon rendering
- Frame: Bottom Bar Tab (343:168163) «Lucide, stroke 2»; Button 0.5 Icon Large (343:167624)
- Applies to: mobile (phone)
- Requirement: The bar's Lucide icons use the default stroke width 2 at their rendered size (no absolute stroke width): 28 px for `compass` and `book-open`, 24 px for `plus`.
- Acceptance: rendered SVG sizes match; no `absoluteStrokeWidth`.

## Design-to-token mapping

Light / dark values as in `src/index.css` and the Figma component variables.

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 / #2F2B26 bar and safe-area strip | --popover | MAPPED |
| #4F483E / #F2ECE2 inactive tab icon | --sidebar-foreground | MAPPED |
| #E4EED3 / #2D432E active tab background | --sidebar-active-item | MAPPED |
| #21852B / #7BC076 active tab icon, centre button | --primary | MAPPED |
| #1A7029 / #8ACB85 centre button hover / pressed | --primary-hover | MAPPED |
| #FFFCF7 / #1E1C19 centre button icon | --primary-foreground | MAPPED |
| #21852B / #7BC076 focus rings | --ring | MAPPED |
| 0 -1 3 #2F2A22 12 %, 0 -4 12 #2F2A22 10 % / 0 -1 3 #000 50 %, 0 -4 12 #000 40 % bar shadow | shadow-bar-up (new, UI-019) | MAPPED (new token defined by issue #133) |
| radius 5 centre button | --radius-control | MAPPED |
| radius 8 tabs, 9 centre focus ring | local values | MAPPED (local) |

No UNMAPPED colours.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Is the bar shown on `/account`? | Yes, with `Active=None` (owner included the bar and `/account` in #133; section 08 mockups show it; the older `Bottom Bar` description lists only three pages) | 2026-12-23 |
| Gap between tabs and the centre button: issue «gap 8» vs component «tabs 149 / 114 px» | Component values win: tabs 149 at 390 and 114 at 320, i.e. 12 px between each tab and the 60 px tap area (architect rule: component values win) | 2026-12-23 |
| Is the centre button inside the row or raised? | Raised: visible square's top 10 px above the bar (section 02 row label and component geometry; the issue does not state it) | 2026-12-23 |
| Tab hover / pressed look | None defined (component: "Hover/Pressed are not drawn") | 2026-12-23 |
| Fonts | #129 has landed; the bar has no text, so no font requirement | 2026-12-23 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `mobile-bottom-bar-v2.md` that states what it supersedes.
