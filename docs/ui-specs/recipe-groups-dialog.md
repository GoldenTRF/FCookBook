# UI spec: «Группы рецепта» dialog, group limits and the recipe form group menu

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: issues #155 (other users' recipes in own groups, extension 1), #164 (100 groups per user), #165 (50 recipes per group); design issue #172 (closed, accepted); owner decisions in ADR 0014, «Amendment 2026-12-28»
Source: Figma Desktop Bridge (figma-console-mcp, read-only). File: «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация», section «16 · Диалог «Группы рецепта» (Recipe Groups Dialog)» 468:398044: caption 468:399535 (authoritative for behaviour); #172 / Recipe Groups Dialog / Desktop / Light / Default 468:399537 (dialog 468:399558); Mobile / Light / Default 468:399581 (dialog 468:399596); Desktop / Light / Limits 468:399619; Desktop / Light / Create Group Open 468:399663. Base behaviour (closing, saving, error notice, focus, empty state) from section 03 frame «6b. Диалог «Группы рецепта»» 383:145829 (notes 383:145833, 383:145834; Empty cell 383:147470; dark cells 383:145900, 383:145926); its look is superseded by section 16. Components: Checkbox 365:22814, Inline Notice 371:26432, Dialog 371:25724, Groups / Group Create Dialog 431:169766. Version/last modified: unknown (read 2026-12-28).
Supersedes: see «Supersedes» below.

## Scope

Covers, on phone (< 768 px), tablet (768–1023 px) and desktop (≥ 1024 px), light and dark:
- the «Группы…» item of the recipe ⋯ menu (cards and recipe page) becoming enabled, and the «Группы рецепта» dialog it opens: list of the user's groups with checkboxes and «N/50» counters, «Новая группа» with the «N/100» counter and the nested «Новая группа» dialog, limits, loading, read error, empty, saving, save errors, closing and focus, and what the pages show after a save;
- the group limit 100 on the «Группы» page;
- the recipe form group menu: «N/50» counters and full groups.

