# UI spec: App shell page margins 0.5.0 (v2: wider main, four-column card grid)

Status: FROZEN
Version: 2
Date: 2026-12-24
Task: GitHub issue #139 (Redesign 0.5.0: page content margins in the app shell)
Source: Owner decision of 2026-12-24 (requirement change, not yet in Figma). Figma was not read for this version. Base documents: `docs/ui-specs/app-shell-margins.md` (v1, FROZEN) and `docs/ui-specs/recipe-card-0-5-0.md` UI-001 (FROZEN); neither is edited. Version/last modified: not applicable.

## Scope

Changes two values decided by the owner because on large screens (even a 16″ MacBook, 1728 px window) three columns leave very large side gaps: the maximum width of the shell `<main id="main-content">` (`src/components/common/AppShell.tsx`) and the maximum column count of the recipe card grid (grid view of «Все рецепты» / «Мои рецепты», `src/pages/recipes/RecipesPage.tsx`).

Supersedes: app-shell-margins.md UI-002 (by UI-007 below) and the column count of recipe-card-0-5-0.md UI-001 (by UI-008 below). Everything else in both specs stays in force (UI-009).

Figma notice: the mockups in `0.5.0 — Реализация` (section 371:32421) and `0.5.0` (section 359:175147, caption «Колонки») still show 3 columns and a 1176 px main; they will be updated by a separate design issue. Until then this spec wins over the mockups wherever they differ on these two values.

Viewport classes as in v1: phone < 768, tablet 768–1023, desktop ≥ 1024 (next to the 264 px sidebar).

## Requirements

### UI-007 Maximum width and centring (supersedes v1 UI-002)
- Frame: none (owner decision 1, 2026-12-24); base frame `Recipes All / Desktop / Light / Default` (section 371:32421) for padding 32 and sidebar 264
- Applies to: desktop (the limit is not reached on phone or tablet)
- Requirement: `<main>` is at most 1552 px wide including its 32 px padding (content box at most 1488) and is horizontally centred in the area beside the sidebar; below that width it fills the area.
- Details: Replaces the 1176 px limit of v1 UI-002. Padding stays as in v1 UI-001.
- Components: EXTEND src/components/common/AppShell.tsx
- Acceptance: `main` width / content-box width: 1440 → 1176 / 1112; 1600 → 1336 / 1272; 1728 → 1464 / 1400 (fills the area beside the 264 sidebar, side margins 32); 1920 → 1552 / 1488 with main starting at x = 264 + 52 = 316 (equal free space of 52 left and right).

### UI-008 Recipe card grid: at most four columns (supersedes the column count of recipe-card-0-5-0 UI-001)
- Frame: none (owner decision 2, 2026-12-24); base section 359:175147, caption «Колонки» for margins and gaps
- Applies to: both
- Requirement: The card grid uses viewport breakpoints: below 768 px one column; 768–1023 two; 1024–1279 two; 1280–1599 three; from 1600 px four; never more than four.
- Details: Gaps and margins unchanged from recipe-card-0-5-0 UI-001: margins 16 / 24 / 32 (phone / tablet / desktop), gaps 16 (phone) and 24 (tablet, desktop), row and column gaps equal. Every card is exactly one column wide; all cards in a row have the same width. Rationale: card width ≈ 301 px at the 1280 and 1600 thresholds and at most ≈ 354 px at the 1552 cap (the mockup's card width at 1440). Nothing else in recipe-card-0-5-0 changes.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx
- Acceptance: at viewport widths 375, 800, 1100, 1400, 1599, 1600, 1728 and 1920 the grid shows 1, 2, 2, 3, 3, 4, 4 and 4 columns with the stated gaps and margins, and all cards in a row have equal width.

### UI-009 Remaining requirements unchanged
- Frame: as in app-shell-margins.md and recipe-card-0-5-0.md
- Applies to: both
- Requirement: app-shell-margins.md UI-001, UI-003, UI-004, UI-005 and UI-006 stay in force unchanged, and recipe-card-0-5-0.md stays in force except the column count of its UI-001; the list view (Recipe Row) has no own width rule and simply follows the wider `main`.
- Details: Where a v1 acceptance line quotes widths derived from the old 1176 limit at viewports ≤ 1440 (e.g. UI-005 «at 1440 x = 296 … 1408»), the values are unchanged because the new limit is not reached there. UI-006 (no horizontal overflow) additionally holds at 1600, 1728 and 1920.
- Components: REUSE src/components/common/AppShell.tsx, src/pages/recipes/RecipesPage.tsx
- Acceptance: the acceptance lines of v1 UI-001, UI-003..UI-006 and of recipe-card-0-5-0 (except the UI-001 column list) still pass; in list view at 1920 the rows span the 1488 content box; at 1600, 1728 and 1920 `document.documentElement.scrollWidth` equals the viewport width on the pages listed in v1 UI-006.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Main max width 1552 (owner decision, not in Figma) | raw 1552 px (97rem); no Tailwind preset | MAPPED (raw value) |
| Grid breakpoint 1600 (owner decision, not in Figma) | raw 1600 px viewport breakpoint; no Tailwind preset (`2xl` = 1536) | MAPPED (raw value) |
| Main padding 32, sidebar 264, margins and gaps | as in v1 and recipe-card-0-5-0 | MAPPED |

No colours are introduced or changed.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Maximum card columns | At most 4; three columns leave very large side gaps on large screens (16″ MacBook, 1728 window) | 2026-12-24 |
| Viewport width for 4 columns | From 1600 px | 2026-12-24 |
| Maximum width of `main` | 1552 px including padding (content 1488), centred; replaces 1176 | 2026-12-24 |
| Figma mockups showing 3 columns / 1176 | Updated later by a separate design issue; this spec wins until then | 2026-12-24 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `app-shell-margins-v3.md` that states what it supersedes.
