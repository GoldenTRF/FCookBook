# UI spec: Create-recipe wizard (shell, «Основное», «Готово», validation, draft, saving)

Status: FROZEN
Version: 1
Date: 2026-12-29
Task: #186 (epic #185); spec 1 of 3 (with create-recipe-ingredients.md and create-recipe-steps.md)
Source: Figma Desktop Bridge. File: «FCookBook — Design System & App» (key vsRD7ONzVqXGLaNuNzbHJX), page «0.5.0 — Реализация», section 371:47291, caption 373:65765. Frames: Mobile/Light Основное — Filled 371:47549, Empty 371:47879, Error 371:48209; Mobile 320 Основное Filled 371:48550; Mobile Основное — Время, список открыт 386:152336; Mobile/Light Готово — Links collapsed 373:54766, Links expanded 373:54909, Saving 373:55105; Error summary after «Сохранить» 373:55248; Draft — Continue dialog 373:55618; Draft — Close dialog 373:55972; Desktop/Light Основное — Filled 373:56283, Готово — Links expanded 373:58946, Основное — Error summary 373:59218, Основное — Время, список открыт 386:152615; Tablet/Light Основное — Filled 373:59831; Dark: Mobile Основное Filled 373:60186, Draft Continue 373:62335, Desktop Основное Filled 373:63466; shell only: Шаги Default 373:53905, Desktop Шаги 373:57311. Components (descriptions read): Wizard Header 371:26705, Wizard Bottom Bar 371:26786, Stage Tabs 365:23229, Stage Tab 365:23180, Field Group 365:23232, Text Field 365:22068, Text Area 365:22377, Photo Tile 371:41016, Select Trigger 365:22575, Select Content 383:143542, Multi-select Popover 383:145021, Stepper 365:22703, Segmented Control 365:22988, Segmented Option 365:22883, Radio Card 365:23083, Link Row 371:44735, Inline Notice 371:26432, Alert Dialog 371:25908. Version/last modified: unknown (not exposed by the bridge).
Supersedes (create flow only; for editing they stay in force until the wizard edit mode, #197):
- create-dish-v2: UI-001, UI-002, UI-004, UI-005, UI-006, UI-007, UI-008, UI-009, UI-010, UI-011, UI-012, UI-019, UI-020, UI-021, UI-022, UI-023, UI-024, UI-025, UI-026, UI-029, UI-030
- create-dish-v2-v2: UI-032, UI-034
- create-dish-v2-v3: UI-040
- create-dish-v2-v4: UI-051, UI-053, UI-054, UI-055, UI-056, UI-057, UI-058, UI-059, UI-061, UI-063
- create-dish-v2-v5: UI-064, UI-065, UI-066, UI-067, UI-068, UI-069, UI-070, UI-072, UI-073, UI-074
- recipe-groups: UI-053, UI-054, UI-055, UI-056, UI-060
- The ingredient-row IDs (create-dish-v2 UI-013…UI-018, create-dish-v2-v2 UI-033, UI-035, create-dish-v2-v6 UI-075…UI-079) are handled by create-recipe-ingredients.md, not here.
Inherits: create-dish-v2-v3 UI-037 (content types), UI-038 (limits enforced while typing, over-limit copy), UI-046 (link URL validation); recipe-groups UI-051, UI-057, UI-058, UI-059 (groups visibility, menu states, prefill and save, optional); toasts UI-001…UI-027 (toast template, incl. the Info tone of «Рецепт сохранён, но фото не загружено»); requirements.md «Create a recipe from any page» (triggers).

## Scope
Covers, for creating a new recipe on phone (320–767), tablet (768–1023) and desktop (≥1024, `lg`), light and dark:
- the wizard shell: Wizard Header (below `lg`), desktop page header, Stage Tabs, Wizard Bottom Bar, stage change, keyboard-open behaviour;
- validation of «Далее», «Сохранить» and «Сохранить рецепт», the error summary;
- the content of stage «Основное» (incl. the time list) and stage «Готово»;
- saving, its results, and the local draft dialogs.

Not covered: the content of stages «Состав» and «Шаги» (stage content, see create-recipe-ingredients.md / create-recipe-steps.md); edit mode (#197); the recipe page after saving (except the toast it shows).

Dependency: storing cooking time, servings and difficulty requires the save contract of issue #187. UI-047…UI-050 assume that contract; until it lands the wizard must not ship to users (owner, release of #195 and #197 together).

## Components
| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Create trigger and URL-less overlay host | EXTEND | src/components/recipes/CreateRecipeProvider.tsx: opens the wizard view instead of the dialog |
| Wizard view (shell, stages, state) | NEW | replaces the create use of src/components/recipes/RecipeEditor.tsx / RecipeForm.tsx |
| Wizard Header | NEW | |
| Desktop page header (back link, H1, actions) | NEW | |
| Stage Tabs / Stage Tab | NEW | |
| Wizard Bottom Bar | NEW | |
| Field Group | NEW | plain tonal container |
| Text Field | EXTEND | src/components/ui/input.tsx + label: Mobile 44 / Desktop 40, error and required marker |
| Text Area | NEW | src/components/ui/textarea.tsx does not exist; footer with Markdown link and counter (compare src/components/recipes/MarkdownField.tsx) |
| Photo Tile | EXTEND | src/components/recipes/RecipePhotoField.tsx: tile, «Камера»/«Галерея», drop, Processing, Error |
| Select Trigger | NEW | |
| Select Content (time list) | NEW | desktop popover; below `lg` a bottom sheet based on src/components/ui/sheet.tsx (EXTEND) |
| Multi-select Popover (Тип блюда, Положить в группу) | NEW | |
| Stepper | NEW | |
| Segmented Control / Option | NEW | |
| Radio Card | NEW | |
| Link Row | EXTEND | src/components/recipes/RecipeLinkFields.tsx |
| Recipe Card preview | EXTEND | src/components/recipes/RecipeCard.tsx: no favourite, not a link |
| Inline Notice (Error) | EXTEND | src/components/ui/alert.tsx |
| Alert Dialog | NEW | no alert-dialog in src/components/ui |
| Button (Primary, Outline, Ghost icon, Link-style text, Destructive outline) | EXTEND | src/components/ui/button.tsx: sizes 44/40 and destructive outline |
| Desktop Sidebar (no active item) | EXTEND | src/components/common/DesktopSidebar.tsx |
| Toasts | REUSE | src/components/common/Toasts.tsx |

## Requirements

### Shell, phone and tablet — Frames: 371:47549, 371:48550, 373:59831, 373:53905; applies to: below lg

#### UI-001 Full-screen view without its own route
The wizard opens from the existing create triggers as a full-screen view over the app. It has no URL of its own (the address does not change). The app's mobile top bar, mobile bottom bar and the sidebar are not shown.
Acceptance: opening «Добавить рецепт» on «Все рецепты» at 375 px leaves `location.pathname` unchanged and renders the Wizard Header and no app top bar.
Frame / applies to: both (desktop shell in UI-008)

#### UI-002 Wizard Header layout
Sticky at the top, full width, 56 px high, fill `--background`, padding 0 16 0 4, gap 4, items centred. In order: the close button ×, the title «Новый рецепт», the text button «Сохранить».

#### UI-003 Close button
Ghost icon button 44×44 with the `x` icon and `aria-label="Закрыть создание рецепта"`. Its action is UI-064.

#### UI-004 Header title
«Новый рецепт», Inter 17/24 semibold, `--foreground`, one line, fills the free width and truncates with an ellipsis.

#### UI-005 Header «Сохранить»
Text button «Сохранить», `--primary`, text-base medium, 44 high, padding 0 16, no fill or border. It runs the full save of UI-030 from any stage.

#### UI-006 Scrolled header shadow
When the page is scrolled down from the top, the header gets `--shadow-bar`. At the top it has no shadow.

#### UI-007 Tablet column
From 768 px up to `lg`, the header spans the full width. Below it the tabs, body and bottom-bar content sit in a centred column 640 px wide. Fields stay 44 px high (Mobile size). Below 768 px the content spans the screen with 16 px side padding.
Frame / applies to: 373:59831; tablet

### Shell, desktop — Frames: 373:56283, 373:58946, 373:59218, 373:57311; applies to: desktop

#### UI-008 Desktop layout
The desktop sidebar is shown with no active item. The content area right of the sidebar holds a centred form column 800 px wide, padding 32 top and bottom, gap 24 between: page header, Stage Tabs, stage. The Wizard Bottom Bar is sticky at the bottom of the content area (UI-021). All fields are the Desktop size (40 px high).

#### UI-009 Back link «← Мои рецепты»
At the top of the column: `arrow-left` 16 (aria-hidden) + «Мои рецепты», 14/20 regular `--muted-foreground`, gap 4, 24 high. It always leads to «Мои рецепты» through the leave rule of UI-064.

#### UI-010 Desktop H1 and «Сохранить»
Below the back link (gap 8): one row, gap 16, items centred. H1 «Новый рецепт» is Lora (`--font-serif`) 30/37.5 semibold, letter spacing −0.75 px, `--foreground`, and fills the row. On the right is the text button «Сохранить» of UI-005, 40 high.

#### UI-011 Required-fields note
«Поля, отмеченные *, обязательны», `--muted-foreground`, shown on every stage. Desktop: 14/20, the last line of the page header (gap 8). Below `lg`: 12/16, first line of the body.
Frame / applies to: both

### Stage Tabs — Component 365:23229 / 365:23180; applies to: both

#### UI-012 Tabs row
An ordered list of four tabs «Основное», «Состав», «Шаги», «Готово», equal widths, with a 1 px bottom border `--border`. Below `lg` it spans the content width under the header, each tab 44 high, padding 4. On desktop it is 800 wide and each tab is 40 high with padding 0 12. Labels are text-sm, one line, ellipsis.

#### UI-013 Tab status icon placement
Each tab has an optional 14 px status icon. Below `lg` the icon is in a 14 px slot above the label, and the slot is kept when empty, so labels stay aligned. On desktop the icon is left of the label. Gap 4 in both layouts.

#### UI-014 Tab looks
- Current: label medium `--foreground`, 2 px underline `--foreground` across the tab, `aria-current="step"`.
- Done: `check` 14 `--primary`, label `--secondary-foreground`.
- Error: `circle-alert` 14 `--destructive`, label medium `--destructive`; when current, the underline is `--destructive`.
- No status: label `--muted-foreground`.
Focus (keyboard only): a 2 px `--ring` ring.

#### UI-015 When a tab shows Done or Error
Before any check has run, no tab shows a status. A check runs on «Далее» (UI-027, current stage only) and on a full save (UI-030, all stages). After a check, each checked stage without errors shows Done, and each checked stage with errors shows Error. A stage's Error turns into Done as soon as its last error is fixed.
Acceptance: in 373:55248, after «Сохранить» with an empty form, «Основное» and «Состав» show Error and «Шаги» shows Done.

#### UI-016 Free tab switching
Activating any tab (click, tap, Enter or Space) opens that stage without any validation, also forward. Errors already shown stay shown when the user leaves the stage and comes back.

### Stage change — Caption 373:65765; applies to: both

#### UI-017 Stage heading
Each stage starts with an h2 row: a 20 px icon (aria-hidden) + the heading, Inter 16/24 semibold `--foreground`, gap 8. The h2 has `tabindex="-1"`. Headings: «Основное» (`file-text`), «Ингредиенты» (stage Состав), «Приготовление» (stage Шаги), «Готово» (`circle-check`). The icons of Состав and Шаги are defined by their specs.

#### UI-018 Stage change motion and focus
On every stage change (tab, «Далее», «Назад», summary link):
- the new stage slides in horizontally in about 250 ms, with no motion under `prefers-reduced-motion: reduce`;
- the page scrolls so that the Stage Tabs are at the top of the visible area (below the sticky header below `lg`);
- focus moves to the new stage's h2, except for summary links (UI-033).

#### UI-019 Stage announcement
After a stage change a polite live region announces «Этап N из 4: <tab label>», e.g. «Этап 2 из 4: Состав».

#### UI-020 No history entries
Stage changes add no browser history entries. The browser or system Back gesture is handled by UI-064, never as «previous stage».

### Wizard Bottom Bar — Component 371:26786; applies to: both

#### UI-021 Bar layout
Sticky at the bottom, fill `--background`, shadow `--shadow-bar-up`.
- Below `lg`: padding 8 16 12, gap 8. The step label is centred, then a row (gap 8) with «Назад» (Outline, hug width, 44 high) and the primary button (fills the rest, 44 high).
- Desktop: spans the content area, padding 12 vertical. Inside is an 800 px row with «Назад» on the left, the step label in the centre and the primary button on the right (40 high).

#### UI-022 Step label
«Этап N из 4», text-sm `--muted-foreground`, centred.

#### UI-023 «Назад»
Hidden on stage 1. On stages 2–4 it opens the previous stage (UI-018). It never opens the close dialog.

#### UI-024 Primary button
On stages 1–3: «Далее» with a trailing `arrow-right` 16, which runs UI-027. On stage 4: «Сохранить рецепт» without an icon, which runs UI-030.

#### UI-025 Bar hidden while the on-screen keyboard is open
While the on-screen keyboard is open (phone and tablet), the bottom bar is hidden and the focused field is kept above the keyboard. It returns when the keyboard closes.
Frame / applies to: below lg

#### UI-026 Enter in single-line fields
Below `lg`, Enter in a single-line field of a stage moves focus to the next field of that stage. Enter in the last field of a stage does nothing (it never submits or changes the stage). In a multi-line field Enter inserts a new line. The Состав and Шаги specs may define their own Enter behaviour for their fields.
Frame / applies to: below lg

### «Далее» validation — Frames: 371:48209; applies to: both

#### UI-027 What «Далее» checks
«Далее» checks only the current stage:
- «Основное»: Название is not empty; Тип блюда has at least one value; the title and description limits (UI-038) are respected.
- «Состав»: at least one ingredient, plus the field rules of create-recipe-ingredients.md.
- «Шаги»: only the field rules of create-recipe-steps.md. An empty «Шаги» passes.

If the stage is valid, the next stage opens (UI-018).

#### UI-028 «Далее» with errors
If the stage has errors, the stage does not change. Each invalid field shows its error (UI-040, UI-044), the current tab shows Error (UI-014), and focus moves to the first invalid field in visual order. No summary is shown.
Acceptance: «Далее» on an empty «Основное» shows «Введите название рецепта» and «Выберите хотя бы один тип блюда» and focuses the title input. «Этап 1 из 4» stays.

#### UI-029 Errors clear while fixing
A field's error disappears as soon as its value becomes valid (typing a title, choosing a dish type).

### Full save and error summary — Frames: 373:55248, 373:59218; applies to: both

#### UI-030 What a full save checks
Header «Сохранить» (UI-005) and «Сохранить рецепт» (UI-024) check all four stages with the rules of UI-027. If everything is valid, saving starts (UI-052). Visibility is the value of UI-056 (default «Только я»), also when «Готово» was never opened.

#### UI-031 Full save with errors
If any stage has errors:
- nothing is sent;
- every stage with errors shows Error, and checked stages without errors show Done (UI-015);
- the first stage with errors (in tab order) opens and its fields show their errors;
- the error summary (UI-032) is shown at the top of that stage, between the h2 row and the first block, and receives focus.

#### UI-032 Error summary
Inline Notice, tone Error: fill `--destructive-soft`, radius 12, padding 16, gap 12, no border, `circle-alert` icon in `--destructive`, `role="alert"`, focusable (`tabindex="-1"`). It contains:
- Title, text-sm semibold `--foreground`: «Не удалось сохранить: исправьте N поле» for N ending in 1 (except 11), «… N поля» for 2–4 (except 12–14), «… N полей» otherwise.
- A list with one item per invalid field across all stages, in stage and field order. Each item has a `--destructive` bullet and a text-sm underlined `--foreground` link in the form «<field> — <message>». For this spec the items are «Название — обязательное поле», «Тип блюда — выберите хотя бы один», «Ингредиенты — добавьте хотя бы один», plus «Название — не длиннее 50 символов» and «Описание — не длиннее 1000 символов» for the limits. The Состав and Шаги specs name their own items.

Acceptance: an empty form saved from «Основное» shows «Не удалось сохранить: исправьте 3 поля» with the three items above.

#### UI-033 Summary links
Activating a summary link opens that field's stage (if needed, with UI-018 motion and the UI-019 announcement) and moves focus to the field, not to the h2.

#### UI-034 Summary lifetime
The summary stays on its stage while it has items. Its count and items update as errors are fixed, and it disappears when there are none left. A new full save rebuilds it. «Далее» never shows it.

### Stage «Основное» — Frames: 371:47549, 371:47879, 371:48209, 373:56283, 373:59831; applies to: both

#### UI-035 Body and block layout
Below `lg` the body has padding 16 16 24 and gap 16. On desktop the stage has gap 16. After the h2 row there are four Field Group blocks, in order:
1. «Название» + «Фото»;
2. «Тип блюда» + «Положить в группу»;
3. «Время приготовления» + «Порции» + «Сложность»;
4. «Описание».

Each block: fill `--sidebar`, no border, radius 12 (`calc(var(--radius) - 2px)`), padding 16, gap 16 between fields, full width.

#### UI-036 Text Field look
Label row: label text-sm medium `--foreground` + required «*» in `--destructive`, gap 8 to the input. The input fills the width, 44 high below `lg` and 40 on desktop, padding 0 12, radius `--radius-control`, fill `--card`, 1 px border `--input`.
- Placeholder `--muted-foreground`, value `--foreground`.
- Hover: border `--muted-foreground` (light) / `--foreground` (dark).
- Focus: border `--ring` plus a 2 px `--ring` ring outside.
- Error: border `--destructive`, then below (gap 8) `circle-alert` 14 + error text text-xsm `--destructive` (gap 4); `aria-invalid="true"`, and `aria-describedby` points to the message.
- Disabled: 50 % opacity.

#### UI-037 «Название»
Text Field, label «Название», required, placeholder «Например, Творожная запеканка», no counter.

#### UI-038 Title and description limits
Title is at most 50 characters and description at most 1000. Typing at the limit adds nothing, and pasted text is cut at the limit (inherited create-dish-v2-v3 UI-038).

#### UI-039 Capital first letter (#101)
The first letter of the title becomes a capital letter as it is typed or pasted; the rest is unchanged. Below `lg` the input has `autocapitalize="sentences"`.
Acceptance: typing «творожная запеканка» shows «Творожная запеканка».

#### UI-040 Title error
Empty title on a check: «Введите название рецепта» (UI-036 error look).

#### UI-041 «Фото» field
Label «Фото» (text-sm medium), then a row with a 96×96 tile (radius 5, fill `--card`, 1 px border `--input`) and the actions. Photo is optional.
- Empty, below `lg`: two Outline buttons filling the action column, stacked, 44 high: «Камера» (`camera`, opens the camera, rear-facing) and «Галерея» (`images`, opens the file picker). The empty tile shows `image-plus` in `--icon`.
- Empty, desktop: the Outline button «Выбрать фото» (`image-plus`, 40 high), and to its right the hint «или перетащите файл на плитку. JPG, PNG или WebP до 10 МБ» (text-xs `--muted-foreground`). Dropping an image file on the tile selects it.
- Filled (both): the tile shows the chosen image, object-cover, `alt=""`. Actions: «Заменить» (`refresh-cw`) and «Удалить» (`trash-2`), Outline, stacked; 44 high below `lg`, 40 on desktop.
Frame / applies to: 371:47549, 371:48209, 373:56283, 373:59218; both

#### UI-042 Photo processing and file error
- Processing (while a selected file is prepared): `--overlay` over the tile, the action buttons hidden, a 16 px loader + «Обработка фото…» in a polite live region.
- Error (the file is rejected): tile border `--destructive`, below it `circle-alert` 14 + «Файл не подходит: JPG, PNG или WebP до 10 МБ» (text-xsm `--destructive`), referenced by `aria-describedby`. The empty-state actions are shown again, so another file can be chosen.

A rejected file is never saved and does not block the rest of the form.

#### UI-043 Select Trigger look
44 high below `lg` / 40 on desktop, padding 0 16, gap 12, radius 5, fill `--card`, 1 px border `--input`. It contains:
- a 14 px leading icon (`--icon`);
- the placeholder (`--muted-foreground`) or the comma-joined values (`--foreground`), text-xsm, one line, ellipsis;
- for multiple choice, the count of selected values (text-xsm `--muted-foreground`);
- `chevron-down` 16.

States: Hover as UI-036. Keyboard focus: border `--ring` + 2 px ring. Open: border `--ring`, `chevron-up`, no ring. Error: as UI-036. Disabled: 50 %. It is a button with `aria-haspopup`, `aria-expanded`, `aria-controls` and an `aria-label` that includes the field label, the values and the count.

#### UI-044 «Тип блюда»
Select Trigger, label «Тип блюда», required, icon `utensils`, placeholder «Выберите тип блюда», count shown when at least one is selected. It opens the Multi-select Popover (UI-046) of dish types. Error on a check: «Выберите хотя бы один тип блюда».

#### UI-045 «Положить в группу»
Select Trigger, label «Положить в группу», not required, icon `folder`, «Без группы» when nothing is selected, count when at least one is selected. It opens the Multi-select Popover of the user's groups. Loading, error and empty states, and visibility of the field, follow the inherited recipe-groups IDs.

#### UI-046 Multi-select list
- Desktop: a popover under the trigger, offset 4, the trigger's width, fill `--popover`, radius 5, padding 8, gap 4, `--shadow-menu`.
- Below `lg`: a bottom sheet titled by the field label.

Content:
- a search field (`role="searchbox"`) on top for dish types, and for groups only from 8 groups up;
- rows 44 high (`role="option"`, `aria-selected`) with the label on the left and a checkbox on the right, the whole row toggling, in a listbox with `aria-multiselectable="true"`;
- more than 6 options scroll inside a 264 px area (desktop);
- a filter with no matches shows «Ничего не найдено» (`role="status"`);
- the footer button «Готово» (Primary).

Toggling applies at once. «Готово», Esc or a tap/click outside closes the list, and focus returns to the trigger.

#### UI-047 «Время приготовления»
Select Trigger with one choice, label «Время приготовления», not required, icon `clock`, no count. Placeholder «Выберите время» when no time is set (the initial state). Options, in order, with their saved values:

| Option | Saved value |
| --- | --- |
| «Не указано» | no time (null) |
| «15 мин» | 15 |
| «30 мин» | 30 |
| «60 мин» | 60 |
| «90 мин» | 90 |
| «120+ мин» | 120 |

The trigger shows the chosen label (120 shows «120+ мин»). Choosing «Не указано» returns the trigger to the placeholder.
Frame / applies to: 386:152336, 386:152615; both

#### UI-048 Time list
- Desktop: a popover under the trigger, offset 4, the trigger's width (min 200), fill `--popover`, radius 5, padding 4, `--shadow-menu`. Options are 32 high.
- Below `lg`: a bottom sheet titled «Время приготовления», options 44 high, and a full-width Outline button «Отмена» at the bottom that closes without change.

Details for both:
- the selected option shows a `check` in `--primary` on the right; with no time set, «Не указано» is the selected option;
- `role="listbox"`, options `role="option"` with `aria-selected`;
- hover and keyboard highlight use `--accent`, with no ring inside the list;
- choosing an option sets the value and closes the list, and focus returns to the trigger;
- Esc or a tap outside closes without change.

#### UI-049 «Порции»
Label «Порции» (text-sm medium), then a stepper 136×44: radius 5, fill `--card`, 1 px border `--input`. It has a − button (44×44, `minus`, `aria-label="Уменьшить порции"`), the value (text-base semibold, 48 wide, centred) and a + button (44×44, `plus`, `aria-label="Увеличить порции"`).
- The range is 1–100 and a new recipe starts at 1.
- − is disabled (50 %) at 1 and + is disabled at 100.
- The value has `role="spinbutton"` with `aria-valuenow`, `aria-valuemin="1"`, `aria-valuemax="100"`; Up and Down arrows change it by 1.
- The empty «—» state is not reachable.

#### UI-050 «Сложность»
Label «Сложность», then a radiogroup track: fill `--muted`, padding 4, gap 4, radius 8, full width. It holds three equal options «Легко», «Средне», «Сложно». Each option is 56 high, padding 8 4, radius 6, with the 16 px difficulty icon of the recipe card (flame + 1–3 dots) above the label.
- Selected: fill `--sidebar-active-item`, label text-sm semibold `--foreground`.
- Not selected: no fill, label text-sm `--secondary-foreground`; hover `--secondary`, pressed `--accent-pressed`.
- Keyboard focus: a 2 px `--ring` ring on the checked option; arrow keys move and select.
- A new recipe starts with «Средне» selected, and the no-selection state is not reachable.

#### UI-051 «Описание»
Text Area, label «Описание», not required, placeholder «Например, история рецепта или совет по подаче». It is 132 high below `lg` / 120 on desktop, padding 10 12, with the UI-036 looks. The footer row has, on the left, the link «Поддерживается Markdown» (text-xsm underlined `--primary-hover`, `external-link` 12, opens the Markdown help in a new tab, tap area 44 high below `lg` / 24 on desktop). On the right is the counter «N/1000» (text-xs `--muted-foreground`, `--destructive` above the limit), always visible.

### Saving — Frame: 373:55105; applies to: both

#### UI-052 Saving state
While a save runs:
- the primary button of the bottom bar shows «Сохранение…» with a 16 px loader, is disabled at 50 % opacity and has `aria-busy="true"`;
- all fields, ×, «Назад», the header «Сохранить», the Stage Tabs and «← Мои рецепты» are inactive (50 % opacity, not operable);
- the system Back gesture does not leave the wizard.

A second save cannot start.

#### UI-053 What is saved
A save stores: title, description, dish types, groups, cooking time (UI-047), servings, difficulty, the content of «Состав» and «Шаги» (their specs), links (UI-058; rows with both fields empty are dropped), visibility (UI-056) and the photo, if one is chosen.

#### UI-054 Successful save
After a successful save:
- the local draft is deleted;
- the wizard closes;
- the new recipe's page opens;
- a Success toast «Рецепт создан» is shown.

If the recipe is stored but the photo is not, the same happens, but the toast is the Info toast «Рецепт сохранён, но фото не загружено». The wizard never re-submits.

#### UI-055 Failed save
If nothing was stored, the wizard stays open on the current stage, all values are kept, the draft is kept, and an Inline Notice Error with `role="alert"` (UI-032 look, no list) appears at the top of the current stage. Texts:
- a selected group was deleted meanwhile: «Одна из выбранных групп удалена. Выберите группы заново.» (the deleted group is removed from the selection);
- an ingredient is no longer available: «Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.»;
- any other failure: «Не удалось сохранить рецепт. Попробуйте ещё раз.»

A photo rejected before saving shows UI-042 Error instead, and nothing is sent. The notice disappears on the next save attempt.

### Stage «Готово» — Frames: 373:54766, 373:54909, 373:58946; applies to: both

#### UI-056 «Видимость»
Section label «Видимость: кто увидит рецепт после сохранения» (text-sm medium), then a radiogroup of two Radio Cards, gap 8:
- «Только я» (`eye-off`) — «Скрыт: рецепт видите только вы и администраторы»;
- «Все пользователи» (`eye`) — «Опубликован: рецепт виден всем участникам».

«Только я» is selected by default.

#### UI-057 Radio Card look
Padding 16, gap 12, radius 12, no border. It holds:
- a radio indicator 18 (fill `--card`, 1.5 px border `--icon`; when selected, a 2 px border `--primary` and an 8 px `--primary` dot);
- a 20 px icon;
- the title text-sm medium (semibold when selected) `--foreground` and the description text-xs `--muted-foreground`, gap 4.

Fill: `--sidebar`, hover `--secondary`, selected `--sidebar-active-item`. Keyboard focus: a 2 px `--ring` ring 2 px outside. The whole card is the label of a native radio.

#### UI-058 «Ссылки»
Section label «Ссылки» (text-sm medium) and the hint «Необязательно — например, видео или источник рецепта» (text-sm `--muted-foreground`).
- Initially collapsed: no rows, only the full-width Outline button «+ Добавить ссылку» (`plus`).
- Each activation adds an empty Link Row above the button and focuses its URL field.

#### UI-059 Link Row
- URL field: `link` icon, `type="url"`, `aria-label="Ссылка"`, placeholder «https://…».
- Title field: placeholder «Название», at most 30 characters.
- ×: Ghost icon 44, `aria-label="Удалить ссылку «<title or address>»"`; it removes the row.

Layout below `lg`: a block (fill `--sidebar`, radius 12, padding 12) with URL + × on the first line and the title on the second. On desktop all rows sit in one block, each row one line: URL (fills) · title 240 · ×. URL validation is inherited (create-dish-v2-v3 UI-046). An empty title shows the address in the recipe.

#### UI-060 Card preview
Label «Так будет выглядеть карточка» (text-sm medium), then the recipe card built from the current values: photo, title, time, servings, number of ingredients, difficulty and dish types. The preview has no favourite control, is not a link and is not focusable. Values that are empty are not shown. Below it is the note «Фото, название, время, порции, число ингредиентов, сложность и типы блюда — из введённых данных. Пустые поля в превью не показываются.» (text-xs `--muted-foreground`).

#### UI-061 «Готово» layout
Below `lg`, one column in this order: Видимость, Ссылки, preview. On desktop, two columns: the left holds Видимость and Ссылки, the right holds the preview with its note, as in frame 373:58946.

### Local draft — Frames: 373:55618, 373:55972, 373:62335; applies to: both

#### UI-062 What the draft stores
The draft is kept only on this device, only for the signed-in user (a draft of another account on the same device is never offered). It holds all values of the four stages except the photo, the current stage, and the time of the last change. Error states are not stored. It is written after each change, at most about 500 ms after typing stops. It is deleted by a successful save (UI-054), «Удалить черновик» (UI-065) and «Начать заново» (UI-063).

#### UI-063 «Продолжить черновик?»
When the wizard opens and a non-empty draft exists, an Alert Dialog opens over the wizard. Title «Продолжить черновик?», text «Черновик от <time> сохранён на этом устройстве.»; <time> is «ЧЧ:ММ» for today, else «ДД.ММ.ГГГГ ЧЧ:ММ».
- «Продолжить» (Primary) restores the draft and opens its saved stage.
- «Начать заново» (Outline) deletes the draft and shows an empty «Основное».
- Initial focus is on «Продолжить», Esc means «Продолжить», and a click outside does nothing.

Acceptance: with a draft saved at 14:32 today, the dialog reads «Черновик от 14:32 сохранён на этом устройстве.».

#### UI-064 Leaving the wizard
Ways to leave: × (UI-003), «← Мои рецепты» (UI-009) and the browser or system Back gesture.
- Without changes, leaving happens at once. × and Back return to the page under the wizard, and «← Мои рецепты» opens «Мои рецепты».
- With changes, «Закрыть создание рецепта?» (UI-065) opens instead.

«Changes» means any value differs from the initial state (empty fields, servings 1, «Средне», no time, «Только я», no links), or the wizard was restored from a draft. The bottom-bar «Назад» never leaves.

#### UI-065 «Закрыть создание рецепта?»
Alert Dialog, title «Закрыть создание рецепта?», text «Черновик останется на этом устройстве.». Buttons:
- «Закрыть» (Primary) leaves as the chosen way would, and keeps the draft;
- «Удалить черновик» (Destructive Outline: `--destructive` text and border) deletes the draft and leaves;
- «Остаться» (Outline) closes the dialog, and focus returns to the control that opened it.

Initial focus is on «Остаться», Esc means «Остаться», and a click outside does nothing.

#### UI-066 Alert Dialog look
Card fill `--popover`, radius 14, `--shadow-menu`, padding 24, over `--overlay`. Title text-lg semibold `--foreground`, text text-sm `--muted-foreground`, gap 8. Actions are 8 apart.
- Below `lg`: card width = screen − 32 (343 at 375), buttons full width, stacked, 44 high, in the order confirm, third, cancel («Продолжить», «Начать заново»; «Закрыть», «Удалить черновик», «Остаться»).
- Desktop: 440 wide, buttons in one row on the right, in the order cancel, third, confirm.

`role="alertdialog"` with `aria-labelledby` and `aria-describedby`. Focus is trapped inside.

### Accessibility, sizes and theme — all frames; applies to: both

#### UI-067 Touch targets and focus
Below `lg`, every interactive control is at least 44 px high (desktop fields and buttons 40). Every control shows a visible keyboard focus in `--ring`. Focus order follows the visual order: header (or back link, H1, «Сохранить»), tabs, stage content, bottom bar.

#### UI-068 Narrow phones
At 320 px every stage of this spec fits without horizontal scrolling. The four tab labels stay on one line (ellipsis if needed), and the header title truncates before «Сохранить» is cut.
Frame / applies to: 371:48550; phone

#### UI-069 Dark theme
Every colour in this spec is the semantic token named, so the dark theme comes from the tokens' dark values with no extra colours (frames 373:60186, 373:62335, 373:63466).

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Page, header, bottom bar fill #F9F4EB | --background | MAPPED |
| Field Group, Radio Card default fill #F4EEE3 | --sidebar | MAPPED |
| Text #2F2A22 | --foreground | MAPPED |
| Secondary text #675F53 | --muted-foreground | MAPPED |
| Tabs bottom border #EBE0CE | --border | MAPPED |
| Field fill | --card | MAPPED |
| Field border #857B6D | --input | MAPPED |
| Focus ring / open border | --ring | MAPPED |
| Primary text button, check, radio | --primary | MAPPED |
| Markdown link | --primary-hover | MAPPED |
| Done tab label, unselected segment label | --secondary-foreground | MAPPED |
| Required «*», errors | --destructive | MAPPED |
| Error summary fill | --destructive-soft | MAPPED |
| Selected segment / radio card | --sidebar-active-item | MAPPED |
| Hover fill | --secondary | MAPPED |
| Pressed segment | --accent-pressed | MAPPED |
| List highlight | --accent | MAPPED |
| Difficulty track | --muted | MAPPED |
| Icons, radio ring | --icon | MAPPED |
| Popovers, dialogs | --popover, --shadow-menu | MAPPED |
| Photo processing, dialog scrim | --overlay | MAPPED |
| Bottom bar shadow (0 −1 3 / 12 %, 0 −4 12 / 10 %, raw in Figma) | --shadow-bar-up | MAPPED (same values) |
| Header scrolled shadow | --shadow-bar | MAPPED |
| H1 Lora | --font-serif | MAPPED |
| Spacing 4/8/12/16/24/32 (space/*) | Tailwind 1/2/3/4/6/8 | MAPPED |
| Radius 12 (radius/12) | calc(var(--radius) - 2px) | MAPPED |
| Radius 5 fields | --radius-control | MAPPED |
| Radius 14 dialog, 8 track, 6 option (raw in Figma) | rounded-[14px], rounded-lg, rounded-md | MAPPED (raw values) |

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| The save call lacks time, servings and difficulty | Issue #187 adds them; this spec treats them as saved | 2026-12-29 |
| Empty servings and difficulty against the database defaults | A new recipe starts with servings 1 and «Средне»; the empty states are not reachable | 2026-12-29 |
| Time list values | «120+ мин» saves 120; the first option «Не указано» clears the time; no 45 | 2026-12-29 |
| Route or overlay | Full-screen view without a route, from the existing triggers; stages not in history; «← Мои рецепты» always goes to «Мои рецепты» | 2026-12-29 |
| What triggers the close dialog | ×, «← Мои рецепты» and system Back, with changes; the bottom «Назад» only goes to the previous stage | 2026-12-29 |
| Close-dialog actions | «Закрыть» keeps the draft, «Удалить черновик» deletes it, «Остаться» stays; no dialog without changes | 2026-12-29 |
| What the draft stores and when it is offered | All values except the photo, the stage and the time; written after changes; offered on each opening with a non-empty draft; Esc = «Продолжить» | 2026-12-29 |
| «Далее» per stage | Основное: Название, Тип блюда, limits; Состав: at least one ingredient; Шаги: nothing required | 2026-12-29 |
| When tabs show Done | After a check, valid checked stages show Done; Error clears when fixed | 2026-12-29 |
| Forward jumps | Free, no validation; shown errors persist | 2026-12-29 |
| Focus targets | h2 on stage change; first invalid field on «Далее»; summary on full save; summary links focus their field | 2026-12-29 |
| Default visibility | «Только я»; the frames show a user's choice | 2026-12-29 |
| Server failure | Inline Notice Error with the existing texts; values and draft kept | 2026-12-29 |
| Photo failures | Rejected file: Photo Tile error, nothing saved; upload failure after storing: Info toast on the recipe page | 2026-12-29 |
| After success | The recipe page opens with toast «Рецепт создан»; the draft is deleted | 2026-12-29 |
| Saving state scope | Header «Сохранить», tabs and the back link are inactive too; leaving is blocked | 2026-12-29 |
| Title rules (#130, #101) | Hard stop at 50, no counter; capital first letter while typing; description counter always visible | 2026-12-29 |
| Keyboard open | Caption behaviour; Enter moves on only in single-line fields | 2026-12-29 |
| Breakpoints | Desktop shell from `lg` (1024); below it the phone shell, with a centred 640 column from 768 | 2026-12-29 |
| Header shadow | Scroll=Scrolled adds `--shadow-bar`; the bottom bar uses `--shadow-bar-up` | 2026-12-29 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `create-recipe-wizard-v2.md` that states what it supersedes.
