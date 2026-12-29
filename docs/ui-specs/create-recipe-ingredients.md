# UI spec: Create recipe wizard, stage «Состав» (ingredients)

Status: FROZEN
Version: 1
Date: 2026-12-29
Task: #186 (epic #185), spec 2 of 3 (spec 1: `create-recipe-wizard.md`, spec 3: `create-recipe-steps.md`)
Source: Figma Desktop Bridge. File: «FCookBook — Design System & App», page «0.5.0 — Реализация», section 371:47291, captions 373:65765 and 359:187783 (parsing rules). Frames: Mobile/Light «Состав — Groups (R1)» 371:49097, «Quick entry Rest» 371:49669, «Quick entry Typing + Keyboard» 371:49956, «Quick entry Just added» 371:50231, «Unit chips» 371:50574, «⋯ Sheet Root» 373:50900, «⋯ Sheet Move to group» 373:51562, «Delete group confirm» 373:52196, «Paste sheet Empty» 373:52792, «Paste sheet Filled» 373:53145, «Paste sheet Preview» 373:53499; Desktop/Light «Состав — Groups, ⋯ Menu Open, Submenu Open» 373:58284; Dark: Mobile «Quick entry Rest» 373:60751, Mobile «Paste sheet Preview» 373:61436, Desktop «Состав Groups/Menu» 373:64173. Component sets: Ingredient Row 371:42942, Ingredient Group 371:44191, Quick Entry 371:44552, Paste Preview Row 371:44802, Ingredient Menu 371:47445, Select Content 383:143542. Version/last modified: unknown.
Supersedes (create wizard only; the old form keeps them until #197): create-dish-v2 UI-013, UI-014, UI-015, UI-016, UI-017, UI-018; create-dish-v2-v2 UI-033 and UI-035 (non-colour parts; colour parts are already ADR 0020); create-dish-v2-v3 UI-038 (ingredient-name part only), UI-041, UI-045; create-dish-v2-v6 UI-075, UI-076, UI-077, UI-078, UI-079.
Inherits: nothing. Wizard shell (header, Stage Tabs, h2 of the stage, bottom bar, «Далее» and save validation, error summary, keyboard hiding of the bottom bar, Enter = next field) is specified in `create-recipe-wizard.md`.

## Scope

Covers the body of the stage «Состав» on phone (< 768), tablet (768–1023, same sizes as phone: Size=Mobile) and desktop (≥ 1024, Size=Desktop, column 800), light and dark: the ingredient list without groups and with groups, Ingredient Row with «по вкусу», note and «необязательно», Quick Entry, the unit chip strip, the ⋯ actions (phone Bottom Sheet, desktop Ingredient Menu, both with «Переместить в группу»), Ingredient Group header, the delete-group Alert Dialog, the «Вставить списком» panel (empty, text, preview) and the one parser used by Quick Entry and paste, plus validation inside the stage.

Not covered: the wizard shell (spec 1), steps (spec 3), editing an existing recipe (#197; a stored unit outside the new list is shown as stored until the #195 migration maps old units), data contracts and the save RPC (#187).

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Button (Primary, Outline, Ghost Icon, Link, Destructive) | REUSE | src/components/ui/button.tsx |
| Input | REUSE | src/components/ui/input.tsx |
| Sheet (side bottom) | REUSE | src/components/ui/sheet.tsx; used for ⋯ actions, paste panel, unit list on phone/tablet |
| DropdownMenu with CheckboxItem, Sub, Separator | REUSE | src/components/ui/dropdown-menu.tsx; desktop Ingredient Menu |
| Unit trigger and list | EXTEND | src/components/recipes/RecipePickers.tsx: new unit list (UI-012), «по вкусу» and «—» |
| Ingredient Row 0.5.0 | NEW | replaces the create-wizard use of src/components/recipes/RecipeIngredientFields.tsx (old form unchanged) |
| Quick Entry | NEW | |
| Unit Chip Strip | NEW | |
| Ingredient Actions Sheet (phone/tablet ⋯) | NEW | built on Sheet |
| Ingredient Group header and group block | NEW | |
| Delete-group Alert Dialog | NEW | spec 1 does not exist yet; follow the AlertDialog pattern of src/components/groups/GroupDeleteDialog.tsx (radix-ui, no new dependency). If spec 1 introduces a shared Alert Dialog, reuse it |
| Paste panel (Bottom Sheet phone/tablet, centred dialog desktop) and Paste Preview Row | NEW | desktop dialog follows the Dialog pattern of src/components/groups/GroupCreateDialog.tsx |
| Ingredient line parser | NEW | rules only (UI-040…UI-047); quantity reuses `parseIngredientQuantity` semantics in src/lib/recipe-rules.ts |

## Requirements

### Stage body — Frames: Groups (R1) 371:49097, Quick entry Rest 371:49669, Desktop 373:58284; applies to: both

#### UI-001 Helper line and list blocks
Under the h2 «Ингредиенты *» (spec 1) the stage shows the helper «Нужен хотя бы один ингредиент. Группы — по желанию.» (text-sm, `--muted-foreground`), then the ingredient blocks, then a full-width Outline button «Добавить группу» with a plus icon. A block is a tonal Field Group (`--sidebar`, radius 12, no border, padding 12 on phone/tablet and 16 on desktop) containing its ingredient rows in order, then Quick Entry, then «Вставить списком». Blocks are separated by 16.

#### UI-002 List without groups vs with groups
The list is either ungrouped (exactly one block with no group header) or grouped (one block per group, each starting with an Ingredient Group header). Both states never coexist. A new recipe starts ungrouped with zero rows: the block shows only Quick Entry and «Вставить списком».

#### UI-003 Adding the first group
«Добавить группу» on an ungrouped list with ≥ 1 row turns the existing rows into group 1 with an empty name and the hint «Ингредиенты, добавленные раньше, теперь в этой группе. Назовите её.» (text-sm `--muted-foreground`, under the group name field), and appends an empty group 2; on an ungrouped list with 0 rows it creates group 1 only. On a grouped list it appends one empty group. Focus moves to the name field of the newly appended group. The hint disappears once group 1 has a non-empty name.
Acceptance: with 3 ungrouped rows, one press yields two groups: the first holds the 3 rows and the hint, the second is empty and its name field is focused.

#### UI-004 Removing groups down to none
When the last remaining group is deleted (UI-033/UI-034), the list returns to the ungrouped, empty state (UI-002). While one group remains it stays a group (Position=Only, name required).

### Ingredient Row — Component 371:42942; Frames 371:49097, 373:58284

#### UI-005 Phone and tablet row layout
Applies to: mobile (Size=Mobile, also tablet). Row width fills the block (319 at 375). Line 1: name field full width. Line 2: Quantity 96 · Unit trigger (fill) · ⋯ Ghost Icon button 44×44; 8 between lines and between items. Fields 44 high, `--card` fill, `--input` 1 px border, radius per Input.

#### UI-006 Desktop row layout
Applies to: desktop. One line: name (fill) · Quantity 96 · Unit trigger 140 · ⋯ Ghost Icon 40; gap 8; fields 40 high (measured on 371:41464, matches caption 373:65765 «поля высотой 40»).

#### UI-007 Field labels and input attributes
No visible labels. Name: aria-label «Название ингредиента», placeholder «Название ингредиента». Quantity: aria-label «Количество», placeholder «—», inputmode=decimal, enterkeyhint=next. Unit trigger: aria-label «Единица». ⋯: aria-label «Действия: <название>» (name as typed; «Действия: ингредиент» when the name is empty).

#### UI-008 Name rules
The name is trimmed on save, required and at most 50 characters. Input is not cut at 50 (pasted or parsed names may be longer). Errors under the field (`--destructive`, text-sm), field border `--destructive`: empty — «Введите название ингредиента»; longer than 50 — «Название — не больше 50 символов (сейчас N)».

#### UI-009 Duplicate names
Names are compared trimmed and case-insensitively within one group; in an ungrouped list the whole list counts as one group. Every row after the first with the same name shows the error «Такой ингредиент уже есть в этой группе» (grouped) or «Такой ингредиент уже есть в списке» (ungrouped). The same name in different groups is valid. Quick Entry, paste and «Переместить в группу» still add or move a duplicate; the row then shows the error.

#### UI-010 Quantity rules
Quantity is optional. A non-empty value must be digits with at most one comma or dot, at most 5 characters after trimming, and greater than 0; otherwise the error «Количество — число больше 0, до 5 символов». Fractions, ranges and words are invalid. Input is cut at 5 characters while typing. Stored and shown with a decimal comma.

#### UI-011 Valid amount combinations
Valid: name only (quantity empty, unit «—»); quantity with «—»; quantity with a unit; a unit with an empty quantity; «по вкусу». No error is shown for any of them.

#### UI-012 Unit list
The unit trigger opens a single-choice list (Select Content 383:143542: popover under the trigger on desktop, Bottom Sheet titled «Единица» on phone and tablet) with exactly, in order: г, шт., ст. л., ч. л., мл, кг, л, щепотка, по вкусу, —. The selected unit is checked. A new row from Quick Entry or paste with no recognised unit gets «—». «—» is saved as unit NULL; «по вкусу» is saved as «по вкусу» state (quantity and unit NULL); any other unit is saved as its text.

#### UI-013 «по вкусу» state
Choosing «по вкусу» clears the quantity and disables it (opacity 50 %, aria-disabled, not focusable by typing); the trigger shows «по вкусу». Choosing any other unit re-enables an empty quantity.

#### UI-014 Just-added highlight
A row added by Quick Entry or paste is highlighted with `--sidebar-active-item` for about 1.5 s, then returns to the block tone; with prefers-reduced-motion the highlight appears and disappears without transition.

### Second line: note and «необязательно» — Frames 371:49097, 373:58284; applies to: both

#### UI-015 Second line layout
When a row has a note or is optional, a second line follows the row: icon corner-down-right (16, `--icon`), indent 12, then the content. Both may be present: tag first, then note field.

#### UI-016 «необязательно» tag
An optional row shows the tag «необязательно» (Category Chip look, not a button, not focusable). It is toggled only through the ⋯ actions (UI-021/UI-026).

#### UI-017 Note field
The note field has placeholder and aria-label «Примечание», a counter «N/50» inside the field on the right (text-xs `--muted-foreground`), and a Ghost Icon × with aria-label «Удалить примечание» after the field (44 on phone/tablet, 40 on desktop). Over 50 characters: error «Примечание — не больше 50 символов», no truncation. × removes the field and its text; focus moves to the row's ⋯. A blank note is saved as empty.

### Quick Entry — Component 371:44552; Frames 371:49669, 371:49956, 371:50231; applies to: both

#### UI-018 Quick Entry layout
At the end of every block: an input (fill; no visible label; aria-label «Быстрый ввод ингредиента»; placeholder «Например, Мука 300 г»; enterkeyhint=done; inputmode=text) and a Primary Icon button «+» (aria-label «Добавить ингредиент»; visible 36, tap zone 44 on phone/tablet; 40 on desktop), gap 8. Below it, a Link button with a list icon «Вставить списком».

#### UI-019 Adding by Enter or «+»
Enter in the field or «+» parses the trimmed text (UI-040…UI-047) into one new row appended at the end of the block, above Quick Entry; the field clears; focus and the on-screen keyboard stay in the field; the new row gets UI-014; a polite live region announces «Добавлен ингредиент: <название>, <количество> <единица>» (amount part omitted when empty; «Добавлен ингредиент: Манка, 3 ст. л.»). A line parsed as a group header is added as an ingredient named by the whole line. Empty or whitespace-only field: Enter and «+» do nothing.

#### UI-020 Typing state
While focused the field shows the `--ring` focus border; the «+» button is enabled in every state (it does nothing when empty, UI-019).

### ⋯ actions on phone and tablet — Frames 373:50900, 373:51562; applies to: mobile

#### UI-021 Actions Sheet root
⋯ opens a Bottom Sheet (role dialog, aria-labelledby its title, drag handle, `--popover` surface, scrim) with: title = ingredient name (or «Ингредиент» when empty), subtitle «Группа «<название>»» only when the list is grouped (group without a name: subtitle omitted); items (Sheet Item, height ≥ 44): «Необязательный» with a checkbox on the right (role menuitemcheckbox, checked when optional); «Добавить примечание» (icon message-square) — «Удалить примечание» when a note exists; «Переместить в группу» (icon folder-input, chevron-right) only when there are ≥ 2 groups; «Удалить ингредиент» (icon trash-2, `--destructive` text and icon); then a full-width Outline button «Отмена».

#### UI-022 Actions Sheet: «Переместить в группу» level
«Переместить в группу» replaces the content in the same sheet with: a back button (arrow-left, aria-label «Назад») before the title «Переместить в группу», subtitle = ingredient name, one item per group in order (folder icon + group name; unnamed group «Группа N»); the current group shows a check, the label «<название> — текущая», and is unavailable (aria-disabled, opacity 50 %); then «Отмена». Back returns to the root level with focus on «Переместить в группу».

#### UI-023 Closing the sheet
«Отмена», tapping the scrim, swiping down and Escape close the sheet without changes; focus returns to the row's ⋯. After any action the sheet closes.

### ⋯ actions on desktop — Component 371:47445; Frame 373:58284; applies to: desktop

#### UI-024 Ingredient Menu root
⋯ opens a dropdown menu aligned to the end of the button (`--popover`, radius 5, padding 4, menu shadow, width 240) with items: «Необязательный» (menuitemcheckbox, icon carrot, check at the end when on), «Добавить примечание» / «Удалить примечание» (as UI-021), «Переместить в группу ›» (only with ≥ 2 groups; submenu), separator, «Удалить ингредиент» (Destructive). Keyboard focus inside the menu is shown with `--accent` background, no ring.

#### UI-025 Move-to-group submenu
The submenu opens to the right of the menu, or to the left when there is no room on the right; items as in UI-022 (current group with check, aria-disabled, opacity 50 %). Closing the menu returns focus to ⋯.

### ⋯ action results — applies to: both

#### UI-026 Action behaviour
«Необязательный» toggles the optional flag (UI-016). «Добавить примечание» shows the note field (UI-017) and focuses it; «Удалить примечание» removes it. «Удалить ингредиент» deletes the row immediately without confirmation; focus moves to the next row's ⋯, else the previous row's ⋯, else the block's Quick Entry field. Moving appends the ingredient to the end of the chosen group, focus returns to the ⋯ of the moved row, and a polite live region announces «Перенесено в группу «<название>»».

### Ingredient Group — Component 371:44191; Frames 371:49097, 373:58284

#### UI-027 Phone and tablet group header
Applies to: mobile. Row 1: label «Название группы *» (text-sm medium, asterisk per spec 1 required marker) and, right-aligned, Ghost Icon buttons ↑ (arrow-up), ↓ (arrow-down), delete (trash-2), each 44×44. Row 2: the name input (full width, 44). Row 3: label «Ингредиенты группы» (text-sm `--muted-foreground`) above the rows.

#### UI-028 Desktop group header
Applies to: desktop. Label «Название группы *» above; the name input (fill, 40) and, on the same line, Ghost Icon ↑ ↓ delete, each 40. Then label «Ингредиенты группы» above the rows.

#### UI-029 Group name rules
Required whenever the list is grouped: trimmed, 1–50 characters. Empty: error «Введите название группы» under the field (`--destructive`). Longer than 50: «Название группы — не больше 50 символов (сейчас N)». Duplicate group names are allowed.

#### UI-030 Empty group
A group with no ingredient rows shows the error «Добавьте в группу хотя бы один ингредиент» under its Quick Entry (`--destructive`, text-sm) when «Далее» or save validation runs (spec 1); it blocks «Далее» and saving like any other stage error.

#### UI-031 Group reordering
↑ moves the group one position up, ↓ one down, with all its rows. ↑ is disabled on the first group, ↓ on the last, both on the only group (Position First/Middle/Last/Only; disabled = opacity 50 %). Focus stays on the pressed button, or on the other arrow when the pressed one becomes disabled.

#### UI-032 Group button labels
aria-labels name the group: «Переместить группу «<название>» выше», «Переместить группу «<название>» ниже», «Удалить группу «<название>»»; an unnamed group uses «Группа N» (N = position).

#### UI-033 Deleting an empty group
The delete button removes a group without filled rows at once (a row counts as filled when its name is not blank). Focus moves to the name field of the next group, else the previous group, else «Добавить группу».

#### UI-034 Deleting a group with ingredients — Frame 373:52196
A group with ≥ 1 filled row opens an Alert Dialog (role alertdialog, scrim, centred, `--popover` surface): title «Удалить группу «<название>»?» («Удалить группу?» when unnamed); text «В группе N <ингредиент|ингредиента|ингредиентов>: <names, comma-separated>. Они будут удалены вместе с группой.»; full-width buttons stacked: «Удалить группу» (Destructive) and «Отмена» (Outline). Focus starts on «Отмена»; Escape and «Отмена» close without changes and return focus to the delete button. «Удалить группу» removes the group and its rows, then focus moves as in UI-033.
Acceptance: deleting «Для крема» with 3 rows shows «В группе 3 ингредиента: Сметана 20 %, Сахарная пудра, Ванилин. Они будут удалены вместе с группой.»

#### UI-035 No reordering of ingredient rows
Ingredient rows have no drag handle or move up/down control; their order is the order of adding (Quick Entry, paste, move to group appends).

### Unit chip strip — Frame 371:50574; Component 371:41116; applies to: mobile (phone and tablet only)

#### UI-036 Strip visibility
While a row's Quantity field has focus, a horizontally scrolling strip of chips appears directly under that row; it hides when focus leaves the row (focus moving between the row's own fields and chips keeps it). Desktop has no strip (371:41464).

#### UI-037 Strip content
Chips in order: the two units most recently set on any row of this recipe in this session (newest first; «по вкусу» and «—» excluded), then г, шт., ст. л., ч. л., мл, кг, л, щепотка, по вкусу, — without repeats. With no history the strip is the fixed list.

#### UI-038 Chip look and size
Chip height 36 with 4 above and below (tap zone 44), width ≥ 44 (also «г» and «л»), gap 8, fill `--muted`, text-sm `--foreground`, no border; the chip of the row's current unit is selected: fill `--sidebar-active-item`, aria-pressed=true; others aria-pressed=false.

#### UI-039 Chip action
Pressing a chip sets that unit on the row; focus stays in Quantity. Pressing «по вкусу» applies UI-013 and moves focus to the unit trigger (the strip then hides).

### Parser (Quick Entry and paste) — Caption 359:187783; applies to: both

#### UI-040 Line cleanup
Each line is trimmed; empty lines are skipped; a leading marker «-», «•», «*», «N.» or «N)» (N = digits) followed by space is removed; a line that is only a marker is skipped.

