# UI spec: Dish Detail V3, ingredient quantity and unit columns (supersedes part of dish-detail-v2.md)

Status: FROZEN
Version: 1
Date: 2026-12-11
Task: GitHub issue #76 "Change ingredients units positioning"
Supersedes: only the amount part of `docs/ui-specs/dish-detail-v2.md` (FROZEN) UI-009 "Ingredients section: rows with amounts", as named in each requirement below. Every other part of dish-detail-v2.md and of `docs/ui-specs/recipe-page.md` stays in force.
Source: Figma Desktop Bridge (figma-console-mcp), read-only. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Component "V3 / Dish Detail / Ingredient Row" (171:13654, 318x20; description "Ingredient name and two separately editable, right-aligned columns for quantity and unit."; text properties Name "Паста", Quantity "250", Unit "гр"; children Bullet 171:13655, Name 171:13657, "Ingredient values" 171:13659). Its instances in component set "V3 / Dish Detail / Content Card" (163:12185): Layout=Wide, Publication=Draft (163:12069), Layout=Compact, Publication=Draft (163:12098), Layout=Wide, Publication=Published (163:12127), Layout=Compact, Publication=Published (163:12156). Read route: REST-backed structure tools are unavailable (no FIGMA_ACCESS_TOKEN); component metadata came from the bridge, geometry and colours from a plugin `exportAsync` SVG export of 171:13654 and a PNG export of 163:12185; auto-layout values (row gap 8, left padding 12, values frame hug with gap 4, Quantity and Unit fixed 49 and right-aligned) were pre-read by the architect through the bridge and agree with the SVG geometry. Version/last modified: unknown.

Numbering continues from dish-detail-v2.md (last ID UI-018).

## Scope

Covers only the ingredient row of the recipe page (`IngredientRows` and `AmountText` in src/components/recipes/recipe-ui.tsx, number formatting in src/components/recipes/formatIngredientAmount.ts): the single amount string "250 гр" is replaced by two fixed-width, right-aligned columns, quantity and unit, on mobile and desktop.

Does not cover and leaves unchanged: the bullet, the ingredient name (style, wrapping), list gaps, the "Ингредиенты" heading, the empty-ingredients case, everything else on the recipe page, and every other difference between the V3 Content Card and the current page (for example the "…" menu, publication variants), which are not requirements here. The recipe form is not affected: it uses `formatIngredientAmount(quantity, '')` for the quantity input, which must keep its output.

Platforms: mobile (below `sm`, 640px) and desktop (`sm` and wider) are identical for every requirement (owner decision); the design shows the same widths in Wide (720) and Compact (358).

## Design values read (light)

Row 318x20 in the component (Compact content width). Bullet circle centre x 14.5, r 2.5, fill #6D6559 (5x20 slot starting at x 12). Name glyphs start at x ≈ 26 (12 + 5 + 8 = 25), fill #302B25. "Ingredient values" frame x 216–318 (102 = 49 + 4 + 49), clipped: Quantity "250" right edge ≈ 264 (column 216–265, right-aligned), Unit "гр" right edge ≈ 317 (column 269–318, right-aligned); both fill #6D6559. Text 14px, line box 20. In the Content Card PNG all four variants show the quantities 250 / 2 / 5 / 1 right-aligned on one vertical edge and the units гр / шт / гр / с/л right-aligned on another, identical in Wide and Compact. "Паста", "Томаты", "Базилик", "Оливковое масло" with 250 гр, 2 шт, 5 гр, 1 с/л are sample data.

## Requirements

### UI-019 Two value columns replace the single amount string
- Frame: V3 / Dish Detail / Ingredient Row (171:13654); Content Card 163:12069, 163:12098, 163:12127, 163:12156
- Applies to: both
- Requirement: Each ingredient row shows the quantity and the unit in two separate columns to the right of the name, instead of one "<quantity> <unit>" string.
- Supersedes: dish-detail-v2 UI-009 Details "Amount: ... right aligned, formatted as "<quantity> <unit>"", "quantity and unit separated by one space", "if the unit is empty only the quantity is shown", "the amount does not wrap", and the UI-009 acceptance part "renders as "1 <unit>", 0.5 as "0,5 <unit>"" (now: quantity column "1" / "0,5" and the unit in the unit column). The rest of UI-009 (heading, list gap, bullet, name, wrapping of names, data source, empty list) stays.
- Details: Left to right: bullet slot, name, quantity column, unit column. The quantity column and the unit column are separate elements; neither contains the other's text. The current `AmountText` with `max-w-[50%]` and the single string is no longer used in the row.
- Components: EXTEND src/components/recipes/recipe-ui.tsx (`IngredientRows`, `AmountText`)
- Acceptance: For an ingredient with quantity 250 and unit "гр", the row contains one element whose text is exactly "250" and a different element whose text is exactly "гр"; no element in the row has the text "250 гр".

