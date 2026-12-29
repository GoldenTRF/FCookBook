# UI spec: Create recipe wizard — stage «Шаги»

Status: FROZEN
Version: 1
Date: 2026-12-29
Task: #186 (epic #185)
Source: Figma Desktop Bridge. File: FCookBook — Design System & App, page «0.5.0 — Реализация», section 371:47291, caption 373:65765 (column «Шаги»). Frames: Create Recipe / Mobile / Light / Шаги — Default (373:53905), — Paste split Before (373:54190), — Paste split After (373:54338); Create Recipe / Desktop / Light / Шаги — Default (373:57311); Create Recipe / Mobile / Dark / Шаги — Default (373:62946). Component set Step Editor (371:46319; variants read: 371:44876 Light/Mobile/Middle, 371:45165 Light/Desktop/Middle). Desktop dark is not drawn and is derived from the token bindings. Version/last modified: unknown.
Supersedes: nothing (the create-dish chain has no step requirements)
Inherits: nothing. The wizard shell is specified in `create-recipe-wizard.md` (#186 spec 1) and is referenced, not repeated.

## Scope
Covers the content of the «Шаги» stage: the step list, the Step Editor block, adding, reordering and deleting steps, the step title and description fields with their limits, the paste-split notice «Разбить текст на N шагов?», and step validation on save, on phone, tablet and desktop, light and dark.

Not covered (see `create-recipe-wizard.md`): wizard header, Stage Tabs, the note «Поля, отмеченные *, обязательны», the stage heading h2 «Приготовление» with its icon and focus on stage change, Wizard Bottom Bar, the save validation summary, the local draft and the close dialogs. Not covered at all: drag-and-drop reorder (later separate task), the recipe page display of steps.

## Components
| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Button (Outline, Primary, Ghost icon) | REUSE | src/components/ui/button.tsx |
| Text field «Название шага» | REUSE | src/components/recipes/recipe-field.tsx (`fieldClass`, `textFieldClass`, `FieldLabel`, `FieldError`) |
| Character counter | EXTEND | src/components/recipes/recipe-field.tsx `CharacterCounter`: must be visible without focus (UI-012, UI-016) and show an over-limit state (UI-017) |
| Step description text area | NEW | plain auto-growing textarea without hard cap; `MarkdownField` is Markdown-specific and enforces `maxLength` |
| Inline Notice (Info) | EXTEND | src/components/ui/alert.tsx has no `--muted` info tone; shared with other wizard specs, use the same one if spec 1 or 2 already defines it |
| Step Editor | NEW | |
| Step list | NEW | |

## Requirements

### Step list — Frame: Шаги — Default (373:53905, 373:57311); applies to: both

#### UI-001 Ordered list
Steps are rendered as an ordered list (`ol`) directly after the stage heading, one Step Editor (UI-005) per item, vertical gap 12 px between items, full width of the stage column (phone 343 at 375, desktop 800 column).
Acceptance: the list is an `ol` whose `li` count equals the number of steps.

#### UI-002 Initial state
When the «Шаги» stage is shown for a new recipe without steps in state, the list holds exactly one empty step (Position Only: ↑ and ↓ disabled, delete enabled).

#### UI-003 Empty list
When every step has been deleted, the list renders no items and only «Добавить шаг» is shown; no empty-state text is added. Steps are optional: an empty list is a valid state.

#### UI-004 «Добавить шаг»
Below the list, gap 16 px, an Outline button «Добавить шаг» with leading `plus` icon (16 px): fill `--card`, border 1 px `--input`, radius 5, label 14/20 medium `--foreground`, padding 0 16, icon–label gap 8. Phone and tablet: full width, height 44. Desktop: hug width, height 40. Activation appends an empty step at the end of the list, scrolls it into view and moves focus to its description field (UI-014). There is no upper limit on the number of steps.

### Step Editor — Frame: Step Editor 371:46319 in 373:53905 / 373:57311; applies to: both

#### UI-005 Block
Each step is a tonal block: fill `--sidebar`, radius 12 (`calc(var(--radius) - 2px)`), no border, vertical stack with gap 12: header row (UI-006), «Название шага» field (UI-011), description field (UI-013), and the paste-split area when shown (UI-022). Padding 12 on phone and tablet (Size=Mobile), 16 on desktop (Size=Desktop).

#### UI-006 Header row
Horizontal row, items centred vertically, gap 4: number badge (UI-007), label (UI-008), then the action group (UI-009) at the end. Row height 44 on phone/tablet, 40 on desktop. The drag handle (`grip-vertical`) drawn in the design is not rendered.

#### UI-007 Number badge
A 24×24 circle, fill `--primary`, containing the step number (1-based position) in 12/16 semibold `--primary-foreground`, centred. Decorative for assistive technology (the number is announced through UI-008).

#### UI-008 Step label
Text «Шаг N» (N = position), 14/20 semibold `--foreground`, fills the remaining width. It always shows «Шаг N», also when the step has a title (step 2 with title «Тесто» still reads «Шаг 2»).

#### UI-009 Action buttons
Three Ghost icon buttons in this order with no gap: move up (`arrow-up`), move down (`arrow-down`), delete (`trash-2`); icon colour `--foreground`. Phone and tablet: 44×44, radius 7 (Ghost Icon Mobile). Desktop: 40×40, radius 5 (Ghost Icon). Accessible names: «Переместить шаг N выше», «Переместить шаг N ниже», «Удалить шаг N», with N the current position.

#### UI-010 Position rules
First step: ↑ disabled. Last step: ↓ disabled. Only step: ↑ and ↓ disabled. Delete is always enabled, also for the only step. Disabled buttons use the disabled Ghost state (reduced opacity, as drawn) and are not activatable.

### Step fields — Frame: Step Editor variants 371:44876, 371:45165; applies to: both

#### UI-011 «Название шага» field
Text field with visible label «Название шага» (14/20 medium `--foreground`, no asterisk, label–field gap 8), placeholder «Например, Тесто» (`--muted-foreground`), value 14/20 `--foreground`, box fill `--card`, border 1 px `--input`, radius 5, padding 0 12. Height 44 on phone/tablet, 40 on desktop. The field is optional.

#### UI-012 Title limit
The title accepts at most 50 characters (hard cap: typing and pasting stop at 50). A counter «N/50» (12/16 `--muted-foreground`) is shown inside the field at the right edge, always visible, also without focus and at 0 («0/50»). The counter is referenced by the field's `aria-describedby`.
Acceptance: typing 55 characters leaves 50 in the field and the counter reads «50/50».

#### UI-013 Description field
Multi-line text area without a visible label, accessible name «Описание шага N» (N = position, updated on reorder), placeholder «Опишите, что нужно сделать» (`--muted-foreground`), value 14/20 `--foreground`, box fill `--card`, border 1 px `--input`, radius 5, padding 10 12. Minimum box height 132 px on phone/tablet and 120 px on desktop; the box grows with its content (no inner scroll bar while growing). Line breaks typed by the user are kept.

#### UI-014 Focus target
«Описание шага N» is the focus target for UI-004, UI-020 and UI-024. Focus state follows the existing text field focus styling (border `--ring`), as drawn in Paste split Before (373:54190).

#### UI-015 No hard cap on description
The description accepts any length while typing and pasting; text is never cut.
Acceptance: pasting 280 characters leaves all 280 in the field.

#### UI-016 Description counter
Under the box, in the footer row drawn by the design (gap 8 below the box; row height 44 on phone/tablet, 24 on desktop), a counter «N/150» (12/16 `--muted-foreground`) is shown at the right, always visible, referenced by the text area's `aria-describedby`. N counts characters of the trimmed value.

#### UI-017 Description over limit
When the trimmed description is longer than 150 characters: the counter turns `--destructive`, the box shows the existing invalid styling (`aria-invalid="true"`, border `--destructive`), and the error text «Сократите шаг до 150 символов» (existing `FieldError` style) appears in the footer row at the left, linked through `aria-describedby`. The state is shown live while typing and disappears as soon as the value is 150 or fewer characters.

#### UI-018 Save blocked by over-limit steps
A step whose description is over 150 characters is a validation error of the «Шаги» stage: «Сохранить» and «Сохранить рецепт» do not save, the stage is reported in the save validation summary and the «Шаги» tab shows its error state, as specified in `create-recipe-wizard.md`. The summary link for such a step targets its «Описание шага N» field. «Далее» on «Шаги» does not check steps.

#### UI-019 Steps optional; empty steps dropped
A recipe saves with zero steps. On save, a step whose trimmed title and trimmed description are both empty is dropped silently (no error, no notice); the remaining steps are saved in their displayed order, numbered without gaps. A step with only a title or only a description is saved. Title and description are saved trimmed.
Acceptance: saving steps [empty, «Разогрейте духовку», empty] stores one step at position 1.

### Reorder and delete — Frame: Шаги — Default (373:53905, 373:57311); applies to: both

#### UI-020 Move up / down
Activating ↑ swaps the step with the previous one; ↓ swaps it with the next one. Title, description and any error state move with the step. Badges, labels «Шаг N», accessible names (UI-009, UI-013) and position rules (UI-010) update immediately. Focus stays on the activated button of the moved step; if that button became disabled (step reached the first or last position), focus moves to the other arrow button of the same step.

#### UI-021 Move announcement
After each move a polite live region announces «Шаг перемещён на позицию N», N = new position.

#### UI-022 Delete
Activating delete removes the step at once, without confirmation and without undo. The following steps renumber (UI-020 updates apply). Focus moves to «Описание шага N» of the step that now occupies the deleted position; if the deleted step was last, to the description of the new last step; if no steps remain, to «Добавить шаг». A polite live region announces «Шаг N удалён», N = the deleted step's former position.

### Paste split — Frames: Paste split Before (373:54190), Paste split After (373:54338); applies to: both (drawn on mobile; desktop uses the same layout at Desktop size)

#### UI-023 Trigger and count
After a paste into a description field, the field's whole resulting content is split into paragraphs: a paragraph boundary is one or more blank lines (lines that are empty or whitespace only); single line breaks stay inside a paragraph; each paragraph is trimmed and empty paragraphs are discarded. If there are 2 or more paragraphs, the notice (UI-024) is shown under that step's description; otherwise nothing is shown. Numbering such as «1.», «2)» or «Шаг 1:» is neither removed nor treated as a boundary; lines without blank lines between them are one paragraph.
Acceptance: pasting the five blank-line-separated sentences of frame 373:54190 into an empty description shows «Разбить текст на 5 шагов?».

