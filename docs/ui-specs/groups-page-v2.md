# UI spec: «Группы» page and group page, v2

Status: FROZEN
Version: 2
Date: 2026-12-25
Task: issue #150 «Группы» page
Source: Figma Desktop Bridge. Same file, page, section and frames as docs/ui-specs/groups-page.md (file vsRD7ONzVqXGLaNuNzbHJX, section «06 · Страница групп (Groups Page)» 433:176942); no new Figma read. The new requirements come from owner decisions of 2026-12-25 on behaviour the frames do not show.
Version/last modified: unknown.

Supersedes: docs/ui-specs/groups-page.md UI-008, UI-018, UI-019, UI-055, UI-064. All other IDs of groups-page.md stay in force unchanged.

## Scope

Corrects wrong cross-references in UI-008 and UI-019 and the wording of UI-055; adds the owner's decisions on: create failure other than duplicate name or limit (this removes the corresponding «Not covered» item of groups-page.md), «Отмена» while create is pending, choosing the current colour, and focus after leaving title edit mode. Components, platforms, breakpoints, token mapping and everything else are as in groups-page.md.

## Requirements

### Replacements — Frames and platforms as the replaced IDs in groups-page.md

#### UI-008 «Новая группа» availability
Supersedes groups-page.md UI-008.
«Новая группа» is disabled while the list loads and in the load error state; it is not rendered in the header in the empty state (UI-036 shows it in the body); in all other states, including 20 of 20 groups, it is enabled and opens the create dialog (UI-020; at 20 groups in the Limit state, UI-029).
Frame / applies to: Loading 433:191042 / 433:193244, Load Error 433:191397, Empty 433:191288, Limit 433:191521; both

#### UI-018 Changing the colour
Supersedes groups-page.md UI-018.
Choosing a colour other than the group's current one closes the menu and sends one colour change request. On success the tile shows the new colour and no toast appears. On failure the tile keeps its previous colour and the error toast «Не удалось изменить цвет. Попробуйте ещё раз.» appears (UI-064). Choosing the colour the group already has (the checked item) closes the menu and sends no request; no toast appears.
Frame / applies to: Card Menu Open 432:171478, 432:171735; both
Acceptance: mocked success → glyph uses the new token, no toast; mocked failure → glyph unchanged, error toast text exact; one request per choice of a different colour; choosing the checked colour → menu closed, zero requests, no toast.

#### UI-019 «Переименовать» and «Удалить» from the folder menu
Supersedes groups-page.md UI-019.
«Переименовать» navigates to `/groups/:groupId` with the title in edit mode (UI-044), the field focused and its text selected (UI-045). «Удалить» opens the delete dialog for that group (UI-031).
Frame / applies to: Card Menu Open 432:171478, 432:171735; both
Acceptance: after «Переименовать» the URL is the group page and `document.activeElement` is the field named «Название группы» with the full name selected.

#### UI-055 No results
Supersedes groups-page.md UI-055.
When the group has recipes but none matches the current search and filters:
- filters only → the text «В группе «<name>» нет рецептов по выбранным фильтрам.» and the button «Сбросить фильтры», which clears the filters;
- search only (once a search query exists, #71, #109) → the text «В группе «<name>» нет рецептов по запросу «<q>».» and the button «Сбросить поиск», which clears the query;
- search and filters → the search-only text and a button that clears both the query and the filters.
Frame / applies to: Search No Results 433:194858; both
Acceptance: filters-only case shows the filters text and «Сбросить фильтры» restores the full list.

#### UI-064 Toasts
Supersedes groups-page.md UI-064.
All toasts on these pages use the existing SuccessToast and ErrorToast unchanged (top centre, no ✕, 3 s): «Группа «<name>» создана», «Группа «<name>» удалена» (success); «Не удалось создать группу. Попробуйте ещё раз.», «Не удалось удалить группу. Попробуйте ещё раз.», «Не удалось переименовать группу. Попробуйте ещё раз.», «Не удалось изменить цвет. Попробуйте ещё раз.» (error). The ✕ and top-right placement drawn in the frames are not implemented.
Frame / applies to: all frames of section 06; both
Acceptance: each toast uses the existing components with the exact text.

### «Новая группа» dialog: failure and cancel while pending — Frames: none (owner decisions 2026-12-25; extends Create 432:171935 / 432:173484 and Create Pending 433:192622); applies to: both

#### UI-069 Create failure
When the create request fails for a reason other than a duplicate name (UI-024) or the limit (UI-029), the dialog stays open and leaves the pending state (UI-025): the field keeps the typed name, the chosen colour stays checked, the controls are enabled again, no error is shown in the field's slot, and the error toast «Не удалось создать группу. Попробуйте ещё раз.» appears (UI-064). No group is added to the list.
Acceptance: mocked generic failure → dialog still open, field value and checked radio unchanged, «Создать» enabled with its normal label, error toast text exact, tile count unchanged.

#### UI-070 «Отмена» while create is pending
«Отмена» during a pending create closes the dialog immediately; the request is not cancelled and is not resent. When the request then succeeds, the new group appears in the list with the chosen colour, the description count increases by one and the success toast «Группа «<name>» создана» appears. When it then fails, the error toast «Не удалось создать группу. Попробуйте ещё раз.» appears and no group is added. Closing during pending never results in a second create request.
Acceptance: pending create, click «Отмена» → dialog closed; resolve success → tile present, count +1, success toast; resolve failure (separate test) → error toast, no tile; exactly one create call in both tests.

### Group page: focus after title edit mode — Frames: Group Page / Desktop / Light / Edit (430:161257), Group Page / Mobile / Light / Edit (430:163750); applies to: both

#### UI-071 Focus returns to the rename button
Whenever edit mode closes — after a successful save (UI-049), after cancel with ✕ or Esc (UI-046), or after a save with the unchanged name (UI-047) — keyboard focus moves to the rename button «Переименовать группу» (UI-041).
Acceptance: for each of the four exits (save success, ✕, Esc, unchanged-name save), `document.activeElement` is the button named «Переименовать группу».

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Wrong reference in UI-008 (empty state body button) | Points to UI-036 (UI-008 replaced) | 2026-12-25 |
| Wrong reference in UI-019 (edit mode with focused field) | Points to UI-044 / UI-045 (UI-019 replaced) | 2026-12-25 |
| Confusing wording of UI-055 | Restated per case: search, filters, both (UI-055 replaced) | 2026-12-25 |
| Create fails for another reason | Dialog stays open, leaves pending, keeps name and colour, error toast «Не удалось создать группу. Попробуйте ещё раз.» (UI-069, UI-064) | 2026-12-25 |
| «Отмена» while create is pending | Dialog closes, request not cancelled or resent; result shown by success or error toast (UI-070) | 2026-12-25 |
| Choosing the current colour | Menu closes, no request (UI-018 replaced) | 2026-12-25 |
| Focus after leaving title edit mode | Returns to «Переименовать группу» (UI-071) | 2026-12-25 |
| Recipe form empty group copy | «Групп пока нет. Создайте их в разделе «Группы».» confirmed; groups-page.md UI-062 stays in force unchanged | 2026-12-25 |

## Frozen notice
This list does not change after Status: FROZEN. A further design change creates `groups-page-v3.md` that states what it supersedes.
