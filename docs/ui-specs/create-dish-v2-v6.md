# UI spec: Create Dish V2 v6, compact ingredient row: flexible remove button and untruncated unit (supersedes parts of create-dish-v2.md)

Status: FROZEN
Version: 6
Date: 2026-12-11
Task: GitHub issue #81 "Make X button for ingredients smaller by width"
Supersedes: only the parts named in each requirement below, in `docs/ui-specs/create-dish-v2.md` (FROZEN): UI-014 (Compact unit width 65), UI-015 (unit trigger horizontal padding 16, Compact only), UI-018 ("Hit area at least 44px", width only) and UI-029 ("44px targets", remove control width only). Every other requirement of create-dish-v2.md and of `create-dish-v2-v2.md` to `create-dish-v2-v5.md` stays in force.
Source: no new Figma design. Owner decision for issue #81 (architect brief 2026-12-11) applied to the existing Compact ingredient row of "V2 / Create Dish / Modal" (78:2646, Compact frames 78:3109 and others, 358 wide, content 318) and "Ingredient Row" (126:9911), as already measured in create-dish-v2.md UI-014, UI-015 and UI-018 (Figma Desktop Bridge, file "FCookBook — Design System & App", key vsRD7ONzVqXGLaNuNzbHJX, page "App Screens V2"). Figma was not re-read for this version: no design element changes; the widths below are analyst calculations from those measurements and the current code (src/components/recipes/RecipeIngredientFields.tsx, src/components/recipes/RecipePickers.tsx, src/lib/recipe-rules.ts). Version/last modified: unknown.

Numbering continues from create-dish-v2-v5.md (last ID UI-074).

## Scope

Covers the ingredient row of the recipe form (create and edit): the width of the remove (X) button, the width and horizontal padding of the unit dropdown trigger, and the order in which the row's parts give up width as the row narrows, on mobile (below `sm`, 640px, Compact) and desktop (`sm` and wider, Wide).

Does not cover and leaves unchanged: the remove button's height (44px), icon (lucide `X`, 10px, stroke 3), colours, hover, focus, accessible name and removal behaviour (create-dish-v2 UI-018); the unit menu (options, order, colours, keyboard, stored-unit option, create-dish-v2 UI-015, v2 UI-035 states); the unit trigger's height, vertical padding, text style, chevron and border states; the name and quantity inputs other than the name's width (quantity stays 74px Compact / 98px desktop); row gaps (4px Compact with a remove button, 8px otherwise); row error messages.

## Measurements used (current, before this change)