#### UI-024 Notice
Below the description (gap 12 within the block), a vertical group with gap 8: an Inline Notice, Info tone — fill `--muted`, radius 12, padding 16, gap 12, leading `info` icon 20 px in `--icon`, title «Разбить текст на N шагов?» (14/20 semibold `--foreground`, N from UI-023), text «Каждый абзац станет отдельным шагом.» (14/20 regular `--foreground`), container `role="status"`; then a row with gap 8: «Разбить» (Primary: fill `--primary`, label `--primary-foreground`, hug width) and «Оставить одним шагом» (Outline: fill `--card`, border `--input`, fills the remaining width). Button height 44 on phone/tablet, 40 on desktop; labels 14/20 medium.

#### UI-025 «Разбить»
Activating «Разбить» keeps paragraph 1 as this step's description, inserts paragraphs 2…N as new steps directly after this step in their original order (empty titles), renumbers all following steps, hides the notice, keeps focus in this step's description, and announces through a polite live region «Создано шагов: K», K = N − 1.
Acceptance: frame 373:54338 — five steps, each holding one paragraph, focus in «Описание шага 1», announcement «Создано шагов: 4».

#### UI-026 Long paragraphs
Paragraphs are never cut or split further. Any resulting step whose description is over 150 characters shows the UI-017 state and blocks saving per UI-018.

