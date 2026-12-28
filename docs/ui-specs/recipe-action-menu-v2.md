# UI spec: Unified recipe ⋯ menu, v2 (label weight, admin hide text)

Status: FROZEN
Version: 2
Date: 2026-12-28
Task: GitHub issue #203 «Unified recipe ⋯ menu on cards, list rows and the recipe page»; owner decisions 2026-12-28 as given in the architect's brief
Source: Figma Desktop Bridge. File: FCookBook — Design System & App (vsRD7ONzVqXGLaNuNzbHJX). Frames: component set `Recipe / Action Menu` 461:367757, variant «Role=Manager, Recipe=Published, Theme=Light, Size=Desktop» (case 2) 461:367141, item labels I461:367142;349:169853 … I461:367184;349:169909 (read 2026-12-28); Alert Dialog Tone=Default 371:25796 (desktop), 371:25811 (mobile). Version/last modified: unknown
Supersedes: see «Supersedes» below.

## Scope

Two changes to `recipe-action-menu.md` (UI-001…UI-024), which stays in force otherwise: the label weight of recipe ⋯ menu items (card, list row, recipe page) and the «Скрыть рецепт?» text from a card when the viewer is not the recipe's creator. Not covered: other menus built on the shared ActionMenu (account menu, group and folder menus) keep their current label weight; the «Опубликовать рецепт?» dialog; the recipe page publication item (no confirmation, recipe-page-0-5-0 UI-054, UI-055).

## Supersedes

- `recipe-action-menu.md` UI-011: only the label weight (label text-sm 14/20, weight now 500), by UI-025. Rest of UI-011 in force.
- `recipe-action-menu.md` UI-018: only its Acceptance where the viewer is an administrator on another user's card, for the dialog text, by UI-026 (the Acceptance does not quote the text; the dialog it names now shows the UI-026 text). Rest of UI-018 in force.
- `recipe-card-0-5-0.md` UI-024: only «weight 400» of the label, for the recipe ⋯ menu, by UI-025. Unchanged for any other menu.
- `recipe-card-0-5-0.md` UI-028: only the «Скрыть» Text «Рецепт станет доступен только вам.» when the viewer is not the recipe's creator, by UI-026. Rest of UI-028 in force.
- `recipe-page-0-5-0.md` UI-048: only the label weight (unstated, 400 in code), by UI-025. Rest of UI-048 in force.

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Recipe ⋯ menu items | EXTEND | Shared ActionMenu items; the recipe menu needs label weight 500 without changing other ActionMenu consumers |
| Publish/hide alert dialog on a card | EXTEND | Card confirmation; hide text depends on whether the viewer is the creator |

## Requirements

### Menu items — Frame: Recipe / Action Menu 461:367757 (case 2 461:367141); applies to: both

#### UI-025 Recipe menu label weight 500
In the recipe ⋯ menu on a card, a list row and the recipe page, every item label (including «Удалить» in `--destructive`) is Inter text-sm 14/20 weight 500 (`font-medium`), at Desktop and Mobile size, light and dark. The hidden-recipe hint (recipe-action-menu UI-006) stays weight 400. Account, group and folder menus keep weight 400.
Acceptance: computed `font-weight` of a recipe menu item label is 500 on a card, a list row and the recipe page at 1280 px and 375 px; the hint under «Поделиться» on a hidden recipe is 400; an account menu item label is 400.

### Hide confirmation from a card — Frame: Alert Dialog Tone=Default 371:25796 (desktop), 371:25811 (mobile); applies to: both

#### UI-026 Hide text for a non-creator
When the viewer of a card is not the recipe's creator (an approved administrator on another user's recipe), «Скрыть» opens the alert dialog with Text «Рецепт станет доступен только автору и администраторам.» When the viewer is the creator (including a creator who is an administrator), the Text stays «Рецепт станет доступен только вам.» Title «Скрыть рецепт?», buttons «Отмена» / «Скрыть», roles and labelling are unchanged (recipe-card-0-5-0 UI-028). The text is an owner decision; no Figma frame shows it, the frames give only the dialog layout.
Acceptance: an administrator choosing «Скрыть» on another user's published card sees «Рецепт станет доступен только автору и администраторам.» as the dialog description; the creator (administrator or not) on their own card sees «Рецепт станет доступен только вам.»

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| Inter Medium 500, 14/20 (item Label) | `--font-sans`, text-sm, `font-medium` | MAPPED |
| #2F2A22 label fill | `--popover-foreground` | MAPPED |
| #C03C1F «Удалить» label fill | `--destructive` | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Recipe menu label weight: 500 as in Figma or 400 as in earlier specs and code | 500, as in Figma | 2026-12-28 |
| «Скрыть рецепт?» text for an administrator hiding another user's recipe | Separate text: «Рецепт станет доступен только автору и администраторам.» | 2026-12-28 |

## Frozen notice

This list does not change after Status: FROZEN. A design change creates `recipe-action-menu-v3.md` that states what it supersedes.
