# UI spec: Create Dish V2 v5, trash button instead of «Отмена» in the create dialog (supersedes parts of create-dish-v2.md and create-dish-v2-v4.md)

Status: FROZEN
Version: 5
Date: 2026-12-10
Task: GitHub issue #75 "Published/Private recipes"; owner decision 10 of [ADR 0016](../decisions/0016-published-and-private-recipes.md)
Supersedes: only the parts named in each requirement below, in `docs/ui-specs/create-dish-v2.md` (FROZEN) and `docs/ui-specs/create-dish-v2-v4.md` (FROZEN). Every other requirement of those specs and of `docs/ui-specs/create-dish-v2-v2.md` and `docs/ui-specs/create-dish-v2-v3.md` stays in force.
Source: Figma Desktop Bridge (figma-console-mcp), read-only. File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section: "Create Dish V2 — Modal component" (78:2642), component set "V2 / Create Dish / Modal" (78:2646). Nodes read: "Sticky action bar" 78:2708 (Layout=Wide, State=Empty, 720x98), 78:3170 (Compact, Filled, 358x98), 78:3302 (Compact, Saving, 358x98); for comparison "V2 / Dish Detail / Delete Button" (159:10911, 42x42, same trash drawing, description "Action label: Удалить.") and "V2 / Create Dish / Close Button" (78:2555). Read route: REST-backed structure tools are unavailable (no FIGMA_ACCESS_TOKEN); geometry and colours were taken from plugin `exportAsync` SVG/PNG exports of the nodes above and component metadata via the bridge. The trash in the action bars is not a published component; no component set with its states exists in the file. Version/last modified: unknown. Behaviour (name, tooltip, closing, saving, edit mode, Tab order) comes from ADR 0016 decision 10 and the architect brief of 2026-12-10.

## Scope

Covers, in the create dialog only (`/recipes/new`, `/my-recipes/new`, "Создать блюдо"): the red icon-only trash button that replaces the text button «Отмена» at the left end of the fixed action bar, on mobile (Compact) and desktop (Wide): its presence, placement, size, icon, look in every state, accessible name, what it does, its saving behaviour, Tab order and the 320px width check.

Does not cover and leaves unchanged: the edit dialog («Редактировать блюдо»), whose action bar keeps the text button «Отмена» + «Сохранить» exactly as create-dish-v2 UI-021; the non-form states of the edit dialog (for example «Недостаточно прав для редактирования рецепта.» with its «Отмена»); the right-hand pair «Создать и опубликовать» + «Создать» (create-dish-v2-v4 UI-051..UI-063); the action bar container (padding, border, fill, space-between, save-error slot); Escape and scrim behaviour (create-dish-v2 UI-026).

Platforms: "mobile" means viewport below `sm` (640px, Compact layout); "desktop" means `sm` and wider (Wide layout), as in create-dish-v2.md UI-002/UI-003.

Numbering continues from create-dish-v2-v4.md (last ID UI-063).

## Requirements

### UI-064 Trash button replaces «Отмена» in create mode only
- Frame: Sticky action bar 78:2708 (Wide), 78:3170 (Compact), 78:3302 (Compact Saving); owner decision (ADR 0016 decision 10)
- Applies to: both
- Requirement: In the create dialog the left end of the action bar holds an icon-only trash button and no visible text «Отмена»; the edit dialog keeps the text button «Отмена».
- Supersedes: create-dish-v2 UI-021 ""Отмена" on the left" and its look ("label 13/22 medium foreground, padding 10/24") for create mode only; create-dish-v2 UI-023 acceptance wording "above "Отмена"/"Создать"" for create mode (the error now sits above the trash button and the right-hand pair; its placement is unchanged); create-dish-v2-v4 UI-052 "«Отмена» stays on the left" and the v4 "Out of scope differences" item about the trash icon.
- Details: Present whenever the create form is shown, in every form state (Empty, Typing, Filled, Error, Saving, Scrolled). Edit mode, including its non-form states, renders «Отмена» exactly as create-dish-v2 UI-021 and UI-024.
- Components: EXTEND src/components/recipes/RecipeForm.tsx (create-mode action bar content); REUSE src/components/recipes/recipe-editor-layout.tsx `EditorActions`; `CancelButton` stays for edit mode
- Acceptance: On `/recipes/new` the action bar contains no element with visible text «Отмена» and contains the trash button (UI-070); on `/recipes/<id>/edit` the visible text button «Отмена» is present and no trash icon is rendered.

