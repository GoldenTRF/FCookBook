# Recipe filters: «Сложность» and «Время приготовления» sections

Status: FROZEN
Issue: #229
Date: 2026-12-31
Source: no Figma frames. Owner decision 2026-12-31: the two sections reuse the accepted Filter Section component (Figma 371:30976) and the panel of [recipe-filters-panel](recipe-filters-panel.md) unchanged; written by the architect, not by ui-spec-analyst, because there is no new design to read.

Inherits: recipe-filters-panel UI-001…029 in force (button, badge, chips, panel, section header, options, themes). Only the deltas below are new.

Supersedes:
- recipe-filters-panel UI-016 the section list clause («Мои рецепты» shows «Группы» then «Тип блюда»; the other pages show only «Тип блюда») → UI-001 below.
- recipe-filters-panel UI-023 the icon and title clause (icons and titles of «Группы» and «Тип блюда» only) → extended by UI-002 below for the new sections.
- recipe-filters-panel UI-026 the options-order sentence → extended by UI-003 and UI-004 below.

## Requirements

### UI-001 Sections per page
The panel body lists, in this order: on «Мои рецепты» «Группы», «Тип блюда», «Сложность», «Время приготовления»; on «Все рецепты», the group page and «Избранное» «Тип блюда», «Сложность», «Время приготовления». Opening the panel still expands only the first section (recipe-filters-panel UI-025).

### UI-002 Section headers
«Сложность»: Lucide `flame` icon (the card's difficulty icon). «Время приготовления»: Lucide `clock` icon (the card's time icon). Header look, badge and keyboard as recipe-filters-panel UI-023, UI-024.

### UI-003 «Сложность» options
Three checkbox rows, in this order: «Легко» (easy), «Средне» (medium), «Сложно» (hard). A recipe matches an option when its difficulty is that level.

### UI-004 «Время приготовления» options
Five checkbox rows, in this order, each range including its upper bound, by the recipe's cooking time in minutes:
| Label | Matches |
| --- | --- |
| «До 15 мин» | 1–15 |
| «15–30 мин» | 16–30 |
| «30–60 мин» | 31–60 |
| «1–2 ч» | 61–120 |
| «Больше 2 ч» | more than 120 |

A recipe without a cooking time matches no option, so it is hidden whenever at least one time option is selected.
Acceptance: with «До 15 мин» selected a 15-minute recipe is shown and a 16-minute one is not; with «15–30 мин» selected a 16-minute recipe is shown.

### UI-005 Fixed options
The options of both sections are fixed: no loading, error or empty state (recipe-filters-panel UI-028 does not apply to them), and the «Фильтры» badge counts their selections at once.

### UI-006 Matching
Within a section an entry matches any selected option (OR); between sections all sections with a selection must match (AND), as recipe-filters-panel UI-020. A ghost card on the group page and «Избранное» matches by its snapshot difficulty and cooking time, as it does by its snapshot dish types.

### UI-007 Chips, reset and «Показать N»
Selected options appear as chips with their option label («Легко», «До 15 мин») after the chips of the sections before them, in option order (recipe-filters-panel UI-007…011). «Сбросить» and the no-results reset clear these sections too. «Показать N рецептов» and the result counts follow the selection as recipe-filters-panel UI-018 and the register's group-page decision.

### UI-008 Stored selection
The selection of each section is stored per page and profile like «Тип блюда»: «Все рецепты», «Мои рецепты» and «Избранное» each keep their own «Сложность» and «Время приготовления» selection between visits; the group page keeps it only while the page is open. A stored id that is not one of the fixed options is dropped.

## Resolved questions

| Question | Decision | Date |
| --- | --- | --- |
| Design for the new sections | Reuse the existing Filter Section, no Figma work. | 2026-12-31 |
| Time options | Five ranges matching the wizard presets 15/30/60/90/120, multiselect; no «Не указано» option. | 2026-12-31 |
| Pages and storage | All four pages, stored like «Тип блюда» (group page not stored). | 2026-12-31 |
| Icons | `flame` and `clock`, the icons the card uses for these facts (architect; the owner was offered `gauge` for difficulty). | 2026-12-31 |
