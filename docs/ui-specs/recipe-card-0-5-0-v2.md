# UI spec: Recipe card 0.5.0 (v2: always-present servings and difficulty, empty cooking time)

Status: FROZEN
Version: 2
Date: 2026-12-24
Task: GitHub issue #146 (servings and difficulty become NOT NULL with defaults 1 and 'medium'; cooking time stays optional)
Source: Owner decisions of 2026-12-24 (requirement change; no new Figma state by owner decision). Figma Desktop Bridge, read-only, used only to confirm the meta row styling: file «FCookBook — Design System & App» (vsRD7ONzVqXGLaNuNzbHJX), page `Design System`, `Recipe Card` State=Default, Theme=Light (359:173902); caption «Caption — Карточка рецепта и строка списка» (359:184513) on page `0.5.0`. Base document: `docs/ui-specs/recipe-card-0-5-0.md` (v1, FROZEN, not edited). Version/last modified: unknown.

## Scope

Changes how the meta row of the recipe card (grid view of «Все рецепты» / «Мои рецепты») treats missing values after issue #146: servings and difficulty are always present, and a recipe without cooking time shows a placeholder time item instead of hiding it. Phone, tablet and desktop, light and dark themes, as in v1.

Supersedes from recipe-card-0-5-0.md: the Details line of UI-007 (by UI-035), UI-009 (by UI-036), UI-010 (by UI-037), UI-011 (by UI-038) and UI-013 (by UI-039). New IDs continue the v1 numbering. All other v1 IDs stay in force unchanged (UI-040), including UI-012 (ingredient count).

Figma notice: the design shows only the filled meta row (359:173902: «1 ч 30 мин», «6 порций», «12 ингр.», difficulty dots). The «--:--» state is not drawn in Figma (owner decision 2026-12-24); this spec is its only source and reuses the styling of the drawn time item.

Out of scope: database defaults and CHECK constraints, the recipe form, the recipe page, Recipe Row and the list view.

## Requirements

### UI-035 Card body rows (supersedes the Details line of v1 UI-007)
- Frame: Recipe Card Default (359:173902); caption 359:184513 «Структура и размеры»; owner decision 2026-12-24
- Applies to: both
- Requirement: The card body always renders the title row and the meta row; only the category row is omitted when the recipe has no categories, and then it leaves no gap.
- Details: Padding (12 / 16 / 16 / 16) and the 8 px stack gap of v1 UI-007 are unchanged. The v1 case «no meta values» no longer exists.
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: a recipe with no categories, no cooking time and 0 ingredients still renders the meta row (servings and difficulty visible) and has no category row; a recipe with categories renders all three rows.

### UI-036 Meta row (supersedes v1 UI-009)
- Frame: Recipe Card Default (359:173902); caption 359:184513 «Мета», «Структура и размеры»; owner decision 2026-12-24
- Applies to: both
- Requirement: The meta row is always rendered, with a left group «time · servings» and a right group «ingredients · difficulty», pushed apart (space-between). The time item (UI-037), the servings item (UI-038) and the difficulty item (UI-039) are always shown; the ingredient item follows v1 UI-012.
- Details: Text text-xs (12/16, weight 400) `--muted-foreground`; each value has a 14 px Lucide icon in `--icon`, `aria-hidden`, 4 px before its text; items 12 apart. Icons: `clock` (time), `users` (servings), `carrot` (ingredients), difficulty per UI-039. The v1 rules «a value that is absent is not shown» (for time, servings, difficulty) and «if all four are absent the row is not rendered» are removed.
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: a recipe with all values shows clock/time and users/servings on the left, carrot/count and difficulty on the right; a recipe with cooking time NULL and 0 ingredients shows the clock icon with «--:--», the users icon with servings, and the difficulty, and no carrot icon.

