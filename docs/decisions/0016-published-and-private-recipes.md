# ADR 0016 — Published and private recipes

Date 2026-12-10. Accepted by the owner on 2026-12-10 (issue #75). Implemented on branch `feat/recipe-publish`, unreleased. Verified in isolated PostgreSQL (also in CI) and in focused frontend tests. Applied to the local stack. Browser acceptance is pending.

## Context

Every approved user can read every recipe ([ADR 0007](0007-recipes-and-author-permissions.md), issue #11). Issue #75 asks that authors choose whether a recipe appears in "Все рецепты" or only in their "Мои рецепты". The Figma mockups are "Create Dish V2 — Modal component" (an icon-only "Создать и опубликовать" button with a globe next to "Создать") and "Dish Detail V3 — Страница блюда" (a menu item "Опубликовать" with a globe icon, or "Отозвать" with a crossed-out globe icon, placed after "Изменить").

## Owner decisions (2026-12-10)

1. **Enforced in the database.** A recipe that is not published can be read only by its creator and by approved administrators. RLS, `get_recipe` and the storage read policy enforce this. Other users get "Рецепт не найден" when they follow a direct link. Browser checks only control what is shown.
2. **"Все рецепты" lists only published recipes** for everyone, the author and administrators included. Category filters apply on top of that list. "Мои рецепты" is unchanged: all of the creator's own recipes, published or not.
3. **Who may publish or withdraw:** the same rule as for editing (issue #11), that is the approved creator or an approved administrator, through the existing `can_edit_recipe`.
4. **Existing recipes become published** in the migration, so nothing disappears from "Все рецепты". In the new UI, a recipe is not published unless the author publishes it.
5. **Create dialog:** "Создать" saves a recipe that is not published. The globe icon button "Создать и опубликовать" creates the recipe and publishes it in one step. The edit dialog has no publish control. The status changes only through the page menu.
6. **Feedback:** after "Опубликовать" or "Отозвать", the user sees the success toast "Рецепт опубликован" or "Рецепт отозван". On failure an error message is shown and the status stays as it was. The menu item is disabled while the request runs. There is no status badge on cards or on the page.
7. **Release compatibility (owner, 2026-12-10).** The column keeps `DEFAULT true`, so a recipe saved through the old `save_recipe` signatures by the previous frontend is still published, as before. The new client always sends the status explicitly on create: `false` for "Создать", `true` for the globe button.
8. **Storage read exception (owner, 2026-12-10).** Storage deletes only objects that the caller can select. The `recipe-images` select policy is therefore `can_read_recipe(...) OR can_delete_recipe_image(name)`. Approved users can still read files left behind by a recipe that no longer exists, as before this ADR. Photos of existing hidden recipes are protected.
9. **Enter in a text field** of the create dialog saves like "Создать", so the recipe is not published (create-dish-v2-v4 UI-059).
10. **Trash button in the create dialog (owner, 2026-12-10).** As in the mockup, the left end of the create dialog's action bar has a red icon-only trash button instead of «Отмена». It closes the dialog without saving, like «Отмена» did (create-dish-v2-v5).

## Design

### Data and authorization

- `recipes.is_published boolean NOT NULL DEFAULT true`. Existing rows and saves through the old signatures are published (decision 7).
- A single readability helper, `public.can_read_recipe(recipe_id uuid)` (`STABLE SECURITY DEFINER`, `search_path = ''`): the caller is approved and the recipe is published, or the caller is its creator, or the caller is an approved administrator.
- Read policies use it: on `recipes` and on every child table that can be read directly (category memberships, ingredient rows, links, group memberships), so that the children of a hidden recipe do not leak. `get_recipe` returns `null` for a recipe the caller cannot read and includes `is_published` in its result.
- Storage: the `recipe-images` select policy is `can_read_recipe(recipe_image_recipe_id(name)) OR can_delete_recipe_image(name)` (decision 8). Photos of existing hidden recipes cannot be signed or downloaded by other users.
- `save_recipe` gets a new 8-argument overload with `p_is_published boolean` and no default, to avoid ambiguity with the 7-argument signature. On create the client sends `true` or `false`. On update it sends null, which leaves the status unchanged. The status is set in the same transaction as the save.
- A new RPC, `set_recipe_published(p_recipe_id uuid, p_is_published boolean) RETURNS boolean` (`SECURITY DEFINER`), checks `can_edit_recipe` (`42501` otherwise; an unknown recipe is treated the same way) and returns the stored value. It does not change `updated_at`. The grants follow the existing recipe RPCs.

### Client

- `RecipeSummary.is_published: boolean`. `listRecipes()` adds `is_published = true` to its query. `listRecipesByCreator` is unchanged.
- `createRecipe(draft, photo, { publish })` passes `p_is_published`. `recipeService.setRecipePublished(id, published)` returns the stored value.
- The recipe page keeps the recipe it holds and updates `is_published` from the RPC result, without reading the recipe again (owner rule 2026-12-10). It then raises the list revision so that the list is current when the user goes back. A result that arrives after the page is gone is ignored. The status from a publication request takes precedence over the `is_published` of a later edit save: a save cannot change the status, and its read may predate the publish. Repeated clicks are blocked while the request runs.

## Consequences

- The visibility rule is enforced by the database. A missing check would leak only presentation, not data.
- Child-table policies and the storage policy now depend on the recipe's status. The isolated PostgreSQL suites must cover reads by the creator, by an administrator and by another approved user, for both statuses.
- A recipe created with "Создать" from the "Все рецепты" scope does not appear in that list. The success toast still confirms the save, and the recipe is in "Мои рецепты".
