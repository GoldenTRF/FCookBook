# UI spec: Recipe page 0.5.0 (redesign step 05)

Status: FROZEN
Version: 1
Date: 2026-12-24
Task: GitHub issue #147 "Redesign 0.5.0 step 05: recipe page" (issue text taken from the architect's brief; this agent has no shell access to run `gh issue view 147`)
Source: Figma Desktop Bridge (figma-console-mcp, plugin 2.1.2, read-only). File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX). Page `0.5.0 — Реализация`, section «05 · Страница рецепта (Recipe Page)» (373:76482). Read route: REST structure tools are unavailable (no FIGMA_ACCESS_TOKEN); geometry and colours come from plugin `exportAsync` PNG/SVG exports of the frames and component variants below, node bounds reported by the bridge, component descriptions read through the bridge, and the file's local text styles. Version/last modified: unknown (not exposed by the bridge).

Frames (light unless stated):
- Desktop 1440: Default 373:76483 (own unpublished recipe, «Мои рецепты»), Favourite 373:76863 (another user's published recipe, «Все рецепты», ♥ on), Scrolled 373:77555, Menu Open 373:77855, Delete Confirm 373:78186, Publish Error 373:78510, Loading 373:79125, Load Error 373:79248, Not Found 373:79347.
- Mobile 375: Default 373:79444, Ingredients 373:79771, Cooking 373:80100, Cooking · just marked 373:80432, Menu Open 373:80767, Share Toast 373:81106, Scrolled 373:81447, No Links 373:81770.
- Mobile 320 Narrow 373:82076; Tablet 834 Default 373:82403.
- Dark: Desktop Default 373:82736, Desktop Scrolled (node id not resolvable through the bridge; frame «Recipe Page / Desktop / Dark / Scrolled» at section position x 1840, y 46239), Mobile Default 373:84112, Mobile Cooking 373:84439, Mobile 320 Narrow 373:84771.
- Frame labels 373:85102 … 373:85120. Behaviour caption «Страница рецепта — поведение (решения владельца 2026-12-21)» 373:85125 (authoritative for behaviour).

Components (descriptions read): Recipe Page / Back Link 373:71130, Title 373:71166, Recipe Meta 373:71207, Author Row 373:73200, Icon Button 373:71061, Description 373:73127, Section Heading 373:71248, Servings 373:71285, Stepper 365:22703, Ingredient Group Title 373:71290, Ingredient Check Row 373:74959, Round Check 373:70856, Step 373:75813, Step / Mobile 373:76098, Tag Group 373:73078, Group Chip 373:72615, Recipe Link Item 373:72606, Tab Bar 373:73021, Tab Bar Item 373:72816, Scroll Top Button 373:71157, Action Menu 359:173901 (Context=Recipe page 373:73201 … 373:73481), Alert Dialog 371:25908, Toast 371:25576, Skeleton 371:26569; Recipe Card / Difficulty 359:173676, Category Chip 359:173685, Hidden Badge 359:173702, Photo Placeholder 359:173709.

## Scope

Covers the recipe page at `/recipes/:id` and `/my-recipes/:id` (and the page behind `/…/:id/edit`) on phone, tablet and desktop, light and dark: layout per width, header row, photo, title, facts line, author row, description, ingredients (servings, groups, check rows), steps (check, collapse), dish types, groups, links, section counters, the ⋯ menu and its actions («Поделиться», «Изменить», «Опубликовать»/«Скрыть», «Удалить»), the delete confirmation, the publication error notice, the «Ссылка скопирована» toast, the «Разделы рецепта» bottom bar, section headings in the top bar, «Наверх», loading / error / not-found states, keyboard, focus, roles and live regions.

Not covered: the edit dialog itself (redesign is step 07; «Изменить» keeps opening the existing dialog); the recipe card and its menu (recipe-card-0-5-0*.md); real favourites; cooking mode, «вернуться к текущему шагу», «Перейти к приготовлению», step timer (out of release, UI-077); the data, service and SQL work that supplies the new read fields (owner decision 1); the 0.5.0 `Toast` restyle (close button, 5 s lifetime) of the shared notice component.

Width classes used below (app shell `useViewport`, plus one page breakpoint):
- phone: < 768 px (top bar, no sidebar); tablet: 768–1023 px (top bar, no sidebar);
- desktop-narrow: 1024–1279 px (desktop sidebar, no top bar, single column, bottom bar shown);
- desktop-wide: ≥ 1280 px (desktop sidebar, two columns, no bottom bar).
- "Mobile size" = phone and tablet; "Desktop size" = desktop-narrow and desktop-wide (component Size=Desktop/Mobile variants).

## Supersedes

This spec supersedes, for the recipe page only, exactly the following IDs of frozen specs. Everything not listed stays in force.

- `recipe-page.md`: UI-001 only its sentence «Block surface stays `--card`» (the page has no block surface, UI-001 here; "not a dialog, no overlay, no focus trap, sidebar/top bar usable" stays in force); UI-002, UI-003 (by UI-001…UI-007); UI-005 (by UI-008, UI-009); UI-007 (by UI-001, UI-006, UI-007); UI-012 only the title look, the list of section headings and the Tab order sentence (by UI-012, UI-020, UI-072); UI-014 (by UI-068…UI-070); UI-016 (by UI-076). In force: UI-004, UI-010, UI-011, UI-013, UI-015, and from UI-012 initial focus on the `h1`, `h1`/`h2` levels, no trap, Escape does nothing, focus back to the originating card. (UI-006, UI-008, UI-009 were already superseded by recipe-page-v2.)
- `recipe-page-v2.md`: UI-017 only the clause «Look of the control unchanged (v1 UI-005)» (look and label now UI-008, UI-009). UI-017 behaviour, UI-018, UI-019, UI-020 stay in force; the UI-019 focus target «Действия с рецептом» is the ⋯ button of the author row (UI-018 here).
- `dish-detail-v2.md`: UI-003, UI-004, UI-006, UI-007, UI-008, UI-009, UI-010, UI-014 (look; its texts, busy and error behaviour carry over in UI-057), UI-015, the remaining parts of UI-017, UI-018. UI-016 (data contract) is replaced by owner decision 1. (UI-001, UI-002, UI-005, the dialog parts of UI-017 were superseded by recipe-page.md; UI-011…UI-013 by recipe-context-menu UI-015.) Nothing of dish-detail-v2 remains in force for the recipe page beyond what UI-057 restates.
- `dish-detail-v3-ingredient-columns.md`: UI-019 … UI-029 (by UI-028…UI-031).
- `recipe-context-menu.md`: UI-001, UI-002, UI-003 (by UI-016, UI-018), UI-004 (by UI-047), UI-005 (restated in UI-018), UI-006 (by UI-049), UI-007 (by UI-048), UI-008 (by UI-047), UI-009, UI-010 (by UI-048), UI-016 (by UI-072), UI-017 (by UI-076); UI-012 only the dialog look (by UI-056). In force: UI-011, UI-012 behaviour, UI-013, UI-014, UI-015, UI-018.
- `recipe-context-menu-v2.md`: UI-019 (by UI-047), UI-021 (by UI-054), UI-024 only the withdraw toast text (by UI-054), UI-025 only placement, look and the withdraw copy (by UI-055), UI-027 (by UI-017: the «Скрыт» badge is now shown), UI-029 (by UI-076). In force: UI-020, UI-022, UI-023, UI-024 (otherwise), UI-025 (role, lifetime and clearing rules), UI-026, UI-028 (with the new label).
- `mobile-top-bar-sheet.md`: UI-009 on recipe pages only (by UI-064); unchanged on every other page.
- `top-bar-title-scroll.md`: extended, not replaced: UI-004, UI-005 and UI-008 apply to the section heading shown in the bar (UI-064, UI-065); UI-012 sentences «recipe section headings do not enter the bar» and its acceptance «scrolling a recipe page past «Ингредиенты» still shows the recipe name» are superseded.

## Requirements

### UI-001 Page without a block surface
- Frame: Desktop Default 373:76483, Mobile Default 373:79444, Tablet 373:82403
- Applies to: both
- Requirement: The recipe content is laid out directly on the page background `--background` inside the app's `main` area, with no surrounding card, border, radius or shadow around the page content.
- Details: The page stays a page (no dialog; recipe-page UI-001 behaviour). Sidebar (≥1024) or top bar (<1024) stay as in their specs. The app bottom bar (phone) is not shown on recipe pages (existing `bottomBarPaths` rule; Tab Bar 373:73021 description). Tonal surfaces exist only where stated (ingredients block UI-022, current step UI-034, notice UI-055).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (remove `pageBlockClass` card/edge-to-edge block)
- Acceptance: on `/recipes/<id>` at 375, 834 and 1440 px no ancestor of the `h1` inside `main` has a border, border-radius or background other than transparent/`--background`; no `dialog` role exists.

### UI-002 Content order
- Frame: Desktop Default 373:76483; Mobile Default 373:79444; caption 373:85125 «Структура»
- Applies to: both
- Requirement: The page shows, top to bottom: back link, [publication error notice], photo or placeholder, title, facts line, author row, description, then the «Ингредиенты» block, the «Приготовление» block (steps, then «Тип блюда», then «Группы · видны только вам»), then the «Ссылки» block.
- Details: Desktop-wide places «Ингредиенты» in the left column and «Приготовление» + dish types + groups + «Ссылки» in the right column (UI-006); all other widths stack them in one column in the order above. Blocks that are absent by data rules (UI-020, UI-032, UI-041, UI-043, UI-044, UI-046) leave no gap.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: DOM order of the visible landmarks/headings matches the list at 375 and 1440 px.

### UI-003 Phone layout (375 and 320)
- Frame: Mobile Default 373:79444, Mobile 320 Narrow 373:82076, Mobile Scrolled 373:81447
- Applies to: mobile (phone)
- Requirement: On phones the content column fills the width minus 16 px on each side (343 at 375, 288 at 320) and starts 16 px below the 56 px top bar.
- Details: Existing `main` padding 16 (app-shell-margins). Vertical rhythm of the top part: back link (44 high) → 16 → photo → 16 → title → 16 → facts line (20) → 16 → author row (44). Author row → description 32; description → «Ингредиенты» block 32; between the stacked blocks 32. At 320 the facts line wraps and stays centred; the author row fits (name block ≥ 95 px, UI-015).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: at 375 px the photo is 343 px wide with its left edge at x = 16; the back link's top is 72 px from the viewport top at scroll 0; at 320 px no horizontal scroll occurs.

### UI-004 Tablet layout (834)
- Frame: Tablet 834 Default 373:82403 (label 373:85116 «колонка 720»)
- Applies to: mobile (tablet)
- Requirement: On tablets the content is one column at most 720 px wide, centred horizontally in the content area.
- Details: At 834 px the column spans x 57 … 777. Mobile-size components (44 px controls, text-base body, 20 px section headings). Vertical gaps as UI-003. The bottom bar items sit in the same 720 container (UI-059).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: at 834 px the ingredients block's left edge is at x = 57 and its width is 720.

### UI-005 Desktop-narrow layout (1024–1279)
- Frame: Tab Bar 373:73021 description («1024–1279 … content width right of the sidebar»), Scroll Top Button 373:71157 («< 1280»), Step 373:75813 («two columns from 1280»)
- Applies to: desktop (desktop-narrow)
- Requirement: From 1024 to 1279 px the page keeps the desktop sidebar and shows the content as one column, at most 720 px wide and centred in the content area, with the bottom bar (UI-058) and the floating «Наверх» above it (UI-066).
- Details: Desktop-size components (36 px icon buttons and back link, text-sm body, 22 px section headings, title text-3xl). Vertical gaps of the desktop top part (UI-006). The «Ингредиенты» block is not sticky in this range. No top bar exists here, so the reference line of UI-061/UI-062 is the viewport top (0 px).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: at 1100 px the ingredients block and the steps are stacked, the bottom bar is visible, and the column is centred with width min(720, available).

### UI-006 Desktop-wide layout (≥ 1280; 1440 reference)
- Frame: Desktop Default 373:76483, Favourite 373:76863 («Container 1040», «Columns»)
- Applies to: desktop (desktop-wide)
- Requirement: From 1280 px the content sits in a container at most 1040 px wide, centred in the content area, with two columns: «Ингредиенты» 400 px on the left, a 48 px gap, and the right column taking the remaining width (592 at 1040).
- Details: At 1440: content area x 264 … 1440, container x 332 … 1372, top 32 (existing `main` padding). Top part: back link (36) → 16 → photo (720 × 540, centred) → 16 → title (38) → 16 → facts line (20) → 16 → author row (36, full container width) → 40 → description (full container width) → 40 → columns. Right column: «Приготовление» heading top aligned 24 px below the column top (same as the left block's inner padding), heading → steps 16, steps → «Тип блюда» 48, tag group → «Ссылки» 48. Page bottom padding 64 below the last content. No bottom bar.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: at 1440 px the container is 1040 wide at x = 332, the left column 400 wide, the right column starts at x = 780; at 1280 px the container width is the available width and the left column stays 400.

### UI-007 Sticky ingredients column (desktop-wide)
- Frame: Desktop Scrolled 373:77555 («Left column (sticky top 24)»); owner decision 8
- Applies to: desktop (desktop-wide)
- Requirement: While the page scrolls, the «Ингредиенты» column stays fixed 24 px below the viewport top as long as its full height plus 24 px fits in the viewport; when it is taller, it scrolls with the page and never gets an inner scroll area.
- Details: The sticky column never overlaps the right column. Re-evaluated when the viewport height or the column height changes (servings, checks, group content).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: at 1440 × 910 with a 664 px column, after scrolling 800 px the column's top is at 24 px; with viewport height 600 the column's top moves with the page and the column has no scrollbar.

### UI-008 Back link look
- Frame: Recipe Page / Back Link 373:71130 (variants 373:71062 … 373:71125); all page frames
- Applies to: both
- Requirement: The page starts with a ghost link «← <list name>» at the top left: Lucide `arrow-left` 16 px and the label, both `--muted-foreground`, 8 px apart, height 36 (Desktop size) or 44 (Mobile size).
- Details: Label text-sm (14/20) `--muted-foreground`; padding 8 left/right; radius 5; width hugs content; its box starts at the column's left edge. Hover `--sidebar-hover` fill; pressed `--accent-pressed`; keyboard focus only: 2 px `--ring` ring (ADR 0017). Replaces the «Назад» button with ChevronLeft.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (replace the «Назад» ghost button)
- Acceptance: the first focusable element of the page content is a link whose visible text is «Мои рецепты» or «Все рецепты» with an `arrow-left` icon (`aria-hidden`); its height is 36 at 1440 px and 44 at 375 px.

### UI-009 Back link label and behaviour
- Frame: Back Link 373:71130; caption 373:85125 «Структура»; architect brief (label by scope)
- Applies to: both
- Requirement: The label is «Мои рецепты» on `/my-recipes/:id` and «Все рецепты» on `/recipes/:id`; activating it behaves exactly as recipe-page-v2 UI-017 (same-scope list, one step back or replace, focus on the originating card).
- Details: Also shown with the same label and behaviour in the loading, error and not-found states (UI-069…UI-071). The accessible name equals the visible label.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: on `/my-recipes/<id>` `getByRole('link', { name: 'Мои рецепты' })` exists in `main`; activating it lands on `/my-recipes` per recipe-page-v2 UI-017; on `/recipes/<id>` the name is «Все рецепты».

### UI-010 Photo
- Frame: Desktop Default 373:76483 («Photo (img alt = название)» 720 × 540); Mobile Default 373:79444 (343 × 257)
- Applies to: both
- Requirement: The photo sits in a 4:3 frame with radius 14 (`--radius`), 720 px wide and centred on Desktop size, full column width on Mobile size; the image's `alt` is the recipe title.
- Details: The whole image stays visible inside the frame (not cropped; letterbox area `--muted`), as the owner decided for the current page (2026-12-10). Existing signed-URL loading and one re-sign on error stay. Not lazy (above the fold).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`RecipePhoto`: fixed 4:3 frame, radius, alt)
- Acceptance: with a photo, the `img` has `alt` equal to the title, its frame is 720 × 540 at 1440 px and 343 × 257 at 375 px, with radius 14.

### UI-011 Photo placeholder
- Frame: Recipe Card / Photo Placeholder 359:173709; all page frames (no photo)
- Applies to: both
- Requirement: A recipe without a photo, or whose photo cannot be loaded after the re-sign, shows the same 4:3 frame filled `--muted` with a centred Lucide `utensils` 32 px in `--icon`, hidden from assistive technology.
- Components: REUSE src/components/recipes/recipe-card-parts.tsx `PhotoPlaceholder` look; EXTEND for the page frame size and radius
- Acceptance: a recipe without `image_full_path` renders the placeholder frame of UI-010 size with an `aria-hidden` icon and no `img`.

### UI-012 Title
- Frame: Recipe Page / Title 373:71166; text styles «text-3xl font-serif leading-tight tracking-tight», «text-2xl font-serif font-semibold»
- Applies to: both
- Requirement: The recipe name is the page `h1`, centred, wrapping on long names: Lora SemiBold 30/37.5 with −0.75 px tracking on Desktop size (max 720 wide), Lora SemiBold 24/32 on Mobile size (full column width); colour `--foreground`.
- Details: `tabindex="-1"`, no visible focus outline (top-bar-title-scroll UI-009). Receives focus when the page opens (recipe-page UI-012).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: computed font of the `h1` at 1440 px is 30 px / 37.5 px, weight 600, Lora; at 375 px 24 px / 32 px; `text-align: center`; `document.activeElement` after opening is the `h1`.

### UI-013 Facts line
- Frame: Recipe Page / Recipe Meta 373:71207 (373:71171, 373:71189); owner decision 1 (2026-12-24)
- Applies to: both
- Requirement: Under the title a centred line shows three items, always all three: cooking time (`clock`), servings (`users`), difficulty (`flame` + 3 dots + word); it wraps and stays centred on narrow screens.
- Details: Text text-sm (14/20) `--muted-foreground`; icons 16 px `--icon`, `aria-hidden`, 4 px before the text; items 16 apart. Time: «N мин» / «N ч» / «N ч M мин» as recipe-card-0-5-0-v2 UI-037; NULL time shows «--:--» (`aria-hidden`) with visually hidden «Время приготовления не указано». Servings: recipe servings with the plural of «порция» (card v2 UI-038); this item never changes with the stepper. Difficulty: dots as card v2 UI-039 (easy 1 `--primary`, medium 2 `--warning`, hard 3 `--destructive`, empty `--accent-pressed`, 6 px, 3 apart, `aria-hidden`) followed by the visible word «Легко» / «Средне» / «Сложно».
- Components: EXTEND src/components/recipes/recipe-card-parts.tsx (meta pieces at page size: 16 px icons, text-sm, visible difficulty word); REUSE src/components/recipes/recipe-card-format.ts
- Acceptance: time 70, servings 6, medium renders «1 ч 10 мин», «6 порций», two `--warning` dots and «Средне»; NULL time renders «--:--» hidden from AT and the hidden text; changing the stepper to 9 leaves «6 порций».

### UI-014 Author row layout
- Frame: Recipe Page / Author Row 373:73200 (373:73128 desktop, 373:73146 mobile); Desktop Default 373:76483; Mobile 320 373:82076
- Applies to: both
- Requirement: One row at full column width: on the left the author block (avatar, «Автор» over the name); on the right, in this order, «Скрыт» badge (UI-017), ♥ (UI-018), ⋯ (UI-018), 8 px apart and 16 px from the author block.
- Details: Row height = button height (36 Desktop size, 44 Mobile size), items vertically centred. Only the name shrinks: one line, ellipsis, author block min width 95 px. At 320 px: 288 = author ≥ 95 + 16 + badge 73 + 8 + 44 + 8 + 44.
- Components: NEW (author row) in src/components/recipes
- Acceptance: at 320 px with a 30-character username the row stays one line, the name ends with an ellipsis, and ⋯ is fully visible.

### UI-015 Author identity and deleted author
- Frame: Author Row 373:73200; Avatar 359:187686; owner decision 2 (2026-12-24)
- Applies to: both
- Requirement: The author block shows a 32 × 32 avatar (radius 10, `--sidebar-active-item`) with the first letter of the author's username in `--foreground`, then «Автор» (text-xs 12/16 `--muted-foreground`) above the username (text-sm 14/20, weight 500, `--foreground`); when the author was deleted (username NULL) the author block is not rendered and the right-hand controls stay right-aligned.
- Details: The avatar letter is `aria-hidden`; the block reads «Автор <username>». First letter as `usernameInitial` (src/components/common/account-identity.ts), upper-case.
- Components: NEW; REUSE src/components/common/account-identity.ts `usernameInitial`
- Acceptance: username «marina» renders an avatar «M» and «Автор marina»; username NULL renders no «Автор» text while ♥ and ⋯ are present at the right edge.

### UI-016 Author-row icon buttons look
- Frame: Recipe Page / Icon Button 373:71061 (all variants)
- Applies to: both
- Requirement: ♥ and ⋯ are outline icon buttons 36 × 36 with 16 px icons (Desktop size) or 44 × 44 with 20 px icons (Mobile size): fill `--card`, 1 px `--input` border, radius 5, icon `--foreground`.
- Details: Hover `--sidebar-hover`; pressed `--accent-pressed`; ⋯ while its menu is open shows the pressed look and `aria-expanded="true"`; keyboard focus only: 2 px `--ring` ring with a 2 px gap. ♥ on: Lucide `heart` filled and stroked `--destructive`.
- Components: EXTEND src/components/common/ActionMenu.tsx (page trigger look), NEW favourite button variant (or EXTEND src/components/recipes/recipe-card-parts.tsx `FavouriteButton`)
- Acceptance: at 1440 px both buttons measure 36 × 36 with a 1 px border resolving to `--input`; at 375 px 44 × 44; with ♥ on, the heart fill resolves to `--destructive`.

### UI-017 «Скрыт» badge on the page
- Frame: Author Row 373:73200 («Show hidden»); Recipe Card / Hidden Badge 359:173702; owner decision 2
- Applies to: both
- Requirement: An unpublished recipe shows «Скрыт» in the author row before ♥: height 20, radius 5, fill `--muted`, Lucide `eye-off` 14 px `--icon` (`aria-hidden`), text text-xsm (12/16, weight 500) `--muted-foreground`, 73 px wide; a published recipe shows no badge.
- Details: Shown also when the author was deleted. Its text is the accessible content.
- Components: EXTEND src/components/recipes/recipe-card-parts.tsx `HiddenBadge` (page placement and colours; the card badge stays)
- Acceptance: `is_published: false` renders the text «Скрыт» in the author row; `true` renders none.

### UI-018 ♥ and ⋯ semantics and ♥ mock behaviour
- Frame: Icon Button 373:71061 description; Desktop Favourite 373:76863; owner decision 11
- Applies to: both
- Requirement: ♥ is a toggle button with `aria-pressed`, named «Добавить в избранное» when off and «Убрать из избранного» when on, that behaves exactly like the card's mock favourite (recipe-card-0-5-0 UI-016: local state only, starts off on every render of the page, no request, nothing stored, no navigation); ⋯ is a button named «Действия с рецептом» with `aria-haspopup="menu"` and `aria-expanded`.
- Details: ♥ is shown to every user who can read the recipe; it is always visible (no hover-only rule on the page). ⋯ is shown whenever the recipe is loaded (every user has «Поделиться», UI-047).
- Components: NEW (page favourite toggle); EXTEND src/components/common/ActionMenu.tsx
- Acceptance: clicking ♥ toggles `aria-pressed` false → true → false and the name accordingly, with no network call and no URL change; reopening the page shows it off; ⋯ exists for another user's published recipe.

### UI-019 Description
- Frame: Recipe Page / Description 373:73127 (373:73079 desktop, 373:73091 mobile); owner decisions 3, 4
- Applies to: both
- Requirement: The description is rendered as Markdown on the full column width, left-aligned, in text-sm leading-relaxed (14/22.75) on Desktop size and text-base leading-relaxed (16/26) on Mobile size, colour `--foreground`; its task lists (for example «Перед началом:») render and tick exactly as today; a recipe without description (empty or whitespace) shows no description block.
- Details: No «Описание» heading (the frames show none). Task-list ticks: unchanged CheckableRecipeMarkdown behaviour and storage (`fcookbook:recipe-tasks:<id>`). The block has no section heading and is part of «О рецепте».
- Components: REUSE src/components/recipes/CheckableRecipeMarkdown.tsx; EXTEND src/components/recipes/RecipeDetail.tsx (placement, text size)
- Acceptance: a description with a task list renders checkboxes that persist ticks as before; an empty description renders no paragraph, no «Описание не добавлено» and no heading.

### UI-020 Section headings
- Frame: Recipe Page / Section Heading 373:71248 (373:71208 … 373:71243); text styles «text-[22px] font-serif font-semibold leading-7», «text-xl font-serif font-semibold leading-[26px]»
- Applies to: both
- Requirement: «Ингредиенты», «Приготовление» and «Ссылки» are `h2` headings in Lora SemiBold 22/28 (Desktop size) or 20/26 (Mobile size), `--foreground`, each with `tabindex="-1"` and no visible focus outline; the counter (UI-021) follows on the same baseline, 8 px after the heading, and wraps under it when there is no room.
- Details: The counter is a separate element, not part of the `h2`'s accessible name. «Ссылки» has no counter. «Тип блюда» and «Группы · видны только вам» are not `h2` section headings (UI-043, UI-044).
- Components: NEW
- Acceptance: three `h2` elements with exactly the texts «Ингредиенты», «Приготовление», «Ссылки» (when present); `getByRole('heading', { name: 'Ингредиенты' })` does not include the counter text.

### UI-021 Section counters
- Frame: Section Heading 373:71248; caption 373:85125 §1; owner decision 3
- Applies to: both
- Requirement: Next to «Ингредиенты» the counter reads «Отмечено N из M» and next to «Приготовление» «Выполнено N из M», always shown when the list is not empty (also «Отмечено 0 из 10», «Выполнено 0 из 5»); when everything is checked they read «Всё отмечено · M из M» and «Все шаги выполнены»; with an empty list no counter is shown.
- Details: Text text-sm (14/20) `--muted-foreground`; the all-done variant (Counter=Done) uses the same size in `--primary`. Each counter is a polite live region (`aria-live="polite"`, `aria-atomic="true"`) so a change is announced. M = number of ingredient rows / steps; changing servings does not change the counter.
- Components: NEW
- Acceptance: 10 ingredients with 3 checked show «Отмечено 3 из 10»; none checked «Отмечено 0 из 10»; all checked «Всё отмечено · 10 из 10»; 5 steps all done «Все шаги выполнены»; the counter element has `aria-live="polite"` and `aria-atomic="true"`.

### UI-022 Ingredients block surface
- Frame: Desktop Default 373:76483 («Left column», 400 × 664); Mobile Ingredients 373:79771; Tablet 373:82403
- Applies to: both
- Requirement: The «Ингредиенты» block is a tonal panel: fill `--sidebar`, radius 12, no border, inner padding 24 (Desktop size) or 16 (Mobile size); it contains the heading with counter, the servings row, then the ingredient groups and rows.
- Details: Heading → servings row 16; servings row (or «в рецепте N · Вернуть» line) → first group title 24; group title → its first row 4; last row of a group → next group title 8; last row → panel bottom = padding. The block start used by the bottom bar and the top bar (UI-061) is the panel's top edge.
- Components: NEW
- Acceptance: at 1440 px the panel background resolves to `--sidebar`, radius 12, the heading starts 24 px from the panel's top and left edges; at 375 px 16 px.

### UI-023 Servings stepper look
- Frame: Recipe Page / Servings 373:71285; Stepper 365:22703 (365:22639 … 368:24452)
- Applies to: both
- Requirement: The servings row shows the label «Порции» (text-sm 14/20 `--foreground`) and, 16 px after it, a stepper 136 × 44: fill `--card`, 1 px `--input` border, radius 5, with a 44 × 44 «−» button, the value (text-base 16/24, weight 600, 48 wide, centred) and a 44 × 44 «+» button.
- Details: Icons Lucide `minus` / `plus` 16 px `--foreground`. Button hover `--secondary` fill; keyboard focus: 2 px `--ring` inset ring on the focused button; at the minimum «−» and at the maximum «+» are disabled at 50 % opacity. Same size on all widths.
- Components: NEW
- Acceptance: the stepper measures 136 × 44 with a border resolving to `--input`; at value 1 the «−» button is disabled and shows opacity 0.5.

### UI-024 Servings stepper behaviour
- Frame: Stepper 365:22703 description; Servings 373:71285; owner decision 6
- Applies to: both
- Requirement: The stepper starts at the recipe's servings, ranges 1–100, changes by 1 with «−» / «+» and with the arrow keys on the value, and is not remembered (every page open starts at the recipe's servings).
- Details: Value element `role="spinbutton"` with `aria-valuenow`, `aria-valuemin="1"`, `aria-valuemax="100"` and an accessible name «Порции»; ArrowUp/ArrowRight +1, ArrowDown/ArrowLeft −1, clamped. Buttons named «Уменьшить порции» / «Увеличить порции». The servings row is not rendered when the recipe has no ingredients (UI-032). (The component's 99 maximum is replaced by owner decision 6.)
- Components: NEW
- Acceptance: recipe servings 6 → value 6; «+» → 7; at 100 «+» is disabled and ArrowUp keeps 100; at 1 «−» is disabled; leaving and reopening the page shows 6.

### UI-025 «в рецепте N · Вернуть»
- Frame: Servings 373:71285 («Show reset»); Desktop Scrolled 373:77555
- Applies to: both
- Requirement: When the chosen servings differ from the recipe's servings, a line under the stepper shows «в рецепте N ·» (text-sm `--muted-foreground`) followed by the button «Вернуть» (text-sm, weight 500, `--primary`), which sets the stepper back to N; when they are equal the line is absent.
- Details: The line sits 12 px below the stepper (frame 373:77555). After «Вернуть» focus moves to the stepper value. «Вернуть» hover `--primary-hover`; keyboard focus ring per global `:focus-visible`.
- Components: NEW
- Acceptance: recipe servings 6, stepper 9 → «в рецепте 6 ·» and a button «Вернуть»; clicking it sets the value to 6, removes the line and focuses the spinbutton.

### UI-026 Amount recalculation
- Frame: Desktop Scrolled 373:77555 (6 → 9: «300 г» → «450 г», «1 шт.» → «1,5 шт.»); owner decision 6
- Applies to: both
- Requirement: Every ingredient with a quantity shows quantity × chosen servings / recipe servings, formatted by the existing ingredient amount formatter, with its unit unchanged; «по вкусу» and ingredients without a quantity are unchanged.
- Details: Formatter: `formatIngredientAmount` (src/components/recipes/formatIngredientAmount.ts), Russian decimal comma, no grouping; no extra rounding is added by this spec. Checks are kept when servings change (UI-042).
- Components: REUSE src/components/recipes/formatIngredientAmount.ts
- Acceptance: recipe servings 6, chosen 9: 300 г → «450 г», 1 шт. → «1,5 шт.», «по вкусу» stays «по вкусу», an ingredient without quantity shows no amount.

### UI-027 Ingredient groups
- Frame: Ingredient Group Title 373:71290; Desktop Default 373:76483 («Для теста», «Для начинки»); owner decision 1
- Applies to: both
- Requirement: Ingredients appear in their stored group order; each group with a non-empty name starts with an `h3` subheading (text-sm 14/20, weight 600, `--foreground`); a group with an empty name shows its rows without a subheading.
- Details: Rows keep their stored order inside the group. A recipe whose ingredients have no named group shows one plain list.
- Components: NEW
- Acceptance: groups «Для теста» and «Для начинки» render two `h3` in that order with their rows below; a group with name "" renders rows and no `h3`.

### UI-028 Ingredient check row layout
- Frame: Recipe Page / Ingredient Check Row 373:74959 (373:74679 desktop 352 × 40, 373:74749 mobile 327 × 44)
- Applies to: both
- Requirement: Each ingredient is one row, at least 40 px (Desktop size) or 44 px (Mobile size) high, radius 8, padding 8 left and right: a 20 px round check, 12 px gap, the name column (fills, wraps), and the amount right-aligned at the top line.
- Details: Name text-sm 14/20 (Desktop size) or text-base 16 (Mobile size), `--foreground`. Second line (note, UI-029) under the name. Long names wrap; the amount stays on the first line.
- Components: NEW (replaces `IngredientRows` on the page)
- Acceptance: at 1440 px a one-line row is 40 px high, at 375 px 44 px; the check's left edge is 8 px inside the row.

### UI-029 Ingredient row content
- Frame: Ingredient Check Row 373:74959 (Quantity=Amount / To taste, Show note, Optional); Desktop Default 373:76483; owner decision 1
- Applies to: both
- Requirement: The amount column shows: a quantity → the (recalculated) quantity with its unit in weight 600 `--foreground`; `is_to_taste` → «по вкусу» in weight 400 `--muted-foreground`; no quantity and a unit → the unit alone in weight 400 `--muted-foreground`; no quantity and no unit → nothing. A note shows as a second line under the name in text-xs 12/16 `--muted-foreground`; `is_optional` adds the chip «необязательно» after the name.
- Details: «по вкусу» takes precedence over a quantity. Chip: height 20, radius 5, padding 0/6, fill `--muted`, text-xsm (12/16, weight 500) `--muted-foreground`, 8 px after the name, not interactive. Examples from the frame: «Мука пшеничная 300 г», «Сливочное масло 150 г / холодное», «Соль по вкусу», «Вода / чтобы покрыла овощи» (no amount), «Зелень для подачи [необязательно]».
- Components: NEW
- Acceptance: each of the five cases renders as stated; the optional chip text is «необязательно»; the note is on its own line below the name.

### UI-030 Ingredient check interaction and states
- Frame: Ingredient Check Row 373:74959 (Checked, State variants); Round Check 373:70856 (Size 20); Mobile Ingredients 373:79771
- Applies to: both
- Requirement: The whole row is one `role="checkbox"` with `aria-checked` and accessible name = ingredient name; click, tap or Space toggles it; a checked row shows the check as a `--sidebar-active-item` circle with a `--primary` check mark, the name `--muted-foreground` and struck through, the amount `--muted-foreground` and not struck.
- Details: Unchecked check: `--card` fill, 1.5 px `--input` border. Hover `--sidebar-hover` row fill; pressed `--accent-pressed` (mark appears); keyboard focus only: 2 px `--ring` ring around the row. The check icon is `aria-hidden`. Rows are in the Tab order. Counter updates (UI-021).
- Components: NEW
- Acceptance: clicking «Мука пшеничная» sets `aria-checked="true"`, strikes the name and changes the counter from «Отмечено 0 из 10» to «Отмечено 1 из 10»; Space on a focused row toggles it back.

### UI-031 Ingredient row typography of the amount (Mobile size)
- Frame: Mobile Ingredients 373:79771; Tablet 373:82403
- Applies to: mobile
- Requirement: On Mobile size the amount uses text-base (16) and the note text-xs; the amount column does not truncate.
- Details: Desktop size uses text-sm for name and amount (UI-028). Widths of the amount column hug the text.
- Components: NEW
- Acceptance: at 375 px «300 г» renders at 16 px weight 600 without ellipsis.

### UI-032 No ingredients
- Frame: owner decision 3 (2026-12-24)
- Applies to: both
- Requirement: A recipe without ingredients still shows the «Ингредиенты» block and its bottom-bar tab, with the heading, no counter, no servings row, and the text «Ингредиенты не добавлены» (text-sm `--muted-foreground`).
- Components: NEW
- Acceptance: with `ingredients: []` the heading «Ингредиенты» and «Ингредиенты не добавлены» are present; no spinbutton and no «Отмечено» text exist; the tab «Ингредиенты» is present.

### UI-033 Steps block layout
- Frame: Desktop Default 373:76483 («Steps (ol)» 592 wide); Mobile Cooking 373:80100; Step 373:75813, Step / Mobile 373:76098
- Applies to: both
- Requirement: «Приготовление» is a plain block (no panel): the heading with counter, then the steps as an ordered list, 4 px apart.
- Details: Desktop size uses the Step set (text-sm body); Mobile size uses Step / Mobile (title and text 16). Step layout: padding 8; number circle 28 (text-xs 12/16 weight 600) at the left; text column starting 16 px after the circle (title weight 600 `--foreground`, body `--foreground`, title → body 4); 24 px round check at the right, 12 px inside the step's right edge.
- Components: NEW
- Acceptance: steps are `li` items of one `ol`; at 1440 px the step text starts 52 px from the step's left edge.

### UI-034 Current and next steps
- Frame: Step Status=Current / Next (373:75577, 373:75624; dark 373:75719); caption 373:85125 §2
- Applies to: both
- Requirement: The first not-done step is current: tonal block `--sidebar`, radius 12, number circle `--primary` with `--primary-foreground` digits, check with a 2 px `--primary` ring on `--card`; following not-done steps are next: no fill, number circle `--muted` with `--foreground` digits, check with 1.5 px `--input` ring on `--card`. When all steps are done there is no current step.
- Details: Each not-done step is one `role="checkbox"` with `aria-checked="false"` and the name «Шаг N: <title>» («Шаг N» without a title). Hover `--sidebar-hover`, pressed `--accent-pressed` (circle fills with the check), keyboard focus only: 2 px `--ring` ring with a 2 px gap around the whole step (radius 16).
- Components: NEW
- Acceptance: with steps 1–2 done, step 3 has the `--sidebar` background and `--primary` number circle; step 4 has none; `getByRole('checkbox', { name: 'Шаг 3: Начинка' })` exists.

### UI-035 Marking a step
- Frame: Mobile Cooking 373:80100 → Cooking · just marked 373:80432 (label 373:85110); Step description
- Applies to: both
- Requirement: Activating a not-done step (click, tap, Space) marks it done: it collapses (150 ms; instant with reduced motion), the first not-done step becomes current and receives focus, and the counter updates.
- Details: If no not-done step remains, focus goes to the toggle of the step just marked (UI-036). The same on all widths.
- Components: NEW
- Acceptance: marking step 3 of 5 collapses it, makes step 4 current, moves `document.activeElement` to step 4's checkbox and changes the counter to «Выполнено 3 из 5».

### UI-036 Done step, collapsed
- Frame: Step Status=Done collapsed (373:75529, 373:75541; dark 373:75671)
- Applies to: both
- Requirement: A done step is one 44 px line: a 44 × 44 toggle at the left showing the `--sidebar-active-item` circle with a `--primary` check, the step title (or the first line of its text when it has no title) struck through in `--muted-foreground` on one line with an ellipsis, and the button «Показать» at the right.
- Details: Toggle: button with `aria-pressed="true"` and name «Снять отметку с шага N». «Показать»: text-sm, weight 500, `--secondary-foreground`, `aria-expanded="false"`, controls the step text. Done steps start collapsed on every page open.
- Components: NEW
- Acceptance: a done step titled «Тесто» shows struck «Тесто», a button «Снять отметку с шага 1» with `aria-pressed="true"` and a button «Показать» with `aria-expanded="false"`; a done step without title shows its first text line struck.

### UI-037 «Показать» / «Скрыть»
- Frame: Step Status=Done expanded (373:75553, 373:75565); Desktop Default 373:76483 (step 1 expanded)
- Applies to: both
- Requirement: «Показать» expands the done step to show its full text in `--muted-foreground`, not struck, and becomes «Скрыть» (`aria-expanded="true"`); «Скрыть» collapses it again.
- Details: Expanded state is not stored. Focus stays on the button.
- Components: NEW
- Acceptance: clicking «Показать» on step 1 shows its full text and the button reads «Скрыть» with `aria-expanded="true"`; clicking again collapses.

### UI-038 Unmarking a step
- Frame: caption 373:85125 §2 («повторное нажатие … снимает отметку»); Step description (toggle «Снять отметку с шага N»)
- Applies to: both
- Requirement: Activating the toggle of a done step marks it not done: it returns to the full step layout (current if it is now the first not-done step, otherwise next), the counter updates, and focus moves to that step's checkbox.
- Components: NEW
- Acceptance: with steps 1–3 done, activating «Снять отметку с шага 2» makes step 2 current, focuses `checkbox` «Шаг 2: …» and the counter reads «Выполнено 2 из 5».

### UI-039 Steps without title
- Frame: Step Title=No variants (373:75616, 373:75663); owner decision 1 (title may be empty)
- Applies to: both
- Requirement: A step with an empty title shows only its text next to the number; its accessible name is «Шаг N»; collapsed it shows the first line of its text.
- Components: NEW
- Acceptance: a step 5 with title "" renders no bold line, name «Шаг 5», and collapsed text from its body.

### UI-040 Step check storage and counter source
- Frame: Step description («Ticks per device»); owner decision 5
- Applies to: both
- Requirement: Done steps are stored on the device per recipe (UI-042) and restored on the next open; the counter and the current step derive from the restored state.
- Components: NEW
- Acceptance: marking steps 1–2, leaving and reopening shows them done, step 3 current and «Выполнено 2 из 5».

### UI-041 No steps
- Frame: owner decision 3
- Applies to: both
- Requirement: A recipe without steps still shows the heading «Приготовление» and its bottom-bar tab, with no counter and the text «Шаги не добавлены» (text-sm `--muted-foreground`); dish types and groups follow as usual.
- Components: NEW
- Acceptance: with `steps: []` the heading and «Шаги не добавлены» are present and no «Выполнено» text exists.

### UI-042 Check persistence (ingredients and steps)
- Frame: Ingredient Check Row and Step descriptions (`fcookbook:recipe-ingredients:<id>`, `fcookbook:recipe-steps:<id>`); caption 373:85125 §2; owner decision 5
- Applies to: both
- Requirement: Ingredient checks and step checks are stored separately per recipe in `localStorage` (keys `fcookbook:recipe-ingredients:<id>` and `fcookbook:recipe-steps:<id>`), each together with a fingerprint of its list content; on open, stored checks apply only if the current list has the same fingerprint, otherwise the list starts with nothing checked; when storage is unavailable checks work in memory until the page is left.
- Details: The fingerprint changes when any displayed content of that list changes (items, order, names, amounts, units, notes, flags, groups for ingredients; titles and texts for steps). Changing servings does not change the fingerprint and does not reset checks. Nothing is sent to the server.
- Components: NEW
- Acceptance: check two ingredients, reload → still checked; change one ingredient's name in stored data, reload → none checked while steps keep their checks; with `localStorage.setItem` throwing, checking still works until navigation.

### UI-043 Dish types
- Frame: Recipe Page / Tag Group Kind=Dish types (373:73022); Desktop Default 373:76483; owner decision 3
- Applies to: both
- Requirement: After the steps, the label «Тип блюда» (text-xs 12/16 `--muted-foreground`) is followed, 4 px below, by all dish types as static chips (Recipe Card / Category Chip look: text-xsm `--muted-foreground` on `--muted`, padding 2/8, radius 5, 4 apart, wrapping); without dish types the label and chips are absent.
- Details: Part of the «Приготовление» block for the bottom bar. Not an `h2`. No «+N» truncation on the page.
- Components: EXTEND src/components/recipes/recipe-ui.tsx `NamePills` (chip look) or REUSE the card chip look
- Acceptance: categories «Выпечка», «Пироги» render after the last step as two chips with the label «Тип блюда»; no categories → no «Тип блюда» text.

### UI-044 Groups (creator only)
- Frame: Tag Group Kind=Groups (373:73033); Group Chip 373:72615; Desktop Default 373:76483; owner decision 3
- Applies to: both
- Requirement: For the recipe's creator only, after dish types (16 px below) the label «Группы · видны только вам» (text-xs `--muted-foreground`) is followed by the creator's groups as static chips with a Lucide `folder` 12 px `--icon` before the name (chip look as UI-043); no groups, or another viewer (administrators included), → nothing.
- Components: EXTEND src/components/recipes/recipe-ui.tsx or NEW chip
- Acceptance: the creator with groups «Для дачи», «Выходные» sees both chips under «Группы · видны только вам»; another user sees no such label.

### UI-045 Links block and item
- Frame: Recipe Page / Recipe Link Item 373:72606; Desktop Default 373:76483 («Links block (#links)»)
- Applies to: both
- Requirement: The «Ссылки» block shows the heading and each displayable link as an item: Lucide `link` 16 px `--icon`, then the title (link label, or the URL when the label is empty) underlined text-sm `--foreground`, with the host name under it (text-xs `--muted-foreground`), and Lucide `external-link` 16 px `--icon` at the right edge.
- Details: Each item is one `<a target="_blank" rel="noopener noreferrer">` whose accessible name is the title plus «, откроется в новой вкладке»; icons `aria-hidden`. Long titles wrap. Hover: title `--primary-hover`; keyboard focus only ring. Item min height 44, items 8 apart; heading → first item 16. Only links that pass the existing safe-URL rule (`isSafeRecipeUrl`) are displayable.
- Components: EXTEND src/components/recipes/recipe-ui.tsx `RecipeLinks`
- Acceptance: a link {label «Песочное тесто…», url https://eda.ru/…} renders the title, «eda.ru», `target="_blank"`, `rel="noopener noreferrer"` and the name ending with «откроется в новой вкладке».

### UI-046 No links
- Frame: Mobile No Links 373:81770 (label 373:85114); owner decision 3
- Applies to: both
- Requirement: When the recipe has no displayable links, the «Ссылки» block (heading included) and its bottom-bar tab are absent; there is no «Ссылки не добавлены» text.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: with `links: []` no heading «Ссылки» exists and the bottom bar has three items.

### UI-047 ⋯ menu items per ownership
- Frame: Action Menu Context=Recipe page (373:73201 Hidden, 373:73267 Published, 373:73329 Foreign; mobile 373:73234 …); Desktop Menu Open 373:77855; Mobile Menu Open 373:80767; caption 373:85125 §3
- Applies to: both
- Requirement: For the creator or an approved administrator the menu lists «Поделиться», «Изменить», the publication item («Опубликовать» or «Скрыть»), a separator, then «Удалить»; for every other user it lists only «Поделиться».
- Details: Icons (Lucide, `aria-hidden`): `link`, `pencil`, `eye` («Опубликовать») / `eye-off` («Скрыть»), `trash-2`. Rights as today (`canModifyRecipe`; presentation only). Items `role="menuitem"`, menu `role="menu"`.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`RecipeActions`), src/components/common/ActionMenu.tsx (separator)
- Acceptance: as the creator of an unpublished recipe the menuitems are «Поделиться», «Изменить», «Опубликовать», «Удалить» with a `separator` before «Удалить»; as another approved user only «Поделиться».

### UI-048 Menu container and item look
- Frame: Action Menu 373:73201 (desktop), 373:73234 (mobile); Desktop Menu Open 373:77855
- Applies to: both
- Requirement: The menu is 288 px wide, `--popover`, radius 5, padding 4, shadow `--shadow-menu`, no border; items are 32 px high on Desktop size and 44 px on Mobile size, padding 0/8, icon 16 px `--icon`, 8 px gap, label text-sm (14/20) `--popover-foreground`; «Удалить» uses `--destructive` for label and icon; the separator is 1 px `--border` with 4 px above and below.
- Details: Highlight (hover, pressed, keyboard) `--accent` fill, no ring. Disabled publication item while pending: 50 % opacity (recipe-context-menu-v2 UI-023).
- Components: EXTEND src/components/common/ActionMenu.tsx (`page` variant)
- Acceptance: at 1440 px menu width 288 and item height 32; at 375 px item height 44; «Удалить» text resolves to `--destructive`; highlight resolves to `--accent`.

### UI-049 Menu position
- Frame: Desktop Menu Open 373:77855; Mobile Menu Open 373:80767; Action Menu description
- Applies to: both
- Requirement: The menu opens 4 px below ⋯ with its right edge aligned to ⋯'s right edge, and opens above ⋯ when there is not enough room below (above the bottom bar on phone/tablet).
- Components: EXTEND src/components/common/ActionMenu.tsx
- Acceptance: at 1440 px the menu's top is 4 px below ⋯ and the right edges coincide.

### UI-050 «Поделиться»
- Frame: Action Menu description; Mobile Share Toast 373:81106 (label 373:85112); caption 373:85125 §3; owner decision 9
- Applies to: both
- Requirement: «Поделиться» opens the system share sheet with title = recipe title and URL = the canonical `<origin>/recipes/<id>` (also from `/my-recipes/<id>`) when the system share is available; otherwise it copies that URL to the clipboard and shows the toast «Ссылка скопирована» (UI-052).
- Details: Cancelling the system share does nothing (no toast, no error). The toast appears only after a successful copy. After the action the menu is closed and focus returns to ⋯.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: with `navigator.share` mocked, activating it on `/my-recipes/42` calls share with `{ title: <title>, url: '<origin>/recipes/42' }` and shows no toast; without `navigator.share`, the clipboard receives `<origin>/recipes/42` and «Ссылка скопирована» is shown.

### UI-051 Hint for a hidden recipe
- Frame: Action Menu 373:73201 (Recipe=Hidden); Mobile Menu Open 373:80767; caption 373:85125 §3
- Applies to: both
- Requirement: For an unpublished recipe, a hint «Рецепт скрыт — ссылка откроется только у вас» is shown under «Поделиться», aligned with its label, in text-xs (12/16) `--muted-foreground`, wrapping; it is the `aria-describedby` description of the «Поделиться» item and not a menu item itself.
- Components: EXTEND src/components/common/ActionMenu.tsx
- Acceptance: for `is_published: false`, the menuitem «Поделиться» has the accessible description «Рецепт скрыт — ссылка откроется только у вас»; for a published recipe there is no such text.

### UI-052 «Ссылка скопирована» toast
- Frame: Mobile Share Toast 373:81106; Toast 371:25576 (Tone=Success)
- Applies to: both
- Requirement: After a successful copy the page's existing success notice shows «Ссылка скопирована» with the success icon, at the top centre (phone/tablet: under the top bar), announced through its `role="status"` region.
- Details: Uses the existing SuccessToast surface, motion and lifetime (the 0.5.0 Toast close button and 5 s lifetime are not part of this spec).
- Components: REUSE src/components/recipes/SuccessToast.tsx
- Acceptance: after a copy, `getByRole('status')` contains «Ссылка скопирована».

### UI-053 «Изменить»
- Frame: Action Menu; owner decision 12
- Applies to: both
- Requirement: «Изменить» opens the existing edit dialog over the recipe page exactly as today (recipe-context-menu UI-011, recipe-page-v2 UI-019), with focus returning to ⋯ on close.
- Components: REUSE src/components/recipes/RecipeEditor.tsx
- Acceptance: choosing «Изменить» on `/my-recipes/<id>` lands on `/my-recipes/<id>/edit` with the dialog open; «Отмена» returns focus to «Действия с рецептом».

### UI-054 Publication item labels and outcome texts
- Frame: Action Menu 373:73201 / 373:73267; frame label 373:85103 «ошибка публикации/скрытия»; owner decision 10; recipe-card-0-5-0 UI-032/UI-033 wording
- Applies to: both
- Requirement: The publication item reads «Опубликовать» (Lucide `eye`) for an unpublished recipe and «Скрыть» (Lucide `eye-off`) for a published one; selecting it behaves as recipe-context-menu-v2 UI-022…UI-026 (no confirmation, one request, pending disabled, focus to ⋯); success toasts read «Рецепт опубликован» / «Рецепт скрыт», failure texts «Не удалось опубликовать рецепт. Попробуйте ещё раз.» / «Не удалось скрыть рецепт. Попробуйте ещё раз.».
- Details: On success the «Скрыт» badge appears/disappears (UI-017). The label «Отозвать» no longer appears on the recipe page.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: published recipe → menuitem «Скрыть» with `eye-off`; success → status «Рецепт скрыт», badge «Скрыт» shown, next menu shows «Опубликовать»; failure of hide → alert «Не удалось скрыть рецепт. Попробуйте ещё раз.».

### UI-055 Publication error notice
- Frame: Desktop Publish Error 373:78510 («Top» 373:78516); caption 373:85125 §3
- Applies to: both
- Requirement: A failed publish or hide shows a notice between the back link and the photo (16 px below the back link, 16 px above the photo), full column width: fill `--destructive-soft`, radius 12, padding 16, Lucide `circle-alert` 20 px `--destructive` (`aria-hidden`) and, 12 px after it, the failure text of UI-054 in text-sm weight 600 `--foreground`; the notice has `role="alert"`.
- Details: Lifetime and clearing as recipe-context-menu-v2 UI-025 (cleared when the next attempt starts or the page is left). The frame's bulleted list of field problems («Название — обязательное поле», …) is not part of this spec: the publication request reports no field reasons.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: with the service rejecting «Опубликовать», `getByRole('alert')` contains «Не удалось опубликовать рецепт. Попробуйте ещё раз.», is placed after the back link and before the photo/`h1`, and its background resolves to `--destructive-soft`.

### UI-056 Delete confirmation dialog look
- Frame: Desktop Delete Confirm 373:78186 (dialog 373:78487, 440 × 168); Alert Dialog 371:25908 (Tone=Destructive 371:25826 desktop, 371:25839 mobile)
- Applies to: both
- Requirement: «Удалить» opens an alert dialog: `--popover` card, radius 14, padding 24, shadow `--shadow-menu`, on `--overlay`; title «Удалить «<title>»?» text-lg (18/28) weight 600 `--popover-foreground`; text «Рецепт будет удалён, вы уверены?» text-sm `--muted-foreground` 8 px below; from 768 px: width 440, buttons in one row at the right, 8 apart, «Отмена» (outline) then «Удалить» (filled `--destructive`); below 768 px: width screen − 32, buttons full width 44 high stacked 8 apart, «Удалить» first, «Отмена» below.
- Details: `role="alertdialog"`, labelled by the title, described by the text. Initial focus on «Отмена»; Escape = «Отмена»; an outside click does not close it.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`DeleteRecipe` look and button order)
- Acceptance: at 1440 px the dialog is 440 wide with «Отмена» left of «Удалить» at the right; at 375 px 343 wide with «Удалить» above «Отмена»; initial focus is «Отмена»; clicking the overlay keeps it open.

### UI-057 Delete behaviour unchanged
- Frame: owner decisions (recipe-page-v2 UI-018); dish-detail-v2 UI-014 behaviour
- Applies to: both
- Requirement: Busy, error and success behaviour of the delete stays as today: while deleting both buttons are disabled and «Удаление…» is announced (`role="status"`), closing is blocked; failure shows «Не удалось удалить рецепт. Попробуйте ещё раз.» (`role="alert"`, text-sm `--destructive`, between text and buttons); success navigates per recipe-page-v2 UI-018 with «Успешно удалено»; cancelling returns focus to ⋯.
- Components: REUSE src/components/recipes/RecipeDetail.tsx `DeleteRecipe` logic
- Acceptance: existing delete tests (busy, error, success, focus return) pass with the new look.

### UI-058 Bottom bar presence
- Frame: Recipe Page / Tab Bar 373:73021; Mobile Default 373:79444; Tablet 373:82403; caption 373:85125 §4
- Applies to: mobile and desktop-narrow
- Requirement: Below 1280 px a `<nav aria-label="Разделы рецепта">` bar is fixed to the bottom of the viewport (on desktop-narrow across the content width right of the sidebar); from 1280 px it is not rendered.
- Details: Height 56 plus the bottom safe area. Shown only while a recipe is loaded (not in loading, error or not-found states).
- Components: NEW
- Acceptance: at 375 and 1100 px `getByRole('navigation', { name: 'Разделы рецепта' })` exists and is fixed to the bottom; at 1440 px it does not exist.

### UI-059 Bottom bar look
- Frame: Tab Bar 373:72817 (phone), 373:72885 (tablet), dark 373:72919; Tab Bar Item 373:72816
- Applies to: mobile and desktop-narrow
- Requirement: The bar has fill `--sidebar`, shadow `--shadow-bar-up`, no top line; items are 48 px high with radius 8, 4 px inset; with labels each item shows a 20 px icon and, 2 px below, a 12/16 label; icons-only items show a 24 px icon.
- Details: Inactive: icon and label `--sidebar-foreground`. Active: fill `--sidebar-hover`, icon `--primary`, label weight 600 `--foreground`; active does not change on hover or press. Hover `--sidebar-hover`, pressed `--accent-pressed`. Keyboard focus only: 2 px `--ring` ring with a 2 px gap, radius 12. Phone with 4 labelled items: widths by content plus an equal share of the rest; 3 items or icons-only: equal widths. Tablet and desktop-narrow: background full width, items inside a 720 px container centred over the content column.
- Components: NEW
- Acceptance: the bar background resolves to `--sidebar` and its shadow to `--shadow-bar-up`; the active item's background resolves to `--sidebar-hover` and its icon colour to `--primary`.

### UI-060 Bottom bar items
- Frame: Tab Bar Item 373:72816; Mobile 320 Narrow 373:82076 (label 373:85115); Mobile No Links 373:81770
- Applies to: mobile and desktop-narrow
- Requirement: Items in order: «О рецепте» (Lucide `file-text`), «Ингредиенты» (`carrot`), «Приготовление» (`chef-hat`), «Ссылки» (`link`, only when the Ссылки block exists); below 360 px viewport width the labels are hidden and each item has `aria-label` with the block name.
- Details: Each item is a link to its block (`#about`, `#ingredients`, `#cooking`, `#links`) and the whole 48 px item is the target. The active item has `aria-current="true"`. Icons `aria-hidden`.
- Components: NEW
- Acceptance: at 375 px four items with visible labels; at 320 px four items with no visible text and names «О рецепте», «Ингредиенты», «Приготовление», «Ссылки»; without links three items.

### UI-061 Active section
- Frame: Tab Bar description (scroll-spy); caption 373:85125 §4; owner decision 7
- Applies to: mobile and desktop-narrow
- Requirement: One computed active section drives both the bottom bar and the top bar: the last of «Ингредиенты», «Приготовление», «Ссылки» whose block start has reached the reference line, or «О рецепте» when none has.
- Details: Reference line: the bottom edge of the 56 px top bar (56 px from the viewport top) on phone and tablet; the viewport top (0 px) on desktop-narrow (no top bar). Block starts: «Ингредиенты» = top edge of the ingredients panel; «Приготовление» = top of its block (heading); «Ссылки» = top of its block. «Тип блюда» and groups belong to «Приготовление»; the description and «Перед началом» belong to «О рецепте». (The component's 88 px line and 72 px target are replaced by owner decision 7.)
- Components: NEW
- Acceptance: at 375 px, scrolling until the ingredients panel's top passes y = 56 makes «Ингредиенты» `aria-current="true"`; scrolling back above it makes «О рецепте» current.

### UI-062 Bottom bar activation
- Frame: Tab Bar description; caption 373:85125 §4; owner decision 7
- Applies to: mobile and desktop-narrow
- Requirement: Activating an item (also the already active one) scrolls so that its block start sits exactly at the reference line of UI-061 (for «О рецепте»: the page top, `scrollY = 0`) and moves focus to the block's heading (`h2`; the `h1` for «О рецепте») without an extra scroll and without a visible outline.
- Details: Smooth scroll; instant with reduced motion. Same mechanism as top-bar-title-scroll UI-005/UI-007/UI-008.
- Components: NEW
- Acceptance: at 375 px activating «Приготовление» ends with that block's top at y = 56 and `document.activeElement` the `h2` «Приготовление»; activating it again after scrolling inside the block scrolls back to the same position; «О рецепте» ends at `scrollY = 0` with the `h1` focused.

### UI-063 Bottom bar hidden while overlays are open
- Frame: Mobile Menu Open 373:80767 (label 373:85111); caption 373:85125 §3
- Applies to: mobile and desktop-narrow
- Requirement: While the ⋯ menu, the ☰ sheet or any dialog (delete confirmation, edit dialog) is open, the bottom bar is not shown; it returns when they close.
- Components: NEW
- Acceptance: opening ⋯ at 375 px removes the «Разделы рецепта» navigation from view; closing the menu shows it again.

### UI-064 Top bar shows the active section heading
- Frame: Top Bar Scrolled=Yes (mobile-top-bar-sheet); owner decision 7 (supersedes the recipe name shown in Mobile Ingredients 373:79771, Cooking 373:80100, Tablet 373:82403)
- Applies to: mobile (phone, tablet)
- Requirement: On the recipe page the top bar title shows the heading text of the active section («Ингредиенты», «Приготовление» or «Ссылки») when one of them is active; when «О рецепте» is active it follows the existing rule (logo until the `h1` passes the bar, then the recipe name).
- Details: Look unchanged (17/24, weight 600, one line, ellipsis). The title button's name follows top-bar-title-scroll UI-004: «Наверх: «Ингредиенты»». Other pages keep mobile-top-bar-sheet UI-009.
- Components: EXTEND src/components/common/MobileTopBar.tsx
- Acceptance: at 375 px with «Ингредиенты» active the bar shows «Ингредиенты» and has a button named «Наверх: «Ингредиенты»»; scrolled between the `h1` and the ingredients panel the bar shows the recipe name.

### UI-065 Top bar title activation on the recipe page
- Frame: owner decision 7; top-bar-title-scroll UI-005, UI-008
- Applies to: mobile (phone, tablet)
- Requirement: Activating the top bar title scrolls the shown heading's block start to the bottom of the bar (recipe name → page top) and focuses that heading without extra scroll and without visible outline, exactly as UI-062.
- Components: EXTEND src/components/common/MobileTopBar.tsx
- Acceptance: with «Приготовление» shown, activating the title ends with the cooking block's top at y = 56 and focus on its `h2`.

### UI-066 «Наверх» look and position
- Frame: Recipe Page / Scroll Top Button 373:71157 (373:71131 … 373:71153); Mobile Cooking 373:80100; Desktop Scrolled 373:77555
- Applies to: both
- Requirement: «Наверх» is a 48 × 48 circle, fill `--primary`, Lucide `arrow-up` 20 px `--primary-foreground`, shadow `--shadow-menu` in light theme and none in dark; below 1280 px it sits 16 px from the right edge and 16 px above the bottom bar; from 1280 px 32 px from the right and bottom edges of the viewport.
- Details: Hover and pressed `--primary-hover`; keyboard focus only ring. `aria-label="Наверх"`; icon `aria-hidden`.
- Components: NEW
- Acceptance: at 1440 × 910 after scrolling, the button's box is x 1360…1408, y 830…878; at 375 px its bottom is 16 px above the bar.

### UI-067 «Наверх» visibility and behaviour
- Frame: Scroll Top Button description; caption 373:85125 §4
- Applies to: both
- Requirement: «Наверх» appears once the page is scrolled by more than one viewport height and disappears again at or below that; activating it scrolls to the page top (smooth; instant with reduced motion) and moves focus to the `h1` without visible outline.
- Components: NEW
- Acceptance: at scroll 0 there is no button «Наверх»; after scrolling 1.1 × viewport height it exists; activating it ends at `scrollY = 0` with the `h1` focused.

### UI-068 Loading state
- Frame: Desktop Loading 373:79125 (label 373:85104); Skeleton 371:26569
- Applies to: both
- Requirement: While the recipe loads, the page shows the back link (UI-008/UI-009) and a skeleton of the page: photo block (UI-010 size), title line, facts line, author row (avatar square, name line, two button squares) and text lines, all `--muted` with radius 5 and no shimmer; the skeleton region has `role="status"`, `aria-busy="true"` and a visually hidden «Загрузка…»; placeholders are `aria-hidden`.
- Details: The page `h1` is visually hidden with the text «Загрузка рецепта» (keeps recipe-page UI-012 initial focus). No ⋯, no bottom bar, no «Наверх».
- Components: NEW
- Acceptance: during loading `getByRole('status')` has `aria-busy="true"` and contains «Загрузка…»; the `h1` text is «Загрузка рецепта»; the link «Мои рецепты»/«Все рецепты» is present.

### UI-069 Load error state
- Frame: Desktop Load Error 373:79248 (label 373:85105); caption 373:85125 «Состояния»
- Applies to: both
- Requirement: When loading fails, the page shows the back link and, centred in the column, Lucide `circle-alert` 20 px `--destructive`, the `h1` «Не удалось загрузить данные» (text-base 16/24, weight 600, `--foreground`), the text «Попробуйте ещё раз.» (text-sm `--muted-foreground`), and an outline button «Повторить» with Lucide `refresh-cw` 16 px that reloads the recipe.
- Details: The error block has `role="alert"`. Spacing: icon → title 8, title → text 4, text → button 16. No ⋯, no bottom bar.
- Components: EXTEND src/components/recipes/recipe-ui.tsx `ReadError` (or NEW page variant)
- Acceptance: a rejected read shows `h1` «Не удалось загрузить данные», an alert and the button «Повторить»; clicking it calls the read again.

### UI-070 Not found / no access state
- Frame: Desktop Not Found 373:79347 (label 373:85106); caption 373:85125 «Состояния»
- Applies to: both
- Requirement: When the recipe does not exist or the user may not read it, the page shows the back link and, centred, the `h1` «Рецепт не найден» (text-base, weight 600), the text «Возможно, его удалили или ссылка устарела.» (text-sm `--muted-foreground`), and a primary button «К списку рецептов» that goes to the same-scope list with the recipe-page-v2 UI-017 rule.
- Details: Spacing: title → text 4, text → button 16. No ⋯, no bottom bar.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: a read returning nothing shows `h1` «Рецепт не найден», the text above, and «К списку рецептов» leading to `/my-recipes` from `/my-recipes/<id>`.

### UI-071 Heading structure and landmarks
- Frame: all page frames; Section Heading, Ingredient Group Title descriptions
- Applies to: both
- Requirement: The page has one `h1` (recipe name or state title), `h2` for «Ингредиенты», «Приготовление», «Ссылки», and `h3` for named ingredient groups; ingredient rows and steps are lists (`ul`/`ol`); each block is a `section` labelled by its heading; the «О рецепте» part has id `about` and the blocks ids `ingredients`, `cooking`, `links`.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: heading levels in DOM order are h1, h2, h3…, h2, h2; `getByRole('region', { name: 'Ингредиенты' })` exists.

### UI-072 Focus order
- Frame: layout of Desktop Default 373:76483 and Mobile Default 373:79444
- Applies to: both
- Requirement: Tab order on a loaded page: back link, ♥, ⋯, description links and task checkboxes, servings «−», value, «+», «Вернуть» (when shown), ingredient rows, step controls (checkbox rows; done-step toggle then «Показать»/«Скрыть»), links, then the bottom bar items (when shown), then «Наверх» (when shown).
- Details: The `h1` and `h2` are focusable by script only. Desktop-wide follows the same DOM order (left column before right column).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: starting from the focused `h1`, successive Tab presses visit the elements in the stated order on a recipe with every block.

### UI-073 Keyboard support
- Frame: component descriptions (Ingredient Check Row, Step, Stepper, Action Menu, Alert Dialog)
- Applies to: both
- Requirement: All interactive elements work with the keyboard: Space toggles ingredient and step checkboxes, Enter/Space activate buttons and links, arrow keys change the servings value, the ⋯ menu follows recipe-context-menu UI-013, the dialog traps focus and Escape cancels it; Escape on the page itself does nothing.
- Components: NEW / REUSE as listed in the referenced IDs
- Acceptance: a keyboard-only run can check an ingredient, mark and unmark a step, change servings, open ⋯ and share, and open/cancel the delete dialog.

### UI-074 Live regions and announcements
- Frame: Section Heading, Toast, Skeleton descriptions; recipe-context-menu-v2 UI-024/UI-025
- Applies to: both
- Requirement: Counter changes are announced politely (UI-021); success notices («Ссылка скопирована», «Рецепт опубликован», «Рецепт скрыт», «Успешно сохранено») through the `role="status"` region; the publication error notice and the load error through `role="alert"`; loading through the busy `role="status"` region.
- Components: REUSE src/components/recipes/SuccessToast.tsx; NEW counters
- Acceptance: each listed message is found in the stated role after its trigger.

### UI-075 Reduced motion
- Frame: Step and Scroll Top Button descriptions; top-bar-title-scroll UI-007
- Applies to: both
- Requirement: With `prefers-reduced-motion: reduce` the step collapse is instant and all programmatic scrolls (bottom bar, top bar title, «Наверх») are instant; otherwise the collapse takes 150 ms and the scrolls are smooth.
- Components: NEW
- Acceptance: with reduced motion, scroll calls are made without `behavior: 'smooth'` and the collapsed step has no transition.

### UI-076 Themes and tokens
- Frame: dark frames 373:82736, Desktop Dark Scrolled, 373:84112, 373:84439, 373:84771; dark component variants
- Applies to: both
- Requirement: Every colour of the page uses the semantic tokens of the mapping table below, so light and dark render as the frames; no hex or palette classes.
- Details: Dark values come from `.dark` in src/index.css (verified against the dark Step, Author Row and Tab Bar variants). Shadows: `--shadow-menu` (menu, dialog, light «Наверх»), `--shadow-bar-up` (bottom bar); dark «Наверх» has no shadow.
- Components: REUSE src/index.css tokens
- Acceptance: no hex or palette colour classes in the changed markup; in dark theme the ingredients panel resolves to #24211D, the current step number to #7BC076, the checked mark circle to #2D432E.

### UI-077 Out of release
- Frame: caption 373:85125 §5
- Applies to: both
- Requirement: The page has no cooking mode, no «вернуться к текущему шагу» control, no «Перейти к приготовлению» button and no step timer.
- Components: none
- Acceptance: none of these texts or controls exist on the page.

## Design-to-token mapping

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #F9F4EB / #1E1C19 page background | --background | MAPPED |
| #2F2A22 / #F2ECE2 title, headings, names, amounts, step text, icon-button icons | --foreground | MAPPED |
| #675F53 / #A89D8C back link, facts text, counters, notes, «по вкусу», checked names, «Автор», labels, hints | --muted-foreground | MAPPED |
| #857B6D / #A89D8C meta icons, menu icons, link icons, «Скрыт» icon, placeholder icon | --icon | MAPPED |
| #857B6D outline-button border, stepper border, unchecked round check ring | --input | MAPPED |
| #FFFCF7 / #27241F icon-button fill, stepper fill, unchecked check fill | --card | MAPPED |
| #FFFCF7 / #2F2B26 menu, dialog | --popover / --popover-foreground | MAPPED |
| #F4EEE3 / #24211D ingredients panel, current step block, bottom bar | --sidebar | MAPPED |
| #4F483E / #F2ECE2 bottom bar inactive icon and label | --sidebar-foreground | MAPPED |
| #4F483E / #F2ECE2 «Показать» / «Скрыть» | --secondary-foreground | MAPPED |
| #ECE4D5 / #3A352E row hover, active tab fill, back link and icon-button hover | --sidebar-hover | MAPPED |
| #E4DACA / #443E36 pressed states, empty difficulty dot | --accent-pressed | MAPPED |
| #F4EEE3 / #3A352E menu item highlight | --accent | MAPPED |
| #E4EED3 / #2D432E checked round check circle, avatar | --sidebar-active-item | MAPPED |
| #21852B / #7BC076 check marks, current number circle, current check ring, active tab icon, «Вернуть», «Наверх», focus ring | --primary / --ring | MAPPED |
| #FFFCF7 / #1E1C19 current number digits, «Наверх» icon | --primary-foreground | MAPPED |
| --primary-hover link hover, «Наверх» hover | --primary-hover | MAPPED |
| #F1E7D5 / #2F2B26 photo placeholder, next-step number circle, chips, «Скрыт» badge, «необязательно», skeleton | --muted | MAPPED |
| #EBE0CE / #36322C stepper button hover | --secondary | MAPPED |
| #EBE0CE / #36322C menu separator | --border | MAPPED |
| #B7811A medium difficulty dots | --warning | MAPPED |
| #C03C1F / #F4896B «Удалить», notice icon, load-error icon, ♥ on, hard difficulty dots | --destructive | MAPPED |
| #FBEAE4 / #44241F publication error notice fill | --destructive-soft | MAPPED |
| menu / dialog shadow | --shadow-menu | MAPPED |
| bottom bar shadow (alpha 0.12 / 0.10) | --shadow-bar-up | MAPPED |
| overlay behind the dialog | --overlay | MAPPED |
| radius 5 (controls, menu, badge, chips, skeleton) | --radius-control | MAPPED |
| radius 14 (photo, dialog) | --radius (rounded-lg) | MAPPED |
| radius 12 (panel, current step, notice), 8 (rows, tabs), 10 (avatar) | local values | MAPPED (local) |

No UNMAPPED colours.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Read data for the page | Cooking time (nullable), servings (default 1), difficulty (default medium), author username (null if deleted), ordered steps {title (may be empty), body}, ordered ingredient groups {name (may be empty)}, per ingredient group, note, is_optional, is_to_taste, nullable quantity/unit; missing time «--:--» | 2026-12-24 |
| Author row | Username from profile, avatar = first letter; deleted author → no author block, «Скрыт», ♥, ⋯ stay | 2026-12-24 |
| Empty states | No steps → heading + «Шаги не добавлены», no counter; no ingredients → «Ингредиенты не добавлены», no counter, no stepper; no description → hidden; no dish types / groups → line hidden (groups creator only); no links → block and tab absent; tabs «Ингредиенты» and «Приготовление» always present | 2026-12-24 |
| «Перед началом» | Ordinary Markdown task list of the description, as today (CheckableRecipeMarkdown) | 2026-12-24 |
| Check storage | Ingredients and steps stored separately per recipe in localStorage with a list fingerprint; changed list starts fresh; servings do not reset; no storage → memory until leaving | 2026-12-24 |
| Servings stepper | 1–100; amount = original × N / servings, existing formatter, units unchanged; «по вкусу» and empty unchanged; «в рецепте N · Вернуть»; not persisted | 2026-12-24 |
| Active section | Shared by top bar and bottom bar: last section whose block start reached the 56 px top bar bottom; headings only «Ингредиенты», «Приготовление», «Ссылки»; tap scrolls block start below the top bar and focuses the heading (no scroll, no outline, #145 mechanism); re-tap also scrolls; «О рецепте» → page top | 2026-12-24 |
| Sticky ingredients column | Sticky only while it fits the viewport; otherwise scrolls with the page, no inner scroll | 2026-12-24 |
| «Поделиться» | Canonical `/recipes/:id` (also from `/my-recipes/:id`), title = recipe title; system share if available, else copy + «Ссылка скопирована»; hint for a hidden recipe per caption | 2026-12-24 |
| Publication labels | «Опубликовать» / «Скрыть» on the recipe page; card menu out of scope | 2026-12-24 |
| ♥ | Mock, behaves exactly like the card's mock favourite | 2026-12-24 |
| «Изменить» and out-of-release items | Existing edit dialog; cooking mode, «вернуться к текущему шагу», «Перейти к приготовлению», timer out of release | 2026-12-24 |
| Back link label | «← Мои рецепты» / «← Все рецепты» by scope (architect brief) | 2026-12-24 |
| Counter in the zero state | Caption 373:85125 §1 (authoritative for behaviour): «Отмечено 0 из M» / «Выполнено 0 из M» instead of the component's «N ингредиентов» / «N шагов» | 2026-12-21 |
| Layout at 1024–1279 | One column with sidebar, bottom bar and floating «Наверх» (Tab Bar, Scroll Top Button and Step component descriptions); reference line = viewport top since there is no top bar | 2026-12-24 (derived from the design) |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-page-0-5-0-v2.md` that states what it supersedes.
