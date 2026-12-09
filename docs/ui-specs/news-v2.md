# UI spec: News page (changelog)

Status: FROZEN
Version: 1
Date: 2026-12-09
Task: GitHub issue #61 "Add News page with user-changelog automation"
Source: Figma Desktop Bridge (read-only; SVG/PNG exports, text styles and variables; REST inspection unavailable, no token). File: FCookBook — Design System & App. Page: App Screens V2. Section: "News V2 — Новости" (138:9805). Frames: "Новости / Desktop" (138:9876, 1792x981) with "Main" (138:9944, 1520x981); "Новости / Mobile" (138:10017, 390x1148); component set "V2 / News / Release" (138:9875) with variants Tone=Card (138:9806), Tone=Warm (138:9829), Tone=Olive (138:9852); icon "V2 / News / Icon / Newspaper" (138:10124). Version/last modified: unknown (not exposed by the bridge).

## Scope

Covers: the "Новости" page at route `/` (page title, content column, stack of release cards, card anatomy, `latest` badge, group headings, bullet lists), mobile and desktop, light and dark theme via tokens, the sidebar "Новости" item becoming enabled and active, accessibility semantics.

Does not cover:
- The card variants Tone=Warm and Tone=Olive (beige/green backgrounds, tighter spacing); they are not used (owner decision).
- The rest of the sidebar and the mobile header. The mockup shows a different item list ("Случайное блюдо", no "Мои рецепты"), a #FEFCF8 sidebar and theme/logout buttons in the mobile header; these differences are not requirements.
- The data file contract and changelog automation (only the rendered fields are named here: version string, ordered groups, each with a heading and ordered bullet items).
- Empty state: not designed. A release gate guarantees at least one entry, so no empty-state UI is specified; with zero entries the page shows only the title (architect decision).
- Dates: the design has none; none is shown.
- Mockup texts are sample content. Fixed UI copy is only "Новости", "Список изменений", "latest".

Platform split: "mobile" means viewport width below `sm` (640px), "desktop" means `sm` and above, unless a requirement states otherwise. The app shell itself (sidebar at `lg`, `<main>` padding) is unchanged.

## Requirements

### UI-001 Route and page
- Frame: Новости / Desktop (138:9876), Новости / Mobile (138:10017)
- Applies to: both
- Requirement: route `/` renders the News page instead of the placeholder page.
- Details: the placeholder eyebrow ("FCookBook"), description and "Этот раздел пока в разработке." card are not shown. The page sits inside the existing app shell (sidebar on desktop at `lg`, header + sheet below `lg`).
- Components: NEW page (in place of `src/pages/PlaceholderPage.tsx` usage for `/` in `src/app/router.tsx`)
- Acceptance: visiting `/` as an approved user shows the heading "Новости" and the release cards; no placeholder text is present.

### UI-002 Sidebar "Новости" item enabled and active
- Frame: Новости / Desktop (138:9876), sidebar active item
- Applies to: both (desktop sidebar and mobile navigation sheet)
- Requirement: the "Новости" sidebar item is an enabled link to `/` and shows the active state when the current path is `/`.
- Details: design active item: 248x44, radius 14 (`--radius`), fill #E2E7D6 = `--sidebar-active-item`, icon and label #302B25 = `--foreground`, icon Newspaper 20x20. This equals the existing active styling in `AppShell` (`bg-sidebar-active-item text-foreground`, `aria-current="page"`); remove only `disabled` from the item. Hover and focus follow the existing link styling.
- Components: REUSE src/components/common/AppShell.tsx (remove `disabled: true` from the "Новости" entry); icon REUSE lucide `Newspaper`
- Acceptance: the item is a link (not `aria-disabled`), navigates to `/`, has `aria-current="page"` and the active background on `/`, and not on other routes.

