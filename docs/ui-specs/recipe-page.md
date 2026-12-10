# UI spec: Recipe page (recipe detail as a page block)

Status: FROZEN
Version: 1
Date: 2026-12-10
Task: GitHub issue #70 "(feat) Redesign recipe modal to page"
Source: Figma Desktop Bridge (figma-console-mcp), read-only. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section: "Dish Detail V3 — Страница блюда" (163:12068, 3142x2566). Component variant read: "Layout=Wide, Publication=Draft" (163:12069, 720x561). Frames inside the section have no node ids available, so they are given by their position inside the section: Desktop 1792x910 with sidebar at (88,88); Tablet 768x1024 with app top bar at (1928,88); Mobile 390x844 with app top bar at (2744,88); Tablet menu-open at (1320,1160); Mobile menu-open at (2136,1160). Read route: the REST-backed structure tools (`figma_get_file_data`, `figma_get_component`, `figma_get_component_for_development`) were unavailable because FIGMA_ACCESS_TOKEN is not configured; geometry and colors were taken from plugin `exportAsync` PNG/SVG exports of the section and of 163:12069. Version/last modified: unknown.

## Scope

Covers turning the recipe detail at `/recipes/:id` and `/my-recipes/:id` from a modal dialog into a page block inside the app's content container, on mobile and desktop: container, width, frame, scrolling, the "Назад" control, navigation (back, after delete, edit dialog over the page), success notices, focus and heading structure, and the loading/error/not-found states inside the page.

The card's own content and styling stay exactly as defined in `docs/ui-specs/dish-detail-v2.md` and as implemented in `src/components/recipes/RecipeDetail.tsx` (header with "Назад" and title, Описание, Группы, Категории, Ингредиенты, Ссылки, action bar with "Удалить" and "Редактировать", delete confirmation). This spec supersedes only these dish-detail-v2 IDs, and only in the points named: UI-001 (desktop dialog container), UI-002 (mobile full-viewport dialog), UI-005 (fixed header and action bar with inner scroll), UI-017 (dialog semantics, focus trap, Escape).

Does not cover: the create and edit dialogs themselves (unchanged; `docs/ui-specs/create-dish-v2*.md`), the recipe list, the sidebar and app top bar, and everything listed under "Out of scope differences".

Platforms: "mobile" means viewport below `sm` (640px); "desktop" means `sm` (640px) and wider, including the tablet frame. The app top bar and sidebar keep their existing `lg` switch.

## Requirements

