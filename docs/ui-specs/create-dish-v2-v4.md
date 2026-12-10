# UI spec: Create Dish V2 v4, «Создать и опубликовать» icon button (supersedes parts of create-dish-v2.md and create-dish-v2-v3.md)

Status: FROZEN
Version: 4
Date: 2026-12-10
Task: GitHub issue #75 "Published/Private recipes"; owner decision 5 of [ADR 0016](../decisions/0016-published-and-private-recipes.md)
Supersedes: only the parts named in each requirement below, in `docs/ui-specs/create-dish-v2.md` (FROZEN) and `docs/ui-specs/create-dish-v2-v3.md` (FROZEN). Every other requirement of those specs and of `docs/ui-specs/create-dish-v2-v2.md` stays in force.
Source: Figma Desktop Bridge (figma-console-mcp), read-only. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section: "Create Dish V2 — Modal component" (78:2642). Nodes read: component set "V2 / Create Dish / Modal" (78:2646; Layout = Wide | Compact, State = Empty | Typing | Filled | Error | Saving | Scrolled); "Sticky action bar" frames 78:2708 (Wide, Empty, 720x98), 78:3170 (Compact, Filled, 358x98), 78:3302 (Compact, Saving, 358x98); variants 78:2911 (Wide, Saving) and 78:3241 (Compact, Saving) as full screenshots; component set "V2 / Create Dish / Create and Publish Button" (159:10648; State = Default 159:10638 | Hover 159:10640 | Pressed 159:10642 | Focus 159:10644 | Disabled 159:10646; description "Icon action: Создать и опубликовать. Uses a globe and the existing green secondary action styles."). Read route: REST-backed structure tools are unavailable (no FIGMA_ACCESS_TOKEN); geometry and colours were taken from plugin `exportAsync` SVG/PNG exports of the nodes above and component metadata via the bridge. Version/last modified: unknown. Behaviour (what each button saves, edit mode, saving, success) comes from ADR 0016 decision 5 and the architect brief of 2026-12-10.

## Scope

Covers, in the create dialog only (`/recipes/new`, `/my-recipes/new`, "Создать блюдо"): the icon-only button «Создать и опубликовать» in the fixed action bar, its placement on mobile (Compact) and desktop (Wide), its look in every state, what it submits, its behaviour during saving, after success and after failure, and the fact that «Создать» now creates an unpublished recipe.

Does not cover and leaves unchanged: the edit dialog («Редактировать блюдо», «Сохранить»), which gets no publish control; all form fields; the «Отмена» button; the action bar container (padding, border, fill, error slot); the recipe page menu item (`docs/ui-specs/recipe-context-menu-v2.md`).

Platforms: "mobile" means viewport below `sm` (640px, Compact layout); "desktop" means `sm` and wider (Wide layout), as in create-dish-v2.md UI-002/UI-003.

Numbering continues from create-dish-v2-v3.md (last ID UI-050).

## Requirements

### UI-051 Button presence: create dialog only
- Frame: Sticky action bar 78:2708 (Wide), 78:3170 (Compact); owner decision (ADR 0016 decision 5)
- Applies to: both
- Requirement: The create dialog's action bar contains the icon-only button «Создать и опубликовать»; the edit dialog's action bar does not.
- Supersedes: create-dish-v2 UI-021 "shows «Отмена» on the left and the primary submit button on the right" for create mode only (the right side now holds two buttons, UI-052).
- Details: Present whenever the create form is shown. In edit mode the bar stays «Отмена» + «Сохранить» exactly as today; the edit form never sends a publication status (ADR 0016 "save_recipe").
- Components: EXTEND src/components/recipes/RecipeForm.tsx (action bar content)
- Acceptance: On `/recipes/new` a button named «Создать и опубликовать» exists; on `/recipes/<id>/edit` no such button exists.

### UI-052 Placement in the action bar
- Frame: Sticky action bar 78:2708 (Wide), 78:3170 (Compact), 78:3302 (Compact Saving)
- Applies to: both
- Requirement: The button sits immediately to the left of «Создать», 12px from it, vertically centred with it, and the pair is right-aligned in the bar while «Отмена» stays on the left.
- Details: Measured: Wide bar 720 wide, globe button x 540–582, «Создать» x 594–696, right inset 24; Compact bar 358 wide, globe button x 182–224, «Создать» x 236–338, right inset 20; Compact Saving: globe x 147–189, «Сохранение…» x 201–338. Gap globe-to-primary 12px in every frame, identical on mobile and desktop. Both buttons share a vertical centre (design y 24.5–66.5 for both). The action bar's own padding, top border and fill are unchanged (create-dish-v2 UI-021). All three buttons stay on one row; nothing overflows the bar or causes horizontal scrolling of the dialog or page (see Notes for the 320px estimate).
- Components: EXTEND src/components/recipes/RecipeForm.tsx; REUSE src/components/recipes/recipe-editor-layout.tsx (`EditorActions`)
- Acceptance: At 390px and 1280px the globe button's right edge is 12px left of «Создать»'s left edge, their vertical centres match, «Создать»'s right edge sits at the bar's right content edge, «Отмена» is at the left; no horizontal scrollbar at 360px in the Saving state.