#### UI-041 Recognised formats
Name and amount are recognised in: «Мука 300 г», «300 г муки», «Яйцо — 2 шт», «Мука, 300 г», «300г» (no space between number and unit), «2 яйца» (number without unit → unit «—»), «Соль по вкусу» (unit «по вкусу», quantity empty), «щепотка соли» (unit without number: unit «щепотка», quantity empty). Separators «—», «-», «,» between name and amount are dropped.

#### UI-042 Quantity in the parser
A quantity is digits with at most one comma or dot, at most 5 characters (UI-010). A number longer than 5 characters, a fraction («1/2») or a range («1-2») makes the line «Проверьте» (UI-045).

#### UI-043 Unit synonyms
Case-insensitive, with or without trailing dot: гр, грамм, грамма, граммов → г; ст.л., ст л, ст. л., столовая ложка (any case form) → ст. л.; ч.л., ч л, ч. л., чайная ложка → ч. л.; шт → шт.; щеп, щепотка, щепотки → щепотка; мл, л, кг as is; «по вкусу» → по вкусу.

#### UI-044 Name
The name is the remaining text as written, trimmed, with the first letter upper-cased; grammatical case is not changed («300 г муки» → «Муки»). If the line holds several amounts («Яйцо 2 шт по 50 г»), the first amount is taken, the rest stays in the name and the line is «Проверьте».