### UI-020 Row layout and column widths
- Frame: V3 / Dish Detail / Ingredient Row (171:13654), "Ingredient values" (171:13659)
- Applies to: both
- Requirement: The row is a horizontal line with 12px left padding, the 5x20 bullet slot, 8px gap, the name taking all remaining width, 8px gap, and a values group 102px wide made of the quantity column (fixed 49px), a 4px gap and the unit column (fixed 49px).
- Details: The two columns never grow or shrink with the content or with the row width (49px each at every width; owner decision a); the name is the only part that changes width. Gap between name and values group 8 (`gap-2`), between quantity and unit 4 (`gap-1`). Row width follows the section width (recipe-page UI-002/UI-003); there is no right padding: the unit column's right edge is the row's right edge. Example widths of the name (analyst calculation: row width − 12 − 5 − 8 − 8 − 102): row 318 (design) → 183; row 672 → 537.
- Components: EXTEND src/components/recipes/recipe-ui.tsx (`IngredientRows`)
- Acceptance: In a browser at 390px and at 1280px viewport, the quantity element and the unit element each measure 49px wide, the horizontal distance between them is 4px, the unit element's right edge equals the row's right edge, and the name element's right edge is 8px left of the quantity element.

### UI-021 Columns line up across rows
- Frame: Content Card 163:12069 (Wide), 163:12098 (Compact)
- Applies to: both
- Requirement: All quantities of the list share one right edge and all units share another right edge, regardless of text length.
- Details: Follows from the fixed widths of UI-020; values are right-aligned inside their column (`text-right`). Design: "250", "2", "5", "1" end on one edge; "гр", "шт", "гр", "с/л" end on another.
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: With rows 250 гр, 2 шт, 1 с/л, the right edges of all quantity elements are equal, the right edges of all unit elements are equal, and the computed `text-align` of both columns is `right`.

### UI-022 Quantity column content
- Frame: V3 / Dish Detail / Ingredient Row (171:13654), text property Quantity "250"
- Applies to: both
- Requirement: The quantity column shows the stored quantity in Russian number format: decimal comma, no trailing zeros, no digit grouping.
- Details: Same number format as today (dish-detail-v2 UI-009, OP-1): 1 → "1", 1.0 → "1", 0.5 → "0,5", 0.125 → "0,125", 1234.5 → "1234,5". The existing quantity-only call `formatIngredientAmount(quantity, '')` already produces this text and must keep doing so (it is also used by the recipe form).
- Components: REUSE src/components/recipes/formatIngredientAmount.ts (quantity-only output); EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: Quantities 1, 0.5 and 1234.5 render in the quantity column as "1", "0,5" and "1234,5"; the existing tests in tests/formatIngredientAmount.test.ts for the empty-unit case keep passing.

### UI-023 Unit column content
- Frame: V3 / Dish Detail / Ingredient Row (171:13654), text property Unit "гр"
- Applies to: both
- Requirement: The unit column shows the stored unit exactly as stored, with no conversion or added characters.
- Details: Offered units (src/lib/recipe-rules.ts `RECIPE_UNITS`: шт, с/л, ч/л, гр, кг, щип, мл, л) and legacy stored units (for example "ч\л", "Ст. Л.") are shown as stored; overflow per UI-025.
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: Units "с/л" and "ч\л" render in the unit column as "с/л" and "ч\л".

### UI-024 Empty unit keeps an empty column
- Frame: owner decision (b); geometry from 171:13659
- Applies to: both
- Requirement: When the stored unit is empty, the unit column is still present, 49px wide and empty, so the quantity stays in its column.
- Details: The quantity is not moved right into the unit column; the name width is the same as in rows with a unit. The empty unit column has no text and no `title`.
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: In a list with rows "2 шт" and "3" (empty unit), both quantity elements have the same right edge, the second row's unit element exists, is 49px wide and has empty text content.

### UI-025 Overflowing value: ellipsis and tooltip
- Frame: owner decision (a); column widths from 171:13659
- Applies to: both
- Requirement: A quantity or unit text wider than its 49px column is shown on one line, cut with an ellipsis ("…"), and its full text is available as the native `title` tooltip of that column; the column keeps 49px.
- Details: Applies to each column independently. Values never wrap and never widen the column. Each non-empty column carries `title` equal to its full text (as the current `AmountText` does), whether or not it is cut. Typical cases: legacy stored units longer than the offered units (for example "Ст. Л."), long stored quantities. Analyst estimate at 14px system-ui: offered units are at most about 28px ("щип") and quantities of up to five characters (the form limit, `INGREDIENT_QUANTITY_MAX_LENGTH`) at most about 43px, so these fit without cutting; this estimate is not a requirement.
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: Unit "столовая ложка" renders a unit element with `title="столовая ложка"`, computed `white-space: nowrap`, `overflow: hidden`, `text-overflow: ellipsis`, width 49px, and the row stays one value line high; quantity 250 renders `title="250"`.

