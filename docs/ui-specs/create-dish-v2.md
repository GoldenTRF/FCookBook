# UI spec: Create Dish V2 (recipe create/edit form)

Status: FROZEN
Version: 1
Date: 2026-12-09
Task: GitHub issue #47 "Improve Dish creation page" (issue text not available to the analyst; scope = Figma design + owner decisions)
Source: Figma Desktop Bridge (read-only). File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2". Section "Create Dish V2 — Modal component" (78:2642), component set "V2 / Create Dish / Modal" (78:2646): Wide Empty 78:2647, Typing 78:2713, Filled 78:2779, Error 78:2845, Saving 78:2911 (720x806); Compact Empty 78:2977, Typing 78:3043, Filled 78:3109, Error 78:3175, Saving 78:3241, Scrolled 79:10222 (358x780). Supporting: "Create Dish V2 — Components" (77:2441): Field 77:2445, Ingredient Input 91:8295, Ingredient Row 126:9911, Pencil and Cross Actions 91:8276, Add Button 91:8255, Primary Button 77:2596, Secondary Button 77:2609, Ghost Button 77:2620, Backdrop 81:8358; page "Dropdowns": Multiselect Dropdown 130:12281, unit dropdown "Compact" 126:9610; "Create Dish V2 — Device showcase" (79:10326); dark frame "Create Dish / Dark / Desktop and Mobile" (94:8672). Measurements were read read-only by the coordinator (`create-dish-v2-measurements.md`) and visually confirmed by the analyst with screenshots of 78:2779, 78:2845, 78:2911, 78:3109, 79:10222, 77:2620, 126:9911, 130:12281, 126:9610. Colors are resolved hex; variable bindings were not read. Version/last modified: unknown.

## Scope

Covers the recipe form for creating (`/recipes/new`) and editing (`/recipes/:id/edit`) a recipe: header, scrolling form (title, description, categories, ingredients with quantity and unit, links), fixed action bar, the Empty, Typing, Filled, Error, Saving and Scrolled states, Wide (desktop, 640px and wider) and Compact (mobile, below 640px) layouts, and dark theme via tokens.

Platform split (owner decision OP-1, "as in #46"): at 640px and wider the form is a centered dialog positioned exactly like the recipe detail dialog (`docs/ui-specs/dish-detail-v2.md` UI-001); below 640px it is a full page with the Compact inner layout. The design's mobile modal (358 wide with margins and a 48% backdrop on mobile) is therefore not implemented as drawn.