Not covered (not implemented now, owner decision 2026-12-28): the design's section headings «Мои группы» / «Общие группы», shared-group rows with «N участника ·», and the «Общая группа» switch of the nested dialog — all come with shared groups (#74). Administrators adding another user's hidden recipe (#199). The ghost card of unavailable recipes on the group page (spec `group-ghost-card.md`). Data, RPC and authorization (ADR 0014 amendment 2026-12-28): the UI only presents.

## Supersedes

- `recipe-action-menu.md` UI-009: all of it → UI-001 … UI-003. Its Resolved questions row ««Группы…» in #203» and the first «Not covered» bullet («Группы…» behaviour and the dialog) → UI-001 … UI-003 and this spec.
- `groups-page.md` UI-007: only the number 20 in «<N> из 20 групп» and in its Acceptance → UI-039. UI-029: only «20 groups» and «Достигнут лимит: 20 групп» → UI-040. UI-030: only «at most 20 groups» → UI-040. UI-036: only «0 из 20 групп» → UI-039. UI-038: only «20 groups» and «20 из 20 групп» → UI-039, UI-040.
- `groups-page-v2.md` UI-008: only «20 of 20 groups» and «at 20 groups» → UI-040.
- `recipe-groups.md` UI-056: only «selecting an option toggles that group» for a full group that does not hold the recipe → UI-042.
- `docs/requirements.md` GC-01 and GC-02, for the recipe form group menu only (the «Мои рецепты» filter keeps them) → UI-041; GC-03 «the stored number of recipes in the group» → UI-041 (available recipes only).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Recipe ⋯ menu | EXTEND | src/components/recipes/RecipeActionMenu.tsx: «Группы…» enabled by rule UI-001, opens the dialog |
| Action menu items | REUSE | src/components/common/ActionMenu.tsx |
| «Группы рецепта» dialog | NEW | modal dialog, centred from 768 px, full screen below |
| Checkbox | NEW | Figma Checkbox 365:22814 (no `src/components/ui/checkbox.tsx` yet) |
| Group colour swatch | REUSE | src/components/groups/GroupColorDot.tsx (16 px), `--group-N` |
| Group create dialog | EXTEND | src/components/groups/GroupCreateDialog.tsx: opened over this dialog; limit 100 (UI-040); no «Общая группа» switch |
| Group rules | EXTEND | src/lib/recipe-group-rules.ts: limit 100, 50 recipes per group |
| Error notice | NEW | Figma Inline Notice Tone=Error 371:26432 |
| Read error | REUSE | src/components/recipes/recipe-ui.tsx `ReadError` |
| Button (Primary, Outline, Ghost icon) | REUSE | src/components/ui/button.tsx |
| Recipe form group menu | EXTEND | src/components/recipes/RecipePickers.tsx (`GroupSelect`, `MultiSelectOptions`), src/components/recipes/RecipeForm.tsx |
| «Группы» page header | EXTEND | src/pages/groups/GroupsPage.tsx (limit 100) |
| Group page, «Мои рецепты», recipe page | EXTEND | src/pages/groups/GroupPage.tsx, src/pages/recipes/*, src/components/recipes/RecipeDetail.tsx: reflect a saved change (UI-034 … UI-036) |

## Requirements

### Entry — Frame: caption 468:399535; recipe-action-menu frames; applies to: both

#### UI-001 «Группы…» enabled
In the recipe ⋯ menu (cards on every list, the recipe page, and the list row contract of recipe-action-menu UI-022) «Группы…» (Lucide `folder`, position per recipe-action-menu UI-003, UI-004) is enabled for: the viewer's own recipe in any publication state (also when the viewer is an administrator), and another user's published recipe (Viewer or administrator). It stays disabled (look and behaviour of recipe-card-0-5-0 UI-025) only for an approved administrator on another user's unpublished recipe; the code marks that case `TODO(#199)`.
Acceptance: as another user on a published card, «Группы…» has no `aria-disabled`; as an administrator on another user's hidden recipe it has `aria-disabled="true"` and activating it opens nothing; as the creator of a hidden recipe it is enabled.

#### UI-002 Opening
Selecting the enabled item (click, Enter, Space) closes the menu and opens the «Группы рецепта» dialog for that recipe, from the card and from the recipe page alike.
Acceptance: selecting «Группы…» on a card shows `getByRole('dialog', { name: 'Группы рецепта' })`.

#### UI-003 Focus back to ⋯
When the dialog closes for any reason, focus returns to the ⋯ that opened it, except UI-034 (card left the group page).
Acceptance: open from a card, press Escape → the card's «Действия: <название>» is focused.

### Dialog frame — Frames: Desktop Default 468:399537 (dialog 468:399558), Mobile Default 468:399581 (dialog 468:399596); notes 383:145833; applies to: as stated

#### UI-004 Desktop and tablet surface
From 768 px the dialog is modal and centred over `--overlay`: width 480 px, surface `--popover`, radius 14 (`--radius`), padding 24, vertical gap 16, shadow `--shadow-menu`, height at most viewport − 32 px. Top to bottom: header, description, body, footer. When the content is taller, only the body (list and «Новая группа» row) scrolls; header, description and footer stay visible.
Frame / applies to: 468:399558; tablet and desktop
Acceptance: at 1440 px the dialog is 480 wide and centred; with 30 groups at 900 px viewport height its height ≤ 868 and the footer is visible.

#### UI-005 Desktop header and footer
Header: the title «Группы рецепта» (h2, Lora 20/26 semibold, `--popover-foreground`, fills the row), 16 px gap, then a ghost icon button 40 × 40 (radius 5, padding 10, Lucide `x` 20 px `--sidebar-foreground`) with the accessible name «Закрыть». Footer: right-aligned, gap 8: «Отмена» (Outline: `--card`, border `--input`, label `--foreground`) then «Сохранить» (Primary: `--primary`, label `--primary-foreground`); both 40 px high, padding 0 16, radius 5, Inter 14/20 weight 500.
Frame / applies to: 468:399558; tablet and desktop

#### UI-006 Phone surface
Below 768 px the dialog covers the whole viewport (also the app top and bottom bars), background `--background`, as three parts: a fixed header 56 px high (padding 0 16 0 4, gap 4, `--background`) with the ghost icon button «Закрыть» (44 × 44 target, Lucide `x`) on the left and the title «Группы рецепта» (Inter 17/24 semibold, `--foreground`, one line with ellipsis); a scrolling body (padding 8 16 24, gap 16) with the description, the list and the «Новая группа» row; a fixed footer (`--background`, shadow `--shadow-bar-up`, padding 12 16, gap 8) with «Сохранить» (Primary) above «Отмена» (Outline), each full width and 44 px high.
Frame / applies to: 468:399596; phone
Acceptance: at 375 px the dialog is 375 wide and as high as the viewport; «Сохранить» is above «Отмена», both 44 high; the header stays at the top while the body scrolls.

#### UI-007 Description
Under the header: «Отметьте группы для «<название рецепта>». Группы видны только вам.» (Inter 14/20, `--muted-foreground`, wraps). It is the dialog's accessible description. The design's sentence about shared groups is not shown.
Acceptance: for «Борщ с говядиной» the dialog's description is exactly «Отметьте группы для «Борщ с говядиной». Группы видны только вам.».

### Group list — Frames: Desktop Default 468:399537, Mobile Default 468:399581; caption 468:399535; Checkbox 365:22814; applies to: both

#### UI-008 Plain list
The body lists all of the user's groups in their stored order as one group of checkboxes (`role="group"`, accessible name «Группы») with no section heading. Rows follow each other with no gap. Shared groups and the «Мои группы» / «Общие группы» labels are not rendered.
Acceptance: with groups «Дачное», «На праздник» the group «Группы» contains exactly two checkboxes in that order; no text «Мои группы» or «Общие группы» exists.

#### UI-009 Row layout
Each row is 44 px high (at least; a wrapped name makes it taller), full width, horizontal with 12 px gaps, items centred vertically: the checkbox (UI-010), the group colour swatch (16 px circle in the group's `--group-N`, `aria-hidden`), the group name (Inter 14/20 regular `--foreground`, fills the row, wraps), and at the right end the counter «N/50» (Inter 12/16 regular `--muted-foreground`, never wraps). The whole row is the checkbox's `<label>`: clicking or tapping anywhere on it toggles the checkbox.
Acceptance: clicking the counter text of a row toggles its checkbox; the swatch has `aria-hidden="true"`.

#### UI-010 Checkbox look
Box 20 × 20, radius 5. Unchecked: fill `--card`, 1.5 px border `--input`. Checked: fill `--primary`, a 14 px check in `--primary-foreground`. Hover: unchecked border `--primary`, checked fill `--primary-hover`. Keyboard focus only: a 2 px `--ring` ring around the box. Disabled: the whole row at 50 % opacity (UI-013).
Frame / applies to: Checkbox 365:22814; both

#### UI-011 Checkbox semantics and initial state
Each row is a native checkbox (Space toggles it; Tab moves between rows) whose accessible name is the group name followed by the counter, e.g. «Дачное 12/50». On open, a row is checked exactly when the recipe is already in that group.
Acceptance: `getByRole('checkbox', { name: 'Дачное 12/50' })` exists; for a recipe in «Дачное» only, that checkbox is checked and the others are not.

#### UI-012 Counter
«N/50» uses a forward slash. N is the number of available recipes in the group as stored when the dialog read it (ghosts — recipes the user can no longer read — are not counted). N may exceed 50 (a group that held more before the limit keeps them, e.g. «52/50»). Checking or unchecking in the dialog does not change N.
Acceptance: a group with 12 available recipes and 1 ghost shows «12/50»; checking it still shows «12/50».

### Limits — Frame: Desktop / Light / Limits 468:399619; caption 468:399535; applies to: both

#### UI-013 Full group without this recipe
A group with N ≥ 50 that does not hold the recipe is shown with its checkbox disabled (not checked, not toggleable by click, tap or keyboard) and the whole row at 50 % opacity, counter «50/50» (or the actual N). There is no other text or hint.
Acceptance: a group with 50 available recipes not holding the recipe → its checkbox is disabled, the row has opacity 0.5, its name is «<группа> 50/50»; clicking the row leaves it unchecked.

#### UI-014 Full group with this recipe
A group with N ≥ 50 that already holds the recipe is enabled and checked; it can be unchecked and checked again before saving (keeping or removing the recipe is always allowed).
Acceptance: such a group shows checked and enabled with «50/50»; unchecking then checking it again works.

#### UI-015 «Новая группа» row
Below the list (16 px), a row with space between: an Outline button «Новая группа» (Lucide `plus` 16 px `--foreground`, label Inter 14/20 weight 500 `--foreground`, `--card` fill, `--input` border, radius 5, padding 0 16, gap 8; 40 px high from 768 px, 44 px below) with `aria-haspopup="dialog"`, and the counter of the user's own groups «N/100» (Inter 12/16 `--muted-foreground`), shown in every loaded state including «0/100».
Frame / applies to: 468:399558 (create line 468:399923), 468:399596; both
Acceptance: with 7 groups the text «7/100» is shown next to the button «Новая группа».

#### UI-016 Group limit reached
With 100 or more own groups: «Новая группа» is disabled (50 % opacity, does nothing), the counter reads «100/100» (the actual number), and 4 px under the row the hint «Можно создать не больше 100 групп» (Inter 12/16 `--muted-foreground`) is shown and is the button's accessible description. Below 100 the hint is not rendered.
Acceptance: with 100 groups the button is disabled, «100/100» and the hint text are shown; with 99 groups the button is enabled and no hint exists.

### Nested «Новая группа» — Frame: Create Group Open 468:399663; caption 468:399535; applies to: both

#### UI-017 Opening the nested dialog
«Новая группа» opens the existing «Новая группа» dialog (groups-page UI-020 … UI-028, groups-page-v2 UI-069, UI-070; look and texts unchanged, without the «Общая группа» switch drawn in the frame) over the «Группы рецепта» dialog with its own `--overlay`; the «Группы рецепта» dialog stays open underneath, unchanged. The duplicate-name check uses the user's groups as read by the «Группы рецепта» dialog.
Acceptance: after «Новая группа», `getByRole('dialog', { name: 'Новая группа' })` is shown and the dialog «Группы рецепта» still exists.

#### UI-018 Created group
After a successful create the nested dialog closes, the new group is appended at the end of the list with its colour, counter «0/50» and its checkbox checked (unsaved, like any other check), the «N/100» counter increases by 1 (UI-016 applies at 100), and focus moves to the new group's checkbox. No success toast is shown. The group itself is created at once; «Отмена» of the «Группы рецепта» dialog afterwards keeps the group but does not add the recipe.
Acceptance: create «Супы» → a checked checkbox «Супы 0/50» is last and focused, «8/100» with 7 groups before; then «Отмена» → no membership request is sent.

#### UI-019 Cancel and failures of the nested dialog
«Отмена» or Escape in the nested dialog closes only it and returns focus to «Новая группа». A create failure keeps the nested dialog open with the error toast «Не удалось создать группу. Попробуйте ещё раз.» (groups-page-v2 UI-069); a duplicate name and a limit refusal show the nested dialog's own field states (groups-page UI-024, UI-029 as amended by UI-040).
Acceptance: Escape in the nested dialog leaves «Группы рецепта» open with «Новая группа» focused.

### States — Frames: 6b notes 383:145833, 383:145834, Empty 383:147470; applies to: both

#### UI-020 Loading
The dialog opens at once and reads the user's groups with their counters and the recipe's memberships on every opening. Until the read finishes, the body shows the status text «Загрузка групп…» (`role="status"`, Inter 14/20) instead of the list and the «Новая группа» row; «Сохранить» is disabled; «Отмена», «Закрыть», Escape and the overlay close the dialog.
Acceptance: with a pending read, «Загрузка групп…» has `role="status"`, no checkbox exists and «Сохранить» is disabled.

#### UI-021 Read error
When the read fails, the body shows «Не удалось загрузить данные. Попробуйте ещё раз.» (`role="alert"`) with the Outline button «Повторить» (existing `ReadError`), which reads again; «Сохранить» is disabled.
Acceptance: mocked failure → texts exact; «Повторить» triggers one new read and success shows the list.

#### UI-022 No groups
When the user has no groups, the list is replaced by «Групп пока нет. Создайте первую.» (Inter 14/20 `--muted-foreground`), followed by the «Новая группа» row with «0/100».
Acceptance: with no groups the text is exact, no checkbox exists, «0/100» is shown.

#### UI-023 Initial focus
On open (after loading), focus is on the first enabled checkbox; when none exists (no groups, or every group full without this recipe), on «Новая группа»; when that is disabled too, on «Отмена». While loading or in the read error state, focus is on «Закрыть».
Acceptance: with the first group full and not holding the recipe, the second group's checkbox is focused after loading.

### Saving and closing — Frames: 6b note 383:145834; caption 468:399535; applies to: both

#### UI-024 Save
«Сохранить» sends the full set of checked groups once for this recipe (one request). On success the dialog closes; no success toast. When the checked set equals the set read on opening, «Сохранить» closes the dialog without a request.
Acceptance: check «Дачное», uncheck «Для детей», «Сохранить» → one request with the checked set, the dialog closes, no `role="status"` toast; unchanged → no request.

#### UI-025 Saving in progress
While the save runs, «Сохранить», «Отмена», «Закрыть», every checkbox and «Новая группа» are disabled, and Escape and an overlay click do nothing.
Acceptance: with a pending save, Escape leaves the dialog open and «Отмена» is disabled.

#### UI-026 Cancel
«Отмена», «Закрыть», Escape and a click on the overlay (from 768 px) close the dialog without saving; checks made in the dialog are discarded.
Acceptance: check a group, press Escape, reopen → the group is unchecked as before and no request was sent.

#### UI-027 Save error notice
When the save fails, the dialog stays open with the user's checks kept and an error notice (Inline Notice Tone=Error: fill `--destructive-soft`, radius 12, padding 16, gap 12, Lucide `circle-alert` 20 px `--destructive`, text Inter 14/20 `--foreground`, `role="alert"`) between the body and the footer (on phones at the end of the scrolling body). Generic failure text: «Не удалось сохранить. Попробуйте ещё раз.» The notice disappears when the next save starts or the dialog closes.
Acceptance: mocked generic failure → `role="alert"` with the exact text, the dialog is open, checks unchanged.

#### UI-028 Group became full meanwhile
When the save is refused because a checked group that did not hold the recipe reached 50 meanwhile, the notice reads «Одна из выбранных групп уже заполнена. Проверьте отметки и сохраните снова.», the groups and counters are read again, and such a group becomes unchecked and disabled (UI-013); every other check of the user is kept. Nothing was saved.
Acceptance: mocked «group is full» refusal → notice text exact; after the re-read the full group is disabled and unchecked, other checks unchanged.

#### UI-029 Group deleted meanwhile
When the save is refused because a checked group was deleted meanwhile (e.g. in another tab), the notice reads «Одна из выбранных групп удалена. Проверьте отметки и сохраните снова.», the groups and counters are read again, the deleted group disappears from the list and the «N/100» counter, and every other check is kept. Nothing was saved.
Acceptance: mocked «group unavailable» refusal → notice text exact; the deleted group's checkbox is gone; other checks unchanged.

#### UI-030 Re-read failure after a refusal
If the re-read of UI-028 or UI-029 fails, the list shows the read error state of UI-021 (with «Повторить») and «Сохранить» stays disabled until a read succeeds.

### Dark theme, accessibility and parity — Frames: 6b dark cells 383:145900, 383:145926; section 16 frames; applies to: both

#### UI-031 Dark theme
Every colour of the dialog, rows, checkbox, swatches, counters, notice and footer resolves through the semantic tokens of the mapping table (`.dark` values); no hard-coded colours.

#### UI-032 Dialog semantics
The dialog has `role="dialog"`, `aria-modal`, is labelled by its title and described by UI-007, and traps focus; the nested dialog traps focus while open.
Acceptance: Tab from «Сохранить» cycles to the first focusable element inside the dialog.

#### UI-033 Touch targets and contrast
Below 768 px every interactive element of the dialog is at least 44 px high (rows 44, «Закрыть» 44 × 44, «Новая группа» and footer buttons 44). Counters, description and hint (`--muted-foreground` on `--popover` / `--background`) meet 4.5:1 in both themes.

### After a save — Frames: caption 468:399535 (single save); owner decision 2026-12-28; applies to: both

#### UI-034 Group page
When the dialog was opened from a card on a group page and the save removed the recipe from that group, the card disappears from the page without reload and the description «N рецептов» decreases by 1; focus goes to the ⋯ of the card that followed it, else of the previous card, else to the page `h1` (the group title; the empty group state, groups-page UI-054, is shown when no entry remains). When the recipe stays in that group, nothing on the page changes.
Acceptance: group with A, B, C; open B's dialog, uncheck the current group, «Сохранить» → A, C remain, «2 рецепта», «Действия: C» focused.

#### UI-035 Recipe page
On the recipe page of the viewer's own recipe, after a successful save the «Группы · видны только вам» chips (recipe-page-0-5-0 UI-044) show the saved groups without reload. On another user's recipe nothing on the page changes. A recipe page opened under `/groups/:groupId/:recipeId` stays open after its recipe was removed from that group; the group page shown afterwards no longer lists it.
Acceptance: own recipe, check «Дачное», save → a chip «Дачное» appears.

#### UI-036 «Мои рецепты»
On «Мои рецепты», after a successful save the page's group filter (my-recipes-groups-filter) and its per-group counts reflect the new memberships without reload: with a group selected in the filter, a recipe removed from it disappears from the filtered list.
Acceptance: filter «Дачное» selected; remove the shown recipe from «Дачное» in the dialog → it is no longer listed.

### Limits elsewhere — Frames: none (owner decisions 2026-12-28, ADR 0014 amendment); applies to: both

#### UI-037 Rights are presentation only
Which recipes offer «Группы…» (UI-001) and which groups are enabled (UI-013) is presentation only; the database enforces membership rights and both limits. A refusal is shown by UI-028, UI-029 or UI-027.

#### UI-038 Same counting everywhere
The dialog counter, the recipe form menu counter (UI-041), the folder tile count and the group page description count only recipes of the group that the group owner can read; ghosts are excluded everywhere (group-ghost-card spec).

#### UI-039 «Группы» page counter
The «Группы» page description reads «<N> из 100 групп» (empty: «0 из 100 групп»; at the limit «100 из 100 групп»). All other parts of groups-page UI-007, UI-036, UI-038 are unchanged.
Acceptance: with 8 groups the description is «8 из 100 групп».

#### UI-040 Create limit 100
The group create limit is 100 everywhere: the «Новая группа» dialog (from the «Группы» page and from UI-017) opens in its Limit state at 100 groups with «Достигнут лимит: 100 групп» and «Создать» disabled, and a server limit refusal shows the same state; on the «Группы» page «Новая группа» stays enabled at 100 (groups-page-v2 UI-008 with 100 for 20).
Acceptance: with 100 groups on the «Группы» page the dialog shows «Достигнут лимит: 100 групп» and a disabled «Создать»; with 99 it does not.

### Recipe form group menu — Frames: none (owner decision 2026-12-28 «как в диалоге»; follows UI-012 … UI-014); applies to: both

#### UI-041 Counter «N/50»
Each option of the form's «Группы» menu shows at its right end «N/50» (forward slash, Inter 12/16 `--muted-foreground`, never wraps) instead of the bare number, where N is the stored number of available recipes in the group (ghosts excluded), read each time the menu opens and unchanged by selecting in the unsaved form. The option's accessible name is the group name followed by the counter, e.g. «Дачное 12/50» (as UI-011); there is no separate count description.
Acceptance: an option for a group with 12 available recipes is `getByRole('option', { name: 'Дачное 12/50' })`.

#### UI-042 Full group in the form
An option whose group has N ≥ 50 and does not hold the recipe as stored (always the case for a new recipe) is disabled: `aria-disabled="true"`, 50 % opacity, no hover highlight, activation does not select it; it is skipped by nothing else (arrow keys still reach it). An option whose group holds the stored recipe stays enabled even at N ≥ 50 and can be unselected and selected again.
Acceptance: on `/recipes/new` a group with 50 recipes is an option with `aria-disabled="true"` and clicking it keeps the trigger count unchanged; editing a recipe already in that group shows it selected and enabled.

#### UI-043 Form save refused by a full group
When the recipe save is refused because a selected group reached 50 meanwhile, nothing is saved, the form stays open and shows the save error «Одна из выбранных групп уже заполнена. Выберите группы заново.» in the place of its other save errors (create-dish-v2 UI-023); the next opening of the menu shows the current counters and disables that group (UI-042), and a selection of that group made in this form is dropped.
Acceptance: mocked «group is full» refusal on save → the form stays open with the exact message; the full group is no longer selected.

## Design-to-token mapping

| Figma value (light / dark) | Token / class | Status |
| --- | --- | --- |
| #FFFCF7 / #2F2B26 dialog surface (desktop) | --popover | MAPPED |
| #2F2A22 title (desktop) | --popover-foreground | MAPPED |
| #F9F4EB phone dialog, header, footer | --background | MAPPED |
| #2F2A22 / #F2ECE2 phone title, row names, outline labels, plus icon | --foreground | MAPPED |
| #675F53 / #A89D8C description, counters, limit hint, status text | --muted-foreground | MAPPED |
| #4F483E / #F2ECE2 close icon | --sidebar-foreground | MAPPED |
| #21852B checked box, «Сохранить» fill | --primary | MAPPED |
| checked box hover | --primary-hover | MAPPED |
| #FFFCF7 check mark, «Сохранить» label | --primary-foreground | MAPPED |
| #FFFCF7 unchecked box, outline button fill | --card | MAPPED |
| #857B6D unchecked box border, outline border | --input | MAPPED |
| keyboard focus ring | --ring | MAPPED |
| group swatches (e.g. #FFC727, #12B5A5, #34C25A, #FB8A1E, #8B5CF6) | --group-1 … --group-8 | MAPPED |
| rgb(47 42 34 / 0.4) / rgb(0 0 0 / 0.5) scrim | --overlay | MAPPED |
| 0 20 64 rgb(47 42 34 / 0.18) dialog shadow (effect not variable-bound) | --shadow-menu | MAPPED |
| 0 −1 3 rgb(47 42 34 / 0.12), 0 −4 12 rgb(47 42 34 / 0.10) phone footer (effect not variable-bound) | --shadow-bar-up | MAPPED |
| error notice fill / icon | --destructive-soft / --destructive | MAPPED |
| disabled row and button opacity 0.5 | opacity-50 | MAPPED |
| radius 14 dialog, 5 controls and box, 8 swatch, 12 notice | --radius, --radius-control, rounded-full, 12 px | MAPPED |
| gaps and padding 4 / 8 / 10 / 12 / 16 / 24 | space/4 … space/24 (Tailwind 1, 2, 2.5, 3, 4, 6) | MAPPED |

No UNMAPPED colours.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Sections «Мои / Общие группы», shared rows, «Общая группа» switch | Kept in the design, not implemented until #74; plain list without headings; personal group only (UI-008, UI-017) | 2026-12-28 |
| Description copy without shared groups | «Отметьте группы для «<рецепт>». Группы видны только вам.» (UI-007) | 2026-12-28 |
| Counters | «N/50» per group, «N/100» own groups, forward slash (UI-012, UI-015, UI-016) | 2026-12-28 |
| Full group | Without the recipe: disabled, dimmed, no text; with it: enabled (UI-013, UI-014) | 2026-12-28 |
| Ghosts in counts | Not counted anywhere (UI-012, UI-038) | 2026-12-28 |
| Who can open the dialog | Own recipe in any state, another user's published recipe; administrator on another user's hidden recipe stays disabled, `TODO(#199)` (UI-001) | 2026-12-28 |
| Save model | One «Сохранить», no success toast; «Отмена»/×/Esc/overlay discard (UI-024, UI-026) | 2026-12-28 |
| Refusals: group full or deleted meanwhile | Error notice in the dialog, counters re-read (UI-028, UI-029) | 2026-12-28 |
| After save on the group page | Card removed from the current group leaves the page, count updates (UI-034) | 2026-12-28 |
| Recipe form menu | «как в диалоге»: «N/50», full group without the recipe disabled (UI-041, UI-042) | 2026-12-28 |
| Breakpoint of the full-screen phone dialog | Analyst default: below 768 px, as the other group dialogs (groups-page UI-020); 6b only says «телефон» | 2026-12-28 |
| Loading and read error (not drawn) | Analyst default: the group menu pattern of recipe-groups UI-057 (UI-020, UI-021) | 2026-12-28 |
| Empty copy (6b frame «… — рецепт сразу попадёт в неё.» vs note «Создайте первую.») | Analyst default: «Групп пока нет. Создайте первую.», since the recipe is added only on «Сохранить» (UI-022) | 2026-12-28 |
| Refusal notice texts, unchanged-save, pending lock, initial focus fallbacks, focus after the card leaves the group page, form refusal message, counter not changing while toggling | Analyst defaults reported to the architect (UI-023 … UI-030, UI-034, UI-041, UI-043), following 6b, groups-page-v2 UI-069 and recipe-action-menu UI-020 | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-groups-dialog-v2.md` that states what it supersedes.
