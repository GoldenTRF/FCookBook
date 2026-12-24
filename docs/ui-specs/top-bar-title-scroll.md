# UI spec: Top bar title scrolls back to its heading (phone and tablet)

Status: FROZEN
Version: 1
Date: 2026-12-24
Task: GitHub issue #145
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2, read-only; plugin screenshot of 343:168342 checked). File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX). No new design exists for this task (owner: no Figma task). Visual source: component `Top Bar` (343:168623) on page `Design System`, Scrolled=Yes variants Phone 343:168342 / 343:168354, Tablet 343:168416 / 343:168433 and their Dark counterparts (range 343:168451 … 343:168600), as already specified in the frozen `docs/ui-specs/mobile-top-bar-sheet.md`. Behaviour comes from the owner decisions of 2026-12-24 (Resolved questions); Figma shows no pressed or focus state for the title, by owner decision. Version/last modified: unknown (not exposed by the bridge). The issue text was taken from the architect's brief (this agent has no shell access to run `gh issue view 145`).

## Scope

This is a delta spec on top of the frozen `docs/ui-specs/mobile-top-bar-sheet.md` (below 1024 px only: phones narrower than 768 px and tablets 768–1023 px; at 1024 px and wider there is no top bar).

Covers: the title shown in the top bar's scrolled state becomes a button that scrolls back to the start of the block of the heading it shows and moves focus to that heading; its accessible name, focus ring and motion; the focusability of page `h1` headings inside the app shell; the unchanged logo state and buttons.

Supersedes in `mobile-top-bar-sheet.md`, and nothing else:
- UI-011: only the clause that the title is «plain text (not a link …)» and the acceptance wording «it has no link or heading role» insofar as it implies non-interactive text. The title is now the visible label of a button (UI-001 here). The look of UI-011 (17/24, weight 600, `--foreground`, one line, ellipsis, full free width, full text stays in the `h1`) and «not a link, not a heading» remain in force.
- UI-047: only the parenthetical «the title is not focusable». In the scrolled state the title button takes the title's place in the Tab order (UI-009 here). The rest of UI-047 remains in force.

All other requirements of `mobile-top-bar-sheet.md` (including UI-008, UI-009, UI-010, the look of UI-011, UI-012, UI-013 – UI-019) remain in force unchanged.

