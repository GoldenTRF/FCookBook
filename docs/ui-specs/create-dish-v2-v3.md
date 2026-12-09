# UI spec: Create Dish V2, field types, character limits, counters and Markdown description (supersedes parts of create-dish-v2.md, create-dish-v2-v2.md and dish-detail-v2.md)

Status: FROZEN
Version: 1
Date: 2026-12-09
Task: GitHub issue #47 "Improve Dish creation page", owner requirements of 2026-12-09 (not a Figma design change)
Supersedes: only the parts named in each requirement below, in `docs/ui-specs/create-dish-v2.md` (FROZEN), `docs/ui-specs/create-dish-v2-v2.md` (FROZEN) and `docs/ui-specs/dish-detail-v2.md` (FROZEN). Every other part of those specs stays in force.
Source: Owner requirements 1 to 7 and architect decisions of 2026-12-09, given to the analyst by the architect. Figma was not read for this version; existing visual styles are taken from the earlier frozen specs (Field 77:2445 label row and secondary slot, Ingredients block 93:8846, Field Type=Textarea, Dish Detail Description in 136:9709). Current code read for context: `src/components/recipes/RecipeForm.tsx`, `RecipeIngredientFields.tsx`, `RecipeLinkFields.tsx`, `recipe-field.tsx`, `recipe-form-model.ts`, `RecipeDetail.tsx`, `recipe-ui.tsx`, `src/lib/recipe-rules.ts`, `src/index.css`.

## Scope

Covers, in the recipe create/edit form: content type of each field, static character limits enforced while typing, the focus-only counter "N / M символов", the vertically resizable description, fixed-height single-line fields with ellipsis, the quantity input filter, URL validation timing and copy, the Markdown helper text. In the recipe detail view: rendering the description as Markdown.

Does not cover and leaves unchanged: layout, sizes, colors and states of fields (UI-007, UI-031 to UI-036), categories, units, ingredient row add/remove, link add/remove, save/close behaviour, list and card views (the description is not shown there today). The form gets no Markdown preview and no formatting toolbar.

All requirements apply equally to mobile (below 640px) and desktop (640px and wider).

## Requirements

### UI-037 Field content types
- Frame: none (owner requirement 1)
- Applies to: both
- Requirement: Title, ingredient name and link label are plain text; the description is Markdown source text; the quantity is a number; the link URL is a link (UI-046).
- Supersedes: nothing; makes the content type of create-dish-v2 UI-008, UI-009, UI-014, UI-019 explicit.
- Details: Plain-text values are never interpreted as Markdown or HTML anywhere they are shown (form, detail, list): "**Паста**" as a title is shown literally with the asterisks. The description is stored exactly as typed (Markdown source); the form edits it in a plain textarea (UI-042) and only the detail view renders it (UI-047).
- Components: none new
- Acceptance: A recipe titled "**Паста** <b>x</b>" shows that exact text in the detail title and in the list card; no `strong` or `b` element is created from it.

### UI-038 Static character limits enforced while typing
- Frame: none (owner requirement 2, architect decision)
- Applies to: both
- Requirement: Title is limited to 50, description to 1000, each ingredient name to 30 and each link label to 30 characters; the field does not accept input beyond its limit.
- Supersedes: create-dish-v2 UI-008 "1–100 UTF-8 bytes", UI-009 "0–300 UTF-8 bytes", UI-014 name "1–30 UTF-8 bytes", UI-019 label "up to 100 UTF-8 bytes", the whole formula and examples of UI-010, OP-8 "limits stay in UTF-8 bytes internally", OP-10.
- Details: Count = JavaScript string length of the value (UTF-16 code units; for Russian and Latin text equal to characters; never exceeds the database `char_length`). Typing at the limit enters nothing; pasted or dropped text is cut so the value ends exactly at the limit. Limits are the same on mobile and desktop. The link URL keeps its own 2048 rule (UI-046) and has no typing limit or counter. Required/optional rules and over-limit copy are unchanged: "Название слишком длинное.", "Описание слишком длинное.", "Название ингредиента слишком длинное.", "Название ссылки слишком длинное." (now reachable only through UI-039). No user-visible text mentions bytes.
- Components: EXTEND src/components/recipes/RecipeForm.tsx, RecipeIngredientFields.tsx, RecipeLinkFields.tsx; data part in UI-041
- Acceptance: Typing 51 characters into an empty title leaves 50; pasting 40 characters into an empty ingredient name leaves the first 30; pasting 1200 characters into an empty description leaves the first 1000; the same at 390px and 1280px.