### UI-003 Content column
- Frame: Main (138:9944), Новости / Mobile (138:10017)
- Applies to: both
- Requirement: the page content (title and card stack) is a single column of at most 768px, horizontally centred inside the existing `<main>`.
- Details: design desktop column 768 wide centred in a 1520 main, top/bottom 48; mobile 358 wide with 16 sides, 24 top/bottom. Owner decision: the `AppShell` `<main>` padding is unchanged (`p-5 sm:p-8 lg:p-10 xl:p-12`), so mobile has 20px sides; below 768px of available width the column fills the width.
- Components: NEW (page layout); REUSE src/components/common/AppShell.tsx unchanged
- Acceptance: at 1792px viewport the column is 768px wide and centred; at 390px it fills the main width with 20px side padding; `AppShell` padding classes are unchanged.

### UI-004 Page title
- Frame: Main (138:9944), Новости / Mobile (138:10017)
- Applies to: both (different values per breakpoint)
- Requirement: the page shows the heading "Новости" as the only `h1`, styled per breakpoint.
- Details: colour `--foreground` (#302B25). Mobile (below 640px): serif 30/37.5, semibold, tracking -0.75px. Desktop (640px and up): serif 36/45, regular, tracking -0.9px. Font family is the project `--font-serif` stack (Figma: Lora).
- Components: NEW
- Acceptance: one `h1` with text "Новости"; computed font size 30px/weight 600 below 640px and 36px/weight 400 at 640px and above.

### UI-005 Title to card stack spacing
- Frame: Main (138:9944), Новости / Mobile (138:10017)
- Applies to: both (different values per breakpoint)
- Requirement: the gap between the title and the first card is 24px on mobile and 32px on desktop.
- Details: design desktop title 48..93, first card at 125 (32); mobile title 93..130.5, first card at 155 (24).
- Components: NEW
- Acceptance: measured vertical gap between the `h1` box and the first card is 24px below 640px and 32px at 640px and above.

### UI-006 Release card stack
- Frame: Main (138:9944), Новости / Mobile (138:10017)
- Applies to: both
- Requirement: releases render as a vertical stack of cards, one per release, newest first, with 16px between cards.
- Details: order is the newest release at the top (design: 0.3.0, 0.2.0, 0.1.0). Cards fill the column width.
- Components: NEW
- Acceptance: card count equals release count; the first card holds the newest version; gap between cards is 16px.

### UI-007 Card surface (Tone=Card for every release)
- Frame: V2 / News / Release, Tone=Card (138:9806); Main (138:9944)
- Applies to: both
- Requirement: every release card uses the Tone=Card surface.
- Details: background #FFFCF7 = `--card`; 1px border #E9E1D5 = `--border`; radius 16px (`rounded-xl`); padding 24px inside the border on all sides (content inset 25px from the outer edge); no shadow and no ring other than the border. Text default `--card-foreground`. The beige (#EEE8DE) and green (#E2E7D6) backgrounds are not used.
- Components: REUSE src/components/ui/card.tsx (`Card`): the default `ring-foreground/10` is not part of the design; the visible edge is the 1px `--border` border. The shared component itself is not changed.
- Acceptance: every card has computed background `--card`, a 1px solid `--border` border, 16px radius, 24px padding and no box-shadow; all cards look identical apart from content and the badge.

### UI-008 Card internal layout
- Frame: V2 / News / Release, Tone=Card (138:9806); Новости / Mobile (138:10017)
- Applies to: both
- Requirement: a card contains, top to bottom: the version row, the "Список изменений" heading, then the groups, with fixed spacing.
- Details: version row (37.5 high) to "Список изменений": 16px; "Список изменений" (24 high) to first group: 20px; between groups: 20px. Same values on mobile and desktop; only the width differs.
- Components: NEW
- Acceptance: measured gaps are 16px, 20px and 20px as listed at both 390px and 1792px viewports.

### UI-009 Version
- Frame: V2 / News / Release, Tone=Card (138:9806)
- Applies to: both
- Requirement: the release version string is shown as the card heading.
- Details: serif (project `--font-serif`; Figma Lora) 30/37.5, semibold, tracking -0.75px, `--foreground`. Text is the version string from the data (sample "0.3.0"); no "v" prefix or date is added.
- Components: NEW
- Acceptance: the version text matches the data entry exactly and has computed size 30px, weight 600.

### UI-010 `latest` badge
- Frame: V2 / News / Release, Tone=Card (138:9806), "latest" text (I138:9994;138:9856); Main (138:9944)
- Applies to: both
- Requirement: the newest release's card shows a `latest` badge after the version; no other card shows it.
- Details: 12px gap after the version text, vertically centred on the version row; height 24, padding 4px vertical / 8px horizontal (design 48x24 for "latest"); fully rounded (pill); fill #E2E7D6 = `--sidebar-active-item`; text "latest" (lowercase, as-is), 12/16 regular, `--foreground`. Not interactive.
- Components: NEW (no badge component exists in src/components/ui)
- Acceptance: exactly one badge with text "latest" exists, inside the first card; its background is `--sidebar-active-item` and height 24px.

### UI-011 "Список изменений" heading
- Frame: V2 / News / Release, Tone=Card (138:9806)
- Applies to: both
- Requirement: each card shows the fixed heading "Список изменений" below the version row.
- Details: sans (project `--font-sans`; Figma Inter) 18/24, semibold, `--foreground`. Fixed copy, not from data.
- Components: NEW
- Acceptance: each card contains the text "Список изменений" once, size 18px, weight 600.

### UI-012 Group heading
- Frame: V2 / News / Release, Tone=Card (138:9806)
- Applies to: both
- Requirement: each group shows its heading from the data, followed by its bullet list 4px below.
- Details: sans 14/20, medium (500), `--foreground`. Groups appear in data order. Long headings wrap.
- Components: NEW
- Acceptance: group headings appear in data order with size 14px, weight 500; gap to the list is 4px.

### UI-013 Bullet list items
- Frame: V2 / News / Release, Tone=Card (138:9806); Новости / Mobile (138:10017)
- Applies to: both
- Requirement: each group's items render as a bulleted list in data order.
- Details: item text sans 14/22.75 regular, #524B3E = `--secondary-foreground`; 4px between items. Marker: a round dot about 4px in diameter, #6D6559 = `--muted-foreground`, vertically centred on the item's first line, starting at the content edge. Item text starts 16px from the content edge; wrapped lines align with the text start (hanging indent), not under the dot (visible on mobile, 308px content width).
- Components: NEW
- Acceptance: items appear in data order; text colour is `--secondary-foreground` and marker colour `--muted-foreground`; a wrapped item's second line starts at the same x as its first line's text.

### UI-014 Dark theme
- Frame: Figma variables, collections "Colors" (Light) and "Colors — Dark" (no dark frame is drawn)
- Applies to: both
- Requirement: in dark theme the page uses the same semantic tokens, with no hard-coded colours.
- Details: dark values from the tokens: `--background` #201E1A, `--card` #2B2823, `--border` #403A32, `--foreground` #EDE5D9, `--secondary-foreground` #EDE5D9, `--muted-foreground` #BFB4A4, `--sidebar-active-item` #3D4732.
- Components: n/a
- Acceptance: switching to dark theme changes card background, border, text, marker and badge colours to the dark token values; no hex colour literal is used in the page.

### UI-015 Semantics and accessibility
- Frame: Main (138:9944), Новости / Mobile (138:10017)
- Applies to: both
- Requirement: the page exposes a correct heading and list structure.
- Details: one `h1` "Новости"; each release is a section headed by an `h2` containing the version and, for the newest release, the `latest` badge text inside the same `h2` (read as "0.3.0 latest"); "Список изменений" is an `h3`; each group heading is an `h4`; each group's items form a `ul` with one `li` per item; the bullet marker is decorative (not announced). The page has no interactive elements besides the shell navigation. Text contrast: `--secondary-foreground` on `--card` and `--foreground` on `--sidebar-active-item` both exceed 4.5:1 in light theme.
- Components: n/a
- Acceptance: accessibility tree shows h1 > h2 (per release) > h3 > h4 with lists of `listitem`s; markers are not exposed as text; the newest `h2` accessible name includes "latest".

### UI-016 Fixed copy
- Frame: Main (138:9944), V2 / News / Release (138:9875)
- Applies to: both
- Requirement: the only fixed UI strings on the page are "Новости", "Список изменений" and "latest"; all other text comes from the changelog data.
- Details: mockup strings such as "Работа с рецептами" or "Указывайте количество..." are sample data and must not be hard-coded.
- Components: n/a
- Acceptance: changing the data changes all card text except the three fixed strings.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #F8F5EF page background | `--background` | MAPPED |
| #FFFCF7 card fill (Tone=Card) | `--card` | MAPPED |
| #E9E1D5 card border | `--border` | MAPPED |
| #302B25 title, version, headings, badge text | `--foreground` / `--card-foreground` | MAPPED |
| #524B3E list item text | `--secondary-foreground` | MAPPED |
| #6D6559 bullet marker | `--muted-foreground` | MAPPED |
| #E2E7D6 `latest` badge fill, sidebar active item | `--sidebar-active-item` | MAPPED |
| #EEE8DE (Tone=Warm), #E2E7D6 card fill (Tone=Olive) | not used | NOT USED (owner decision) |
| #FEFCF8 sidebar fill in mockup | not in scope (existing `--sidebar` kept) | OUT OF SCOPE |
| Card radius 16 | `rounded-xl` (`--radius` + 2px) | MAPPED |
| Sidebar item radius 14 | `rounded-lg` (`--radius`) | MAPPED |
| Lora (title, version) | `--font-serif` (project stack) | UNMAPPED (family differs; project font kept, as OP-3 in dish-detail-v2) |
| Inter (headings, items, badge) | `--font-sans` (project stack) | UNMAPPED (family differs; project font kept, as OP-3 in dish-detail-v2) |
| Spacing 4 / 12 / 16 / 20 / 24 / 32 | Tailwind 1 / 3 / 4 / 5 / 6 / 8 | MAPPED |
| Newspaper icon (138:10124) | lucide `Newspaper` | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Card backgrounds differ (light, beige, green) | Every card uses the first card (Tone=Card) surface; beige and green unused | 2026-12-09 |
| Where does `latest` appear | Only on the newest version's card | 2026-12-09 |
| Card content source | Typed static data file: version, ordered groups (heading + ordered items); "Список изменений" fixed; no date | 2026-12-09 |
| Technical-only releases | Ordinary card with ordinary group/bullet text | 2026-12-09 |
| Route and navigation | Existing route `/`; sidebar item enabled and active using existing active styling | 2026-12-09 |
| Main padding vs AppShell | Keep AppShell `<main>` padding; column max 768px centred; mobile keeps 20px sides | 2026-12-09 |
| Title per breakpoint | Below 640px: serif 30/37.5 semibold, -0.75; from 640px: 36/45 regular, -0.9 | 2026-12-09 |
| Scope of "the first card" | Copy Tone=Card completely: surface, 20px group spacing, list text `--secondary-foreground` | 2026-12-09 |
| Fonts (architect) | Keep project `--font-serif` / `--font-sans` stacks | 2026-12-09 |
| Semantics (architect) | h1 / section with h2 version (+ latest inside h2) / h3 / h4 / ul; decorative bullet | 2026-12-09 |
| Empty state (architect) | Absent in design; release gate guarantees one entry; zero entries shows only the title | 2026-12-09 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `news-v3.md` (or `news-v2-v2.md`) that states what it supersedes.