Does not cover (out of scope): recipe page section headings («Ингредиенты», «Приготовление» …) entering the bar (owner decision; tracked in issue #147); the desktop layout (≥ 1024 px); the recipe page's own bottom tab bar and its «Наверх»; `AuthCard` pages (outside the app shell); data, services, routing and authorization.

Unless stated otherwise, every requirement applies to both themes. "Phone" and "tablet" are as defined above.

## Requirements

### UI-001 Title is a button in the scrolled state
- Frame: Top Bar Scrolled=Yes (343:168342 / 343:168354 / 343:168416 / 343:168433 and Dark); owner decision 2026-12-24
- Applies to: phone, tablet
- Requirement: In the scrolled state (mobile-top-bar-sheet UI-009) the title area is a single native `<button type="button">` that fills the free width between the bar's padding and its buttons, is at least 44 px high, and contains the title text with an unchanged look.
- Details: button box: full free width (the same width the plain title had), height 44 (the bar's 56 minus its 6 / 6 vertical padding), no visible background, border or shadow at rest. Text: the page `h1` text, 17/24, weight 600, `--foreground`, one line, truncated with an ellipsis, left-aligned, vertically centred; the text starts at the same x as before (phone x = 16; tablet 8 px after the ☰ hit area). The bar height (56), shadow `shadow-bar` and the absence of a border stay as in mobile-top-bar-sheet UI-010.
- Components: EXTEND src/components/common/MobileTopBar.tsx (title element)
- Acceptance: at 390 and 834 px, after scrolling `/recipes` until the title shows, exactly one `button` with `type="button"` contains the text «Все рецепты»; its height ≥ 44 px; its text x equals the former title x (16 at 390 px); computed font 17 px / 24 px weight 600, colour `--foreground`, `white-space: nowrap`, `text-overflow: ellipsis`; at 320 px a long recipe name is one line and the button does not overlap ☰.

### UI-002 No hover or pressed look
- Frame: Top Bar Scrolled=Yes (343:168342 / 343:168416); owner decision 2026-12-24 (no visual change)
- Applies to: phone, tablet
- Requirement: Hovering or pressing the title button does not change its background, text colour, size or position.
- Acceptance: computed background of the button is transparent in default, `:hover` and `:active`; text colour stays `--foreground`; bounding box unchanged.

### UI-003 Keyboard focus ring
- Frame: Button 0.5 Ghost / Icon Mobile State=Focus (318:141711 … 318:141726) as referenced by mobile-top-bar-sheet UI-014; owner decision 2026-12-24 (focus only, no Figma)
- Applies to: phone, tablet
- Requirement: On keyboard focus only (focus-visible) the title button shows a 2 px `--ring` ring with corner radius 7 around the button box (outer box = button box + 2 px on each side), and the ring changes neither the size nor the position of the title text, the button, ☰ or «+»; a tap or mouse click shows no ring.
- Details: the ring fits inside the bar (button at y 6 … 50, ring 4 … 52 of the 56 bar) and inside the 16 px left padding (phone) / 8 px gaps (tablet).
- Acceptance: Tab focus on the button shows a 2 px ring resolving to `--ring` (both themes); the bounding boxes of the button, ☰ and «+» are identical focused and unfocused; pointer activation shows no ring.

### UI-004 Accessible name and role
- Frame: Top Bar Scrolled=Yes (343:168342); owner decision 2026-12-24
- Applies to: phone, tablet
- Requirement: The title button's accessible name is exactly `Наверх: «` + title + `»` (for example «Наверх: «Все рецепты»»), while its visible text stays the bare title; it has the button role and no heading or link role.
- Details: the visible title is contained in the name (label-in-name). The name follows the `h1` text as the title does (mobile-top-bar-sheet UI-012).
- Acceptance: on `/recipes` scrolled, `getByRole('button', { name: 'Наверх: «Все рецепты»' })` exists in the bar and its text content is «Все рецепты»; no `heading` or `link` role is found for the title inside the bar; on a recipe page the name is `Наверх: «<recipe name>»`.

### UI-005 Activation scrolls to the start of the heading's block
- Frame: Top Bar Scrolled=Yes (343:168342 / 343:168416); owner decision 2026-12-24
- Applies to: phone, tablet
- Requirement: Activating the title button (tap, click, `Enter`, `Space`) scrolls the page so that the start of the block whose heading is shown in the bar sits directly below the 56 px bar; for the page `h1` (the only heading shown in the bar in this task, mobile-top-bar-sheet UI-009) that block is the first content block, so the target is the top of the page (`scrollY = 0`).
- Details: on every current in-shell page the first `h1` in `#main-content` sits in the first content block. The scroll runs to its end even though the bar switches back to the logo state during it.
- Acceptance: for each of click, `Enter` and `Space` on the scrolled title button on `/recipes` (and on a recipe page) the window is scrolled to `top: 0`; when scrolling finishes `scrollY` is 0.

### UI-006 Return to the logo state
- Frame: Top Bar Scrolled=No (343:168303 / 343:168367 / 343:168451 / 343:168519)
- Applies to: phone, tablet
- Requirement: After the scroll back, the bar shows the top-of-page state by the existing mobile-top-bar-sheet UI-008 / UI-009 rule (compact logo link, no shadow); the title button is gone.
- Acceptance: after activation and scroll to 0 on `/recipes`, the link «FCookBook» is in the bar, no button named «Наверх: «Все рецепты»» exists, and the bar's `box-shadow` is none.

### UI-007 Smooth scroll and reduced motion
- Frame: not shown in Figma; owner decision 2026-12-24
- Applies to: phone, tablet
- Requirement: The scroll of UI-005 is smooth; when the user prefers reduced motion (`prefers-reduced-motion: reduce`) it is instant.
- Acceptance: with `matchMedia('(prefers-reduced-motion: reduce)')` false the scroll is requested with `behavior: 'smooth'`; with it true the scroll is requested without smooth behaviour (`'auto'` or `'instant'`); in both cases the target is `top: 0`.

### UI-008 Focus moves to the heading without an extra jump
- Frame: not shown in Figma; owner decision 2026-12-24
- Applies to: phone, tablet
- Requirement: On activation, keyboard focus moves to the target heading (the page `h1`) without causing any additional scroll of its own, so focus is not lost when the title button disappears.
- Details: focus is set with scroll prevention; the heading shows no visible focus outline (UI-009).
- Acceptance: after activation `document.activeElement` is the first `h1` in `#main-content`; the focus call does not scroll (the only scroll is the one of UI-005); focus is never left on `body`.

### UI-009 Every in-shell page `h1` is programmatically focusable
- Frame: not shown in Figma; owner decision 2026-12-24
- Applies to: phone, tablet (the attribute is present at every width)
- Requirement: Every page `h1` rendered inside the app shell (`#main-content`) has `tabindex="-1"` and shows no visible focus outline, as the `h1` of the recipes list and the recipe page already do.
- Details: today this is missing on the `h1` of the account page (`src/pages/account/AccountPage.tsx`), the news page (`src/pages/news/NewsPage.tsx`), admin users (`src/pages/admin/UsersPage.tsx`) and the placeholder page (`src/pages/PlaceholderPage.tsx`); `RecipesPage` and `RecipeDetail` already comply. `AuthCard` is outside the shell and out of scope. The `h1` stays out of the Tab sequence and keeps its current look. Tab order in the bar in the scrolled state: phone — title button, ☰; tablet — ☰, title button, «+» (where «+» is shown); in the logo state UI-047 of the base spec applies unchanged.
- Components: EXTEND the four page files listed above (attribute and outline only)
- Acceptance: on `/recipes`, `/my-recipes`, `/recipes/<id>`, `/news`, `/account`, `/admin`, `/admin/users` and any placeholder page the first `h1` in `#main-content` has `tabindex="-1"` and computed `outline-style: none` when focused; it is not reached by Tab.

### UI-010 Logo state unchanged
- Frame: Top Bar Scrolled=No (343:168303 / 343:168367); AppLogo 0.5 Size=Compact (318:141847); owner decision 2026-12-24
- Applies to: phone, tablet
- Requirement: In the top-of-page state the compact logo stays a link to `/` named «FCookBook» (mobile-top-bar-sheet UI-007) and has no scroll behaviour, including when the page is slightly scrolled but the title has not yet entered the bar.
- Acceptance: on `/recipes` at small scroll (h1 bottom below y = 56) the bar has `getByRole('link', { name: 'FCookBook' })` with `href="/"` and no button named «Наверх: …»; clicking it navigates to `/` and does not call a scroll.

### UI-011 ☰ and «+» unchanged
- Frame: Top Bar Scrolled=No / Yes (343:168303 / 343:168342 / 343:168367 / 343:168416)
- Applies to: phone, tablet
- Requirement: ☰ and «+» keep their boxes, positions, names, states and behaviour in both bar states, including while the title button is focused or activated.
- Acceptance: the ☰ and «+» bounding boxes are identical in the logo state, the scrolled state and with the title button focused; existing top bar tests for ☰, «+», the unread dot and the sheet pass unchanged.

### UI-012 Out of scope stays unchanged
- Frame: not applicable; owner decision 2026-12-24
- Applies to: desktop; recipe page
- Requirement: At 1024 px and wider nothing changes (no top bar, desktop sidebar as in `sidebar-desktop.md`); the recipe page's bottom tab bar and its «Наверх» are unchanged; recipe section headings do not enter the bar in this task (issue #147).
- Acceptance: existing desktop sidebar and recipe page tests pass unchanged; scrolling a recipe page past «Ингредиенты» still shows the recipe name in the bar.

## Design-to-token mapping

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #2F2A22 / #F2ECE2 title text | --foreground | MAPPED |
| #21852B / #7BC076 focus ring | --ring | MAPPED |
| scrolled bar shadow | shadow-bar (mobile-top-bar-sheet UI-019) | MAPPED |
| #F4EEE3 / #24211D bar background (unchanged) | --sidebar | MAPPED |
| radius 7 (focus ring) | local value (as mobile-top-bar-sheet UI-048) | MAPPED (local) |

No UNMAPPED colours. No new tokens.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Logo in the top bar when the page is slightly scrolled but the title has not entered the bar | Stays a link to `/`, no scroll behaviour | 2026-12-24 |
| Do recipe page section headings enter the bar in this task | No, only the page `h1`; section headings tracked in issue #147 (recipe page redesign) | 2026-12-24 |
| Figma mockup for pressed and focus states of the title button | No Figma; no hover/pressed visual change; keyboard focus ring like the bar's icon buttons | 2026-12-24 |
| Accessible name of the title button | «Наверх: «<title>»», visible text stays the title (architect default, owner-approved batch) | 2026-12-24 |
| Scroll target and motion | Start of the shown heading's block below the 56 px bar; for the page `h1` the page top (`scrollY = 0`); smooth, instant with reduced motion (architect default) | 2026-12-24 |
| Focus after activation | Moves to the heading without extra scroll; all in-shell page `h1` get `tabindex="-1"` without visible outline (architect default) | 2026-12-24 |
| Base spec clauses superseded | Only the «plain text» clause of mobile-top-bar-sheet UI-011 and «the title is not focusable» in UI-047 (consequence of the native button) | 2026-12-24 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `top-bar-title-scroll-v2.md` that states what it supersedes.
