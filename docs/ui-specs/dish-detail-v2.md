# UI spec: Dish Detail V2 (recipe detail)

Status: FROZEN
Version: 1
Date: 2026-12-09
Task: GitHub issue #46 (issue text not available to the analyst; scope = Figma design + owner decisions below)
Source: Figma Desktop Bridge. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2" (42:194). Section: "Dish Detail V2" (136:9692, 1222x761). Components: V2 / Dish Detail / Modal component set (136:9784) with variants Layout=Wide (136:9702, 720 wide) and Layout=Compact (136:9743, 358 wide); Back (136:9693); Category (136:9697); Ingredient Row (136:9699). Sub-frames: Dialog header (136:9703), Scrollable detail content (136:9709), Sticky action bar (136:9738). Measurements were read read-only through the Bridge by the coordinator (file `dish-detail-v2-measurements.md`); colors are resolved hex, variable bindings were not read. Version/last modified: unknown.

## Scope

Covers the recipe detail view at `/recipes/:id` (filled state): header (back, title), scrolling content (description, categories, ingredients with amounts, links) and the fixed action bar (delete, edit), in the Wide layout (desktop) and the Compact layout (mobile). Also covers the loading, error, not-found, empty-section and delete-confirmation states, which the design does not show; per owner decision they keep the current behaviour and copy of `src/components/recipes/RecipeDetail.tsx`, restyled to V2.

Does not cover: the recipe list, the recipe editor/form, the sidebar/navigation, dark-theme-specific pixel design (dark values follow the existing tokens), the data/service contract itself (see UI-016).

