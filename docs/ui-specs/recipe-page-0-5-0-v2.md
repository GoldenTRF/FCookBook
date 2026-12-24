# UI spec: Recipe page 0.5.0 v2, owner corrections (supersedes parts of recipe-page-0-5-0.md and recipe-groups.md)

Status: FROZEN
Version: 2
Date: 2026-12-24
Task: GitHub issue #147 "Redesign 0.5.0 step 05: recipe page"
Source: not designed. All requirements are owner decisions (2026-12-24) taken after `docs/ui-specs/recipe-page-0-5-0.md` was frozen, passed by the architect; no Figma frame was read for this version (no Figma reading was needed). Visual references, where a requirement keeps an existing look, are the frames already cited in `recipe-page-0-5-0.md`.

## Scope

A delta spec on top of the frozen `docs/ui-specs/recipe-page-0-5-0.md` (recipe page at `/recipes/:id` and `/my-recipes/:id`, all widths, both themes). Covers: rounding of recalculated ingredient amounts; the done step as a checkbox row that unmarks on activation, with «Показать» / «Скрыть» as a separate expand control; the accessible description of not-done steps; the failure paths of «Поделиться»; the groups line on the recipe page replacing the "Группы" detail section of `recipe-groups.md`; the corrected focus-order acceptance.

Does not cover: anything not named below. No visual change beyond what is stated; colours and tokens stay as in the mapping table of `recipe-page-0-5-0.md`.

Width classes, "Mobile size" and "Desktop size" are as defined in `recipe-page-0-5-0.md`. Numbering continues from `recipe-page-0-5-0.md` (last ID UI-077).

## Supersedes

Exactly the following parts are superseded. Everything else stays in force unchanged.

`recipe-page-0-5-0.md` (FROZEN):
- UI-026: only the Details clause «no extra rounding is added by this spec» (by UI-078). The rest of UI-026 (formula, formatter, decimal comma, units, «по вкусу», no quantity, acceptance examples) stays in force.
- UI-035: only the Details sentence «If no not-done step remains, focus goes to the toggle of the step just marked (UI-036)» (by UI-079: focus goes to the row of the step just marked). The rest of UI-035 stays in force.
- UI-036: only the separate toggle: in the Requirement, «a 44 × 44 toggle at the left» as a control of its own (the `--sidebar-active-item` circle with the `--primary` check stays as the visual mark at the left of the row); the Details sentence «Toggle: button with `aria-pressed="true"` and name «Снять отметку с шага N»»; and the Acceptance clause «a button «Снять отметку с шага 1» with `aria-pressed="true"`» (by UI-079, UI-081). In force: one 44 px line, struck title (or first text line) in `--muted-foreground` on one line with an ellipsis, the «Показать» button at the right with its look and `aria-expanded="false"` controlling the step text, done steps start collapsed on every page open.
- UI-038: entirely (by UI-080).
- UI-050: only the Details sentence «The toast appears only after a successful copy» and the implication of the Requirement that copying happens only when the system share is unavailable (by UI-083, UI-084). In force: title and canonical URL, system share when available, cancel does nothing, menu closes and focus returns to ⋯ after the action, acceptance.
- UI-072: the Requirement's item «step controls (checkbox rows; done-step toggle then «Показать»/«Скрыть»)» and the whole Acceptance (by UI-086). The rest of the Requirement and the Details stay in force.

Extended, not superseded (the stated text stays in force; the new ID adds to it): UI-033 and UI-034 (accessible description, UI-082; done steps are also checkboxes, UI-079); UI-035 and UI-073 (Enter also activates a step row, UI-079/UI-080); UI-037 («Показать» never toggles the check, UI-081); UI-052 (the same toast also shows the copy failure text, UI-084).