### UI-065 Placement
- Frame: Sticky action bar 78:2708 (Wide), 78:3170 (Compact), 78:3302 (Compact Saving)
- Applies to: both
- Requirement: The trash button sits at the left content edge of the action bar, vertically centred with the right-hand pair, and the right-hand pair keeps the create-dish-v2-v4 UI-052 layout (globe 12px left of «Создать», pair at the right content edge).
- Details: Measured (design button 42x42, derived from the 20px icon box centred in it): Wide bar 720 wide, trash x 24–66, left inset 24; Compact bar 358 wide, trash x 20–62, left inset 20; identical in the Compact Saving frame. Vertical span y 24.5–66.5, the same as the globe and «Создать». The left inset equals the bar's side padding (create-dish-v2 UI-021: 24 Wide / 20 Compact), so the bar's padding, top border, fill and space-between distribution are unchanged. With the 44px size of UI-066 the button grows by 1px on each side around the same centre; the left edge stays at the bar's content edge. Everything stays on one row (UI-073).
- Components: REUSE src/components/recipes/recipe-editor-layout.tsx (`EditorActions`, `justify-between`)
- Acceptance: At 390px and 1280px the trash button's left edge equals the bar's left content edge (20px / 24px from the bar edge), its vertical centre equals that of «Создать», and the globe and «Создать» positions match create-dish-v2-v4 UI-052.

### UI-066 Size, shape and icon
- Frame: Sticky action bar 78:2708, 78:3170 (trash drawing); V2 / Dish Detail / Delete Button 159:10911 (same drawing in a 42x42 box)
- Applies to: both
- Requirement: The button is a 44x44px square with a 5px radius and a centred 20px trash icon (lucide `Trash2`), with no visible text.
- Details: Design box 42x42; extended to 44x44 as the project minimum target size (create-dish-v2 UI-029, same rule as create-dish-v2-v4 UI-053). Radius 5 (`--radius-control`), as the «Отмена» it replaces (UI-021) and the globe (v4 UI-053); the button has no visible fill at rest, so the radius shows only on hover, pressed and focus. Icon: lid line, handle, body with rounded bottom corners and two inner vertical lines at x 8.33 and 11.67 of a 20px box, stroke 1.67, round caps and joins: matches lucide `Trash2` at 20px (`size-5`) with the default stroke. Same size on mobile and desktop.
- Components: REUSE src/components/ui/button.tsx (`size="icon"`, 44px) with radius and icon-size adjustments; icon `Trash2` from lucide-react (already used in src/components/recipes/RecipeDetail.tsx)
- Acceptance: The button measures 44x44, has 5px corners, contains exactly one 20px `Trash2` svg and no text node.

### UI-067 Rest, hover and pressed look
- Frame: Sticky action bar 78:2708 (Wide, rest), 78:3170 (Compact, rest); hover and pressed are not drawn for the trash and are kept from the control it replaces, create-dish-v2 UI-021 («Отмена» 77:2609: hover fill `--background`, pressed fill `--sidebar-active-item`), which this spec does not supersede
- Applies to: both (hover only where a pointer hovers)
- Requirement: At rest the button has no fill and no border and a `--destructive` icon; on hover it gets a `--background` fill; while pressed it gets a `--sidebar-active-item` fill; the icon stays `--destructive` in all three states.
- Details: Rest icon #A0352B → `--destructive`; fill none (the bar's `--card` #FFFCF7 shows through); no border. Hover fill #F8F5EF → `--background`; pressed fill #E2E7D6 → `--sidebar-active-item` (create-dish-v2 UI-021 and its token table). The icon colour does not switch to `--foreground` on hover (the shared `ghost` variant's hover text colour must not apply). No size or position change between states.
- Components: REUSE src/components/ui/button.tsx with state colours overridden as above
- Acceptance: In light theme at rest the computed background is transparent and the svg stroke colour resolves to #A0352B; hovering gives background #F8F5EF with the icon still #A0352B; while the pointer is down the background is #E2E7D6 with the icon still #A0352B.

### UI-068 Focus look
- Frame: not drawn for the trash; owner-approved rule create-dish-v2 OP-9 (global `:focus-visible`), as for «Отмена» (UI-029) and the globe (v4 UI-055)
- Applies to: both
- Requirement: Keyboard focus shows the project's global focus ring on the button, and pointer focus shows none.
- Details: 2px `--ring` outline with 3px offset from src/index.css `:focus-visible`; fill stays none; the button does not change size. No destructive-coloured ring (the shared `destructive-ghost` focus ring is not used).
- Components: REUSE global `:focus-visible` style in src/index.css
- Acceptance: Tabbing onto the button shows a 2px `--ring` outline; clicking it with the pointer in a test that keeps the dialog open (for example while it is disabled during saving) shows no ring.