- Form content width on mobile = viewport − 40 (side padding 20, `recipeDialogSidePadding` `px-5`).
- Row with a remove button, Compact: name (flex, `min-w-0`) + 4 + quantity 74 + 4 + unit 65 + 4 + remove 44. Row without a remove button (single row): gaps 8, no remove button.
- Unit trigger (box-sizing border-box): 1px border each side, horizontal padding 16 each side, value text 12px medium (`text-xs font-medium`), 4px gap, chevron icon 16px with −4px horizontal margins (8px layout width, matching the design's 8x4 chevron). Text room at 65px: 65 − 2 − 32 − 4 − 8 = 19px.
- Longest offered unit (`RECIPE_UNITS`: шт, с/л, ч/л, гр, кг, щип, мл, л) at 12px medium in the project system-ui stack, analyst estimate: "щип" ≈ 24px; "с/л", "ч/л" ≈ 17px; "шт" ≈ 16px; others less. This is why "щип" is cut today (24 > 19).

## Requirements

### UI-075 Compact unit trigger: 66px wide, 12px side padding
- Frame: unit dropdown "Compact" (126:9610) and Ingredient Row (126:9911) as measured in create-dish-v2 UI-014/UI-015; owner decision (issue #81)
- Applies to: mobile
- Requirement: Below 640px the unit trigger is exactly 66px wide with 12px horizontal padding, never shrinks, and shows every offered unit without truncation.
- Supersedes: create-dish-v2 UI-014 "Compact (318): ... unit 65"; create-dish-v2 UI-015 trigger "padding 11/16" for the horizontal padding below 640px only (vertical padding 11 unchanged).
- Details: Width budget: border 1 + padding 12 + text room 28 + gap 4 + chevron 8 + padding 12 + border 1 = 66. Text room 28px holds the longest offered unit "щип" (≈ 24px) with about 4px to spare in the system-ui stacks (SF Pro, Roboto, Segoe UI). With the current 16px padding the same text room would need 74px; the owner allowed reduced padding, and 66px keeps the trigger within 1px of the designed 65px. Height (at least 44px), text style, chevron, value left / chevron right, border states (v2 UI-035) and menu are unchanged. A stored legacy unit outside `RECIPE_UNITS` may still be cut with an ellipsis (owner decision).
- Components: EXTEND src/components/recipes/RecipePickers.tsx (`UnitSelect` trigger width and mobile horizontal padding)
- Acceptance: In a browser at 320px and 390px viewport, the unit trigger measures 66px wide with computed `padding-left`/`padding-right` 12px; for each of шт, с/л, ч/л, гр, кг, щип, мл, л selected in turn, the value element's `scrollWidth` is not greater than its `clientWidth` (no ellipsis); the trigger width stays 66px when the name field is at its narrowest (UI-077).

### UI-076 Desktop unit trigger and remove button unchanged
- Frame: Ingredient Row Wide (create-dish-v2 UI-014: name fills, quantity 98, unit 98); owner decision (issue #81)
- Applies to: desktop
- Requirement: At 640px and wider the unit trigger stays 98px wide with 16px horizontal padding, and the remove button stays 44x44px and never shrinks.
- Details: Desktop row: name (fills) + 8 + quantity 98 + 8 + unit 98 + 8 + remove 44. At the narrowest desktop form (640px viewport, dialog 608, content 560) the name is 560 − 264 = 296px, so no shrinking is needed. Text room at 98px: 98 − 2 − 32 − 4 − 8 = 52px.
- Components: REUSE src/components/recipes/RecipePickers.tsx, src/components/recipes/RecipeIngredientFields.tsx (desktop classes unchanged)
- Acceptance: At 640px and 1280px viewport the unit trigger is 98px wide with 16px side padding and every remove button is 44x44px.

### UI-077 Compact remove button: flexible width 44 to 24, height 44
- Frame: Pencil and Cross Actions Action=Remove (91:8276), Ingredient Row State=Hover (126:9911) as in create-dish-v2 UI-018; owner decision (issue #81)
- Applies to: mobile
- Requirement: Below 640px the remove button is 44px high and between 24px and 44px wide: 44px when the row has room, narrowing toward 24px when the row is too narrow, never below 24px.
- Supersedes: create-dish-v2 UI-018 "Hit area at least 44px (OP-9)" for the width below 640px (height stays at least 44px, exactly 44); create-dish-v2 UI-029 "44px targets" / OP-9 for the width of this control only (UI-029 already requires only height "at least 44px high", which stays).
- Details: Minimum 24px follows WCAG 2.2 SC 2.5.8 Target Size (Minimum, AA, 24x24); the target is 24x44 at its narrowest. The 10px `X` icon (stroke 3) stays centred horizontally and vertically at every width (7px clear on each side at 24px). Colours (rest `--foreground`, hover `--destructive`), radius 5, focus via the global `:focus-visible` ring, disabled look, accessible name ("Удалить ингредиент «<name>»" / "Удалить ингредиент <n>") and behaviour are unchanged. Shown only when the list has more than one row, as today.
- Components: EXTEND src/components/recipes/RecipeIngredientFields.tsx (remove button width; currently `size-11`)
- Acceptance: At 390px viewport the remove button is 44x44; at 320px it is 24px wide and 44px high with the icon centred; at no width below 640px is it narrower than 24px or shorter than 44px; `getByRole('button', { name: 'Удалить ингредиент «Томаты»' })` still resolves.

### UI-078 Order of shrinking in a Compact row
- Frame: owner decision (issue #81); threshold derived from the Compact design frame (358 wide, row 318) of create-dish-v2 UI-014
- Applies to: mobile
- Requirement: As a Compact row with a remove button narrows, the name field keeps at least 122px while the remove button shrinks from 44px to 24px; only when the remove button is at 24px does the name field shrink below 122px; quantity (74px) and unit (66px) never shrink.
- Details: Row width W = viewport − 40. Fixed parts: quantity 74 + unit 66 + three gaps of 4 = 152, so name + remove = W − 152.
  - W ≥ 318 (viewport ≥ 358): remove 44, name = W − 196 (≥ 122). The name grows with any extra width; the remove button never grows beyond 44.
  - 298 ≤ W < 318 (viewport 338–357): name 122, remove = W − 274 (from 44 down to 24).
  - W < 298 (viewport < 338): remove 24, name = W − 176.
  The name width at which the remove button starts shrinking is 122px: the name width at the narrowest designed Compact frame (row 318) with the unit at 66 and the remove button at 44, so the designed 358px layout keeps a full 44px button. Rows without a remove button (single row, 8px gaps) have name = W − 156 and are not affected by this rule. Tolerance ±1px for sub-pixel rounding.
- Components: EXTEND src/components/recipes/RecipeIngredientFields.tsx (row sizing)
- Acceptance: With two rows, at viewport 390 the name is 154 and remove 44; at 358 the name is 122 and remove 44; at 348 the name is 122 and remove 34; at 338 the name is 122 and remove 24; at 320 the name is 104 and remove 24; quantity is 74 and unit 66 at all these widths (each ±1px).

### UI-079 Row fits at 390px and 320px without horizontal scroll
- Frame: Compact frames of "V2 / Create Dish / Modal" (78:3109); analyst check at 390px and 320px (320 not designed)
- Applies to: mobile
- Requirement: At 390px and at 320px viewport every ingredient row fits within the form content width on one line, with no overflow and no horizontal scrolling of the form or the page.
- Details: Analyst calculation. 390px (W 350): 154 + 4 + 74 + 4 + 66 + 4 + 44 = 350. 320px (W 280): 104 + 4 + 74 + 4 + 66 + 4 + 24 = 280. Single row at 320px: 124 + 8 + 74 + 8 + 66 = 280. At 320px the name placeholder "Название" (16px, ≈ 72px text in a ≈ 70px text room) may be cut with an ellipsis by the existing truncation (create-dish-v2-v3 UI-044); this is accepted by the owner's priority (name shrinks last) and is wider than today's ≈ 85px name.
- Components: EXTEND src/components/recipes/RecipeIngredientFields.tsx
- Acceptance: At 390px and 320px, with two filled rows whose unit is "щип", the right edge of each remove button is within the form's content box, the form scroll container and the document have `scrollWidth` equal to `clientWidth`, and the unit text "щип" is not cut.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Unit trigger width 65 (Compact design) | 66px (`w-[66px]`), owner-approved change for untruncated units | MAPPED (deviation, owner decision) |
| Unit trigger horizontal padding 16 (design) | 12px below 640px (`px-3`), 16px from 640px (`px-4`) | MAPPED (deviation, owner decision) |
| Remove control 20x20 (design), 44x44 (create-dish-v2 OP-9) | 44px high; width 24–44px below 640px, 44px from 640px | MAPPED (deviation, owner decision) |
| Colours | unchanged (create-dish-v2 UI-018, v2 UI-035) | MAPPED |

## Notes
- Text widths are analyst estimates for the project system-ui stack; the 4px spare in UI-075 covers ordinary font differences. If a platform font renders "щип" wider than 28px at 12px medium, the unit would be cut and the issue should return to the architect; it can only be verified in a real browser (jsdom has no layout). UI-075, UI-077, UI-078 and UI-079 acceptance needs browser measurement (for example a manual check or a browser-based test); unit tests can only check classes and attributes.
- Exact strict priority (remove button first, then name) is the requirement; how it is achieved (flex factors, grid, container queries) is the developer's choice, within the ±1px tolerance.
- The global focus ring (2px outline, 3px offset) of the remove button extends 5px beyond the button and, with the 4px gap, overlaps the unit trigger's edge by about 1px. This is the same as today and is unchanged by this spec.
- Edit mode uses the same row and gets the same widths.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Remove button height and icon | Height stays 44px; icon 10px, stroke 3 (UI-077) | 2026-12-11 |
| Remove button width | Flexible: 44px when there is room, down to 24px (WCAG 2.2 AA minimum) when the row narrows (UI-077) | 2026-12-11 |
| Unit dropdown on phones | Never shrinks; always wide enough for every RECIPE_UNITS value; stored legacy units may still be cut; reduced padding allowed (UI-075) | 2026-12-11 |
| Shrinking order | Remove button first (44→24), then the name field (UI-078) | 2026-12-11 |
| Desktop | Remove 44px, unit 98px, unchanged (UI-076) | 2026-12-11 |
| Names, focus, hover colours | Unchanged (UI-077) | 2026-12-11 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `create-dish-v2-v7.md` that states what it supersedes.