### UI-037 Time format and empty time (supersedes v1 UI-010)
- Frame: Recipe Card Default (359:173902) time item; caption 359:184513 «Новое — нужны данные»; owner decision 2026-12-24
- Applies to: both
- Requirement: A positive cooking time in minutes is shown as «N мин» below 60, «N ч» for whole hours, «N ч M мин» otherwise. When cooking time is NULL the time item is still shown, with the same 14 px `clock` icon in `--icon` and the same text style, and the visible text «--:--»; the visible «--:--» is hidden from assistive technology and the item's accessible text is «Время приготовления не указано» (visually hidden).
- Details: Examples: 20 → «20 мин», 60 → «1 ч», 90 → «1 ч 30 мин», 120 → «2 ч». The visible/visually-hidden pair follows the same pattern as the ingredient count in v1 UI-012. For a positive time the visible text is also the accessible text (unchanged from v1).
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: 20, 60, 90, 120 render «20 мин», «1 ч», «1 ч 30 мин», «2 ч»; with cooking time NULL the card contains the clock icon (`aria-hidden`), an element with text «--:--» marked `aria-hidden="true"`, and a visually hidden element with text «Время приготовления не указано»; the accessible content of the card contains «Время приготовления не указано» and not «--:--».

### UI-038 Servings (supersedes v1 UI-011)
- Frame: Recipe Card Default (359:173902) servings item; caption 359:184513 «Новое — нужны данные»; owner decision 2026-12-24
- Applies to: both
- Requirement: Servings are always shown, with the `users` icon, as the number with the Russian plural of «порция»: «1 порция», «2 порции», «6 порций» (standard rule: 1, 21, 31… порция; 2–4, 22–24… порции; otherwise and 11–14 порций).
- Details: Servings are never absent (issue #146: NOT NULL, default 1); there is no hidden or placeholder state for servings.
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: 1, 2, 5, 11, 21, 22 render «1 порция», «2 порции», «5 порций», «11 порций», «21 порция», «22 порции», each with the users icon present.

### UI-039 Difficulty (supersedes v1 UI-013)
- Frame: Recipe Card / Difficulty (359:173676); owner decision 2026-12-24
- Applies to: both
- Requirement: Difficulty is always shown: a Lucide `flame` 14 px in `--icon` followed by three 6 px dots, 3 apart: easy = 1 dot `--primary`, medium = 2 dots `--warning`, hard = 3 dots `--destructive`; unfilled dots `--accent-pressed`. Icon and dots are `aria-hidden`; the accessible text is «Сложность: легко», «Сложность: средне» or «Сложность: сложно».
- Details: Difficulty is never absent (issue #146: NOT NULL, default 'medium'); the v1 rule «Without a difficulty nothing is shown» is removed.
- Components: EXTEND src/components/recipes/RecipeCard.tsx
- Acceptance: easy, medium and hard render the flame icon with 1, 2 and 3 filled dots and the accessible texts «Сложность: легко», «Сложность: средне», «Сложность: сложно»; medium renders two `--warning` dots and one `--accent-pressed` dot.

### UI-040 Remaining requirements unchanged
- Frame: as in recipe-card-0-5-0.md
- Applies to: both
- Requirement: recipe-card-0-5-0.md stays in force except the Details line of UI-007 and the whole of UI-009, UI-010, UI-011 and UI-013; in particular UI-012 (ingredient count shown as «N ингр.», read as «N ингредиентов», not shown at 0 or when the card is narrower than 320 px) is unchanged. The column count of v1 UI-001 remains superseded by app-shell-margins-v2.md UI-008.
- Details: The v1 acceptance lines «a recipe without time shows no clock icon» (UI-009) and «null difficulty renders no flame» (UI-013) no longer apply.
- Components: REUSE as listed in recipe-card-0-5-0.md
- Acceptance: the acceptance lines of v1 UI-002..UI-008, UI-012 and UI-014..UI-034 still pass; count 0 and card width 288 still hide the carrot item.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Meta text, including «--:--» | --muted-foreground, text-xs | MAPPED |
| Clock, users, carrot, flame icons | --icon | MAPPED |
| Difficulty dots | --primary / --warning / --destructive / --accent-pressed | MAPPED |

No colours are introduced or changed.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Card with cooking time NULL | Time item stays: clock icon and visible «--:--» in the same style | 2026-12-24 |
| Screen reader text for «--:--» | «Время приготовления не указано»; «--:--» hidden from assistive technology | 2026-12-24 |
| Draw the «--:--» state in Figma first | No, text in the spec only | 2026-12-24 |
| Servings and difficulty absent | Never absent (NOT NULL, defaults 1 and 'medium', issue #146) | 2026-12-24 |
| Meta row hidden when empty | Removed; the row is always rendered | 2026-12-24 |
| Ingredient count rule | Unchanged (v1 UI-012) | 2026-12-24 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `recipe-card-0-5-0-v3.md` that states what it supersedes.