### UI-069 Disabled while saving
- Frame: Sticky action bar 78:3302 (Compact, Saving); Saving variants 78:2911 (Wide), 78:3241 (Compact)
- Applies to: both
- Requirement: While a create request runs, the trash button is disabled: it shows its rest look at 60% opacity, reacts to neither hover nor press and does not close the dialog.
- Supersedes: create-dish-v2 UI-024 ""Отмена" ... disabled" and its "Отмена 60%" detail for create mode (the trash button takes its place); create-dish-v2-v4 UI-060 "«Отмена» disabled" in its list of unchanged UI-024 parts, for create mode.
- Details: Design: trash icon #C6BCAE at full layer opacity (78:3302). Mapped by the owner-approved rule create-dish-v2 OP-9 ("#c6bcae disabled text/border → opacity on existing tokens") and the «Отмена» precedent (60%): icon `--destructive` at 60% opacity. Disabled regardless of which create button started the save (v4 UI-060). The disabled state is exposed to assistive technology. After a failed save it is enabled again (create-dish-v2 UI-023); after a successful save the dialog closes (v4 UI-061).
- Components: EXTEND src/components/recipes/RecipeForm.tsx; REUSE src/components/ui/button.tsx with opacity override (the shared default is 50%)
- Acceptance: With a pending create service, the trash button is disabled (`disabled` or `aria-disabled="true"`), its computed opacity is 0.6, hovering does not change its background, and clicking it leaves the dialog open and the route unchanged.

### UI-070 Accessible name and tooltip
- Frame: icon-only trash in 78:2708 / 78:3170; owner decision (architect brief 2026-12-10)
- Applies to: both
- Requirement: The button's accessible name is exactly «Отмена», and the same text is its native tooltip (`title`).
- Details: The icon is hidden from assistive technology (`aria-hidden`). The tooltip is the browser's native `title` tooltip on pointer hover; no custom tooltip component is added (same as v4 UI-057). On touch devices no tooltip is required. It is a real `button` element of type button (it never submits the form) and is reachable with Tab.
- Components: REUSE src/components/ui/button.tsx
- Acceptance: On `/recipes/new` `getByRole('button', { name: 'Отмена' })` exists, has `title="Отмена"` and `type="button"`, and its svg has `aria-hidden="true"`.

### UI-071 Action: close without saving
- Frame: not designed (create-dish-v2 OP-7); owner decision (ADR 0016 decision 10)
- Applies to: both
- Requirement: Activating the trash button closes the create dialog without saving and without a confirmation, exactly as «Отмена» did and as Escape does.
- Details: Same behaviour as create-dish-v2 UI-026 for «Отмена»: close target is the list route of the current scope (`/recipes` or `/my-recipes`), no request is sent, no notice is shown, entered data is discarded, focus returns as UI-026 specifies. Activation by click, tap, Enter or Space. Not available while saving (UI-069). The red colour and the trash icon do not add a confirmation step.
- Components: REUSE existing cancel handling (`onCancel`) in src/components/recipes/RecipeForm.tsx and src/components/recipes/RecipeEditor.tsx
- Acceptance: With a partly filled form on `/recipes/new`, clicking the trash button returns to `/recipes` with no service call and no dialog or notice; on `/my-recipes/new` it returns to `/my-recipes`; pressing Enter or Space on the focused button does the same.

### UI-072 Tab order in the create action bar
- Frame: Sticky action bar 78:2708 / 78:3170 (left-to-right order)
- Applies to: both
- Requirement: In create mode the Tab order at the end of the form is the trash button («Отмена»), «Создать и опубликовать», «Создать».
- Supersedes: create-dish-v2-v4 UI-062 for create mode (its order is unchanged except that the first stop is now the trash button with the accessible name «Отмена»); create-dish-v2 UI-029 Tab order wording ""Отмена", primary" stays for edit mode.
- Details: Visual order and DOM order match. Edit mode unchanged («Отмена», «Сохранить»).
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Keyboard-only from the last link control, Tab reaches the button named «Отмена» (the trash), then «Создать и опубликовать», then «Создать».

