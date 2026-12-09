# UI spec: Create Dish V2, field border and state colors (supersedes part of create-dish-v2.md)

Status: FROZEN
Version: 1
Date: 2026-12-09
Task: GitHub issue #47 "Improve Dish creation page", owner correction of field states after implementation review
Supersedes: only the field border / state color mapping of `docs/ui-specs/create-dish-v2.md` (FROZEN), as listed per requirement below. Every other part of that spec stays in force.
Source: Figma Desktop Bridge (read-only). File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Component sets: "V2 / Create Dish / Field" 77:2445 (Type Text / Textarea / URL x State Default, Hover, Focus, Typing, Filled, Error, Disabled); "V2 / Create Dish / Ingredient Input" 91:8295 (Default 91:8296, Focus 91:8298, Filled 91:8300, Error 91:8302, Disabled 91:8304); "Multiselect Dropdown" 130:12281 (Default 130:12282, Selected 130:12286, Hover 130:12290, Focus 130:12294, Disabled 130:12298, Open 130:12302); unit dropdown "Compact" 126:9610 (Default 126:10572, Selected 126:10580, Hover 126:10588, Focus 126:10596, Disabled 126:10604, Open 126:10612). Values were read as exact hex from plugin SVG exports (`exportAsync`) of each set or variant; the REST-based node tools were unavailable (no access token). Version/last modified: unknown.

## Scope

