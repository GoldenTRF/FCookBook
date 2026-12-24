# UI spec: App shell page margins 0.5.0

Status: FROZEN
Version: 1
Date: 2026-12-24
Task: GitHub issue #139 (Redesign 0.5.0: page content margins in the app shell)
Source: Figma Desktop Bridge (read-only; no REST token, so node trees and frame ids inside sections were not readable; values come from caption text, section screenshots and owner decisions of 2026-12-24). File: «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX). Page `0.5.0 — Реализация`, section «04 · Все и Мои рецепты (Recipe Lists)» (371:32421) with frames `Recipes All / Mobile / Light / Default` (Main padding 16/16/16/16), `Recipes All / Mobile 320 / Light / Default` (16), `Recipes All / Tablet / Light / Default` (Main 24/24/24/24), `Recipes All / Desktop / Light / Default` (Main 1176 wide at a 1440 window next to the 264 sidebar, padding 32/32/32/32, content 1112), caption «Все и Мои рецепты — поведение» (371:40433). Page `0.5.0`, section «Recipe Card — Карточка рецепта» (359:175147), caption 359:184513, paragraph «Колонки» (phone < 768 margins 16; tablet 768–1023 margins 24; desktop ≥ 1024 sidebar 264, margins 32). Frame-level padding values are as stated in the task brief and agree with the caption and with 1440 − 264 = 1176. Version/last modified: unknown.

## Scope

Covers the outer geometry of the shell's `<main id="main-content">` (`src/components/common/AppShell.tsx`) on every route rendered inside the shell, user and admin: its padding per viewport class, its maximum width and centring, the bottom clearance on phone pages with the bottom bar, and the adjustments of the two pages that compensate the main padding (account page, recipe page). Viewport classes as in `src/hooks/useViewport.ts`: phone < 768 px, tablet 768–1023 px, desktop ≥ 1024 px (next to the 264 px sidebar).

Does not cover: page-specific top/bottom paddings and centred columns of the recipe page (column 1040, bottom 64) and the news page (column 720, 48 / 80), which come with those pages' own 0.5.0 tasks; page content, page headers, components, grids; the top bar, bottom bar and sidebar themselves; login, registration and account status pages (outside the shell); the 404 page.

## Requirements

### UI-001 Main padding per viewport class
- Frame: `Recipes All / Mobile / Light / Default`, `… / Mobile 320 / …`, `… / Tablet / …`, `… / Desktop / …` (section 371:32421); caption 359:184513 «Колонки»; owner decision 1
- Applies to: both (phone, tablet, desktop)
- Requirement: `<main>` has equal padding on all four sides of 16 px on phones (< 768), 24 px on tablets (768–1023) and 32 px on desktop (≥ 1024); these are the defaults for every page in the shell, except the phone bottom clearance of UI-003.
- Details: Replaces `p-5 sm:p-8 lg:p-10 xl:p-12`; there is no separate step at 640 (`sm`) or 1280 (`xl`). Top padding is measured from the top bar on phone and tablet (bar 56 px) and from the viewport top on desktop.
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: computed padding of `main` is 16 at 320, 390 and 700; 24 at 768 and 834; 32 at 1024, 1280 and 1440. On a page without the bottom bar (e.g. `/random`) at 390 the first content element starts at x = 16, y = 56 + 16; at 834 at x = 24, y = 56 + 24; at 1280 at x = 264 + 32, y = 32.

### UI-002 Maximum width and centring
- Frame: `Recipes All / Desktop / Light / Default` (section 371:32421); owner decision 2
- Applies to: desktop (the limit is not reached on phone or tablet)
- Requirement: `<main>` is at most 1176 px wide including its padding and is horizontally centred in the area beside the sidebar; below that width it fills the area.
- Details: Replaces `max-w-6xl` (1152). Content box at most 1176 − 2 × 32 = 1112.
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: `main` width / content-box width: 1024 → 760 / 696; 1280 → 1016 / 952; 1440 → 1176 / 1112 (main spans x = 264 … 1440); 1920 → 1176 / 1112 with main starting at x = 264 + 240 = 504 (equal free space left and right).

### UI-003 Bottom clearance on phone pages with the bottom bar
- Frame: `Recipes All / Mobile / Light / Default`, `… / Mobile 320 / …` (section 371:32421); mobile-bottom-bar UI-017; owner decision 3
- Applies to: phone
- Requirement: On phone pages that show the bottom bar (mobile-bottom-bar UI-002), the bottom padding of `<main>` is 66 px + `env(safe-area-inset-bottom)` + 16 px; all other pages and all tablet and desktop pages use the plain bottom padding of UI-001.
- Details: 66 = bar 56 + raised centre button 10; 16 = the page gap of UI-001. Satisfies mobile-bottom-bar UI-017 (at least 66 + inset).
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: at 390 and 320 with safe-area inset 0, `/recipes` and `/news` scrolled to the end leave exactly 82 px between the bottom of `main`'s content box and the viewport bottom (last element ends 16 px above the bar's raised button); `/recipes/abc` at 390 has bottom padding 16 (recipe page: see UI-005); `/recipes` at 834 has bottom padding 24.