`recipe-groups.md` (FROZEN), already superseded on the recipe page by `recipe-page-0-5-0.md` UI-044 (owner decision 3 of 2026-12-24), recorded here because `recipe-page-0-5-0.md` did not list it:
- UI-061 «Detail "Группы" section position»: entirely (by UI-085).
- UI-062 «Detail groups pills»: entirely (by UI-085).
- UI-063 «Detail groups empty text»: entirely (by UI-085).
- Consequential clauses that describe the same detail section: UI-058 only the Details reference «the detail … shows the saved groups (UI-061 to UI-063)» (now the UI-044 line) and the Acceptance clauses «opening its detail shows the pill "Любимые"» (now a chip under «Группы · видны только вам») and «shows "Группы не выбраны" in the detail» (now: no groups line); UI-065 only the Details sentence «Detail: the "Группы" section heading is in the same heading level as the other sections, pills are a list»; UI-066 only the words «and the detail section» (tokens for the groups line follow `recipe-page-0-5-0.md` UI-076).
- Remaining in force: nothing of UI-061, UI-062, UI-063 remains in force anywhere, because the recipe page is the only recipe detail view (the dish-detail dialog was superseded by `recipe-page.md`). UI-051 stays in force: its creator-only rule matches UI-044, and its «"Группы" section in the detail» now means the UI-044 groups line. All form requirements of `recipe-groups.md` (UI-052 … UI-060, UI-064, UI-065 and UI-066 otherwise) stay in force.

## Requirements

### UI-078 Rounding of recalculated amounts
- Frame: not designed; owner decision 2026-12-24 (refines recipe-page-0-5-0 UI-026)
- Applies to: both
- Requirement: When the chosen servings differ from the recipe's servings, each recalculated quantity is rounded to the nearest value with at most 2 decimal places and shown without trailing zeros; a positive recalculated quantity that would round to 0 is shown as «0,01» with its unit; at the recipe's own servings quantities are shown unrounded, as before.
- Details: Russian decimal comma and the unit unchanged (UI-026). «по вкусу» and ingredients without a quantity are unaffected. Choosing the recipe's servings again (stepper or «Вернуть», UI-025) shows the unrounded stored quantities.
- Components: EXTEND src/components/recipes/RecipeIngredients.tsx / recipe-ingredient-amount.ts (amount display)
- Acceptance: recipe servings 6, chosen 7: 1 шт. → «1,17 шт.»; recipe servings 1, chosen 2: 300 г → «600 г»; recipe servings 6, chosen 9: «450 г» and «1,5 шт.» (no trailing zeros); a quantity 0.001 at recipe servings 100, chosen 1 shows «0,01» with its unit; at the recipe's own servings a stored 0.333 shows «0,333».

### UI-079 Done step stays one checkbox row
- Frame: Step Status=Done collapsed (373:75529, 373:75541; dark 373:75671) for the look; owner decision 2026-12-24
- Applies to: both
- Requirement: A done (collapsed) step is one `role="checkbox"` row with `aria-checked="true"` and the same accessible name as when not done («Шаг N: <title>», «Шаг N» without a title); there is no separate toggle control at the left.
- Details: The circle with the check at the left is part of the row and not a control of its own (`aria-hidden` as the check icon in UI-030). The row's accessible name does not include «Показать» / «Скрыть». Marking (UI-035) is unchanged, except: when no not-done step remains after marking, focus goes to the row (checkbox) of the step just marked. Activation of any step row, done or not, accepts tap, click, Space and Enter.
- Components: EXTEND src/components/recipes/RecipeSteps.tsx
- Acceptance: with step 1 «Тесто» done, `getByRole('checkbox', { name: 'Шаг 1: Тесто' })` has `aria-checked="true"`; no button named «Снять отметку с шага 1» and no element with `aria-pressed` exists in the step; marking the last not-done step leaves `document.activeElement` on that step's checkbox.

### UI-080 Unmarking a step by activating its row
- Frame: caption 373:85125 §2 («повторное нажатие … снимает отметку»); owner decision 2026-12-24
- Applies to: both
- Requirement: Activating a done step's row again (tap, click, Space, Enter — the same input as marking) marks it not done: it returns to the full step layout (current if it is now the first not-done step, otherwise next), the counter updates, and focus stays on that row.
- Details: After unmarking the row has `aria-checked="false"` and keeps its accessible name. The change is stored as in UI-040 / UI-042.
- Components: EXTEND src/components/recipes/RecipeSteps.tsx
- Acceptance: with steps 1–3 of 5 done, activating checkbox «Шаг 2: …» by click, and in separate runs by Space and by Enter, makes step 2 current with `aria-checked="false"`, keeps `document.activeElement` on checkbox «Шаг 2: …», and the counter reads «Выполнено 2 из 5».