#### UI-027 «Оставить одним шагом» and dismissal
Activating «Оставить одним шагом» hides the notice and leaves the description unchanged; focus moves to this step's description. The notice also disappears on the next input in that description. It is not dismissed by blur or by interacting with other steps. A later paste that again yields 2 or more paragraphs shows it again.

### Platforms and themes — Frames: 373:53905, 373:57311, 373:62946; applies to: as stated

#### UI-028 Tablet
At tablet width (768) the stage uses the phone sizes of this spec (Size=Mobile: block padding 12, controls 44) inside the 640 column defined by `create-recipe-wizard.md`.
Frame / applies to: caption 373:65765; tablet

#### UI-029 Dark theme
All colours of this spec are the semantic tokens listed in the mapping table and follow their dark values; no colour is hard-coded. Mobile dark is drawn (373:62946, every colour bound to a token); desktop dark is derived from the same tokens.
Frame / applies to: 373:62946 (mobile, drawn); desktop dark derived

#### UI-030 Touch targets and tab order
On phone and tablet every interactive control of the stage is at least 44×44 (action buttons, fields, notice buttons, «Добавить шаг»). Tab order within a step: ↑, ↓, delete, «Название шага», «Описание шага N», then «Разбить» and «Оставить одним шагом» when shown; steps in list order, then «Добавить шаг». Disabled arrow buttons are skipped.