### UI-073 One row down to 320px
- Frame: Sticky action bar 78:3170 / 78:3302 (narrowest designed width 358); analyst check at 320px (not designed)
- Applies to: mobile
- Requirement: At 320px viewport width the trash button, the globe button and the primary button stay on one row in every create state, including Saving, with no overflow and no horizontal scrolling.
- Supersedes: the create-dish-v2-v4 Notes estimate for 320px ("about 303px, which may not fit"), for create mode.
- Details: Analyst calculation: bar content width 320 − 2 × 20 = 280px. Rest: trash 44 + globe 44 + gap 12 + «Создать» about 102 = about 202px, leaving about 78px between trash and globe (at least the 12px row gap). Saving: 44 + 44 + 12 + «Сохранение…» about 137 = about 237px, plus the 12px minimum gap = about 249px ≤ 280px, about 31px spare. Result: fits at 320px with the icon-only left button; no design change is needed. The gap between the trash and the globe is whatever space-between leaves, never below 12px.
- Components: REUSE src/components/recipes/recipe-editor-layout.tsx (`EditorActions`)
- Acceptance: At 320px in the Saving state the three buttons share one row, the document has no horizontal scroll (`scrollWidth` equals `clientWidth` for the page and the dialog), and the right edge of «Сохранение…» is within the bar's content box.

### UI-074 Tokens and dark theme
- Frame: 78:2708 / 78:3170 / 78:3302 (light only; no dark variant of the bar with the trash exists)
- Applies to: both
- Requirement: The trash button uses only semantic tokens and opacity, so it works in the dark theme.
- Details: Dark values from `.dark` in src/index.css: icon `--destructive` #F4A398, hover fill `--background` #201E1A, pressed fill `--sidebar-active-item` #3D4732, focus `--ring` #A5B58A, bar `--card` #2B2823. Contrast (analyst estimate, non-text graphic, 3:1 required): light #A0352B on #FFFCF7 about 6.7:1, on #F8F5EF about 6.3:1, on #E2E7D6 about 5.5:1; dark #F4A398 on #2B2823 about 7.4:1, on #201E1A about 7.9:1, on #3D4732 about 5.4:1. Disabled (60%) is below 3:1 in light theme, which is allowed for disabled controls and matches the «Отмена» precedent.
- Components: REUSE tokens in src/index.css
- Acceptance: No hex or palette colour classes in the new markup; in dark theme the trash icon is visible at rest, on hover and when pressed.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #A0352B (trash icon stroke) | --destructive | MAPPED |
| #C6BCAE (trash icon, Saving) | --destructive at 60% opacity (create-dish-v2 OP-9, «Отмена» precedent) | MAPPED (owner-approved deviation) |
| no fill at rest (bar #FFFCF7) | none; bar --card | MAPPED |
| hover fill (not drawn; kept from «Отмена» #F8F5EF) | --background (create-dish-v2 UI-021) | MAPPED |
| pressed fill (not drawn; kept from «Отмена» #E2E7D6) | --sidebar-active-item (create-dish-v2 UI-021) | MAPPED |
| focus (not drawn) | --ring via global `:focus-visible` (create-dish-v2 OP-9) | MAPPED |
| Size 42x42 | 44x44 (`size-11`), project minimum target | MAPPED (extended per create-dish-v2 UI-029) |
| Radius 5 | `rounded-(--radius-control)` (`--radius-control: 5px`) | MAPPED |
| Trash 20x20, stroke 1.67 | lucide `Trash2`, `size-5` | MAPPED |
| Left inset 24 (Wide) / 20 (Compact) | bar side padding `px-5 sm:px-6` (unchanged) | MAPPED |

## Notes
- Hover and pressed looks of the trash are not drawn in Figma. They are not invented: the trash takes the place of «Otmena» (ADR 0016 decision 10), and create-dish-v2 UI-021's hover and pressed fills for that control are not superseded by this spec, so they continue to apply (UI-067). If the owner wants a destructive hover tint instead, that needs a further version.
- The Saving frame shows the trash icon in #C6BCAE without layer opacity, whereas the globe uses #C6BCAE at 60%. Both map to their token at 60% opacity under OP-9, so the two disabled icons look consistent.
- 320px: with the icon-only left button the Saving row needs about 249px of 280px and fits (UI-073); the risk noted in create-dish-v2-v4 no longer applies to create mode. Edit mode keeps the text «Отмена» + «Сохранение…» (no globe), about 98 + 12 + 137 = 247px, which also fits.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Replace «Отмена» in the create dialog | Yes, with the red icon-only trash button from the mockup; edit dialog keeps «Отмена» (ADR 0016 decision 10) | 2026-12-10 |
| Name and tooltip | Accessible name and native `title` «Отмена» (architect brief) | 2026-12-10 |
| Action | Closes without saving and without confirmation, like «Отмена» and Escape (create-dish-v2 UI-026, OP-7) | 2026-12-10 |
| Saving | Disabled and inert while saving (create-dish-v2 UI-024) | 2026-12-10 |
| Tab order | Trash, globe, «Создать» (architect brief) | 2026-12-10 |
| Platforms | Same on mobile (Compact) and desktop (Wide) | 2026-12-10 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `create-dish-v2-v6.md` that states what it supersedes.
