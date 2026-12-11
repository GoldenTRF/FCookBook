# UI spec: Recipe page v2, history-aware navigation (supersedes parts of recipe-page.md)

Status: FROZEN
Version: 2
Date: 2026-12-11
Task: GitHub issue #82 "(fix) Change recipe navigation structure"
Supersedes: only UI-006, UI-008 and UI-009 of `docs/ui-specs/recipe-page.md` (FROZEN). All other IDs of that spec (UI-001..UI-005, UI-007, UI-010..UI-016) remain in force unchanged.
Source: not designed. All requirements are owner decisions (2026-12-11) passed by the architect; no Figma frame was read.

## Scope

Covers how the recipe page and its edit dialog use browser history: the "Назад" control, the return after delete, opening and closing the edit dialog, and what browser/system Back and Forward show afterwards. Mobile and desktop behave identically.

Problem being fixed (issue #82): open recipe, "Изменить", "Отмена", "Изменить", "Отмена", then browser Back loops between the recipe page and the edit dialog, because every open, close, save, "Назад" and delete pushes a new history entry. Expected: Back returns to the list the recipe came from.

Does not cover: the look of the recipe page, the edit dialog or the delete dialog (unchanged), the create dialog (v1 UI-011 unchanged), the context menu (`docs/ui-specs/recipe-context-menu.md`, `docs/ui-specs/recipe-context-menu-v2.md`), and list scroll restoration (v1 UI-013 unchanged).

Terms used below:
- Same-scope list: `/recipes` for `/recipes/:id[/edit]`, `/my-recipes` for `/my-recipes/:id[/edit]`.
- Entry opened from the list: a recipe page history entry that was created by activating a recipe card in the same-scope list; the card link marks that entry.
- Entry opened from the recipe page: an edit dialog history entry that was created by choosing "Изменить" on the recipe page; the action marks that entry.
- Any other entry (URL typed or pasted, bookmark, external link, reload of such an entry) is a direct entry.

Platforms: "mobile" means viewport below `sm` (640px); "desktop" means `sm` and wider, as in v1.

Numbering continues from recipe-page.md (last ID UI-016).

## Requirements

### UI-017 "Назад" returns to the same-scope list without adding history
- Frame: not designed; owner decision
- Applies to: both
- Replaces: v1 UI-006
- Requirement: Activating "Назад" (click, Enter, Space) shows the same-scope list; when the recipe page entry was opened from the list it goes one step back in history, otherwise it replaces the current history entry with the same-scope list path.
- Details: Destination is always the same-scope list (`/recipes/:id` to `/recipes`, `/my-recipes/:id` to `/my-recipes`), never another page that happens to be the previous history entry. This deliberately replaces v1 UI-006 "not browser history back". The card link of the same-scope list marks the entry it creates; a direct entry (including a reload of a direct entry) has no mark. "Назад" never pushes a new history entry. Escape on the recipe page still does nothing (v1 UI-012). Focus on return as v1 UI-012: the originating card, or the list `h1` when that card is not present. Look of the control unchanged (v1 UI-005). The same rule applies to "Назад" in the loading, error and not-found states (v1 UI-014).
- Components: EXTEND src/components/recipes/RecipeDetail.tsx ("Назад" navigation); EXTEND src/components/recipes/RecipeCard.tsx (entry marker on the card link); EXTEND src/pages/recipes/RecipesPage.tsx (focus on return)
- Acceptance: list `/recipes` → card → "Назад" lands on `/recipes` with focus on the originating card, and a following browser Back does not show the recipe again (it goes to whatever preceded the list entry). Direct `/my-recipes/<id>` → "Назад" lands on `/my-recipes`, and a following browser Back does not return to the recipe page.

### UI-018 Delete returns to the same-scope list without adding history
- Frame: not designed; owner decision
- Applies to: both
- Replaces: v1 UI-008
- Requirement: After a successful delete from the recipe page the same-scope list is shown, using the rule of UI-017: one step back to the originating list entry when the recipe page entry was opened from the list, otherwise a replacement of the current entry with the same-scope list path.
- Details: The list is refreshed (the deleted recipe is not shown) and the notice "Успешно удалено" is shown over the list (REUSE SuccessToast). Delete confirmation dialog, its texts, busy and error behaviour are unchanged (dish-detail-v2 UI-014); it stays a modal over the page. No new history entry is pushed by the delete.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`DeleteRecipe` completion navigation); EXTEND src/pages/recipes/RecipesPage.tsx; REUSE src/components/recipes/SuccessToast.tsx
- Acceptance: list → card → delete lands on the list without the deleted recipe and shows "Успешно удалено"; direct `/my-recipes/<id>` → delete lands on `/my-recipes`; in both cases a following browser Back never shows the deleted recipe's page.