### UI-053 Size, shape and icon
- Frame: Create and Publish Button 159:10648 (all states)
- Applies to: both
- Requirement: The button is a 44x44px square with a 5px radius and a centred 20px globe icon, no visible text.
- Details: Design size 42x42 in every state; extended to 44x44 as the project minimum target size (create-dish-v2 UI-029, same rule as the recipe menu trigger). Radius 5 (`--radius-control`). Icon: lucide `Globe` (design: circle, meridian, equator), 20x20, lucide default stroke (1.67 at 20px), centred. Same size on mobile and desktop.
- Components: REUSE src/components/ui/button.tsx (`size="icon"`, 44px) with radius and icon-size adjustments; icon from lucide-react
- Acceptance: The button measures 44x44, has 5px corners and contains one 20px Globe icon and no text node.

### UI-054 Default, Hover and Pressed look
- Frame: State=Default 159:10638, State=Hover 159:10640, State=Pressed 159:10642
- Applies to: both (hover only where a pointer hovers)
- Requirement: At rest the button has no fill and no border and a `--primary` icon; on hover it gets a `--sidebar-active-item` fill; while pressed it gets a `--sidebar-active-item` fill and a 1px `--primary` border.
- Details: Default: fill none (the bar's `--card` shows through), border none, icon #66734F → `--primary`. Hover: fill #E2E7D6 → `--sidebar-active-item`, icon unchanged. Pressed: fill #E2E7D6 → `--sidebar-active-item`, 1px inside border #66734F → `--primary`, icon unchanged. Size and position do not change between states (the border is inside the 44px box, no layout shift). Same colour roles as the «Отмена» pressed fill (create-dish-v2 UI-021).
- Components: REUSE src/components/ui/button.tsx (`ghost` base) with state colours overridden as above
- Acceptance: In light theme at rest the computed background is transparent and the icon colour is #66734F; hovering gives background #E2E7D6; while the pointer is down the background is #E2E7D6 with a 1px #66734F border.

### UI-055 Focus look
- Frame: State=Focus 159:10644
- Applies to: both
- Requirement: Keyboard focus shows the project's global focus ring on the button.
- Details: Design: fill #FFFCF7 with a 2px #61BC49 inside stroke. Mapped by the existing owner-approved rule create-dish-v2 OP-9 ("#61bc49 focus strokes → --ring via global `:focus-visible`"): 2px `--ring` outline with 3px offset from src/index.css; fill stays none (the bar's `--card`, equal to #FFFCF7). Focus by pointer click shows no ring (`:focus-visible` behaviour).
- Components: REUSE global `:focus-visible` style in src/index.css
- Acceptance: Tabbing onto the button shows a 2px `--ring` outline; the button does not change size.

### UI-056 Disabled look
- Frame: State=Disabled 159:10646; Saving 78:2911 (Wide), 78:3241 / 78:3302 (Compact)
- Applies to: both
- Requirement: When disabled the button shows its rest look (no fill, no border) at 60% opacity and reacts to neither hover nor press.
- Details: Design: icon #C6BCAE with 60% layer opacity. Mapped by the existing owner-approved rule create-dish-v2 OP-9 ("#c6bcae disabled text/border → opacity on existing tokens") and the «Отмена» precedent (disabled 60% opacity, create-dish-v2 UI-021): icon `--primary` at 60% opacity. No hover or pressed fill while disabled; cursor not a pointer.
- Components: REUSE src/components/ui/button.tsx with opacity override (the shared default is 50%)
- Acceptance: In the Saving state the button's computed opacity is 0.6 and hovering it does not change its background.

### UI-057 Accessible name and tooltip
- Frame: Create and Publish Button 159:10648 (icon-only; component description "Icon action: Создать и опубликовать"); owner decision
- Applies to: both
- Requirement: The button's accessible name is exactly «Создать и опубликовать», and the same text is its native tooltip (`title`).
- Details: The icon is hidden from assistive technology. The tooltip is the browser's native `title` tooltip on pointer hover (no custom tooltip component exists in src/components/ui; none is added). On touch devices no tooltip is required. The button is a real button reachable with Tab.
- Components: REUSE src/components/ui/button.tsx
- Acceptance: `getByRole('button', { name: 'Создать и опубликовать' })` exists and has `title="Создать и опубликовать"`; its svg has `aria-hidden="true"`.

### UI-058 What each create button saves
- Frame: owner decision (ADR 0016 decision 5); buttons in 78:2708 / 78:3170
- Applies to: both
- Requirement: «Создать и опубликовать» submits the same form with the same validation as «Создать» and creates the recipe already published; «Создать» creates it unpublished.
- Supersedes: create-dish-v2 UI-021 "Primary submits the form" in that the create form now has two submit actions with different publication results.
- Details: Validation, error display and focus on the first invalid control are exactly create-dish-v2 UI-022 and create-dish-v2-v3 UI-038..UI-046 for both buttons; an invalid form sends no request from either button. «Создать» → `createRecipe(draft, photo, { publish: false })`; globe → `{ publish: true }`; publishing happens in the same save (ADR 0016 "save_recipe"), there is no second request and no intermediate unpublished state visible to the user. The photo flow (create-dish photo spec, ADR 0015) is identical for both.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Submitting a valid form with «Создать и опубликовать» calls the create service once with publish = true; with «Создать» once with publish = false; submitting an empty form with the globe button shows "Введите название блюда" (and the other UI-022 messages), moves focus to the title and sends nothing.

### UI-059 Enter key submits as «Создать»
- Frame: none (analyst default derived from ADR 0016 decision 5; see Notes)
- Applies to: both
- Requirement: Implicit form submission (Enter in a single-line field) behaves exactly like «Создать» and creates an unpublished recipe.
- Details: Publishing is an explicit action; keyboard submission must not publish by accident even though the globe button precedes «Создать» in the visual and Tab order.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Typing a valid recipe and pressing Enter in "Название блюда" calls the create service with publish = false.

### UI-060 Saving state with two buttons
- Frame: Saving 78:2911 (Wide), 78:3241 and 78:3302 (Compact)
- Applies to: both
- Requirement: While a create request runs, started by either button, both «Создать и опубликовать» and «Создать» are disabled, «Создать» reads «Сохранение…», and no second request can be started.
- Supersedes: create-dish-v2 UI-024 in that the globe button joins the controls disabled while saving; the rest of UI-024 (fields, dropdowns, «Отмена» disabled, «Сохранение…» in the normal filled colour, status announcement, no close while saving) stays.
- Details: The design's Saving variants show the globe in its Disabled look (UI-056) and «Сохранение…» in the primary button whichever button started the save. Repeated clicks, taps or Enter on either button send nothing. The disabled state of the globe button is exposed to assistive technology the same way as «Создать» is today (the mechanism used for «Создать» in RecipeForm, so focus is not lost from the pressed button). After the request finishes the buttons return to their enabled states unless the dialog has closed.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: After clicking «Создать и опубликовать» with a pending service, the globe button is disabled (`disabled` or `aria-disabled="true"`), the primary reads «Сохранение…», further clicks on either button make no second service call, Escape does not close the dialog.

### UI-061 Success and failure after «Создать и опубликовать»
- Frame: not designed; owner decision (architect brief 2026-12-10); current behaviour of create-dish-v2 UI-023 and UI-025
- Applies to: both
- Requirement: After a successful save from either button the dialog closes with the same success notice and the same navigation as «Создать» today; after a failed save the same save-error message appears in the action bar and both buttons are enabled again.
- Details: Success: same notice text as «Создать» today («Успешно создано»; «Рецепт сохранён, но фото не загружено» when only the photo failed) and the same destination route. No separate publish notice. Failure: create-dish-v2 UI-023 copy and placement unchanged («Не удалось сохранить рецепт. Попробуйте ещё раз.» or the 23503 copy), `role="alert"`, entered data kept, nothing published. The recipe created with «Создать» from the "Все рецепты" scope does not appear in that list (ADR 0016 "Consequences"); this is expected, not an error.
- Components: REUSE existing success/failure handling in src/components/recipes/RecipeForm.tsx and src/pages/recipes/RecipesPage.tsx
- Acceptance: A successful «Создать и опубликовать» shows «Успешно создано» and ends on the same route as a successful «Создать»; with the service rejecting, the action bar shows «Не удалось сохранить рецепт. Попробуйте ещё раз.» and both buttons are enabled.

### UI-062 Tab order in the action bar
- Frame: Sticky action bar 78:2708 / 78:3170 (left-to-right order)
- Applies to: both
- Requirement: In create mode the Tab order at the end of the form is «Отмена», «Создать и опубликовать», «Создать».
- Supersedes: create-dish-v2 UI-029 Tab order ending "«Отмена», primary" for create mode only.
- Details: Visual order and DOM order match. Edit mode unchanged.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Keyboard-only from the last link field, Tab reaches «Отмена», then «Создать и опубликовать», then «Создать».

### UI-063 Tokens and dark theme
- Frame: 159:10648 (light only; no dark variant of the button exists)
- Applies to: both
- Requirement: The button uses only semantic tokens and opacity, so it works in the dark theme.
- Details: Dark values from `.dark` in src/index.css: icon `--primary` #A5B58A, hover/pressed fill `--sidebar-active-item` #3D4732, pressed border `--primary`, focus `--ring` #A5B58A, bar `--card` #2B2823. Contrast (analyst estimate): light icon #66734F on #FFFCF7 about 4.9:1 and on #E2E7D6 about 4.1:1 (non-text graphic, above 3:1); dark #A5B58A on #2B2823 about 7:1, on #3D4732 about 5:1.
- Components: REUSE tokens in src/index.css
- Acceptance: No hex or palette colour classes in the new markup; in dark theme the globe is visible at rest, on hover and when pressed.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #66734F (globe icon; pressed border) | --primary | MAPPED |
| #E2E7D6 (hover and pressed fill) | --sidebar-active-item | MAPPED |
| #FFFCF7 (focus fill; action bar) | --card (no extra fill on the button) | MAPPED |
| #61BC49 2px (focus stroke) | --ring via global `:focus-visible` (create-dish-v2 OP-9) | MAPPED (owner-approved deviation) |
| #C6BCAE + 60% opacity (disabled icon) | --primary at 60% opacity (create-dish-v2 OP-9, «Отмена» precedent) | MAPPED (owner-approved deviation) |
| #619753 («Создать» fill, context only) | --primary (create-dish-v2 OP-9) | MAPPED (unchanged) |
| Radius 5 | `rounded-(--radius-control)` (`--radius-control: 5px`) | MAPPED |
| Size 42x42 | 44x44 (`size-11`), project minimum target | MAPPED (extended per create-dish-v2 UI-029) |
| Gap 12 to «Создать» | Tailwind spacing 3 | MAPPED |
| Globe 20x20, stroke 1.67 | lucide `Globe`, `size-5` | MAPPED |

## Out of scope differences
These differences between the mockup and the current code are not requirements of this spec.
- The action bars of 78:2646 show a destructive trash icon at the left where the code has the text button «Отмена» (78:2708, 78:3170, 78:3302). Not part of issue #75; «Отмена» stays as in create-dish-v2 UI-021.
- The Saving variants show "Положить в группу" and "Выберите категорию" fields at full opacity; field disabled looks stay as create-dish-v2 UI-024.

## Notes
- UI-059 (Enter submits unpublished) is not shown in Figma and was not named in the owner decisions passed to the analyst. It follows from ADR 0016 decision 5 ("Создать" saves unpublished; publishing is the explicit globe action) and keeps the existing Enter behaviour. Recorded as an analyst default instead of blocking, per the architect brief; the architect should confirm it with the owner or request a v5.
- Width at 320px (analyst estimate, not designed): bar content width 280px; «Отмена» about 98px, gaps 12 + 12, globe 44px, «Создать» about 102px → about 268px, fits; in the Saving state «Сохранение…» is about 137px → about 303px, which may not fit at 320px. The design has no frame narrower than 358px. UI-052 requires no overflow; if that cannot be met at 320px without changing the design, the developer reports to the architect instead of choosing a layout.
- Disabled opacity: the shared `Button` default is 50%; the design and the «Отмена» precedent use 60% (UI-056).

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Where the publish-on-create control exists | Create dialog only; the edit dialog has no publish control (ADR 0016 decision 5) | 2026-12-10 |
| What the buttons save | «Создать» creates unpublished; «Создать и опубликовать» validates and submits the same form and creates the recipe published, in one save (ADR 0016 decision 5) | 2026-12-10 |
| Control form and name | Icon-only globe button to the left of «Создать», accessible name and tooltip «Создать и опубликовать» | 2026-12-10 |
| Saving | Both buttons disabled during saving (Saving variant) | 2026-12-10 |
| Success and navigation | Same notice and navigation as «Создать» today | 2026-12-10 |
| Platforms | Same behaviour on mobile (Compact) and desktop (Wide) | 2026-12-10 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `create-dish-v2-v5.md` that states what it supersedes.