Covers the border (and trigger fill) of text, textarea and URL fields, ingredient name and quantity inputs, the category trigger and the unit trigger in each state, in light and dark theme. Not covered and unchanged: placeholder, value, label and message colors; the dashed "Добавить ссылку" border (UI-020); the remove control focus (UI-018); menus and options (UI-012, UI-015 menu part); sizes, radius, padding and typography; caret color (design shows a #619753 caret in Field Focus/Typing; the earlier spec does not map it and this spec does not change it).

## Design values read (light)

All variants: 1px stroke, inside, radius 5, fill #FFFCF7 unless stated; no shadow, glow or second outline in any state.

| Component | Default | Hover | Focus | Typing | Filled / Selected | Open | Error | Disabled |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Field 77:2445 (all three types) | #E9E1D5 | #CCBFAC | #AEA18E | #AEA18E | #E9E1D5 | n/a | #C64438 | #C6BCAE, group 55% |
| Ingredient Input 91:8295 | #E9E1D5 | no variant | #AEA18E | no variant | #E9E1D5 | n/a | #C64438 | #C6BCAE, group 55% |
| Multiselect trigger 130:12281 | #E9E1D5 | #CCBFAC, fill #F8F5EF | #61BC49 | n/a | #E9E1D5 | #AEA18E | no variant | #C6BCAE, group 55% |
| Unit trigger 126:9610 | #E9E1D5 | #CCBFAC, fill #FFFCF7 (no fill change) | #61BC49 | n/a | #E9E1D5 | #AEA18E | no variant | #C6BCAE, group 55% |

Trigger text in Focus is #302B25 in both triggers (as UI-011 already states for the category trigger).

## Requirements

### UI-031 Field border tokens
- Frame: Field 77:2445; dark frame 94:8672 (no field variants in dark)
- Applies to: both
- Requirement: Field borders use three semantic tokens with the values in the token table, in light and dark theme.
- Supersedes: create-dish-v2 UI-007 "Colors" sentence (border part), the token rows "#e9e1d5 (input border at rest) → --input" and "#ccbfac / #aea18e → --input", OP-9 for these values.
- Details: Light rest #E9E1D5, hover #CCBFAC, focused/open #AEA18E. Dark rest #403A32 (`--border`), hover #5A5246, focused/open #81745F. Suggested names `--field-border`, `--field-border-hover`, `--field-border-active`; the rest value may reuse `--border`. `--input` and `--ring` keep their current values; `--input` is no longer used for these field borders.
- Components: EXTEND src/index.css (new tokens, light and `.dark`)
- Acceptance: Computed `border-color` of an idle, empty title input is rgb(233, 225, 213) in light and rgb(64, 58, 50) in dark; no hex values in component markup.

### UI-032 Text, textarea and URL field states
- Frame: Field 77:2445 (Default, Hover, Focus, Typing, Filled, Error, Disabled)
- Applies to: both
- Requirement: The title, description, link URL and link label inputs show a 1px border: rest token at rest and when filled, hover token on pointer hover, active token while focused, destructive when invalid; focus produces no ring, halo, box-shadow or outline.
- Supersedes: create-dish-v2 UI-007 border/focus mapping ("border `--input` at rest", "focus shown by the global ring"); UI-029 sentence "Focus uses the global `:focus-visible` ring" for these inputs.
- Details: A focused text input matches `:focus-visible` after both mouse click and Tab, so there is no separate "Selected" state: design Focus (empty) and Typing (with text) are the same focused state with border #AEA18E. Filled (has value, not focused) = rest. Error border `--destructive` overrides hover and focus. Disabled keeps the opacity-based look on the rest border (design #C6BCAE at 55%). The global `:focus-visible` outline is suppressed on these inputs; focus is signalled by the border change and the caret.
- Components: EXTEND src/components/ui/input.tsx and the textarea/field wrapper from UI-007
- Acceptance: Focusing the title input by click and by Tab both give computed `border-color` = active token, `outline-style: none` (or width 0) and `box-shadow: none`; hovering an idle input gives the hover token; an input with `aria-invalid="true"` keeps `--destructive` while hovered and focused; after blur a filled input returns to the rest token.

### UI-033 Ingredient name and quantity inputs
- Frame: Ingredient Input 91:8295; Ingredient Row 126:9911
- Applies to: both
- Requirement: Ingredient name and quantity inputs follow exactly the states of UI-032, including the hover border.
- Supersedes: create-dish-v2 UI-014 "Inputs ... with the UI-007 look and states" as far as border colors are concerned.
- Details: The design has Default #E9E1D5, Focus #AEA18E, Filled #E9E1D5, Error #C64438, Disabled #C6BCAE/55%, and no Hover variant. Architect decision: hover uses the hover token as in Field 77:2445, for consistency across the form.
- Components: EXTEND the ingredient row inputs (same field styles as UI-032)
- Acceptance: Name and quantity inputs give the same computed border colors as the title input in rest, hover, focus, error and disabled.

### UI-034 Category trigger states
- Frame: Multiselect Dropdown 130:12281
- Applies to: both
- Requirement: The category trigger shows: rest token border at rest and with a selection; hover token border with fill `--background` on hover; 1px `--ring` border on keyboard focus; active token border while the menu is open; no outline, ring halo or box-shadow in any state.
- Supersedes: create-dish-v2 UI-011 "Focus via global ring", "Open and Default borders per UI-007 mapping (OP-9)"; UI-029 focus-ring sentence for this trigger.
- Details: The trigger is a button, so `:focus-visible` applies to keyboard focus only; a mouse click goes straight to Open (active token). Design focus #61BC49 maps to `--ring` (as in OP-9 for green), as a 1px border, not an outline. When open and focused at once, Open (active token) applies. Disabled stays opacity-based. Text colors unchanged from UI-011.
- Components: EXTEND src/components/recipes/RecipePickers.tsx (`CategoryPicker` trigger)
- Acceptance: Tab to the trigger: computed `border-color` = `--ring`, `border-width` 1px, no outline or box-shadow; click: menu opens and border = active token; hover idle trigger: border = hover token and `background-color` = `--background`.

### UI-035 Unit trigger states
- Frame: unit dropdown "Compact" 126:9610
- Applies to: both
- Requirement: The unit trigger follows UI-034 except that hover changes only the border to the hover token; the fill stays `--card`.
- Supersedes: create-dish-v2 UI-015 "hover/focus/open/disabled per UI-007 mapping" for the trigger; UI-029 focus-ring sentence for this trigger.
- Details: Design: Default/Selected #E9E1D5, Hover #CCBFAC with fill #FFFCF7, Focus #61BC49 (→ 1px `--ring` border), Open #AEA18E, Disabled #C6BCAE/55%. Keyboard focus only for `:focus-visible`; mouse click goes to Open.
- Components: EXTEND the unit dropdown trigger (UI-015)
- Acceptance: Hovered unit trigger has border = hover token and `background-color` = `--card`; Tab gives a 1px `--ring` border without outline; open gives the active token.

### UI-036 Owner-accepted contrast deviation
- Frame: Field 77:2445
- Applies to: both
- Requirement: The field border contrast below WCAG 1.4.11 (3:1) is an owner-accepted deviation from the accessibility mapping of OP-9 / UI-029 and is not to be "fixed" by darkening borders or adding a focus ring.
- Supersedes: create-dish-v2 UI-029 "Design contrast problems avoided by OP-9 tokens" for input borders only.
- Details: Analyst estimates on `--card` #FFFCF7: rest #E9E1D5 ≈ 1.3:1, hover #CCBFAC ≈ 1.8:1, focused #AEA18E ≈ 2.5:1. Focus is signalled by the border change and the caret; triggers additionally use `--ring` on keyboard focus. Labels, accessible names, error linking and 44px targets from UI-029 stay required. Placeholder stays `--muted-foreground` (design #E9E1D5 is unreadable and is not part of this correction).
- Components: none
- Acceptance: Reviewer finds no darker substitute border and no focus ring on text fields; all other UI-029 checks still pass.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #E9E1D5 (field and trigger border at rest, filled, selected) | `--field-border` (light #E9E1D5 = `--border`; dark #403A32 = dark `--border`) | MAPPED (new token, may alias `--border`) |
| #CCBFAC (field and trigger hover border) | `--field-border-hover` (light #CCBFAC; dark #5A5246) | MAPPED (new token; dark value architect decision) |
| #AEA18E (field focus/typing, trigger open) | `--field-border-active` (light #AEA18E; dark #81745F) | MAPPED (new token; dark value architect decision) |
| #61BC49 (trigger keyboard focus border) | `--ring`, as 1px border | MAPPED (owner-approved deviation, as OP-9) |
| #F8F5EF (category trigger hover fill) | `--background` | MAPPED (unchanged) |
| #FFFCF7 (input and trigger fill, unit hover fill) | `--card` | MAPPED (unchanged) |
| #C64438 (error border) | `--destructive` | MAPPED (unchanged) |
| #C6BCAE at 55% (disabled) | opacity on rest border | MAPPED (unchanged, OP-9) |
| #619753 (caret in Focus/Typing) | not mapped, browser default | Out of scope |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Fields look permanently hovered and focus shows a heavy green ring | Cause: OP-9 mapped rest border to `--input` (#9C8F7B, darker than design focus) and focus to `--ring` border plus 3px `ring-ring/50` halo. Owner: field states strictly per Figma (UI-031 to UI-035). | 2026-12-09 |
| Border contrast below 3:1 | Accepted by the owner as a deviation (UI-036). | 2026-12-09 |
| "Selected" vs "Focus" for text inputs | Web fact: text inputs match `:focus-visible` on click and Tab; Focus and Typing are one focused state with #AEA18E. Triggers show `:focus-visible` only on keyboard focus; click goes to Open. | 2026-12-09 |
| Token names and dark values | Architect decision: `--field-border` / `--field-border-hover` / `--field-border-active`; dark #403A32 / #5A5246 / #81745F (design has no dark field variants). | 2026-12-09 |
| Focus halo or outline on text fields | Architect decision: none; border change only. Error `--destructive` wins over hover and focus; disabled opacity-based; filled = rest. | 2026-12-09 |
| Placeholder color | Architect decision: stays `--muted-foreground` (not part of the owner complaint). | 2026-12-09 |
| Hover for Ingredient Input (no Hover variant) | Architect decision: follow Field 77:2445 hover #CCBFAC (UI-033). | 2026-12-09 |
| Trigger keyboard focus shape | Architect decision: 1px `--ring` border, no outline or halo (UI-034, UI-035). | 2026-12-09 |

## Frozen notice
This list does not change after Status: FROZEN. A further design change creates `create-dish-v2-v3.md` that states what it supersedes.