#### UI-045 Not recognised («Проверьте»)
A line whose amount is not fully recognised becomes a row with name = the whole cleaned line (first letter upper-cased), quantity empty and unit «—». In the form such a row is valid (UI-011) and has no error unless UI-008 or UI-009 applies.

#### UI-046 Group lines (paste only)
A line ending with «:» is a group header only when the list is ungrouped at the moment of parsing: the paste then creates groups named by the line without «:» (trimmed); lines before the first header and the ingredients already in the list form group 1 without a name (UI-003 hint). A header with an empty name («:») is skipped. When the list is already grouped, header lines are skipped and all ingredient lines go to the end of the block the panel was opened from.

#### UI-047 Over-limit and duplicate lines
Names longer than 50 characters and duplicates are still added; the rows then show UI-008 or UI-009 in the form.

### «Вставить списком» panel — Frames 373:52792, 373:53145, 373:53499; applies to: both (container per UI-048)

#### UI-048 Container
«Вставить списком» opens the panel for its block: on phone and tablet a Bottom Sheet (role dialog, drag handle, `--popover`, scrim, height to content up to the viewport minus the safe top); on desktop a centred dialog 560 wide with the same content and states.

#### UI-049 Text state (empty and filled)
Title «Вставить ингредиенты» (h2 of the dialog, text-lg semibold); helper «Каждый ингредиент — с новой строки. Строка с «:» в конце — название группы.» (text-sm `--muted-foreground`); a multi-line textarea (aria-label «Список ингредиентов», placeholder on three lines «Мука 300 г», «Яйца 2 шт», «Соль по вкусу», scrolls inside when long); full-width Primary «Разобрать»; full-width Outline «Отмена». When the text is empty or whitespace-only «Разобрать» is disabled (opacity 50 %). On open, focus goes to the textarea.