#### UI-031 Live regions
The announcements of UI-021, UI-022 and UI-025 use one polite live region of the stage, are announced once each, and do not move focus.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| #F4EEE3 step block fill | --sidebar | MAPPED |
| #21852B badge, «Разбить» fill | --primary | MAPPED |
| #FFFCF7 badge number, «Разбить» label | --primary-foreground | MAPPED |
| #FFFCF7 field boxes, Outline buttons | --card | MAPPED |
| #857B6D field and Outline borders | --input | MAPPED |
| #2F2A22 labels, values, notice text | --foreground | MAPPED |
| #675F53 placeholders, counters | --muted-foreground | MAPPED |
| #F1E7D5 notice fill | --muted | MAPPED |
| #857B6D notice icon | --icon | MAPPED |
| Field focus border (373:54190, Focus state) | --ring (existing field focus styling) | MAPPED |
| Over-limit counter, border, error text (not drawn for steps; Text Area Error state) | --destructive (existing invalid styling) | MAPPED |
| radius 12 | calc(var(--radius) - 2px) | MAPPED |
| radius 5 | existing field radius `rounded-[5px]` | MAPPED |
| gaps 4 / 8 / 12 / 16, padding 10 / 12 / 16 | Tailwind 1 / 2 / 3 / 4, 2.5 / 3 / 4 | MAPPED |

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Are steps required? | No; a recipe saves with zero steps | 2026-12-29 |
| Steps when the stage first opens | One empty step | 2026-12-29 |
| Deleting the only step | Allowed; list becomes empty, focus to «Добавить шаг» | 2026-12-29 |
| Maximum number of steps | No limit in the interface | 2026-12-29 |
| Empty steps on save | Fully empty steps dropped silently; title-only or description-only steps saved | 2026-12-29 |
| Description limit 150 vs paste (design has no counter) | Soft limit: no hard cap; «N/150» in the footer row, red over 150 with «Сократите шаг до 150 символов», blocks saving (summary + red «Шаги» tab). Title keeps hard cap 50 with «N/50» | 2026-12-29 |
| Split rule | Blank lines separate paragraphs; single line breaks stay; trimmed, empty dropped; numbering not stripped; whole field content after paste | 2026-12-29 |
| Pieces longer than 150 | Kept whole, each shows the over-limit error | 2026-12-29 |
| Notice lifetime | Hidden after «Разбить», «Оставить одним шагом» or next input; not on blur; reappears on a new multi-paragraph paste | 2026-12-29 |
| Drag-and-drop reorder | Not now: ↑/↓ only on all platforms, grip hidden; drag is a later separate task | 2026-12-29 |
| Focus and announcement after move | Focus stays on the button (other arrow at an edge); «Шаг перемещён на позицию N» | 2026-12-29 |
| Focus after «Добавить шаг» | New step's description | 2026-12-29 |
| Delete confirmation, undo, focus | No confirmation, no undo; focus to the description of the step now at that position (previous if last, «Добавить шаг» if none); «Шаг N удалён» | 2026-12-29 |
| Description height | Minimum as drawn (132 phone/tablet, 120 desktop), grows with content | 2026-12-29 |
| Tablet size and desktop dark | Tablet uses Mobile size; desktop dark derived from tokens | 2026-12-29 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `create-recipe-steps-v2.md` that states what it supersedes.
