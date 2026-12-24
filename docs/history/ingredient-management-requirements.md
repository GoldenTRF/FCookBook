# Ingredient management — issue #21

Historical issue #21 specification. [ADR 0011](../decisions/0011-recipe-owned-ingredients.md) defines the current recipe-owned persistence and supersedes shared catalog lookup and administration. This specification records the earlier replacement of issue #11's immediate ingredient creation behavior.

## Recipe editor

- In creation and editing, choosing a catalog ingredient adds its ID to the draft. Choosing a new name adds it to the draft locally. The picker only reads the catalog. Cancelling or navigating away discards local selections without a database write.
- The picker retains literal, case-insensitive substring search and offers creation only for a valid name with no exact normalized match in the catalog or among draft names. Trim names, preserve their display spelling and enforce 1–30 UTF-8 bytes. Keep selected ingredient order. A selection can be removed and added again before saving. Removing a catalog selection detaches it from the recipe on save while retaining the shared entry.
- For a hover-capable pointer, show the removal cross on ingredient chip hover. Make it discoverable and operable with keyboard focus and visible on touch. Use a neutral semantic foreground in the resting state and the semantic destructive color on cross hover. Provide visible focus and a Russian accessible name identifying the ingredient. Apply this to editable ingredient chips. Verify both Warm/Cozy themes and mobile and desktop layouts.
- Require at least one ingredient when the editor saves. A failed write keeps the entire draft available for retry. For a stale catalog ID deleted by an administrator, explain in Russian that the unavailable selection must be removed or replaced. A concurrent rename preserves the selected ID and the next successful save reads the canonical name. Preserve the post-save return to the refreshed list with the success toast (#53) and the separate handling of a confirmed save whose detail read fails.

## Persistence and authorization

- The new recipe-save RPC accepts ordered existing IDs and new names in one transaction. Validate the caller, full recipe and selections. Resolve equivalent names to the existing canonical ID and spelling. Concurrent saves of equivalent names produce one shared row. Reject malformed selections and repeated resolved IDs with no partial change. Any denied or failed save leaves recipes, relationships and dictionary rows unchanged.
- Preserve current recipe authorization: approved members read and create recipes, and only the creator or a current approved administrator edits or deletes an existing recipe. Preserve account deletion semantics, RLS, the prohibition on direct browser table mutations, and existing auth and request-race protection.
- Append a versioned migration. Revoke standalone `create_ingredient(text)` execution from browser roles, including administrators. Keep the previous `save_recipe` signature for saves using existing ingredient IDs. Old frontend bundles will lose the ability to add new catalog names after the migration. Keep all existing dictionary rows, including unused ones, until an administrator chooses to delete them. The owner applies database and frontend releases separately.
- Browser recipe saves use `RecipeDraft.ingredients` as an ordered array of exactly one `{ id: string }` or `{ name: string }` per entry. The browser calls `save_recipe(p_recipe_id uuid, p_title text, p_description text, p_category_ids text[], p_ingredients jsonb, p_links jsonb) → uuid` with named arguments and follows it with the existing canonical detail read. The former signature with `p_ingredient_ids uuid[]` remains a server compatibility entry point.
- Use `rename_ingredient(p_ingredient_id uuid, p_name text) → jsonb` for the canonical ingredient result and `delete_ingredient(p_ingredient_id uuid) → boolean` for confirmed deletion. These operations check current approved-administrator status on the server. Use SQLSTATE `42501` for denied calls, `22023` for invalid input, `23505` for normalized name collisions and `P0002` for missing mutation targets. A missing persisted ID in the mixed save fails atomically with `23503` so the editor can distinguish a stale selection. The legacy save retains its validation behavior.

## Administration

- Add `Ингредиенты` at `/admin/ingredients` to the existing desktop and mobile admin navigation. Support deep links and approved-admin safe login returns. Render a table with a complete ingredient listing, names and actions. Cover loading, empty and retryable read failure.
- Use `adminIngredientService` from `src/services/admin-ingredients.ts` with `listIngredients()`, `renameIngredient(id, name)` and `deleteIngredient(id)`. A deletion resolves only after a confirmed server outcome.
- Rename changes the shared name in place. Apply the same trim and byte limit, allow case-only changes and reject a normalized collision with another entry. All recipes show the new name on their next canonical read.
- Delete requires confirmation naming the ingredient and explaining the effect on recipes. Delete the catalog row and its memberships atomically. Preserve affected recipes and the relative order of their remaining ingredients. A recipe whose only ingredient is deleted remains readable with an empty list. Its next editor save still requires an ingredient.
- Show safe Russian mutation feedback, prevent conflicting or repeated pending actions, and reload the canonical table after confirmation. If the reload fails after a confirmed mutation, retry the read without repeating the write. Ignore obsolete results after route or identity changes. Subsequent recipe and catalog reads reflect mutations without changes to recipe edit timestamps or live updates.

## Verification and ownership

| Area | Acceptance coverage |
| --- | --- |
| Editor and navigation | Real create and edit interactions, no pre-save writes, removal and re-addition, cancel, ordered mixed save, duplicate/boundary handling, safe failure and retry, stale ID recovery, route and account isolation, keyboard access |
| Browser service | Mixed save payload, canonical reload and confirmed-save read failure, admin catalog pagination, rename/delete results and backend errors |
| Admin page | Guarded route and safe return, loading/empty/error/retry, rename validation and results, named delete confirmation and cancel, pending actions, refresh failure and identity isolation |
| Isolated PostgreSQL | Current-profile authorization, direct/standalone write denial, mixed save, rollback, normalized concurrent creation, legacy saves, existing data preservation, rename collisions, multirecipe and last-ingredient deletion, stale IDs and overlapping writes |
| Owner acceptance | Both themes and pointer/keyboard/touch interactions, and authorized live application behavior after reviewed migration rollout |

The test creator updates existing affected tests before Red, replacing or removing assertions for the superseded behavior while preserving coverage of active contracts. Owner-confirmed behavioral Red gates implementation. Requirements and tests stay fixed during implementation and correction cycles. Any correction of an erroneous test requires separate owner approval. The owner runs the Red/Green packages, isolated database checks and final regression. The coordinator maintains the ADR, architecture and verification records and reviews the implementation independently.