#### UI-050 Preview state
«Разобрать» replaces the text state with: title «Проверьте ингредиенты»; summary «Найдено N <ингредиент|ингредиента|ингредиентов>» plus « и M <группа|группы|групп>» when groups are found, followed by «. Отмеченные строки можно исправить после добавления.»; a read-only list (ul) of Paste Preview Rows: Header row «Название · Кол-во · Ед.» (text-xs `--muted-foreground`), then per parsed line in order a Group row (folder icon 16 + «Группа «<название>»»), a Parsed row, a Check row or an Error row (UI-051); then full-width Primary «Добавить N <ингредиент|ингредиента|ингредиентов>» and a full-width Ghost «Изменить текст» with arrow-left. Focus moves to the title.
Acceptance: the sample text of 373:53145 produces «Найдено 6 ингредиентов и 1 группа…» and «Добавить 6 ингредиентов».

#### UI-051 Preview row kinds
Parsed: tonal row (`--sidebar`, radius 8, padding 12), name (fill) · quantity 48 right-aligned · unit 72; empty quantity or unit shows «—». Check: name = whole line, quantity and unit «—», below a message with circle-alert (`--icon`) «Проверьте: количество и единица не распознаны» (text-xs). Error: the name is over 50 characters, message «Название — не больше 50 символов (сейчас N)» in `--destructive` with circle-alert. A row that is both Error and Check shows the Error message. Group rows appear only under UI-046.

