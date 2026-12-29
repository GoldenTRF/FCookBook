# UI spec: Recipe wizard, edit mode

Status: FROZEN
Version: 1
Date: 2026-12-29
Task: #197 (epic #185; design #196)
Source: Figma Desktop Bridge. File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация», section «07.1 · Редактирование рецепта» 478:408850, caption 478:410698. Frames: Desktop/Light Основное — Default 478:408851; Desktop/Light Готово — «Только я», предупреждение 478:409010; Desktop/Light Draft — Continue dialog 478:409336; Desktop/Light Состав — Рецепт до 0.5.0 (без групп, без заметок) 478:409489; Desktop/Light Шаги — Рецепт до 0.5.0 (пустой список) 478:410001; Mobile/Light Основное — Default 478:410178; Mobile/Light Готово — «Только я», предупреждение 478:410266; Mobile/Light Draft — Continue dialog 478:411806; Dark Mobile 478:410796; Dark Desktop 478:411221. Component read: Inline Notice instance 478:410350 (Tone=Warning). Version/last modified: unknown (not exposed by the bridge).
Supersedes:
- For editing a recipe (the old edit form is removed in #197), every ID still in force of: create-dish-v2 UI-001…UI-030; create-dish-v2-v2 UI-031…UI-036; create-dish-v2-v3 UI-039…UI-045, UI-047…UI-050; create-dish-v2-v4 UI-051…UI-063; create-dish-v2-v5 UI-064…UI-074; create-dish-v2-v6 UI-075…UI-079; recipe-groups UI-052…UI-056, UI-060 and the form parts of UI-065, UI-066. Not superseded, because create-recipe-wizard inherits them for both modes: create-dish-v2-v3 UI-037, UI-038, UI-046; recipe-groups UI-051, UI-057, UI-058, UI-059. recipe-groups UI-064 (data contract) is not a form requirement and is not superseded.
- In edit mode only (create mode unchanged): create-recipe-wizard UI-001 (no URL), UI-003 (aria-label), UI-004 and UI-010 (title), UI-009 (back link), UI-015 (initial tab status), UI-024 (stage-4 label), UI-047 (time options), UI-054 (toast), UI-056 (default visibility), UI-063 (draft dialog), UI-064 and UI-065 (leaving); create-recipe-ingredients UI-012 and UI-037 (unit list and chip strip content).
Inherits: create-recipe-wizard UI-001…UI-069 in force, create-recipe-ingredients in force (UI-046…UI-054 and the paste clauses withdrawn), create-recipe-steps UI-001…in force, with the owner decisions recorded for these three specs in docs/ui-specs/README.md; recipe-page-v2 UI-019 (edit entry address and closing by history); toasts UI-001…UI-027. Everything not named below is identical to create mode, including tablet and 320 px.

## Scope
Covers the wizard opened to edit an existing recipe (creator or approved administrator), phone, tablet and desktop, light and dark: titles and navigation, initial state from the saved recipe, a recipe created before 0.5.0, stored values outside the wizard's option sets, visibility change warning, recipe-scoped draft, leaving, saving.
Not covered: the edit triggers themselves (recipe ⋯ menu, unchanged), the recipe page after saving except its toast, «Вставить списком» (not implemented).

## Components
| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Wizard view and stages | EXTEND | src/components/recipes/wizard/RecipeWizard.tsx and stage files: edit mode (prefill, titles, labels, draft scope) |
| Edit entry (dialog host on `<path>/:id/edit`) | EXTEND | src/components/recipes/RecipeDetail.tsx: shows the wizard instead of src/components/recipes/RecipeEditor.tsx |
| Old edit form | removed | src/components/recipes/RecipeEditor.tsx, RecipeForm.tsx (no longer used for editing) |
| Inline Notice (Warning tone) | EXTEND | the wizard's Inline Notice (Error tone today) needs the Warning tone |
| Recipe Card preview with «Скрыт» | REUSE | src/components/recipes/RecipeCardPreview.tsx, recipe-card-parts.tsx |
| Alert Dialog | REUSE | src/components/recipes/wizard/WizardAlertDialog.tsx |
| Time select | EXTEND | src/components/recipes/wizard/WizardTimeSelect.tsx: extra stored option |
| Unit select and chip strip | EXTEND | src/components/recipes/wizard/IngredientUnitSelect.tsx, IngredientUnitChips.tsx: extra stored unit |
| Toasts | REUSE | src/components/common/Toasts.tsx |

## Requirements

### Entry, titles and navigation — Frames: 478:408851, 478:410178, caption 478:410698; applies to: both

#### UI-001 Entry and address
The existing edit action opens the wizard in edit mode for that recipe. The address and the closing navigation follow recipe-page-v2 UI-019 (the edit address of the recipe; closing goes back to the recipe page), so create-recipe-wizard UI-001's «no URL of its own» does not apply to edit mode. All other parts of UI-001 apply (full-screen below `lg`, no app top bar, bottom bar or sidebar below `lg`; desktop shell UI-008).

#### UI-002 Titles
Phone and tablet Wizard Header title: «Редактирование». Desktop H1: «Редактирование рецепта» (UI-010 look). Truncation as UI-004 / UI-068.
Acceptance: at 375 px the header reads «Редактирование»; at 1440 px the H1 reads «Редактирование рецепта».

#### UI-003 Close button
The × of UI-003 has `aria-label="Закрыть редактирование рецепта"`. Its action is UI-020 of this spec; its destination is the recipe page.
Frame / applies to: 478:410178; below lg

#### UI-004 Back link «← К рецепту»
On desktop the back link reads «К рецепту» (`arrow-left` 16, aria-hidden; UI-009 look) and leads to the recipe page through UI-020 of this spec.
Frame / applies to: 478:408851; desktop

#### UI-005 Header «Сохранить»
The header «Сохранить» (UI-005, desktop UI-010) is present on every stage and runs the full save of UI-030, as in create.

### Initial state — Frames: 478:408851, 478:410178, 478:409010, 478:410266; applies to: both

#### UI-006 Prefill
On open (without a restored draft) every field of the four stages holds the saved recipe's value: title, photo, dish types, groups (when shown, UI-008), cooking time, servings, difficulty, description, the content of «Состав» (groups, rows, quantities, units, notes, «необязательно») and «Шаги», links, visibility. The wizard opens on «Основное».
Acceptance: in 478:408851 the fields show «Творожная запеканка», «Десерт, Выпечка» (count 2), «Семейные рецепты» (count 1), «60 мин», 6 portions, the saved difficulty and the description with counter «102/1000».

#### UI-007 All tabs «готово» on open
On open all four Stage Tabs show the Done look (UI-014: `check` 14 `--primary`, label `--secondary-foreground`), also for a recipe with an empty «Шаги» and also after a draft is restored. After that, tab statuses change only as in UI-015 / UI-029 (by «Далее», a full save, or fixing errors).
Acceptance: in 478:409010 «Основное», «Состав», «Шаги» show a check while «Готово» is current.

#### UI-008 «Положить в группу» only for the creator
The «Положить в группу» field (UI-045) is shown only when the signed-in user is the recipe's creator. An approved administrator editing another user's recipe sees no such field, and the save leaves the recipe's group memberships unchanged (recipe-groups UI-051, UI-058, inherited).

#### UI-009 Stored photo
When the recipe has a photo, «Фото» opens in the Filled state of UI-041 with the stored image and the actions «Заменить» (`refresh-cw`) and «Удалить» (`trash-2`). «Удалить» empties the tile (Empty state of UI-041); the photo is removed only by a successful save. Without a stored photo the field opens Empty.
Frame / applies to: 478:410178; both

#### UI-010 Stored cooking time outside the options
A stored cooking time that is not one of 15, 30, 60, 90, 120 (for example 45) is shown on the trigger and in the time list (UI-048) as an extra option, selected, labelled like the others («45 мин»), placed in numeric order among the timed options. It is saved unchanged unless the user picks another option; once another option is chosen the extra option stays available until the wizard closes. Stored 120 shows «120+ мин» as in UI-047; no time shows the placeholder.
Acceptance: a recipe stored with 45 opens with the trigger «45 мин»; saving without touching the field stores 45.

#### UI-011 Stored unit outside the unit list
A stored unit that is not one of г, шт., ст. л., ч. л., мл, кг, л, щепотка, по вкусу, — (for example «стакан») is shown on that row's unit trigger as stored, as an extra checked option at the end of that row's unit list (UI-012) and as an extra selected chip at the end of that row's chip strip (UI-037, UI-038 look). It is saved unchanged unless the user picks another unit for that row. The extra unit belongs only to its row and is not offered on other rows.
Acceptance: a row stored as «1 стакан» shows «стакан» on its trigger; saving without touching it stores «стакан».

### Recipe created before 0.5.0 — Frames: 478:409489, 478:410001; applies to: both

#### UI-012 «Состав» without groups
A recipe without ingredient groups opens «Состав» in the list-without-groups layout (create-recipe-ingredients UI-002), with the hint «Нужен хотя бы один ингредиент. Группы — по желанию.» and «Добавить группу». Rows without a note show no second line (UI-015).
Frame / applies to: 478:409489; both

#### UI-013 «Шаги» empty
A recipe without steps opens «Шаги» with an empty list: no seeded empty step (create-recipe-steps UI-002 is for a new recipe only), only the heading «Приготовление» and «Добавить шаг» (UI-003, UI-004). This is a valid state and the tab shows Done (UI-007).
Frame / applies to: 478:410001; both

### Stage «Готово» — Frames: 478:409010, 478:410266; applies to: both

#### UI-014 Visibility preselected
«Видимость» (UI-056) opens with the recipe's stored value selected: «Все пользователи» for a published recipe, «Только я» for a hidden one.

#### UI-015 Warning when hiding a published recipe
When the recipe is stored as published and «Только я» is selected, an Inline Notice Warning appears directly below the two Radio Cards (gap 8) and disappears when «Все пользователи» is selected again. It is never shown for a recipe stored as hidden.
- Content: title «Рецепт пропадёт из общего списка», text «После сохранения его увидят только вы и администраторы.».
- Look: full width of the section, fill `--warning-soft`, radius 12, padding 16, gap 12; `triangle-alert` 20 in `--warning-strong` (aria-hidden); title 14/20 semibold `--foreground`, text 14/20 regular `--foreground`, gap 8; no actions.

#### UI-016 Preview badge «Скрыт»
While «Только я» is selected, the card preview (UI-060) shows the badge «Скрыт» (`eye-off`), as on the recipe card.

#### UI-017 Last-stage button
On stage 4 the primary button of the Wizard Bottom Bar reads «Сохранить изменения» (no icon) and runs UI-030. While saving it shows «Сохранение…» (UI-052).

### Local draft — Frames: 478:409336, 478:411806; applies to: both

#### UI-018 Draft scoped to the recipe
The edit draft follows UI-062 (device only, signed-in user only, all values except the photo, current stage, time of last change, written after changes), but is kept per user and per recipe: it is offered only when the same user reopens the same recipe's edit, and never in create mode or for another recipe. The create draft is never offered in edit mode.

#### UI-019 «Продолжить черновик?»
When edit opens and a draft of this recipe exists, an Alert Dialog (UI-066 look and order) opens over the wizard: title «Продолжить черновик?», text «Несохранённые изменения этого рецепта от <time> остались на этом устройстве.» (<time> as in UI-063).
- «Продолжить» (Primary) restores the draft over the saved values and opens its saved stage; the photo shows the saved recipe's photo.
- «Открыть сохранённый» (Outline) deletes the draft and shows the saved recipe (UI-006) on «Основное».
- Initial focus on «Продолжить», Esc means «Продолжить», a click outside does nothing.
Acceptance: with a draft of this recipe saved at 14:32 today, the text reads «Несохранённые изменения этого рецепта от 14:32 остались на этом устройстве.».

### Leaving and saving — caption 478:410698, owner decisions; applies to: both

#### UI-020 Leaving the edit wizard
Ways to leave are those of UI-064 and its recorded extension: ×, «← К рецепту», the browser or system Back gesture, desktop sidebar navigation (sign-out exempt).
- Without changes, leaving happens at once: × and «← К рецепту» go to the recipe page; Back and sidebar navigation go where they lead.
- With changes, the dialog of UI-021 opens instead.
«Changes» means any value differs from the opened recipe (UI-006), a stored photo was removed or a new photo chosen, or the wizard was restored from a draft.

#### UI-021 «Закрыть редактирование рецепта?»
Alert Dialog, title «Закрыть редактирование рецепта?», text «Черновик останется на этом устройстве.». Buttons, focus, Esc and outside click exactly as UI-065: «Закрыть» (keeps the draft and leaves), «Удалить черновик» (deletes the draft and leaves), «Остаться».

#### UI-022 Successful save
After a successful save: the recipe's draft is deleted, the wizard closes onto the recipe page (by history as recipe-page-v2 UI-019), and a Success toast «Изменения сохранены» is shown. If the recipe is stored but the new photo is not, the same happens with the Info toast «Рецепт сохранён, но фото не загружено». The wizard never re-submits.

#### UI-023 Failed save
As UI-055 (and its recorded owner decisions): the wizard stays open on the current stage, all values and the draft are kept, and the Inline Notice Error with the UI-055 texts appears.

#### UI-024 No «Вставить списком»
No «Вставить списком» control appears in any stage of edit mode.

#### UI-025 Dark theme
Every colour named in this spec is a semantic token with a dark value (`--warning-soft`, `--warning-strong`, `--foreground` and the inherited tokens), so the dark frames 478:410796 and 478:411221 need no extra colours.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Warning notice fill #F6E9CF | --warning-soft | MAPPED |
| Warning icon #8A5A0E | --warning-strong | MAPPED |
| Warning title and text #2F2A22 | --foreground | MAPPED |
| Notice padding 16, gap 12 / 8, radius 12 | Tailwind 4, 3 / 2; calc(var(--radius) - 2px) | MAPPED |
| All other values | as create-recipe-wizard mapping | MAPPED |

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| What follows «Сохранить изменения»? | Recipe page + toast «Изменения сохранены» | 2026-12-29 |
| Leave dialog text with unsaved changes | «Закрыть редактирование рецепта?» / «Черновик останется на этом устройстве.» | 2026-12-29 |
| Stored unit outside the wizard units | Show and save unchanged | 2026-12-29 |
| Stored time outside the presets | Extra selected option, saved unchanged (architect, same principle) | 2026-12-29 |
| «Положить в группу» for an administrator on another user's recipe | Not shown, memberships unchanged (architect, recipe-groups UI-051) | 2026-12-29 |
| «Вставить списком» | Not implemented | 2026-12-29 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `create-recipe-wizard-edit-v2.md` that states what it supersedes.