### UI-081 «Показать» / «Скрыть» only expands and collapses
- Frame: Step Status=Done expanded (373:75553, 373:75565); owner decision 2026-12-24
- Applies to: both
- Requirement: «Показать» / «Скрыть» is a separate button, after the done row in the Tab order, that only expands or collapses the step body (UI-037) and never changes the step's checked state.
- Details: Activating it does not change `aria-checked`, the counter, the current step or the stored checks. Focus stays on the button (UI-037).
- Components: EXTEND src/components/recipes/RecipeSteps.tsx
- Acceptance: with step 1 done, clicking «Показать» (and pressing Enter or Space on it) shows the body and the text «Скрыть»; checkbox «Шаг 1: …» still has `aria-checked="true"` and the counter is unchanged; clicking «Скрыть» collapses with the same result.

### UI-082 Step body as the accessible description of a not-done step
- Frame: not designed; owner decision 2026-12-24 (accessibility addition to UI-033 / UI-034)
- Applies to: both
- Requirement: A not-done step's checkbox has the step body as its accessible description (`aria-describedby` referencing the body element), for steps with and without a title; a done step's checkbox has no accessible description.
- Details: For a done step the body is reachable through the «Показать» region (UI-037, UI-081). The accessible name stays as in UI-034 / UI-039.
- Components: EXTEND src/components/recipes/RecipeSteps.tsx
- Acceptance: a not-done step «Шаг 3: Начинка» with body «Смешайте творог…» has accessible description «Смешайте творог…»; a not-done untitled step «Шаг 5» has its body as description; a done step's checkbox has no `aria-describedby` / empty description.

### UI-083 «Поделиться» fallback paths
- Frame: Action Menu description; Mobile Share Toast 373:81106; owner decision 2026-12-24 (refines UI-050)
- Applies to: both
- Requirement: When the system share sheet is unavailable, «Поделиться» copies the canonical `<origin>/recipes/<id>` link and shows «Ссылка скопирована» (UI-052); when `navigator.share` rejects with an `AbortError` (user cancelled) nothing happens; when it rejects with any other error, the link is copied and «Ссылка скопирована» is shown in the same way.
- Details: Canonical link also from `/my-recipes/<id>` (UI-050). In every path the menu closes and focus returns to ⋯ (UI-050).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: without `navigator.share`, the clipboard receives `<origin>/recipes/42` and `getByRole('status')` contains «Ссылка скопирована»; with `navigator.share` rejecting `DOMException('…', 'AbortError')` the clipboard is not written and no toast appears; with it rejecting another error the clipboard receives the link and «Ссылка скопирована» appears.

### UI-084 Copy failure notice
- Frame: Toast 371:25576 (surface of UI-052); owner decision 2026-12-24
- Applies to: both
- Requirement: When copying the link in UI-083 fails, or the clipboard API is missing, the page shows «Не удалось скопировать ссылка» — exact copy: «Не удалось скопировать ссылку» — through the same toast as «Ссылка скопирована» (UI-052) and no «Ссылка скопирована».
- Details: Same surface, position and `role="status"` region as UI-052; no other visual requirement is added. Applies to both the "share unavailable" path and the "share rejected with a non-abort error" path.
- Components: REUSE src/components/recipes/SuccessToast.tsx; EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: without `navigator.share` and with `navigator.clipboard.writeText` rejecting, `getByRole('status')` contains «Не удалось скопировать ссылку» and no «Ссылка скопирована» is shown; the same with `navigator.clipboard` undefined; the same when `navigator.share` rejects with a non-abort error and the copy then fails.