### UI-001 Recipe detail is a page block, not a dialog
- Frame: Desktop (88,88), Tablet (1928,88), Mobile (2744,88) in 163:12068
- Applies to: both
- Requirement: At `/recipes/:id` and `/my-recipes/:id` the recipe detail is rendered in the page flow inside the app's main content area, not as a modal dialog.
- Details: No scrim/overlay, no dialog role, no `aria-modal`, no focus trap. The app sidebar (desktop `lg`) and app top bar (below `lg`) stay visible and usable. Page background behind the block is `--background` (#F8F5EF). Block surface stays `--card` (#FFFCF7).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx: replace the Dialog container with a page container; EXTEND src/pages/recipes/RecipesPage.tsx: render the detail as the page content
- Acceptance: On `/recipes/:id` there is no element with role `dialog` and no overlay; sidebar/top-bar navigation links are reachable with Tab and clickable while the recipe is shown.

### UI-002 Desktop block width and frame
- Frame: Desktop (88,88), Tablet (1928,88), component 163:12069
- Applies to: desktop
- Requirement: From `sm`, the block is stretched to the full width of the content container, with a 24px radius, a 1px border and no shadow, and its height hugs its content.
- Details: Content container = the app `main` element's content box (`max-w-6xl`, padding `sm:p-8 lg:p-10 xl:p-12`), the same width the recipe list uses. No 720px maximum (owner decision; the mockup's centred 720px card is overridden). Radius 24 (`rounded-3xl`), stroke 1px `--border` (#E9E1D5), fill `--card`. No drop shadow (mockup page card has none) and no viewport-bounded maximum height. Mockup offsets 48px (desktop) / 32px (tablet) match the existing `main` padding, which is kept.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (container classes; `recipeDialogContentClass` in src/components/recipes/recipe-dialog.ts stays for the editor)
- Acceptance: At 1440px and 768px viewports the block's left and right edges coincide with the content container's edges; the block has rounded corners, a border, no shadow; a short recipe produces a short block (no empty stretch to viewport height).

### UI-003 Mobile block fills the page below the app top bar
- Frame: Mobile (2744,88)
- Applies to: mobile
- Requirement: Below `sm`, the block spans the full viewport width edge to edge directly below the app top bar, without outer radius or border, and fills at least the remaining viewport height.
- Details: The app top bar (logo, menu button) stays visible above the block (owner decision). The `main` padding does not apply around the block below `sm`. Inner paddings stay as dish-detail-v2 (20px sides). The mockup's 16px side margins and rounded card are overridden by the owner decision.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx, EXTEND src/pages/recipes/RecipesPage.tsx (no outer padding for the detail page below `sm`)
- Acceptance: At 390px wide the app top bar is visible and the block touches both screen edges with square corners and no border; with a short recipe the card surface reaches the bottom of the viewport.

### UI-004 The list is not shown on the recipe page
- Frame: Desktop (88,88), Tablet (1928,88), Mobile (2744,88)
- Applies to: both
- Requirement: While a recipe page is shown, the recipe list and its page heading ("Все рецепты" / "Мои рецепты"), empty state and list errors are not rendered; only the recipe block is.
- Details: Applies to `/recipes/:id`, `/my-recipes/:id` and their `/edit` routes (the page stays behind the edit dialog, UI-009).
- Components: EXTEND src/pages/recipes/RecipesPage.tsx
- Acceptance: On `/recipes/:id` no recipe cards and no list `h1` are in the document.

### UI-005 "Назад" control
- Frame: component 163:12069 (header row 672x42 at padding 24/16), all page frames
- Applies to: both
- Requirement: The block header starts with the existing "Назад" control at the top left, above the title, unchanged in look.
- Details: Label exactly "Назад"; icon lucide `ChevronLeft`, 16px, aria-hidden, `--foreground` (#302B25); text 13/22 medium, `--foreground`; 8px gap icon to label; icon edge aligned with the title's left edge; title 8px below. Hit area at least 44px high. States: existing Button ghost hover and the global focus ring. This control replaces the modal's closing role; the dialog never had a separate X control, and none is added.
- Components: REUSE src/components/recipes/RecipeDetail.tsx back button (dish-detail-v2 UI-003)
- Acceptance: The header shows "Назад" with a chevron at the top left; no close (X) control exists anywhere in the block.

### UI-006 "Назад" returns to the list of the same scope
- Frame: Desktop (88,88)
- Applies to: both
- Requirement: Activating "Назад" (click, Enter, Space) navigates to the list of the same scope: `/recipes/:id` to `/recipes`, `/my-recipes/:id` to `/my-recipes`.
- Details: Navigation goes to the list path, not browser history back. Escape on the recipe page does nothing (UI-012).
- Components: REUSE existing navigation in src/components/recipes/RecipeDetail.tsx (`recipeScopes[scope].path`)
- Acceptance: From `/my-recipes/<id>` "Назад" lands on `/my-recipes`; from `/recipes/<id>` on `/recipes`.

### UI-007 Page scrolling and sticky action bar
- Frame: Desktop (88,88), Mobile (2744,88)
- Applies to: both
- Requirement: The block has no inner scroll area; the page scrolls as a whole, the header ("Назад", title) scrolls away with the content, and the action bar sticks to the bottom of the viewport until the end of the block is reached, where it rests at the block's bottom.
- Details: Action bar keeps its dish-detail-v2 look (UI-011..UI-013): top border 1px `--border`, fill `--card`, "Удалить" left, "Редактировать" right, paddings 16 top / 24 bottom, sides 24 desktop / 20 mobile; shown only to users who may modify the recipe. When the bar is at the block's end on desktop it sits inside the rounded frame (bottom corners follow the 24px radius).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`ScrollBody`, action bar container)
- Acceptance: With a long recipe, scrolling the page moves the title out of view while "Удалить"/"Редактировать" stay visible at the viewport bottom; scrolled to the end, the bar sits at the block's bottom edge. With a short recipe the bar is at the block's bottom without a gap.

### UI-008 Delete returns to the same-scope list
- Frame: not designed; owner decision
- Applies to: both
- Requirement: After a successful delete from the recipe page the user is taken to the list of the same scope, the list is refreshed, and the notice "Успешно удалено" is shown over the list.
- Details: Delete confirmation dialog, its texts, busy and error behaviour are unchanged (dish-detail-v2 UI-014); it stays a modal over the page.
- Components: REUSE src/components/recipes/RecipeDetail.tsx (`DeleteRecipe`), src/components/recipes/SuccessToast.tsx
- Acceptance: Deleting from `/my-recipes/<id>` lands on `/my-recipes` without the deleted recipe and shows "Успешно удалено".

### UI-009 Edit dialog opens over the recipe page
- Frame: not designed; owner decision
- Applies to: both
- Requirement: `/recipes/:id/edit` and `/my-recipes/:id/edit` show the existing edit dialog over the recipe page of that recipe; cancelling, Escape or saving returns to `/recipes/:id` or `/my-recipes/:id` respectively.
- Details: The recipe page (UI-001..UI-007) is rendered behind the dialog, also when the edit URL is opened directly. After closing, the recipe page shows the current (saved) data. On close, focus returns to "Редактировать" when it is present. The edit dialog's own design and behaviour are unchanged.
- Components: REUSE src/components/recipes/RecipeEditor.tsx; EXTEND src/pages/recipes/RecipesPage.tsx (render the recipe page behind the editor for edit routes)
- Acceptance: Opening `/recipes/<id>/edit` directly shows the dialog with the recipe page (not the list) behind it; "Отмена" lands on `/recipes/<id>` with focus on "Редактировать"; after saving the page shows the edited title.

### UI-010 Save notice over the recipe page
- Frame: not designed; owner decision
- Applies to: both
- Requirement: After saving an edit, the notice "Успешно сохранено" is shown over the recipe page (not the list).
- Details: Same SuccessToast look and behaviour as today; only the place where it appears changes.
- Components: REUSE src/components/recipes/SuccessToast.tsx
- Acceptance: Saving at `/recipes/<id>/edit` ends at `/recipes/<id>` with "Успешно сохранено" announced and visible.

### UI-011 Create stays over the list
- Frame: not designed; owner decision
- Applies to: both
- Requirement: `/recipes/new` and `/my-recipes/new` keep opening the create dialog over the list of that scope; after creation the user returns to that list with "Успешно создано".
- Details: Unchanged current behaviour (create-dish-v2).
- Components: REUSE src/components/recipes/RecipeEditor.tsx, src/pages/recipes/RecipesPage.tsx
- Acceptance: `/my-recipes/new` shows the list behind the dialog; creating returns to `/my-recipes` with "Успешно создано".

### UI-012 Focus, keyboard and headings
- Frame: all page frames
- Applies to: both
- Requirement: Opening a recipe page moves focus to the recipe title, which is the page's `h1`; section headings are `h2`; there is no focus trap and Escape does nothing; returning via "Назад" focuses the list card the recipe was opened from, or the list `h1` when that card is not present.
- Details: The title stays visually as dish-detail-v2 UI-004 (serif 28/36 bold) and is programmatically focusable but not in the Tab order. Section headings ("Описание", "Группы", "Категории", "Ингредиенты", "Ссылки") keep their current look; sections keep their `aria-label`s. Tab order: "Назад", content links, "Удалить", "Редактировать". Global `:focus-visible` ring.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (heading levels, initial focus), EXTEND src/pages/recipes/RecipesPage.tsx (focus on return)
- Acceptance: After clicking a card, `document.activeElement` is the `h1` with the recipe title; heading levels are h1 then h2; pressing Escape keeps the URL; after "Назад" focus is on the originating card.

### UI-013 Returning to the list starts at the top
- Frame: not designed; owner decision
- Applies to: both
- Requirement: Returning to the list (via "Назад" or after delete) does not need to restore the previous list scroll position.
- Details: Scroll restoration is out of scope; focus rule of UI-012 still applies.
- Components: none
- Acceptance: No test or reviewer finding requires the previous scroll offset.

### UI-014 Loading, error and not-found states inside the page block
- Frame: not designed; owner decision
- Applies to: both
- Requirement: Loading, error and not-found states are shown inside the page block with the same texts and behaviour as dish-detail-v2 UI-015, with "Назад" available and the state title as the page `h1`.
- Details: Loading: title "Загрузка рецепта", body "Загрузка рецепта…" (role status). Error: title "Ошибка загрузки рецепта", body "Не удалось загрузить данные. Попробуйте ещё раз." (role alert) and outlined "Повторить" that retries. Not found: title "Просмотр рецепта", body "Рецепт не найден". No action bar in these states. Block container rules UI-002/UI-003 apply.
- Components: REUSE src/components/recipes/RecipeDetail.tsx, `ReadError` in src/components/recipes/recipe-ui.tsx
- Acceptance: Each state shows exactly these texts as a page (no dialog), `h1` holds the state title, "Назад" leads to the same-scope list, "Повторить" reloads.

### UI-015 Sidebar active item on the recipe page
- Frame: Desktop (88,88) (list item active while the recipe is shown)
- Applies to: both
- Requirement: While a recipe page or its edit dialog is shown, the navigation item of its scope ("Все рецепты" for `/recipes/...`, "Мои рецепты" for `/my-recipes/...`) is marked active.
- Details: Matches the existing active rule in src/components/common/AppShell.tsx; must not regress.
- Components: REUSE src/components/common/AppShell.tsx
- Acceptance: On `/my-recipes/<id>` the "Мои рецепты" link has `aria-current="page"`.

### UI-016 Tokens and dark theme
- Frame: all page frames (light only)
- Applies to: both
- Requirement: The page container uses only semantic tokens, so the page works in the existing dark theme.
- Details: `--background` page, `--card` block and action bar, `--border` stroke and action bar top border; no hex or palette classes.
- Components: REUSE tokens in src/index.css
- Acceptance: No hardcoded colours in the changed markup; page readable in dark theme.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #F8F5EF (page background) | --background | MAPPED |
| #FFFCF7 (block surface) | --card | MAPPED |
| #E9E1D5 (block stroke, action bar top border) | --border | MAPPED |
| #302B25 ("Назад" icon and label, title) | --foreground | MAPPED |
| #6D6559 (muted text in the block) | --muted-foreground | MAPPED |
| Radius 24 (block) | `rounded-3xl` (as in the current dialog) | MAPPED (no radius token; existing class) |
| Page offsets 48 / 32 px | existing `main` padding `xl:p-12` / `sm:p-8` | MAPPED |

## Out of scope differences
These differences between the mockup and the current code are not requirements of this spec.
- "…" menu: 42x42 bordered icon button (radius 5) at the top right of the card header, with a dropdown "Изменить" (pencil), "Опубликовать" / "Отозвать" (globe / globe-off), "Удалить" (trash, destructive), item hover states and a menu shadow (dy 4, blur 8, #302B25 at 13%).
- The mockup has no bottom action bar; "Удалить" / "Редактировать" move into the menu.
- Publication variants (Publication=Draft / Published) and recipe publishing.
- Ingredient amount split into two right-aligned columns (quantity | unit, e.g. "250" | "гр") instead of one "250 гр" string.
- Desktop card centred at 720px wide (overridden: block stretches to the container, UI-002).
- Mobile card with 16px side margins, 24px top gap, radius and border (overridden: edge to edge, UI-003).
- Copy in the mockup sidebar: "Все блюда" (current "Все рецепты"), "Случайное блюдо" (current "Случайный рецепт"), "Главная" item.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Scope of the change | Only the recipe detail becomes a page block; create and edit stay dialogs; card design unchanged. | 2026-12-10 |
| URLs and navigation | Scoped URLs /recipes/:id and /my-recipes/:id; "Назад" and after-delete go to the same-scope list; edit dialog over the recipe page, close/save return to it; create stays over the list. | 2026-12-10 |
| Block width | Stretched to the content container width (no 720px max); full page below `sm`. | 2026-12-10 |
| 1 Mobile: app top bar | App top bar stays visible; block edge to edge below it, no radius/border, fills remaining height (UI-003). | 2026-12-10 |
| 2 Scrolling and action bar | Page scrolls; header scrolls away; action bar sticky to the viewport bottom until the block end (UI-007). | 2026-12-10 |
| 3 Desktop frame | Radius 24 and border kept; no shadow, no scrim; height hugs content (UI-002). | 2026-12-10 |
| 4 Focus and headings | Focus to title `h1`, sections `h2`, no trap, Escape does nothing, focus back to the originating card (UI-012). | 2026-12-10 |
| 5 List scroll position | Starts at top; scroll restore out of scope (UI-013). | 2026-12-10 |
| 6 Notices | "Успешно сохранено" over the recipe page; delete and create notices over the list (UI-008, UI-010, UI-011). | 2026-12-10 |
| 7 Edit dialog | Over the recipe page, focus back to "Редактировать", direct /edit renders the page behind (UI-009). | 2026-12-10 |
| 8 Loading/error/not found | Same texts inside the block, "Назад" available, title as `h1` (UI-014). | 2026-12-10 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-page-v2.md` that states what it supersedes.