### UI-019 Edit dialog over the recipe page, closing by history
- Frame: not designed; owner decision
- Applies to: both
- Replaces: v1 UI-009
- Requirement: "Изменить" opens `/recipes/:id/edit` or `/my-recipes/:id/edit` as a new history entry marked as opened from the recipe page; "Отмена", Escape and a successful save close the dialog by going one step back in history when the entry was opened from the recipe page, and otherwise (edit URL opened directly) by replacing the current entry with `/recipes/:id` or `/my-recipes/:id`.
- Details: Browser/system Back while the dialog is open closes the dialog and shows the recipe page (the previous entry). The recipe page (v1 UI-001..UI-007) is rendered behind the dialog, also when the edit URL is opened directly. After closing, the recipe page shows the current (saved) data. On close, focus returns to the header actions-menu trigger «Действия с рецептом» (recipe-context-menu-v2; v1 named the former "Редактировать" button) when it is present. Closing never pushes a new history entry. The edit dialog's own design and behaviour are unchanged. The save notice stays as v1 UI-010: "Успешно сохранено" is shown and announced over the recipe page after the dialog closes.
- Components: REUSE src/components/recipes/RecipeEditor.tsx; EXTEND src/components/recipes/RecipeDetail.tsx ("Изменить" marks the entry); EXTEND src/pages/recipes/RecipesPage.tsx (close navigation for edit routes, page behind the editor)
- Acceptance: list → card → ("Изменить" → "Отмена") twice → browser Back lands on the list; the same holds with Escape instead of "Отмена" and with a successful save (save also shows "Успешно сохранено" over the recipe page). With the dialog open, browser Back shows the recipe page without the dialog. Direct `/recipes/<id>/edit` → "Отмена" lands on `/recipes/<id>` with focus on «Действия с рецептом», and a following browser Back does not reopen the dialog.

### UI-020 Forward after these Backs
- Frame: not designed; owner decision
- Applies to: both
- Requirement: Browser Forward after a Back described in UI-017..UI-019 may reopen the recipe page or the edit dialog; this is standard browser behaviour and not a defect.
- Details: Only applies where the step back left a forward entry (UI-017/UI-018 from a list-opened entry, UI-019 from a recipe-page-opened dialog). A recipe deleted under UI-018 that reappears through Forward shows the existing not-found state (v1 UI-014). v1 UI-013 (no list scroll restoration required) still applies.
- Components: none
- Acceptance: No test or reviewer finding requires Forward to be blocked or the forward entry to be removed.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| none (behaviour only, no visual change) | unchanged from recipe-page.md | n/a |

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Edit dialog history (replaces v1 UI-009) | "Изменить" pushes a marked edit entry; Back closes the dialog; "Отмена", Escape and save go one step back when marked, otherwise replace with the recipe path; page behind on direct open, saved data, focus to the actions-menu trigger, save notice as v1 UI-010 (UI-019) | 2026-12-11 |
| "Назад" history (replaces v1 UI-006) | One step back when the recipe entry was opened from a card of the same-scope list (card link marks the entry), otherwise replace with the same-scope list path; destination always the same-scope list; Escape does nothing; focus as v1 UI-012 (UI-017) | 2026-12-11 |
| After delete (replaces v1 UI-008) | Same rule as "Назад"; list refreshed; "Успешно удалено" over the list; delete dialog unchanged (UI-018) | 2026-12-11 |
| Forward after Back | May reopen the recipe or the dialog; standard browser behaviour, not a defect (UI-020) | 2026-12-11 |
| List scroll position | v1 UI-013 still applies (no restoration required) | 2026-12-11 |
| Remaining v1 IDs | UI-001..UI-005, UI-007, UI-010..UI-016 of recipe-page.md stay in force unchanged | 2026-12-11 |

## Frozen notice
This list does not change after Status: FROZEN. A further change creates `recipe-page-v3.md` that states what it supersedes.
