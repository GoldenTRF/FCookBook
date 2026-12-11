# ADR 0017 — Quiet focus policy

Date 2026-12-11. Accepted by the owner on 2026-12-11 (issue #86). Implemented on branch `fix/focus-noise`, unreleased. Verified in frontend tests and accepted by the owner in the browser on 2026-12-11.

## Context

Issue #86: the visible focus indicator appears without the user asking for it. Reloading a recipe page draws a ring around the recipe title. Opening the edit form, also by reloading `/edit`, draws a ring around "Название блюда". In the unit menu a ring follows the mouse pointer from option to option. Causes found in the code:

- The recipe page focuses its `h1` on open (recipe-page UI-012). After a reload there was no pointer interaction yet, so the browser treats the focus as keyboard focus and draws the global `:focus-visible` outline.
- The recipe editor opens with focus on the title input (create-dish-v2 UI-029, `RecipeEditor` `onOpenAutoFocus`, `autoFocus` in `RecipeForm`). Browsers always draw `:focus-visible` on a focused text input.
- Radix menu items take DOM focus on pointer move. Option elements that do not suppress the outline, such as the unit options and the category and group options, get the global `:focus-visible` outline.

## Owner decisions (2026-12-11)

1. **Keyboard only.** A focus ring is shown only when the user works with the keyboard. Pointer and touch use never produce a ring. This applies to the whole application, administrator pages included.
2. **No visible focus on open or reload.** Opening or reloading a page, or opening the recipe editor, shows no focus ring. Focus may still move to a non-interactive target, such as the page `h1`, a list heading, `main` or a dialog container, so that screen readers announce it. Such targets never draw a ring. Recipe-page UI-012 therefore keeps moving focus to the title, without the visible ring.
3. **Menus and option lists show no ring.** In menus and option lists (the unit menu, the category and group selectors, the action menu and other dropdown menus), the item highlight (fill and text colour) is the only indicator, for the pointer and for the keyboard alike. A highlight that follows the pointer is accepted; a ring is not.

## Design

- The visible ring stays on the browser's `:focus-visible` heuristic. It is not replaced by a script that tracks the input method.
- The recipe editor (create and edit, also opened directly at `/edit`) opens with focus on its dialog container instead of the title input. The first Tab reaches the first field. This supersedes the "On open focus goes to the 'Название блюда' input" sentence of create-dish-v2 UI-029. The rest of UI-029 stays.
- Focus moves made in answer to a user action stay: returning focus after a dialog closes, focusing the first invalid field after a failed save, focusing the originating card or the list `h1` after "Назад", arrow-key navigation in option lists, and focusing an input that the user opened for typing (for example renaming a group). Whether these show a ring follows rule 1.
- A modal dialog that opens without a user action (the update prompt) focuses its container, not a button.

## Consequences

- Keyboard users see a ring exactly where it was before on interactive controls. They need one more Tab to reach the title in the recipe editor.
- Frozen specifications are not edited. Where they mention initial focus or the global ring on the targets above, this ADR takes precedence: recipe-page UI-012 (ring only), create-dish-v2 UI-029 (initial focus).
- Browser acceptance by the owner: reload a recipe page and `/edit`, open the editor by mouse, move the mouse over every menu, then repeat with the keyboard and check that the rings appear.