### UI-039 Stored values longer than the new limit
- Frame: none (architect decision)
- Applies to: both
- Requirement: In edit mode a stored value already longer than its new limit is shown in full and unchanged, its counter shows the real count over the limit, and saving is blocked by that field's existing "слишком длинное" message.
- Supersedes: create-dish-v2 UI-010 "M = N when ... the value is over the limit"; the over-limit display of UI-010 otherwise kept (counter in `--destructive`).
- Details: Such a value can be shortened but not lengthened (UI-038). Counter when over: e.g. "62 / 50 символов" in `--destructive`, still only while focused (UI-040). On submit the field gets `aria-invalid="true"`, its message (UI-038 copy) and focus per create-dish-v2 UI-022. For a stored quantity longer than 5 characters (UI-045) the same display rule applies; quantity has no length message and is judged only by the existing > 0 rule.
- Components: EXTEND src/components/recipes/RecipeForm.tsx, recipe-form-model.ts
- Acceptance: Editing a recipe whose stored title has 62 characters shows all 62; focusing it shows "62 / 50 символов" in the destructive color; saving shows "Название слишком длинное." and sends no request; deleting 12 characters allows saving.

### UI-040 Counter shown only while the field is focused
- Frame: Field 77:2445 label row secondary slot (from create-dish-v2 UI-007); owner requirement 3
- Applies to: both
- Requirement: Title, description and each link label show "N / M символов" in the right slot of their own label row only while that field has focus; at any other time no counter is shown.
- Supersedes: create-dish-v2 UI-010 (always-visible counter, title and description only, "No counters on ingredient name or link label"), UI-019 "no counter"; OP-8 counter part.
- Details: N = current value length (UI-038), M = static limit (50, 1000, 30). Examples: "0 / 50 символов", "5 / 1000 символов". Link label counter sits in the "Название ссылки" label row of the same pair. Style unchanged: 12/16 regular `--muted-foreground`, `--destructive` when N > M (UI-039). Appearing or disappearing causes no layout shift: label row height and input position stay the same. While shown, the counter is referenced by the focused input's `aria-describedby` (together with any error id and, for the description, the helper id of UI-043); it is not a live region. The ingredient name counter is in UI-041.
- Components: EXTEND src/components/recipes/RecipeForm.tsx (`Counter`), recipe-field.tsx (`FieldLabel` aside), RecipeLinkFields.tsx
- Acceptance: Before focus no text matching "символов" is in the form; focusing the empty title shows "0 / 50 символов" and the title input's `aria-describedby` contains the counter id; typing "Паста" shows "5 / 50 символов"; blurring removes it; focusing link label 2 shows "0 / 30 символов" only in pair 2.

### UI-041 Ingredient name counter in the section label row
- Frame: Ingredients block 93:8846 (label "Ингредиенты *"); architect decision
- Applies to: both
- Requirement: While an ingredient name input is focused, its counter "N / 30 символов" appears in the right slot of the "Ингредиенты *" label row; when no ingredient name input is focused, that slot is empty.
- Supersedes: create-dish-v2 UI-010 "No counters on ingredient name", UI-013 label row (gains a right-hand slot).
- Details: N is the length of the focused row's name. Style and over-limit color as UI-040. The label row keeps its height and the rows do not move when the counter appears. The focused name input's `aria-describedby` includes the counter id (plus its row error ids when present). Quantity and unit focus show no counter.
- Components: EXTEND src/components/recipes/RecipeIngredientFields.tsx
- Acceptance: Focusing "Название ингредиента 2" containing "Томаты" shows "6 / 30 символов" in the "Ингредиенты" label row and that input's `aria-describedby` references it; moving focus to "Количество 2" removes the counter.

### UI-042 Description textarea resizable vertically
- Frame: Field Type=Textarea (77:2445); owner requirement 4
- Applies to: both
- Requirement: The user can drag the bottom edge of the description textarea to make it taller or shorter, never below 118px and never horizontally; a taller textarea pushes the following fields down.
- Supersedes: create-dish-v2 UI-007 "textarea height 118" and UI-009 "input height 118" as a fixed height (118px becomes the initial and minimum height).
- Details: Initial height 118px; minimum 118px; no maximum set by the form; width stays full field width. The textarea does not auto-grow with content; text beyond its height scrolls inside it. The form body scrolls as usual when content grows (create-dish-v2 UI-005). The textarea stays a plain textarea (no preview, no toolbar).
- Components: EXTEND src/components/recipes/recipe-field.tsx (`textareaClass`, currently `resize-none`)
- Acceptance: Computed style of the description: `resize: vertical`, `min-height: 118px`, initial height 118px; in a browser, dragging the handle down moves "Категория" down by the same amount; dragging up stops at 118px.