#### UI-052 Adding from the preview
«Добавить N …» counts every ingredient line including Check and Error lines (group lines excluded), applies UI-046, appends the rows (UI-014 on each), closes the panel and moves focus to the Quick Entry field of the block the rows went to (the last group created by the paste, or the opening block). A polite live region announces «Добавлено ингредиентов: N». When the text yields 0 ingredient lines (only groups or skipped lines), the button reads «Добавить 0 ингредиентов» and is disabled.

#### UI-053 Back to text
«Изменить текст» returns to the text state with the previous text and focus in the textarea.

#### UI-054 Closing the panel
«Отмена», tapping the scrim, swiping down (sheet) and Escape close the panel without changes; focus returns to «Вставить списком» of the block.

### Stage validation — applies to: both

#### UI-055 At least one ingredient
With 0 rows in the whole list, «Далее» and save validation (spec 1) show «Добавьте хотя бы один ингредиент» under the helper line (`--destructive`, text-sm, linked to the first Quick Entry by aria-describedby) and focus the first Quick Entry field. The summary and the tab error state belong to spec 1.

#### UI-056 Field errors and first error focus
UI-008, UI-009, UI-010, UI-017, UI-029, UI-030 errors are field errors in the sense of spec 1: they appear on validation (and on blur of the field), are tied to the field with aria-describedby and aria-invalid, and block «Далее» and saving; spec 1's "focus on the first field" uses document order of this stage.