Platform split (owner decision 3): desktop = centered dialog (Wide layout); mobile = full page (Compact layout). The breakpoint is the existing `sm` (640px) used by the current `RecipeDetail` dialog: below 640px is mobile/Compact, 640px and above is desktop/Wide (confirmed by the owner). (The app shell's sidebar switches at `lg`; the detail view does not depend on it.)

## Requirements

### UI-001 Desktop container (Wide)
- Frame: Modal / Layout=Wide (136:9702)
- Applies to: desktop
- Requirement: At 640px and wider the recipe detail is a modal dialog centered in the content area, 720px wide at the design size, with rounded corners and a 1px border.
- Details: Design: width 720, height hugs content, radius 24, fill #fffcf7, stroke 1px #e9e1d5, soft drop shadow (shadow values not measured; the existing dialog shadow is kept). The overlay behind it keeps the existing scrim. Maximum height is bounded by the viewport; content scrolls inside (UI-005). Width (owner-confirmed OP-2): 720px maximum; when the content area is narrower than 752px the dialog is narrower, keeping a 16px margin on each side. This replaces the current 60%-of-content-width rule.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx: restyle the Dialog.Content (radius, padding moved into sections, fixed header/footer)
- Acceptance: At viewport >= 640px the dialog is centered, bordered, rounded and overlays the recipe list, at most 720px wide with at least 16px side margins; the page behind is not scrollable via the dialog.

### UI-002 Mobile container (Compact)
- Frame: Modal / Layout=Compact (136:9743)
- Applies to: mobile
- Requirement: Below 640px the recipe detail is a full-page view (fills the viewport width and height), using the Compact layout.
- Details: Design frame is 358 wide with radius 24 and a 1px border; as a full page the outer radius and outer border do not apply (owner decision 3, confirmed). All inner measurements (paddings 20px sides, gaps, type) are as in the Compact frame. Header and action bar remain fixed (UI-005).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx: currently a dialog with `w-[calc(100vw-2rem)]` on mobile
- Acceptance: At 390px wide there is no visible dialog margin around the content; the view fills the screen; header at top, action bar at bottom.

### UI-003 Header: back button
- Frame: Dialog header (136:9703), Back (136:9693)
- Applies to: both
- Requirement: The header starts with a "Назад" button with a left chevron icon that returns to `/recipes`.
- Details: Row, gap 8, vertical padding 8; chevron-left 16x16, stroke #302b25 (foreground); label "Назад", Inter Medium 13/22, foreground. Header padding: top 16, bottom 16, sides 24 (desktop) / 20 (mobile). Icon-plus-text hit area must be at least 44px high (see UI-017). Hover, focus, active states are not designed: reuse the existing Button states and the global focus ring (owner-confirmed OP-4).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx: currently `Button variant="ghost"` with `ChevronLeft`; restyle to the V2 look (no side padding, left-aligned with the title)
- Acceptance: Button text is exactly "Назад", icon is the lucide `ChevronLeft` (aria-hidden), click/Enter/Space navigates to `/recipes`; left edge aligns with the title.

### UI-004 Header: title
- Frame: Dialog header (136:9703)
- Applies to: both
- Requirement: The recipe title is shown below the back button as the dialog's accessible title, in the serif heading style, wrapping onto multiple lines when long.
- Details: Lora Bold 28/36 in Figma, foreground (#302b25), gap 8 below the back button. The project serif font family is kept (owner-confirmed OP-3); size 28/36, bold weight. Sample: "Паста с томатами".
- Components: REUSE src/components/recipes/RecipeDetail.tsx (`Dialog.Title`, `font-serif`): adjust size/weight to 28/36
- Acceptance: The title is the dialog's accessible name; a title of 100+ characters wraps and does not overflow the container.

### UI-005 Fixed header and action bar, scrolling content only
- Frame: Modal (136:9784), Scrollable detail content (136:9709), Sticky action bar (136:9738)
- Applies to: both
- Requirement: The header (back, title) and the action bar (delete, edit) stay fixed and visible; only the content between them scrolls when it does not fit.
- Details: Component description: "Header and actions remain outside the scrolling recipe content." The action bar has a 1px top border #e9e1d5 (border) and the same surface fill as the dialog (#fffcf7, card).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx: currently the whole dialog scrolls and the actions sit inside the scrolled content
- Acceptance: With a recipe long enough to overflow, scrolling moves description/categories/ingredients/links while the header and action bar do not move. On mobile the action bar stays at the bottom of the screen.

### UI-006 Content area layout
- Frame: Scrollable detail content (136:9709)
- Applies to: both
- Requirement: The content sections are stacked vertically in this order: Описание, Категории, Ингредиенты, Ссылки, with 20px between sections.
- Details: Padding top 0, bottom 24, sides 24 (desktop) / 20 (mobile).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`RecipeContent`; currently `space-y-6` = 24px)
- Acceptance: Section order and spacing match the frame; the heading of each section is visible above its content.

### UI-007 Description section
- Frame: Description (inside 136:9709)
- Applies to: both
- Requirement: The description section shows the heading "Описание" and the recipe description text below it, with 4px between.
- Details: Heading "Описание": Inter Medium 14/20, muted-foreground (#6d6559). Text: Inter Regular 14/22.75, foreground; wraps (two lines on mobile for the sample "Лёгкая паста со свежими томатами и базиликом."). The label changes from the current "Краткое описание" to "Описание" (the section `aria-label` follows). The existing empty placeholder "Описание не добавлено" is kept when the description is empty. Line breaks in the description keep being preserved and long words wrap.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx: rename label, line-height 22.75
- Acceptance: The text "Краткое описание" no longer appears; "Описание" does. Empty description shows "Описание не добавлено".

### UI-008 Categories section
- Frame: Categories (inside 136:9709), Category (136:9697)
- Applies to: both
- Requirement: The section shows the heading "Категории" and the recipe's categories as neutral pills in a wrapping row with 8px gap, heading-to-row gap 8px.
- Details: Heading Inter Medium 14/20, foreground. Pill: padding 6/12, fully rounded (radius 16), fill #f8f5ef, text Inter Medium 13, muted-foreground. This matches the existing recipe-card category pill (`bg-background text-muted-foreground`, 13px medium), not the current colored outlined detail chips. The component description calls it "the recipe list category style". When there are no categories, the section is shown with no pills (current behaviour; no placeholder text exists today).
- Components: EXTEND src/components/recipes/recipe-ui.tsx (`RecipeChips categories`): needs the neutral pill style (same as `src/components/recipes/RecipeCard.tsx` category pill); NEW-or-shared pill if extracted
- Acceptance: Detail pills are visually identical to the card pills in the list; no colored per-category text.

### UI-009 Ingredients section: rows with amounts
- Frame: Ingredients (inside 136:9709), Ingredient Row (136:9699)
- Applies to: both
- Requirement: Ingredients are listed one per row (not as chips): bullet, name left, amount right-aligned and muted.
- Details: Heading "Ингредиенты" Inter Medium 14/20, foreground. List: vertical, gap 8, heading-to-list gap 8. Row: horizontal, gap 8, left padding 12, full width, height 20. Bullet: 5x5 circle, muted-foreground (#6d6559), in a 5x20 slot. Name: Inter Regular 14/20, foreground, takes the remaining width and wraps when long. Amount: Inter Regular 14/20, muted-foreground, right aligned, formatted as "<quantity> <unit>". Design samples (sample data): "250 гр", "2 шт", "5 гр", "1 с/л". Quantity and unit come from the stored per-recipe values (owner decision 1; DB stores quantity numeric and unit text, read RPC returns {id,name,quantity,unit}). The TS contract and service mapping must be extended first (UI-016). Amount formatting (owner-confirmed OP-1): Russian number formatting with no trailing zeros (1, not 1.0; decimal comma, e.g. 0,5); quantity and unit separated by one space; if the unit is empty only the quantity is shown; if the quantity is empty only the unit is shown (or no amount at all when both are empty); the unit is shown as stored; long names wrap, the amount does not wrap. The empty-ingredients case keeps the current behaviour (empty section; no placeholder text exists today).
- Components: NEW row component (design name "Ingredient Row"); `RecipeChips` stays for editor/other uses (src/components/recipes/recipe-ui.tsx)
- Acceptance: Each ingredient renders as a bullet row with its name on the left and its amount on the right; amount text is muted; quantity 1 renders as "1 <unit>", 0.5 as "0,5 <unit>"; layout identical on mobile.

### UI-010 Links section
- Frame: Links (inside 136:9709)
- Applies to: both
- Requirement: The section shows the heading "Ссылки" and each safe link as underlined text.
- Details: Heading Inter Medium 14/20, foreground; gap 8. Link: Inter Regular 14/20, foreground, underlined, sample label "Оригинальный рецепт". The link text is the link's label, falling back to its URL (current behaviour); it opens in a new tab with `noopener noreferrer`; unsafe URLs are not rendered (current behaviour). This replaces the current bordered accent-colored link boxes. When there are no links the existing text "Ссылки не добавлены" is shown (kept). Hover/focus: existing global focus ring (OP-4).
- Components: EXTEND src/components/recipes/recipe-ui.tsx (`RecipeLinks`): restyle as underlined text, foreground color
- Acceptance: Links render underlined in foreground color without border; empty list shows "Ссылки не добавлены".

### UI-011 Action bar layout
- Frame: Sticky action bar (136:9738)
- Applies to: both
- Requirement: The action bar has "Удалить" at the left and "Редактировать" at the right, on one row, with 12px minimum gap.
- Details: Horizontal, space-between, gap 12, padding top 16, bottom 24, sides 24 (desktop) / 20 (mobile), fill card (#fffcf7), top border 1px border (#e9e1d5). On mobile both buttons stay on one row (design: Compact bar with both buttons side by side). The bar is shown only when the user may modify the recipe (current rule: creator or approved administrator); the design shows only the filled state.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`RecipeContent` actions block, currently `flex-wrap justify-start`)
- Acceptance: At 358px and 720px widths both buttons are on one row; users who cannot modify the recipe see no action bar.

### UI-012 "Удалить" text-style button
- Frame: Sticky action bar (136:9738)
- Applies to: both
- Requirement: "Удалить" is a text-style button: no fill, no border, red text.
- Details: 102x42 in the design; padding 10/24; radius 5; text Inter Medium 13/22 in destructive (#a0352b). Replaces the current tinted `variant="destructive"` (bg-destructive/10). Clicking opens the delete confirmation (UI-014). Hover/focus/disabled states are not designed (owner-confirmed OP-4): hover shows a 10% destructive tint, focus uses the global ring, disabled follows existing Button disabled styling.
- Components: EXTEND src/components/ui/button.tsx: needs a text-style destructive variant (no fill) or equivalent; the existing `destructive` is tinted
- Acceptance: Button has transparent background and no border at rest, text color is the `destructive` token; label is exactly "Удалить".

### UI-013 "Редактировать" outlined button
- Frame: Sticky action bar (136:9738)
- Applies to: both
- Requirement: "Редактировать" is an outlined button that navigates to `/recipes/:id/edit`.
- Details: 147x42 in the design; padding 10/24; radius 5; stroke 1px border (#e9e1d5); text Inter Medium 13/22 foreground; fill follows the dialog surface (card), no distinct fill in the design (the existing `outline` variant uses `bg-background`, #F8F5EF: see token table). States follow the existing Button (OP-4).
- Components: REUSE src/components/ui/button.tsx (`variant="outline"`), with fill/padding/radius adjustments
- Acceptance: Button label is exactly "Редактировать"; click/Enter navigates to the edit route.

### UI-014 Delete confirmation (not in design; keep current)
- Frame: not designed; behaviour from src/components/recipes/RecipeDetail.tsx (owner decision 2)
- Applies to: both
- Requirement: Activating "Удалить" opens the existing confirmation dialog with its current texts and behaviour, styled with the V2 tokens (radius, border, surface).
- Details: Title "Удалить «<название>»?"; description "Рецепт будет удалён. Общие ингредиенты останутся доступны."; buttons "Отмена" and "Удалить"; while deleting, buttons are disabled and "Удаление…" is announced (role status); failure shows "Не удалось удалить рецепт. Попробуйте ещё раз." (role alert); a second activation while busy is ignored; closing is blocked while busy. On success the view closes and the list refreshes.
- Components: REUSE src/components/recipes/RecipeDetail.tsx (`DeleteRecipe`): restyle only
- Acceptance: Existing behaviour and texts are unchanged (existing tests keep passing).

### UI-015 Loading, error, not-found states (not in design; keep current)
- Frame: not designed (owner decision 2)
- Applies to: both
- Requirement: Loading, error and not-found states keep the current behaviour and copy, inside the V2 container with the V2 header.
- Details: Loading: dialog title "Загрузка рецепта", body "Загрузка рецепта…" (role status). Error: title "Ошибка загрузки рецепта", body "Не удалось загрузить данные. Попробуйте ещё раз." (role alert, destructive color) and an outlined button "Повторить" that retries. Not found: title "Просмотр рецепта", body "Рецепт не найден". The "Назад" button stays available in all three states. No action bar in these states.
- Components: REUSE src/components/recipes/RecipeDetail.tsx and `ReadError` in recipe-ui.tsx
- Acceptance: Each state shows exactly the texts above, "Назад" works, "Повторить" triggers a reload.

### UI-016 Data contract prerequisite
- Frame: Ingredient Row (136:9699)
- Applies to: both
- Requirement: The recipe read model exposes each ingredient's quantity and unit so that UI-009 can render them.
- Details: Per owner decision 1 the DB already stores quantity (numeric) and unit (text) per recipe ingredient (migration 20261208100000_scope_ingredients.sql, ADR 0011) and the read RPC returns {id,name,quantity,unit}. `src/types/recipes.ts` `Ingredient` is {id,name} and the service read mapping drops the extra fields. A service-developer step comes first; this requirement is a dependency, not UI work.
- Components: Out of scope for react-developer (src/types, src/services)
- Acceptance: `Recipe.ingredients[i]` carries quantity and unit; UI-009 reads them.

### UI-017 Accessibility
- Frame: whole section
- Applies to: both
- Requirement: The view stays a labelled dialog with keyboard support and meets contrast and target-size rules.
- Details: Dialog has an accessible name (the title) and a description (current: sr-only "Просмотр рецепта"); focus is trapped, Escape closes (as "Назад"), and focus returns to the opening list item on close (current behaviour, keep). Section headings use heading elements in order (title, then section headings); sections keep their `aria-label`s ("Описание", "Категории", "Ингредиенты", "Ссылки"). The ingredient list is exposed as a list. Interactive targets are at least 44px high (design buttons are 42px high and the back control is 8+22+8 = 38px; extended to 44px as the project minimum). Contrast of designed pairs: foreground #302b25 on #fffcf7 and muted #6d6559 on #fffcf7 / #f8f5ef pass 4.5:1; destructive #a0352b on #fffcf7 passes 4.5:1 (analyst estimate, not tool-verified). Visible focus ring uses the global `:focus-visible` rule.
- Components: REUSE existing Radix Dialog/AlertDialog
- Acceptance: Keyboard-only run through back, delete, edit and links works; focus returns to the list item; headings and list semantics present.

### UI-018 Dark theme
- Frame: none (design shows light only)
- Applies to: both
- Requirement: All colors use semantic tokens so the view works in the existing dark theme without hardcoded hex values.
- Details: Dark values come from `.dark` in src/index.css; no separate dark frame exists for this view.
- Components: REUSE tokens
- Acceptance: No hex or palette-color classes in the new markup; view readable in dark.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #302b25 (title, headings, body text, back, edit label) | --foreground / text-foreground | MAPPED |
| #6d6559 (muted heading, amount, bullet, category pill text) | --muted-foreground | MAPPED |
| #fffcf7 (dialog and action bar surface) | --card | MAPPED |
| #e9e1d5 (dialog stroke, action bar top border, edit button stroke) | --border | MAPPED |
| #f8f5ef (category pill fill) | --background (same hex; existing card pill uses it) | MAPPED |
| #a0352b (Удалить text) | --destructive | MAPPED |
| Radius 24 (dialog) | `rounded-3xl` (24px); not derived from `--radius` (14px) | UNMAPPED (no radius token; existing dialog uses rounded-2xl) |
| Radius 5 (buttons) | no match: existing button is `rounded-lg` (14px) | UNMAPPED |
| Radius 16 (pill) | existing pill uses `rounded-full` | MAPPED (visually pill) |
| Drop shadow of dialog | existing `shadow-xl` | UNMAPPED (values not measured) |
| Inter (text) | `--font-sans` = system-ui stack | UNMAPPED (family differs; project font kept, owner-confirmed OP-3) |
| Lora Bold (title) | `--font-serif` = Iowan Old Style / Georgia stack | UNMAPPED (family differs; project font kept, owner-confirmed OP-3) |
| Text 13/22 and 14/20, 14/22.75, 28/36 | Tailwind `text-[13px]`, `text-sm`, `text-[28px]/9` | MAPPED (px values recorded) |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Are ingredient amounts in scope? | Yes. Row is "name left, '<quantity> <unit>' right, muted". Data already in DB; TS contract and service mapping to be extended first. | 2026-12-09 |
| Missing states (loading, error, not found, empty, delete confirm) | Keep current behaviour and texts of RecipeDetail.tsx, restyled to V2. | 2026-12-09 |
| Container | Centered dialog on desktop, full page on mobile; Compact is the mobile layout. | 2026-12-09 |
| Breakpoint | Existing `sm` (640px), as used by the current RecipeDetail dialog. Confirmed. | 2026-12-09 |
| Mobile full page: outer radius and border | Not applied (UI-002). Confirmed. | 2026-12-09 |
| OP-1 Amount formatting | Accepted as proposed: Russian number formatting, no trailing zeros, decimal comma, "<quantity> <unit>" with one space, empty unit or quantity shows only the other part, unit as stored, name wraps and amount does not (UI-009). | 2026-12-09 |
| OP-2 Desktop width | Accepted as proposed: 720px max, narrower with a 16px margin when the content area is under 752px (UI-001). | 2026-12-09 |
| OP-3 Fonts | Accepted as proposed: keep project fonts (system-ui and the serif stack) instead of Inter and Lora. | 2026-12-09 |
| OP-4 Undesigned interaction states | Accepted as proposed: reuse existing Button states and the global focus ring; text-style "Удалить" gets a 10% destructive tint on hover (UI-003, UI-010, UI-012, UI-013). | 2026-12-09 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `dish-detail-v2-v2.md` that states what it supersedes. Frozen on 2026-12-09 after the owner resolved all open points; the status change and the recording of the owner's resolutions were the only edits made after the draft.