### UI-043 Description helper text
- Frame: none (architect decision)
- Applies to: both
- Requirement: Directly below the description textarea the text "Поддерживается Markdown" is always shown and linked to the textarea through `aria-describedby`.
- Supersedes: nothing (addition to create-dish-v2 UI-009).
- Details: 12/16 regular `--muted-foreground`, 8px below the textarea (field gap). When the description has an error, the error message is shown below the helper and both ids are in `aria-describedby`. The label stays "Краткое описание".
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: The text "Поддерживается Markdown" is present without focus; `aria-describedby` of `#recipe-description` contains the helper's id.

### UI-044 Fixed-height single-line fields with ellipsis
- Frame: Field Type=Text / URL (77:2445), Ingredient Input (91:8295); owner requirement 5
- Applies to: both
- Requirement: Title, ingredient name, link label and link URL are single-line inputs whose height never changes with content; when not focused, overflowing text ends with an ellipsis; while focused, the text scrolls horizontally to keep the caret visible.
- Supersedes: nothing (makes overflow behaviour of create-dish-v2 UI-007, UI-014, UI-019 explicit).
- Details: Height as in UI-007 (at least 44px), no wrapping, no growth. Unfocused: `text-overflow: ellipsis`, `white-space: nowrap`, overflow hidden. Focused: no ellipsis, normal native horizontal scrolling of the input text. The full value is kept and saved; only the display is truncated.
- Components: EXTEND src/components/recipes/recipe-field.tsx (`fieldClass` or a variant for these four inputs)
- Acceptance: These four are `input` elements; with a 50-character title at 390px the input height equals that of an empty title, computed `text-overflow` is `ellipsis` when blurred and `clip` when focused; the input value equals the full text.

### UI-045 Quantity input accepts only a short number
- Frame: Ingredient Input (91:8295); owner requirement 1, architect decision
- Applies to: both
- Requirement: The quantity input accepts only digits and at most one decimal separator ("," or "."), at most 5 characters; any other character is not entered, whether typed, pasted or dropped.
- Supersedes: create-dish-v2 UI-016 acceptance examples "-1" and "abc" as typed values (they can no longer be entered); the rule "required, > 0, comma or dot, no fallback to 1" and message "Укажите количество больше нуля." stay.
- Details: Filtering of inserted text: characters other than digits, "," and "." are dropped; a second separator (of either kind) is dropped; the result is cut to 5 characters. Rejected input leaves the value and caret unchanged. `inputMode="decimal"` kept; `maxLength` 5. Still invalid on submit: empty in a non-empty row, "0", "0,0", "," alone. Stored values per UI-039.
- Components: EXTEND src/components/recipes/RecipeIngredientFields.tsx
- Acceptance: Typing "a", "-" or " " into an empty quantity leaves it empty; typing "1,5," gives "1,5"; pasting "12abc3.4.5" gives "123.4"; pasting "123456" gives "12345"; the input has `maxlength="5"` and `inputmode="decimal"`; "0" still blocks saving with "Укажите количество больше нуля.".

### UI-046 Link URL validation on blur and submit
- Frame: Field Type=URL (77:2445); owner requirement 7
- Applies to: both
- Requirement: A non-empty link URL that is not an absolute http:// or https:// URL of at most 2048 characters shows "Введите ссылку, начинающуюся с http:// или https://" when the field loses focus and on submit; the message disappears as soon as the value becomes valid.
- Supersedes: create-dish-v2 UI-019 error copy "Введите корректную ссылку https://"; UI-022 "Validation runs on submit" and "A field's error clears when the user changes that field" for the URL field only.
- Details: Rule unchanged (absolute http/https with a host, ≤ 2048 characters, no auto-prefix, the value is never rewritten). Blur with an empty URL shows nothing. On submit, an empty URL in a pair with a label shows the same message (UI-019 rule kept). While the message is shown, every change re-checks the value; it stays while invalid and clears on the first valid value. Invalid state: `aria-invalid="true"`, destructive border (UI-032), message below the input linked by `aria-describedby`. Blur validation does not move focus; submit focuses the first invalid control (UI-022).
- Components: EXTEND src/components/recipes/RecipeLinkFields.tsx, recipe-form-model.ts
- Acceptance: Typing "example.com" and tabbing away shows "Введите ссылку, начинающуюся с http:// или https://" with `aria-invalid="true"`; typing "https://example.com" in that field removes it without blur; typing "ftp://x" keeps it; blurring an empty URL shows nothing.