### UI-085 Groups on the recipe page (replaces the "Группы" detail section)
- Frame: Tag Group Kind=Groups (373:73033); Group Chip 373:72615 (as cited in recipe-page-0-5-0 UI-044); owner decision 3 of 2026-12-24
- Applies to: both
- Requirement: On the recipe page the creator's groups appear only as specified in recipe-page-0-5-0 UI-044 — after the dish types under the label «Группы · видны только вам», only for the recipe's creator — and when the creator's recipe is in none of their groups no groups line is shown; there is no "Группы" heading or section between the description and the dish types, no pills, and no «Группы не выбраны» text.
- Details: Replaces recipe-groups UI-061, UI-062, UI-063 (see Supersedes). Administrators and other viewers see nothing (UI-044, recipe-groups UI-051).
- Components: as recipe-page-0-5-0 UI-044 (no new component)
- Acceptance: the creator with groups «Для дачи», «Выходные» sees both chips after «Тип блюда» under «Группы · видны только вам» and no heading «Группы»; the creator with no groups sees no «Группы · видны только вам» and no «Группы не выбраны»; another user and an administrator see neither.

### UI-086 Focus order, corrected acceptance
- Frame: layout of Desktop Default 373:76483 and Mobile Default 373:79444 (as recipe-page-0-5-0 UI-072); owner decision 2026-12-24
- Applies to: both
- Requirement: On a loaded page the initial focus is on the `h1` (unchanged); in DOM and Tab order the back link (UI-008 / UI-009) comes before the `h1` (UI-002), so the page's Tab sequence is: back link, ♥, ⋯, description links and task checkboxes, servings «−», value, «+», «Вернуть» (when shown), ingredient rows, step controls (each step's checkbox row; for a done step its row then its «Показать» / «Скрыть»), links, then the bottom bar items (when shown), then «Наверх» (when shown).
- Details: The `h1` and `h2` are focusable by script only and are not Tab stops (UI-072). Desktop-wide follows the same DOM order (left column before right column).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: on a recipe with every block, on load `document.activeElement` is the `h1`; Shift+Tab from the focused `h1` focuses the back link; Tab from the focused `h1` focuses ♥, and successive Tab presses then visit ⋯ and the remaining elements in the stated order; Tab from the back link focuses ♥; a done step contributes its checkbox row and then its «Показать» button, with no other control in between.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| none (behaviour, accessibility and copy only; no new colours) | unchanged from recipe-page-0-5-0.md | n/a |

No UNMAPPED colours. No new tokens.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Rounding of recalculated amounts (replaces «no extra rounding» of UI-026) | At most 2 decimals, trailing zeros dropped, positive amount never shown as 0 («0,01»); unrounded at the recipe's own servings (UI-078) | 2026-12-24 |
| Unmarking a done step (replaces UI-038 and the toggle of UI-036) | The done step stays one checkbox row (`aria-checked="true"`, same name); activating it again unmarks; no separate left toggle; focus stays on the row; «Показать» / «Скрыть» only expands/collapses (UI-079, UI-080, UI-081) | 2026-12-24 |
| Accessible description of steps | Not-done step: body via `aria-describedby`, titled and untitled; done step: none (UI-082) | 2026-12-24 |
| «Поделиться» failure paths | Share unavailable or non-abort rejection → copy + «Ссылка скопирована»; `AbortError` → nothing; copy failure or no clipboard API → «Не удалось скопировать ссылку» in the same toast (UI-083, UI-084) | 2026-12-24 |
| Groups on the recipe page vs recipe-groups UI-061..063 | recipe-page-0-5-0 UI-044 rules: after dish types under «Группы · видны только вам», creator only, no line without groups, no «Группы не выбраны» (owner decision 3; UI-085) | 2026-12-24 |
| Focus order acceptance of UI-072 | Initial focus on `h1`; back link precedes the `h1` in DOM/Tab order and is reached by Shift+Tab; the sequence then continues as UI-072 lists (UI-086) | 2026-12-24 |
| Figma reading for this version | Not needed; all items are owner decisions on behaviour, accessibility and copy | 2026-12-24 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `recipe-page-0-5-0-v3.md` that states what it supersedes.