### Theme and accessibility — Dark frames 373:60751, 373:61436, 373:64173; applies to: both

#### UI-057 Tokens and dark theme
Every colour of the stage uses the semantic tokens of the mapping table; the dark frames use the same tokens with their dark values and no other colours.

#### UI-058 Tap zones and labels
On phone and tablet every interactive control of the stage has a tap zone of at least 44×44 (fields 44, icon buttons 44, chips UI-038, «+» UI-018, Sheet Items ≥ 44). Every icon-only control has the aria-label given in this spec.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| Page background | --background | MAPPED |
| Tonal block, Parsed preview row (Field Group) | --sidebar | MAPPED |
| Field fill | --card | MAPPED |
| Field border | --input | MAPPED |
| Focused field border | --ring | MAPPED |
| Unit chip fill (caption hex #F1E7D5 / dark #2E2A25) | --muted | MAPPED (bound in 371:41116) |
| Selected chip, just-added row (caption hex #E6F4DF / dark #2D432E) | --sidebar-active-item | MAPPED (bound in 371:41116) |
| Text | --foreground | MAPPED |
| Helper, captions, counters | --muted-foreground | MAPPED |
| Icons (corner-down-right, circle-alert, folder) | --icon | MAPPED |
| Errors, destructive items | --destructive | MAPPED |
| Menu, sheets, dialogs | --popover | MAPPED |
| Menu item focus | --accent | MAPPED |
| Primary buttons («+», «Разобрать», «Добавить N…») | --primary / --primary-foreground (Button) | MAPPED |

No UNMAPPED colours: no unbound solid fill was found in the three dark frames.

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Name limit: design 30 vs #130 | 50 everywhere; «Название — не больше 50 символов (сейчас N)»; #187 raises the server check | 2026-12-29 |
| Unit vocabulary | Design list and order; «—» = unit NULL; «по вкусу» = to-taste state; old stored units mapped in #195, out of scope | 2026-12-29 |
| Amount combinations | Name only, quantity only, unit only and «по вкусу» are all valid | 2026-12-29 |
| «Проверьте» rows in the form | Land valid, no extra hint; only name > 50 keeps an error | 2026-12-29 |
| Duplicates | Unique within one group, trimmed, case-insensitive; ungrouped list = one group; duplicates are added and show an error | 2026-12-26 / 2026-12-29 |
| Empty group | Blocks «Далее» and saving: «Добавьте в группу хотя бы один ингредиент» | 2026-12-29 |
| Ungrouped vs groups (R1) | UI-003, UI-004 as proposed | 2026-12-29 |
| Group name | Required 1–50; duplicates allowed | 2026-12-29 |
| Reordering | No row reordering in this release; groups ↑ ↓ | 2026-12-29 |
| Maximum counts | No UI limit | 2026-12-29 |
| Quantity format | Digits with comma or dot, ≤ 5, > 0; fractions, ranges, words → «Проверьте» | 2026-12-29 |
| Last used units | Two most recent set in this recipe this session, excluding «по вкусу» and «—»; strip on phone/tablet only | 2026-12-29 |
| Desktop paste | Centred dialog 560 wide; tablet uses the sheet | 2026-12-29 |
| ⋯ without groups | No group subtitle; «Переместить в группу» only with ≥ 2 groups; delete immediate | 2026-12-29 |
| Note | Shown and focused on add; × removes; blank saved empty; > 50 error, no truncation | 2026-12-29 |
| Parser edge cases | UI-040…UI-047 as proposed | 2026-12-29 |
| «≥ 1 ingredient» ownership | Inline message here (UI-055); summary and tab error in spec 1 | 2026-12-29 |
| Alert Dialog | NEW here since spec 1 does not introduce one | 2026-12-29 |
| Desktop field height: component description says 44, node and caption 373:65765 say 40 | 40 (measured node 371:41464) | 2026-12-29 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `create-recipe-ingredients-v2.md` that states what it supersedes.