### UI-047 Detail description rendered as Markdown
- Frame: Dish Detail Description (inside 136:9709); owner requirement 6
- Applies to: both
- Requirement: The detail view renders the description as GitHub-flavoured Markdown with exactly this set: paragraphs, line breaks, bold, italic, strikethrough, ordered and unordered lists, task lists, blockquote, inline code, code blocks, horizontal rule, tables, links; headings h1 to h6 render as bold paragraphs.
- Supersedes: dish-detail-v2 UI-007 rendering of the description as plain pre-wrapped text (heading "Описание", 4px gap, empty text "Описание не добавлено" and wrapping stay).
- Details: A single newline in the source renders as a visible line break, so existing plain-text descriptions look as before. Headings produce no `h1`–`h6` element inside the description (the section keeps the dialog's heading outline); they are bold text in the body size. Task-list items render as list items; no checkbox can be toggled (no enabled input). Empty or whitespace-only description shows "Описание не добавлено". Dependency `react-markdown` + `remark-gfm` is owner-approved.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (description paragraph)
- Acceptance: Description "**Жирный** и *курсив*\n\n- один\n- два" renders `strong`, `em` and a `ul` with two `li`; "# Шаг" renders bold text and no heading element in the section; "строка 1\nстрока 2" shows two lines; "- [x] готово" has no enabled checkbox; empty shows "Описание не добавлено".

### UI-048 Markdown safety and links
- Frame: none (architect decision)
- Applies to: both
- Requirement: Description Markdown never produces raw HTML elements or images, and links are only http, https or mailto, opening in a new tab.
- Supersedes: nothing (addition to UI-047).
- Details: Inline or block HTML in the source creates no element (`<script>`, `<img>`, `<iframe>`, `<b>` produce no such element). Markdown images create no `img` element and show no alt text. Links with other schemes (e.g. `javascript:`) get no navigable href (default URL sanitizing of the approved library). Rendered links: `target="_blank"`, `rel="noopener noreferrer"`, text `--primary`, underlined like the existing recipe links (`RecipeLinks`, underline offset 2), global focus style, long URLs wrap.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: "<img src=x onerror=alert(1)>" and "![фото](https://x/y.png)" render no `img`; "[сайт](https://example.com)" renders an `a` with href "https://example.com", target "_blank", rel "noopener noreferrer"; "[x](javascript:alert(1))" renders no `a` whose href starts with "javascript:".

### UI-049 Markdown typography and layout
- Frame: Dish Detail Description (inside 136:9709)
- Applies to: both
- Requirement: Rendered Markdown uses the body style of the description and existing tokens, with 8px between blocks and no horizontal overflow of the view.
- Supersedes: dish-detail-v2 UI-007 "Text: ... 14/22.75" only in that it now applies to every Markdown block.
- Details: Body 14/22.75 regular `--foreground` for paragraphs, list items, quotes and table cells; vertical gap 8px between blocks, none before the first or after the last. Bold 700; italic; strikethrough line-through. Lists: markers shown (disc / decimal), indent 20px, nested lists further indented. Blockquote: 2px left border `--border`, 12px left padding, text `--muted-foreground`. Inline code and code blocks: monospace, background `--muted`, radius 5; inline padding 0/4; block padding 8/12, scrolls horizontally inside itself. Horizontal rule: 1px `--border`. Tables: 1px `--border` cell borders, cell padding 4/8, header cells medium weight; a wide table scrolls horizontally inside the description. Long words and URLs wrap. Dark theme via tokens only.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: At 390px a description with a 120-character URL and a 6-column table causes no horizontal scroll of the detail view; inline code has background `--muted`; consecutive paragraphs are 8px apart; no hex or palette color classes in the markup.

### UI-050 Data contract prerequisite
- Frame: none (owner requirement 2)
- Applies to: both
- Requirement: Validation and the database count the four limits in characters: title 1–50, description 0–1000, ingredient name 1–30, link label 0–30, so that UI-038 and UI-039 hold end to end.
- Supersedes: create-dish-v2 UI-028 is unaffected; this adds a dependency.
- Details: Today `recipeDraftSchema` and `ingredientNameSchema` in `src/lib/recipe-rules.ts` use UTF-8 byte limits (100/300/30/100) and the database checks bytes. Per owner decision both move to character limits matching UI-038 (trimmed values, as today). URL rule unchanged. A service-developer step comes first; this is a dependency, not UI work.
- Components: Out of scope for react-developer (src/lib/recipe-rules.ts, supabase/)
- Acceptance: A 50-character Russian title saves; a 51-character title is rejected by the schema and by the database.

## Design-to-token mapping

No new tokens or colors. Values used:

| Value | Token / class | Status |
| --- | --- | --- |
| Counter and helper text 12/16 regular | `text-xs`, `--muted-foreground` | MAPPED (as UI-010) |
| Counter over limit | `--destructive` | MAPPED (as UI-010) |
| Markdown body 14/22.75 | `text-sm/[22.75px]`, `--foreground` | MAPPED (as dish-detail-v2 UI-007) |
| Markdown links | `--primary`, underline as `RecipeLinks` | MAPPED |
| Code background | `--muted` | MAPPED |
| Blockquote border, rule, table borders | `--border` | MAPPED |
| Blockquote text | `--muted-foreground` | MAPPED |
| Radius 5 (code) | `rounded-[5px]` | UNMAPPED (no radius token, as before) |
| Spacing 8px blocks, 20px list indent, 12px quote padding | Tailwind spacing 2 / 5 / 3 | MAPPED |

## Resolved questions

| Question | Decision | Date |
| --- | --- | --- |
| Content type per field | Owner: title, ingredient name, link label plain text; description Markdown; quantity number ≤ 5 characters; URL must be a link (UI-037, UI-045, UI-046). | 2026-12-09 |
| Limits in bytes or characters | Owner: static character limits title 50, description 1000, ingredient name 30, link label 30; the database moves to character limits too; UI-010 formula and OP-10 superseded (UI-038, UI-050). | 2026-12-09 |
| Counter visibility | Owner: "N / M символов" only while the field is focused, for title, description, ingredient name, link label; style unchanged (UI-040). | 2026-12-09 |
| Description resize | Owner: vertical drag resize, pushes content below, min 118px, no horizontal resize (UI-042). | 2026-12-09 |
| Overflow in single-line fields | Owner: fixed height; ellipsis when unfocused, horizontal scroll when focused, for title, ingredient name, link label, link URL (UI-044). | 2026-12-09 |
| Markdown rendering and form editor | Owner: detail renders Markdown with approved `react-markdown` + `remark-gfm`; form keeps a plain textarea, no preview, no toolbar (UI-047). | 2026-12-09 |
| URL rule, timing and copy | Owner: rule kept (http/https, ≤ 2048, no auto-prefix); error on blur of a non-empty invalid value and on submit, cleared when valid; "Введите ссылку, начинающуюся с http:// или https://" (UI-046). | 2026-12-09 |
| Enforcement and counting | Architect: limits enforced while typing, paste cut at the limit; count = JavaScript string length (UI-038). | 2026-12-09 |
| Legacy over-limit values | Architect: shown as is, counter shows the excess, submit shows the existing "слишком длинное" message (UI-039). | 2026-12-09 |
| Ingredient name counter placement | Architect: right slot of the "Ингредиенты" label row, linked via `aria-describedby`, no layout shift (UI-041). | 2026-12-09 |
| Link label counter placement | Architect: right slot of that pair's "Название ссылки" label row (UI-040). | 2026-12-09 |
| Quantity filtering | Architect: digits and one "," or "."; other characters not entered (typing and paste); maxLength 5; required and > 0; `inputMode` decimal (UI-045). | 2026-12-09 |
| Markdown hint in the form | Architect: helper "Поддерживается Markdown", 12/16 muted, linked via `aria-describedby` (UI-043). | 2026-12-09 |
| Markdown element set and safety | Architect: raw HTML disabled, no images, listed GFM elements, headings as bold paragraphs, links http(s)/mailto in a new tab with `noopener noreferrer` in `--primary`, 8px block spacing, list indent, code on muted background, empty text kept, long words wrap (UI-047 to UI-049). | 2026-12-09 |
| Platforms | Architect: counters and limits identical on mobile and desktop (all requirements "both"). | 2026-12-09 |
| Details filled in by the analyst within the decisions above | Counter linked via `aria-describedby` for all four fields (consistency with UI-041); helper above the error message; single newline renders as a line break (keeps dish-detail-v2 UI-007 "line breaks preserved"); image alt text not shown; wide tables and code blocks scroll inside themselves; concrete sizes in UI-049 (20px indent, 2px quote border, 12px quote padding, 4/8 cell padding, 0/4 and 8/12 code padding); stored quantity longer than 5 characters handled as in UI-039. Within architect-confirmed scope. | 2026-12-09 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `create-dish-v2-v4.md` that states what it supersedes.