Does not cover: the recipe list and detail views, ingredient search or an ingredient catalog (the design's "V2 / Create Dish / Picker" ingredient-search states 78:2576 and the tablet row "поиск ингредиента" are obsolete since ADR 0011 / PR #42 and must not be implemented), the unused component sets "Multi Select" 77:2652, "Selected Row" 93:8838, "Removable Chip" 77:2631, "Select Option" 77:2726, the unplaced "Close Button" 78:2555, any data migration of stored units, the data/service contract itself (see UI-028).

## Requirements

### UI-001 Desktop container (Wide)
- Frame: Modal Wide (78:2779), Device showcase (79:10326), Backdrop (81:8358)
- Applies to: desktop
- Requirement: At 640px and wider the form is a modal dialog over the recipe list, sized and positioned exactly like the recipe detail dialog: centered the same way, at most 720px wide, at least 16px from the edges of the content area.
- Details: Modal: radius 24, fill #fffcf7 (card), 1px stroke #e9e1d5 (border), drop shadow (design radius 64; the existing dialog shadow `shadow-xl` is kept). Scrim: the existing scrim of the detail dialog is used (design: #302b25 at 48%). Maximum height = viewport height − 32px; height hugs the content up to that; the form scrolls inside (UI-005). The page behind is not scrollable through the dialog. Tablet (768) uses this layout (design shows Wide at 768).
- Components: NEW form dialog container; REUSE the container classes/rules of src/components/recipes/RecipeDetail.tsx `Dialog.Content` (`sm:` rules, `--recipe-content-width`, `lg:left-[calc(50%+8.5rem)]`)
- Acceptance: At 1280px and 768px the form dialog sits exactly where the detail dialog sits for the same viewport, over the dimmed list; at 700px it is narrower than 720px with 16px side margins; with a 600px-high viewport header and action bar stay visible.

### UI-002 Mobile container (Compact, full page)
- Frame: Modal Compact (78:3109), Scrolled (79:10222)
- Applies to: mobile
- Requirement: Below 640px the form is a full-page view that fills the viewport width and height, with no outer radius, border, margin or visible backdrop, and uses the Compact inner layout.
- Details: All inner measurements are those of the Compact frames (side padding 20, gaps, type, Compact subtitle, stacked link fields, Compact ingredient widths). Header at the top and action bar at the bottom of the screen stay fixed (UI-005). Same as the detail view on mobile (dish-detail-v2 UI-002).
- Components: NEW (same pattern as src/components/recipes/RecipeDetail.tsx below `sm`: `fixed inset-0`)
- Acceptance: At 390px the form fills the screen with no margin around it; "Создать блюдо" is at the top, "Отмена"/"Создать" at the bottom; at 639px the Compact layout is used and at 640px the Wide dialog.

### UI-003 Routes render the list behind the form
- Frame: Device showcase (79:10326)
- Applies to: both
- Requirement: `/recipes/new` and `/recipes/:id/edit` render the recipe list page with the form over it, the same way `/recipes/:id` renders the detail dialog over the list.
- Details: Direct navigation (reload) to either URL renders list + form. Replaces the current standalone page rendering of `RecipeEditorPage`. Access rules are unchanged: create requires an approved user; edit requires creator or approved administrator (UI-027).
- Components: EXTEND src/pages/recipes/RecipesPage.tsx, src/app/router.tsx, src/pages/recipes/RecipeEditorPage.tsx
- Acceptance: Opening `/recipes/new` directly at 1280px shows the "Все рецепты" list behind the scrim with the form dialog on top; the same for `/recipes/<id>/edit`.

### UI-004 Header: title and subtitle
- Frame: Dialog header of 78:2779 (Wide) and 78:3109 (Compact)
- Applies to: both
- Requirement: The header shows the title and a one-line subtitle; the title is the dialog's accessible name and the subtitle its accessible description. There is no close (X) button.
- Details: Header height 112, content vertically centered, side padding 24 (Wide) / 20 (Compact), title-to-subtitle gap 4. Title: serif heading, bold 28/36, foreground. Subtitle: 14/20 regular, muted-foreground. Create texts: title "Создать блюдо"; subtitle Wide "Сохраните любимый рецепт в семейной книге.", Compact "Добавьте рецепт в вашу книгу.". Edit texts (OP-2): title "Редактировать блюдо", no visible subtitle (the dialog description is then sr-only "Редактирование рецепта"). Fonts: project sans and serif stacks instead of Inter and Lora (OP-9).
- Components: NEW (header inside the form dialog); typography as src/components/recipes/RecipeDetail.tsx title (`font-serif text-[28px]/9 font-bold`)
- Acceptance: Create at 390px shows "Создать блюдо" / "Добавьте рецепт в вашу книгу."; at 1024px shows "Создать блюдо" / "Сохраните любимый рецепт в семейной книге."; edit shows "Редактировать блюдо" without subtitle; no close button exists in the header.

### UI-005 Fixed header and action bar, scrolling form
- Frame: Modal (78:2646) structure "Dialog header" / "Form viewport / vertical scroll" / "Sticky action bar"; Scrolled (79:10222)
- Applies to: both
- Requirement: The header and the action bar stay fixed; only the form between them scrolls, in the desktop dialog and in the mobile full page.
- Details: Form viewport side insets 24 (Wide, 672 content width at 720) / 20 (Compact). Content clips under the fixed header and above the action bar (Scrolled variant). Bottom padding of the scroll area is at least 16px. On mobile the action bar stays at the bottom of the screen.
- Components: NEW (same pattern as `ScrollBody` in src/components/recipes/RecipeDetail.tsx)
- Acceptance: With a long ingredient list, scrolling moves the fields while title and buttons stay in place, at 390px and at 1280px.

### UI-006 Form order and spacing
- Frame: Form viewport of 78:2647 / 78:2779 / 78:3109
- Applies to: both
- Requirement: The form shows, top to bottom: "Название блюда *", "Краткое описание", category selector, "Ингредиенты *" block, link fields, "Добавить ссылку", with 16px between blocks.
- Details: There is no separate "Категории" heading above the category selector (the trigger reads "Категория", UI-011). Within a field: label row, 8px gap, input. The existing link preview (`RecipeLinks` under the inputs) and the category/ingredient chip lists are removed.
- Components: EXTEND src/components/recipes/RecipeForm.tsx (currently `space-y-7`, h1 inside the form, chips, popover pickers)
- Acceptance: Order and 16px block spacing match the Filled frames; no link preview and no category/ingredient chips are rendered.

### UI-007 Field look and states (text, textarea, URL)
- Frame: V2 / Create Dish / Field (77:2445)
- Applies to: both
- Requirement: Text, textarea and URL fields share one look: label row above a bordered input, with default, hover, focus, filled, error and disabled states.
- Details: Label: 14/20 medium, foreground. Label row also holds a right-aligned secondary slot 12/16 regular muted-foreground (used by UI-010). Input container: radius 5, fill card, padding 10/16. Single-line inputs at least 44px high (design 38 / URL 42, OP-9); textarea height 118. Value text 16px below 640px and 14px from 640px (design 12/16 medium, OP-9). Colors (OP-9): border `--input` at rest (design #e9e1d5), hover/focus per design intent with focus shown by the global ring (design #ccbfac / #aea18e), placeholder `--muted-foreground` (design #e9e1d5), value foreground, error border and message `--destructive` (design #c64438), disabled by opacity (design 55% / #c6bcae). Error message below the input, 12/16 regular.
- Components: EXTEND src/components/ui/input.tsx (radius 5, padding 16, card fill instead of transparent); NEW textarea style or shared field wrapper
- Acceptance: Each state is distinguishable; an invalid field has `aria-invalid="true"`, a destructive border and its message linked via `aria-describedby`.

### UI-008 Title field
- Frame: Field "Название блюда *" in 78:2647 / 78:2845
- Applies to: both
- Requirement: A required single-line field labelled "Название блюда *" with placeholder "Например, паста с томатами".
- Details: Rule unchanged: trimmed, 1–100 UTF-8 bytes (`recipeDraftSchema`). Error copy (OP-8): empty → "Введите название блюда" (design); over the byte limit → "Название слишком длинное.". The input exposes `aria-required="true"`; the asterisk is part of the visible label. "Паста с томатами" is sample data.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Submitting with an empty title shows "Введите название блюда" below the field; a title over 100 bytes shows "Название слишком длинное." and blocks saving.

### UI-009 Description field
- Frame: Field Type=Textarea "Краткое описание" in 78:2647
- Applies to: both
- Requirement: An optional multi-line field labelled "Краткое описание" with placeholder "Расскажите о блюде", input height 118.
- Details: Rule unchanged: 0–300 UTF-8 bytes. Error copy over the limit (OP-8): "Описание слишком длинное.". Text wraps; line breaks are kept.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: A description over 300 bytes blocks saving and shows "Описание слишком длинное." below the field.

### UI-010 Character counters in the label row
- Frame: Field "Label row" secondary slot (77:2445)
- Applies to: both
- Requirement: The title and description fields show a character counter "N / M символов" in the label row's right-hand slot; byte values are never shown to the user (OP-8).
- Details: Limits stay in UTF-8 bytes internally (title 100, description 300). N = number of characters entered (Unicode code points, `Array.from(value).length`). remainingBytes = byteLimit − utf8ByteLength(value), not below 0. b = UTF-8 byte length of the last entered character; for an empty field b = 2. M = N + floor(remainingBytes / b); M = N when remainingBytes is 0 or the value is over the limit. When the value is over the byte limit the counter is shown in the destructive color; the field error appears on submit (UI-008, UI-009). Style otherwise 12/16 regular muted-foreground. No counters on ingredient name or link label fields.
- Components: REUSE `utf8ByteLength` from src/lib/recipe-rules.ts; EXTEND src/components/recipes/RecipeForm.tsx (replace "<n> / 100 байт")
- Acceptance: Empty title shows "0 / 50 символов"; empty description shows "0 / 150 символов"; title "Паста" shows "5 / 50 символов"; title "Pasta" shows "5 / 100 символов"; the word "байт" never appears in the form.

### UI-011 Category selector trigger
- Frame: "Category" in 78:2647 / 78:2779; Multiselect Dropdown (130:12281)
- Applies to: both
- Requirement: Categories are chosen with a full-width dropdown trigger that reads "Категория" on the left and the number of selected categories on the right.
- Details: Height at least 44 (design 38, OP-9), radius 5, padding 11/16, fill card; title and count 12/16 medium muted-foreground (design). Count "0" when none selected. States: Hover fill `--background` (#f8f5ef); Focus via global ring, text foreground; Open and Default borders per UI-007 mapping (OP-9); Disabled by opacity. Accessible name includes the count, e.g. "Категория, выбрано: 2"; the trigger exposes expanded/collapsed state and required state. Error (78:2845): "Выберите хотя бы одну категорию." shown above the trigger, 12/16 destructive, linked to the trigger. Replaces the "Добавить категорию" popover button and the selected-category chips.
- Components: EXTEND src/components/recipes/RecipePickers.tsx (`CategoryPicker`)
- Acceptance: With two categories selected the trigger shows "Категория" and "2"; saving with none shows the message above the trigger.

### UI-012 Category menu
- Frame: Multiselect Dropdown State=Open (130:12281); Device showcase "Desktop · категории"
- Applies to: both
- Requirement: Opening the trigger shows a menu directly below it, the same width as the trigger, listing all categories with a round marker; selecting toggles a category and keeps the menu open.
- Details: Options in DB order: Завтрак, Обед, Ужин, Первое, Второе, Закуска, Перекус, Десерт, Напиток (loaded via `recipeService.listCategories`; names are data). Menu: padding 4/2, radius 5, fill popover, border, soft shadow. Option: at least 44 high (design 36, OP-9), padding 8/13, gap 8, 14x14 circle + label 14/20 regular. Unselected: circle stroke and label muted-foreground. Hover: fill `--background`, label foreground. Selected: circle filled `--primary` with a small dot in `--primary-foreground` (design #61bc49 / white, OP-9). Escape and outside click close the menu and return focus to the trigger; arrow keys move between options; Space/Enter toggle. Loading and load-error inside the menu keep the current copy ("Загрузка категорий…", `ReadError` with "Повторить").
- Components: EXTEND src/components/recipes/RecipePickers.tsx (`CategoryOptions`)
- Acceptance: Selecting "Первое" then "Второе" leaves the menu open with both marked and the count at 2; selecting "Первое" again unmarks it; options announce their selected state.

### UI-013 Ingredients block layout
- Frame: Ingredients block in 78:2779 / 78:3109; Ingredients (93:8846)
- Applies to: both
- Requirement: The block shows the label "Ингредиенты *", then one row per ingredient (8px apart), then the "Добавить ингредиент" button.
- Details: Label 14/20 medium foreground, 8px to the rows. Error (78:2845): "Добавьте хотя бы один ингредиент" between label and rows, 12/16 destructive. Add button (91:8255): 44 high, padding 0/16, gap 8, no fill or border, label "Добавить ингредиент" 14/20 regular foreground followed by a plus icon 20x20 (lucide `Plus`, aria-hidden); hover label and icon `--primary` (design #61bc49, OP-9); disabled 50% opacity.
- Components: NEW ingredient block; replaces `IngredientPicker` and ingredient chips (src/components/recipes/RecipePickers.tsx, RecipeForm.tsx)
- Acceptance: Empty form shows the label, one empty row and "Добавить ингредиент" with the plus icon to the right of the text.

### UI-014 Ingredient row fields
- Frame: Ingredient Row (126:9911); rows in 78:2779 / 78:3109
- Applies to: both
- Requirement: Each ingredient row has, left to right, a name input, a quantity input and a unit dropdown, all editable in place.
- Details: Gap 8. Wide (672): name fills (459), quantity 98, unit 98. Compact (318): name fills (163), quantity 74, unit 65 (narrowed by the remove control, UI-018). Inputs per Ingredient Input (91:8295) with the UI-007 look and states. Name placeholder: Wide "Название ингредиента", Compact "Название". Quantity: no placeholder, decimal keyboard on mobile. Accessible names: "Название ингредиента <n>", "Количество <n>", "Единица измерения <n>" (n = row position). Name: trimmed, 1–30 UTF-8 bytes, unique within the recipe case-insensitively (existing rules). Error row (78:2845): invalid inputs get the error border. Messages under the row, 12/16 destructive (OP-8): name over the limit "Название ингредиента слишком длинное."; duplicate "Этот ингредиент уже добавлен."; name or quantity missing in a partly filled row "Заполните название и количество.". "Томаты / 2 / шт" is sample data.
- Components: NEW ingredient row
- Acceptance: At 390px the row shows name, quantity and unit in that order on one line; Tab visits them in that order with the accessible names above.

### UI-015 Unit dropdown
- Frame: unit dropdown "Compact" (126:9610)
- Applies to: both
- Requirement: The unit is chosen from exactly these options in this order and spelling: шт, с/л, ч/л, гр, кг, щип, мл, л; a new row defaults to "шт"; a stored unit is always shown and saved exactly as stored (OP-3).
- Details: Unit is free text data; the frontend decides which units are offered. No conversion: a stored "ч\л" stays "ч\л" and is not mapped to "ч/л". When editing, a stored unit that is not in the list appears as an additional option for that row, shown as is, and is saved unchanged unless the user picks another unit. Trigger: radius 5, padding 11/16, unit 12/16 medium muted-foreground, chevron-down 8x4 (lucide `ChevronDown`, flips up when open); hover/focus/open/disabled per UI-007 mapping. Menu: same width as trigger, padding 4/2, radius 5, shadow; options at least 44 high (design 36, OP-9), 14/20 regular, centered; default muted-foreground, hover fill `--background` text foreground, selected text `--primary` (design #61bc49). Keyboard: arrows, Enter/Space select, Escape closes.
- Components: NEW (no select in src/components/ui; src/components/ui/dropdown-menu.tsx exists and may be reused)
- Acceptance: A new row shows "шт"; opening lists the eight units in order; choosing "гр" shows "гр"; editing a recipe with unit "ч\л" shows "ч\л" in the trigger and as an extra option, and saving without touching it keeps "ч\л".

### UI-016 Quantity rules
- Frame: Ingredient Row Error (126:9911)
- Applies to: both
- Requirement: The quantity is required for every non-empty row and must be a number greater than zero; comma and dot are both accepted as decimal separator; there is no fallback to 1 (OP-4).
- Details: Invalid when empty, zero, negative or not a number; message under the row "Укажите количество больше нуля." (OP-8). Editing shows the stored quantity in Russian format (decimal comma, no trailing zeros, as `formatIngredientAmount`). The value sent is a finite number (UI-028).
- Components: NEW (rule); REUSE src/components/recipes/formatIngredientAmount.ts for stored values if suitable
- Acceptance: "0,5" and "0.5" save as 0.5; "0", "-1", "abc" and empty (with a name) block saving and mark the quantity input invalid.

### UI-017 Adding ingredients and what is saved
- Frame: "New ingredient" Entry row and Add Button in 78:2647 / 78:2779
- Applies to: both
- Requirement: The form always ends with an empty entry row; "Добавить ингредиент" adds a new empty row below the last one and focuses its name input (OP-5).
- Details: Create opens with one empty row; edit opens with the recipe's ingredients followed by one empty row (Filled frame: one filled row + one empty row). If the last row is already empty, "Добавить ингредиент" focuses it instead of adding another. Enter in a row's name or quantity input acts like "Добавить ингредиент" and does not submit the form. On save, completely empty rows (no name, no quantity; the unit does not count) are ignored; every other row is validated (UI-014, UI-016) and saved in screen order. No ingredient search or suggestions.
- Components: NEW
- Acceptance: Typing "Томаты", "2" and pressing "Добавить ингредиент" leaves that row filled and a new empty row focused; saving sends one ingredient; saving with only empty rows shows "Добавьте хотя бы один ингредиент" and marks the entry row invalid.

### UI-018 Removing an ingredient row
- Frame: Ingredient Row State=Hover (126:9911); Pencil and Cross Actions Action=Remove (91:8276)
- Applies to: both
- Requirement: Every row except a sole remaining row has a remove control after the unit dropdown, visible at all times on every device and reachable by keyboard (OP-5).
- Details: Design: X icon 10x10 in a 20x20 control, radius 5, foreground; hover destructive; focus ring. Always visible (design shows it on hover only); fields narrow to make room as in the Hover variant (Compact gap 4). Hit area at least 44px (OP-9). Accessible name "Удалить ингредиент «<name>»", or "Удалить ингредиент <n>" when the name is empty. Icon lucide `X`, aria-hidden. After removal focus moves to the next row's name input, or the previous one if the last row was removed.
- Components: NEW
- Acceptance: With two rows each shows a remove control; removing by keyboard deletes that row and focus lands on a remaining row; with one row no remove control is shown.

### UI-019 Link fields
- Frame: "Recipe sources" in 78:2779 (Wide) and 78:3109 / 79:10222 (Compact)
- Applies to: both
- Requirement: Each link is a pair "Ссылка на рецепт" (placeholder "https://…") and "Название ссылки" (placeholder "Например, видео рецепта"); Wide shows the pair in two equal columns with 16px gap, Compact stacks them with 16px gap.
- Details: Field look per UI-007. At least one pair is always shown; edit shows the stored links (OP-6). URL: absolute http(s), up to 2048 characters (existing rule); error "Введите корректную ссылку https://" (design). Label: optional, up to 100 UTF-8 bytes; error "Название ссылки слишком длинное." (OP-8); no counter. A pair with both fields empty is ignored on save; a pair with a label but no URL shows the URL error. With several pairs accessible names carry the position ("Ссылка на рецепт 2"). "https://example.com/recipe" / "Оригинальный рецепт" are sample data.
- Components: EXTEND src/components/recipes/RecipeForm.tsx (link block)
- Acceptance: At 1024px the two fields of a pair sit on one row; at 390px they are stacked; saving with an empty pair succeeds and stores no link.

### UI-020 Adding and removing links
- Frame: Ghost Button "Добавить ссылку" (77:2620) in 78:2779; remove not designed (OP-6)
- Applies to: both
- Requirement: "Добавить ссылку" adds a new empty pair below the last and focuses its URL field; every pair except a sole remaining one has a "Удалить ссылку" control below it (OP-6).
- Details: Ghost button: padding 10/24, radius 5, 1px dashed border, no fill, label 13/22 medium, height at least 44 (design 42). Colors (OP-9): label foreground, dashed border `--input`, focus via ring, disabled by opacity (design #e9e1d5 / #ccbfac / #aea18e / #61bc49 / #c6bcae). If the last pair is empty the button focuses it instead of adding another. Remove: text-style destructive button "Удалить ссылку" (existing `destructive-ghost` variant), accessible name "Удалить ссылку <n>".
- Components: EXTEND src/components/ui/button.tsx: needs a dashed outlined variant; REUSE `destructive-ghost`
- Acceptance: With filled pairs, pressing "Добавить ссылку" twice gives three pairs, each with "Удалить ссылку"; removing down to one hides it.

### UI-021 Action bar
- Frame: Sticky action bar in 78:2779 (Wide) / 78:3109 (Compact)
- Applies to: both
- Requirement: The fixed action bar shows "Отмена" on the left and the primary submit button on the right on one row.
- Details: Row, space-between, gap 12, padding 16/24/24/24 (Wide) / 16/20/24/20 (Compact), fill card, 1px top border. "Отмена" (77:2609): no fill or border, label 13/22 medium foreground, padding 10/24, radius 5; hover fill `--background`, pressed fill `--sidebar-active-item`; disabled 60% opacity. Primary (77:2596): padding 10/24, radius 5, label 13/22 medium `--primary-foreground`, fill `--primary`, hover `--primary-hover` (design #619753 / #61bc49, OP-9). Labels: create "Создать", edit "Сохранить" (OP-2). Primary submits the form. Buttons at least 44 high (design 42).
- Components: REUSE src/components/ui/button.tsx (`default`, `ghost`) with radius 5 / padding 24 / 13px as in RecipeDetail's action bar; the current tinted `destructive` "Отмена" changes
- Acceptance: "Отмена" has no fill at rest and foreground text; "Создать"/"Сохранить" is filled with the primary color; both on one row at 390px.

### UI-022 Validation on submit and error display
- Frame: Error (78:2845 Wide, 78:3175 Compact)
- Applies to: both
- Requirement: Validation runs on submit; each invalid field shows its own message at the designed place, there is no summary banner for validation errors, and focus moves to the first invalid control (OP-8).
- Details: Placement: title, description, link messages below their input; category message above the trigger; ingredients message between label and rows; row messages under the row. Style 12/16 regular `--destructive`. A field's error clears when the user changes that field; other errors stay until the next submit. Removes "Проверьте заполнение полей рецепта.". No user-visible message mentions bytes.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Submitting the empty form shows exactly "Введите название блюда", "Выберите хотя бы одну категорию.", "Добавьте хотя бы один ингредиент" at the designed places, no banner, focus on the title input.

### UI-023 Save error
- Frame: not designed (OP-7)
- Applies to: both
- Requirement: A failed save shows one alert message inside the fixed action bar above the buttons, keeps all entered data and re-enables the form (OP-7).
- Details: Copy (current, kept): "Не удалось сохранить рецепт. Попробуйте ещё раз."; for error code 23503: "Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.". Destructive text, `role="alert"`. Cleared on the next submit.
- Components: EXTEND src/components/recipes/RecipeForm.tsx (`errors.form`)
- Acceptance: With the service rejecting, the message appears above "Отмена"/"Создать", fields keep their values, buttons are enabled again.

### UI-024 Saving state
- Frame: Saving (78:2911 Wide, 78:3241 Compact)
- Applies to: both
- Requirement: While saving, all fields, dropdowns, remove controls, "Добавить ингредиент", "Добавить ссылку" and "Отмена" are disabled, and the primary button reads "Сохранение…" in its normal filled color.
- Details: Disabled look by opacity on tokens (design: inputs 55%, ingredients block 50%, add button 50%, Отмена 60%, text #c6bcae; OP-9). The primary button ignores further activation (no double save). "Сохранение…" is announced (status). The form cannot be closed while saving (UI-026).
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: During a pending save the primary label is "Сохранение…", a second click sends no second request, Escape does not close.

### UI-025 Successful save
- Frame: not designed; current behaviour of src/components/recipes/RecipeForm.tsx
- Applies to: both
- Requirement: After a successful save the form closes, the saved recipe's detail view opens at `/recipes/:id`, and the list behind shows the new or updated recipe.
- Details: Current behaviour kept, including navigation to the detail on `RecipeSavedReadError`.
- Components: EXTEND src/pages/recipes/RecipesPage.tsx (list refresh after save)
- Acceptance: Creating "Паста с томатами" ends on `/recipes/<new id>` with the detail open and the card present in the list.

### UI-026 Closing the form
- Frame: not designed (OP-7); no close button in 78:2646
- Applies to: both
- Requirement: "Отмена" and Escape close the form without saving and without confirmation; on desktop clicking the scrim does not close it (OP-7).
- Details: Close target: create → `/recipes`; edit → `/recipes/:id` (current behaviour). Escape is ignored while saving. Focus returns to the control that opened the form when it still exists.
- Components: NEW (dialog close handling); current Cancel navigation in src/components/recipes/RecipeForm.tsx
- Acceptance: Escape on `/recipes/new` returns to `/recipes`; a scrim click at 1280px leaves the form open with data intact; Escape on edit returns to the detail.

### UI-027 Edit mode: prefill and non-form states
- Frame: not designed beyond the create texts (OP-2)
- Applies to: both
- Requirement: In edit mode the same container is prefilled with the recipe (title, description, selected categories, ingredient rows with quantity and unit as stored, links) and shows the edit texts; loading, load error, not found and no permission keep their current copy inside the container (OP-2).
- Details: Copy: "Загрузка рецепта…" (status); "Не удалось загрузить данные. Попробуйте ещё раз." with "Повторить" (`ReadError`); "Рецепт не найден" with link "Все рецепты"; "Недостаточно прав для редактирования рецепта." (alert). In these states the header shows "Редактировать блюдо", the form and primary button are hidden, "Отмена" remains.
- Components: EXTEND src/pages/recipes/RecipeEditorPage.tsx (`ExistingRecipeEditor`)
- Acceptance: Editing a recipe with "Томаты 2 шт" shows that row filled plus one empty row; the non-form states show the texts above.

### UI-028 Data contract prerequisite
- Frame: Ingredient Row (126:9911)
- Applies to: both
- Requirement: The recipe draft sends quantity and unit for every ingredient, so that UI-014 to UI-017 are saved.
- Details: `RecipeDraft.ingredients` is `{id}` or `{name}` today; the save RPC already accepts optional `quantity` (number > 0) and `unit` (non-empty trimmed text). Needed: draft entries carry quantity and unit (unit as free text, unchanged when not edited); `recipeDraftSchema` validates them. In edit mode a renamed row must be saved with its new name (with `{id}` the RPC takes the stored name). A service-developer step comes first; this is a dependency, not UI work.
- Components: Out of scope for react-developer (src/types, src/lib/recipe-rules.ts, src/services)
- Acceptance: A saved recipe re-read from the service has the names, quantities and units entered in the form.

### UI-029 Accessibility
- Frame: whole section
- Applies to: both
- Requirement: The form is a labelled dialog (also as mobile full page) with trapped focus, logical tab order, labelled controls and 44px targets (OP-9).
- Details: Accessible name = title, description = subtitle (or sr-only text in edit). On open focus goes to the "Название блюда" input. Tab order follows the visual order (title, description, category trigger, each row name → quantity → unit → remove, "Добавить ингредиент", link fields with "Удалить ссылку", "Добавить ссылку", "Отмена", primary). Required fields expose required state; messages are linked to their controls. Interactive targets at least 44px high. Design contrast problems avoided by OP-9 tokens (analyst estimates): placeholder and ghost label #e9e1d5 ≈ 1.2:1; primary label on #619753 ≈ 3.4:1; input border #e9e1d5 ≈ 1.2:1; `--primary` with `--primary-foreground` ≈ 4.9:1. Focus uses the global `:focus-visible` ring.
- Components: REUSE Radix Dialog; global focus style in src/index.css
- Acceptance: Keyboard-only creation of a full recipe works; a screen reader announces each ingredient control with its row number; no control is under 44px high.

### UI-030 Dark theme and tokens
- Frame: Create Dish / Dark / Desktop and Mobile (94:8672)
- Applies to: both
- Requirement: All colors come from semantic tokens so the form works in the dark theme without hardcoded hex values.
- Details: Dark frame: modal fill #2b2823 (dark `--card`), page #201e1a (dark `--background`). Other dark values follow `.dark` in src/index.css.
- Components: REUSE tokens
- Acceptance: No hex or palette color classes in the new markup; the form is readable in dark theme.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #302b25 (title, labels, values, Отмена, add button label) | --foreground | MAPPED |
| #302b25 @ 48% (backdrop) | existing detail-dialog scrim (`bg-foreground/40`), desktop only (OP-1) | MAPPED (opacity differs from design) |
| #6d6559 (subtitle, dropdown text, option default) | --muted-foreground | MAPPED |
| #fffcf7 (modal, inputs, action bar, primary label) | --card / --primary-foreground | MAPPED |
| #e9e1d5 (modal stroke, action bar border) | --border | MAPPED |
| #e9e1d5 (input border at rest) | --input (OP-9) | MAPPED (owner-approved deviation) |
| #e9e1d5 (placeholder, ghost label) | --muted-foreground / --foreground (OP-9) | MAPPED (owner-approved deviation) |
| #f8f5ef (hover fills) | --background | MAPPED |
| #e2e7d6 (Отмена pressed) | --sidebar-active-item | MAPPED |
| #a0352b, #c64438 (error text and borders, remove hover) | --destructive (OP-9) | MAPPED |
| #619753, #61bc49 (primary fill/hover, selected option, check marker, add hover) | --primary / --primary-hover (OP-9) | MAPPED (owner-approved deviation) |
| #61bc49 (focus strokes) | --ring via global `:focus-visible` (OP-9) | MAPPED (owner-approved deviation) |
| #66734f (primary pressed, remove focus) | --primary / --ring | MAPPED |
| #ccbfac (hover border), #aea18e (focus/open border) | --input (OP-9) | MAPPED (owner-approved deviation) |
| #c6bcae (disabled text/border) | opacity on existing tokens (OP-9) | MAPPED (owner-approved deviation) |
| #2b2823 / #201e1a (dark modal / page) | dark --card / dark --background | MAPPED |
| Radius 24 (desktop dialog) | `rounded-3xl`, as in RecipeDetail | UNMAPPED (no radius token) |
| Radius 5 (inputs, buttons, menus) | `rounded-[5px]`, as in RecipeDetail action bar | UNMAPPED |
| Shadow radius 64 (dialog), 8 y4 13% (menus) | existing `shadow-xl` | UNMAPPED |
| Lora Bold / Inter | --font-serif / --font-sans (project stacks, OP-9) | UNMAPPED (owner-approved) |
| Text 28/36, 14/20, 13/22, 12/16 | `text-[28px]/9`, `text-sm/5`, `text-[13px]/[22px]`, `text-xs` | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Ingredient search / catalog states in the design | Obsolete (ADR 0011, PR #42); not implemented (architect fact) | 2026-12-09 |
| Category list | Fixed 9 categories from DB via `recipeService.listCategories` (architect fact) | 2026-12-09 |
| OP-1 Container and routing | "As in #46": from 640px a centered dialog (max 720px, 16px margins, positioned exactly like RecipeDetail, over the list with the scrim); below 640px a full page (no outer radius/border/margin), Compact layout, fixed header and action bar, only the form scrolls; `/recipes/new` and `/recipes/:id/edit` render the list behind. Differs from the analyst's recommendation (UI-001, UI-002, UI-003, UI-005, UI-026). Owner-confirmed. | 2026-12-09 |
| OP-2 Edit mode | Accepted as recommended: same container, "Редактировать блюдо", no subtitle, "Сохранить"; non-form states keep current copy (UI-004, UI-021, UI-027). Owner-confirmed. | 2026-12-09 |
| OP-3 Units | No migration, no conversion; unit is free data. Offer exactly шт, с/л, ч/л, гр, кг, щип, мл, л; default "шт"; stored units shown and saved exactly as stored ("ч\л" stays "ч\л"); an unlisted stored unit is an extra option for that row and saved unchanged unless changed; existing such data is test data only. Differs from the analyst's recommendation (UI-015, UI-028). Owner-confirmed. | 2026-12-09 |
| OP-4 Quantity | Accepted as recommended: required for every non-empty row, > 0, comma or dot, no fallback to 1 (UI-016). Owner-confirmed. | 2026-12-09 |
| OP-5 Ingredient rows | Accepted as recommended: rows editable in place, trailing empty row, empty rows ignored, remove X always visible except on a sole row (UI-017, UI-018). Owner-confirmed. | 2026-12-09 |
| OP-6 Links | Accepted as recommended: at least one pair, empty pairs ignored, label without URL is an error, "Удалить ссылку" except on a sole pair (UI-019, UI-020). Owner-confirmed. | 2026-12-09 |
| OP-7 Closing and save error | Accepted as recommended: "Отмена" and Escape close without confirmation, scrim click does not close, nothing closes while saving, save error in the action bar (UI-023, UI-026). Owner-confirmed. | 2026-12-09 |
| OP-8 Validation and counters | Accepted with a change: per-field messages on submit, focus first error; limits stay in UTF-8 bytes internally but the UI shows a character counter "N / M символов" (formula in UI-010), never bytes; over-limit messages without "байт" ("Название слишком длинное.", "Описание слишком длинное.", likewise for ingredient name and link label); no counters added for ingredient name or link label (UI-008, UI-009, UI-010, UI-014, UI-019, UI-022). Owner-confirmed. | 2026-12-09 |
| OP-9 Fonts, sizes, colors | Accepted as recommended: project fonts, controls at least 44px, input text 16px below 640px and 14px from 640px, colors mapped to existing tokens (UI-007, UI-011–UI-015, UI-018, UI-020, UI-021, UI-024, UI-029). Owner-confirmed. | 2026-12-09 |
| OP-10 Counter example for Latin text | The formula M = N + floor(remainingBytes / b) is owner-confirmed; the earlier example "Pasta" → "5 / 95 символов" was an arithmetic error by the architect, not an owner decision. Corrected to "Pasta" → "5 / 100 символов" (UI-010). Architect correction of an example; formula owner-confirmed. | 2026-12-09 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `create-dish-v2-v2.md` that states what it supersedes. Frozen on 2026-12-09 after all open points OP-1 to OP-10 were resolved; the edits after the draft were the owner's resolutions, the OP-10 example correction and the status change.