### UI-026 Typography and colours
- Frame: V3 / Dish Detail / Ingredient Row (171:13654)
- Applies to: both
- Requirement: Quantity and unit use 14px regular text with a 20px line height in `--muted-foreground`; the name stays `--foreground` and the bullet `--muted-foreground`.
- Details: Design: quantity and unit #6D6559, name #302B25, bullet #6D6559, 14px, row height 20. Matches the current row (`text-sm/5`, amount `text-muted-foreground`). Project font stack is kept (dish-detail-v2 OP-3).
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: Computed `font-size` 14px, `line-height` 20px and `color` = `--muted-foreground` (rgb(109, 101, 89) in light theme) for both columns.

### UI-027 Long names and vertical alignment
- Frame: V3 / Dish Detail / Ingredient Row (171:13654) (single-line in the design); dish-detail-v2 UI-009 (name wraps)
- Applies to: both
- Requirement: A long name keeps wrapping within its width as today, and the quantity and unit stay on the first line of the row, top-aligned with the name's first line.
- Details: Unchanged from the current row: name `wrap-anywhere`, values at the row top. Columns keep 49px each while the name wraps.
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: With a 60-character name at 390px, the name spans several lines, the quantity and unit tops equal the name's top, and both columns are still 49px wide.

### UI-028 Accessible text of a row
- Frame: whole row (171:13654); dish-detail-v2 UI-017 (list semantics)
- Applies to: both
- Requirement: The row's text, read in order, is the name, the quantity and the unit as separate words.
- Details: The list stays a list (`role="list"`, one `li` per ingredient) and the bullet stays hidden from assistive technology. Splitting the amount into two columns must not merge the words (for example "250гр"). Empty unit: the row reads name and quantity only.
- Components: EXTEND src/components/recipes/recipe-ui.tsx
- Acceptance: The `li` for "Паста" 250 "гр" has text content that, with whitespace collapsed and trimmed, equals "Паста 250 гр"; for "Соль" 2 with empty unit it equals "Соль 2".

### UI-029 Mobile and desktop identical, dark theme
- Frame: Content Card Wide (163:12069, 163:12127) and Compact (163:12098, 163:12156)
- Applies to: both
- Requirement: The row uses the same column widths, gaps and alignment at every viewport width, and only semantic tokens so it works in the dark theme.
- Details: No breakpoint-specific classes on the row. Dark values from `.dark` in src/index.css (`--muted-foreground` #BFB4A4, `--foreground` #EDE5D9). No hex or palette colour classes.
- Components: REUSE tokens in src/index.css
- Acceptance: At 320px, 390px and 1280px the quantity and unit elements are 49px wide with a 4px gap; no horizontal scroll at 320px; the row is readable in dark theme.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #6D6559 (quantity, unit, bullet) | --muted-foreground | MAPPED |
| #302B25 (name) | --foreground | MAPPED |
| Text 14px, line 20 | `text-sm/5` | MAPPED |
| Column width 49 | `w-[49px]` (no spacing token) | MAPPED (raw px) |
| Gap 4 (quantity to unit) | `gap-1` | MAPPED |
| Gap 8 (name to values), left padding 12 | `gap-2`, `pl-3` (unchanged) | MAPPED |

## Notes
- The quantity column needs no new formatter: `formatIngredientAmount(quantity, '')` already returns the quantity alone. Whether the combined "<quantity> <unit>" form stays exported is an implementation choice; its existing tests must not be weakened.
- Width estimates in UI-025 depend on the platform font (project system-ui stack); they are given only to explain why offered units and form-limited quantities are not expected to be cut. Truncation is verifiable only in a real browser, not in jsdom.
- The V3 Content Card also differs from the current page in ways outside this task (see recipe-page.md "Out of scope differences"); its item "Ingredient amount split into two right-aligned columns" is the one this spec now covers.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Value wider than its 49px column (for example a legacy unit outside RECIPE_UNITS) | Cut with an ellipsis, full text in the `title` tooltip; column stays 49px so columns remain aligned (UI-025) | 2026-12-11 |
| Empty unit | Empty 49px unit column kept; quantity stays aligned (UI-024) | 2026-12-11 |
| Number format | Russian format with decimal comma, as today (UI-022) | 2026-12-11 |
| Mobile vs desktop | Identical (UI-029) | 2026-12-11 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `dish-detail-v3-ingredient-columns-v2.md` that states what it supersedes.