### UI-004 Account page geometry is unchanged
- Frame: section 08 phone and tablet frames (account-page spec); owner decision 4
- Applies to: phone, tablet (the page is a 404 on desktop, account-page UI-002)
- Requirement: The account page keeps exactly the geometry of account-page UI-006 and UI-007 under the new main padding: phone — column 16 px from both edges, starting 16 px below the top bar, bottom clearance per UI-003; tablet — column `min(720px, viewport − 64px)` wide, centred, starting 24 px below the top bar, 40 px below its last element.
- Details: Only the page's compensating offsets change; content and spacing inside the column are untouched. (The task brief named these as UI-003/UI-004; the geometry is in account-page UI-006/UI-007.)
- Components: EXTEND src/pages/account/AccountPage.tsx
- Acceptance: the acceptance lines of account-page UI-006 and UI-007 hold: at 390 the profile block spans x = 16 … 374 and the `h1` top is at y = 72; at 834 the profile block is 720 wide at x = 57 and the `h1` top is at y = 80; at 768 it is 704 wide at x = 32; on tablet the space below «Выйти»'s version line to the end of the scrollable page is 40.

### UI-005 Recipe page block edges
- Frame: recipe-page UI-002 / UI-003 frames; owner decision 5 (approved deviation, see Supersedes)
- Applies to: both
- Requirement: Below 640 px (`sm`) the recipe block on `/recipes/:id` and `/my-recipes/:id` stays edge to edge directly under the top bar, as in recipe-page UI-003; from 640 px the block spans exactly the content box of `<main>`, so its distance from the edges of the main area is 16 (640–767), 24 (tablet) and 32 (desktop).
- Details: Below `sm` the block cancels the new 16 px main padding on all sides (no gap to the screen edges, top bar or viewport bottom) and still fills at least the remaining viewport height. From `sm` the block's width follows UI-002 (at most 1112 at 1440). The recipe page's own 0.5.0 column (1040) and top/bottom paddings are out of scope.
- Supersedes: the sentence in recipe-page.md UI-002 Details that the mockup offsets 48 / 32 «match the existing `main` padding, which is kept» and the content-container definition «`max-w-6xl`, padding `sm:p-8 lg:p-10 xl:p-12`»; the content container is now the one defined by UI-001 and UI-002 of this spec. recipe-page.md itself is not edited.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: at 320 and 390 the block spans x = 0 … viewport width, its top is at y = 56 and a short recipe reaches the viewport bottom; at 700 the block spans x = 16 … 684; at 834 x = 24 … 810; at 1024 x = 296 … 992; at 1440 x = 296 … 1408 (1112 wide); a short recipe produces a short block from 640 up.

### UI-006 No horizontal overflow
- Frame: all `Recipes All` frames (section 371:32421)
- Applies to: both
- Requirement: At every acceptance width no page in the shell scrolls horizontally because of the main padding or width, and content inside `main` is otherwise unchanged by this task.
- Components: REUSE src/components/common/AppShell.tsx
- Acceptance: at 320, 390, 834, 1024, 1280 and 1440, on `/recipes`, `/my-recipes`, `/news`, `/random`, `/account` (phone, tablet), `/recipes/abc`, `/admin` and `/admin/users`, `document.documentElement.scrollWidth` equals the viewport width.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Main padding 16 | Tailwind spacing 4 (1rem) | MAPPED |
| Main padding 24 | Tailwind spacing 6 (1.5rem) | MAPPED |
| Main padding 32 | Tailwind spacing 8 (2rem) | MAPPED |
| Main max width 1176 | raw 1176 px (73.5rem); no Tailwind preset (`max-w-6xl` = 1152) | MAPPED (raw value) |
| Bottom bar clearance 66 + safe area + 16 | raw `calc(82px + env(safe-area-inset-bottom))` | MAPPED (raw value) |
| Sidebar 264 | existing `16.5rem` column in AppShell | MAPPED |

No colours are introduced or changed.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Maximum width of `main` | 1176 px including padding (content 1112 at 1440), centred; replaces `max-w-6xl` | 2026-12-24 |
| Main padding | 16 phone / 24 tablet / 32 desktop on all sides, shell default for every page | 2026-12-24 |
| Phone bottom clearance with the bar | 66 + safe-area inset + 16 page gap | 2026-12-24 |
| Account page | Geometry of account-page UI-006 / UI-007 kept exactly; only compensating offsets change | 2026-12-24 |
| Recipe page from `sm` | Block on the new content box (16 / 24 / 32 from edges); deviation from recipe-page UI-002 Details approved | 2026-12-24 |
| Recipe and news page columns and own paddings | Out of scope; done in those pages' 0.5.0 tasks | 2026-12-24 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `app-shell-margins-v2.md` that states what it supersedes.
