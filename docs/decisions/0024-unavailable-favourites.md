# ADR 0024 — Unavailable recipes in «Избранное» (ghost cards)

Date 2026-12-28. Owner-approved 2026-12-28. Issue #202, design #201 (Figma «0.5.0 — Реализация» → «15 · Избранное — недоступный рецепт (Favourites Ghost Card)»). Amends [ADR 0023](0023-recipe-favourites.md) decision 4 and adds a narrow exception to [ADR 0016](0016-published-and-private-recipes.md) and [ADR 0015](0015-recipe-photos-storage.md).

## Context

Under ADR 0023 a liked recipe silently disappears from «Избранное» when its author hides it (the likes of users who lose read access are deleted) or deletes it (the likes cascade). The owner wants no silent removal: the user sees that the recipe became unavailable and removes the card consciously.

Today a hidden recipe stays in `recipes` but only its creator and approved administrators can read it, including its photos (ADR 0016). A deleted recipe is removed by `delete_recipe`, and the client then removes its photo files (ADR 0015). Version 0.5.0, which introduced likes, is not released, so no existing likes need a backfill.

## Owner decisions (2026-12-28)

1. A liked recipe that becomes unreadable for the user (hidden or deleted) stays in «Избранное» as a ghost card with the last known card data. Hidden and deleted look the same: «Рецепт удалён или скрыт автором».
2. The ghost is not a link and has no ⋯ menu. Its only action is «Убрать из избранного» (button or ♥), with a confirmation dialog («Оставить» / «Удалить»).
3. The ghost keeps its place (date liked), counts in «N рецептов», and search and filters use its last known data.
4. If the recipe is published again, the card becomes a normal card; the like was kept.
5. **Storage: a snapshot of the card**, taken when the recipe becomes unavailable. The user sees only what was public before; later edits of a hidden recipe do not leak. Deletion stays a real deletion of the recipe.
6. **Photo: a copy of the thumbnail**, readable only by the owners of the ghost, removed with the last ghost.
7. **Administrators:** the same ghost when an administrator hides or deletes someone else's recipe.

## Decision

### Who sees a ghost

A ghost is shown to a user who has a like on a recipe that they can no longer read (`NOT can_read_recipe`) or that no longer exists, and for which a snapshot exists. The creator and approved administrators still read a hidden recipe, so for them it stays a normal card. The user who deletes a recipe does not get a ghost of it: their own like is removed with the recipe.

### Data

1. **`public.recipe_snapshots`** (one row per recipe): `recipe_id uuid PRIMARY KEY` without a foreign key, the card fields as they were (title, cooking time, servings, difficulty, ingredient count, categories and dish types, the creator's display name), `image_thumb_path text NULL`, `source_thumb_path text NULL`, `deleted_by uuid NULL` (the user who deleted the recipe; after a deletion only that user may attach the photo copy), `created_at`. RLS enabled, no policies, no client grants; reached only through the functions below.
2. **`recipe_favorites.recipe_id`** no longer cascades from `recipes`, so a like can outlive its recipe. Integrity is kept by the functions: a like is created only for a readable recipe (unchanged), and a like on a missing recipe without a snapshot is deleted.
3. **Snapshot on hide.** When a recipe changes from published to hidden (every path that can hide it), the likes are kept (ADR 0023 decision 4 is replaced). If any like on it belongs to a user other than the creator, the snapshot is written in the same transaction. An existing snapshot is not overwritten.
4. **Snapshot on delete.** Before a recipe is deleted, the caller's own like on it is removed. If other likes remain and no snapshot exists, the snapshot is written in the same transaction. A recipe hidden and then deleted keeps the snapshot taken when it was hidden.
5. **Republishing** deletes the snapshot. The likes are already there, so the cards become normal again.
6. **Removing a ghost** is a new RPC, `remove_unavailable_favourite(p_recipe_id)`, which returns the snapshot's `image_thumb_path` when it deleted the snapshot, or null. `set_recipe_favorite` keeps its boolean result for the previous frontend. When the last like on a recipe without a readable row is removed, its snapshot is deleted. A profile deletion removes the user's likes by the existing cascade on `user_id` and the snapshot is deleted the same way.

### Photo

- The thumbnail is copied to `recipe-images/snapshots/<recipe_id>/thumb.<ext>` by the client of the user who hides or deletes the recipe. `set_recipe_published` and `delete_recipe` keep their return values, which the previous frontend checks strictly. After hiding, the client calls `recipe_snapshot_pending_image(recipe_id)` (editors only), which returns the source thumbnail path when a snapshot without a photo exists, or null, and copies only then. Before deleting, the client asks the same RPC, copies the returned path, deletes the recipe and attaches the copy; if no snapshot was written, the attach returns false and the client removes the copy. The snapshot stores `source_thumb_path`, the thumbnail that was public when it was written (on hide, the thumbnail before the change; on a delete without an earlier snapshot, the thumbnail of a published recipe, offered only when a like of a user other than the deleter remains, the same condition under which the delete trigger writes a snapshot). The RPC returns only that source, while it is still the recipe's thumbnail, and `set_recipe_snapshot_image` refuses a snapshot without a source. A photo added or replaced while the recipe was hidden is therefore never copied: the ghost keeps the copy made at hide time, or shows the placeholder. Before copying, the client removes leftover copies of earlier snapshots. That user can still read the source: the creator or administrator for a hidden recipe, and the existing `can_delete_recipe_image` exception for a deleted one. Then it calls `set_recipe_snapshot_image(recipe_id, path)`, which checks that the caller may edit or has just deleted the recipe and that the path is under the snapshot folder. For a deletion, the copy happens before the original files are removed.
- The copy is best effort: if it fails, or an older client hid the recipe, the ghost shows the accepted photo placeholder. This follows ADR 0015, where file removal is also best effort.
- Storage policies: the snapshot folder is readable by users with a like on that recipe who cannot read it; an unreferenced copy is deletable by editors of the recipe, or by any approved user once the recipe no longer exists (the ADR 0015 pattern). A member who removes the last ghost of a still-hidden recipe cannot delete the copy; it stays private to the editors and is removed when they republish or delete the recipe (or by the TD-18 sweep). Functions that delete a snapshot return its `image_thumb_path` so that the client removes the file, as best effort.
- An Edge Function with the service role would make the copy atomic but adds secrets and deployment; it is not needed for the first version.

### Read

- The existing «Избранное» read (readable recipes with `favorited_at`, all pages collected) is unchanged. A new `SECURITY DEFINER` RPC, `list_unavailable_favourites()`, returns the caller's own ghosts: for each like on a recipe the caller cannot read or that no longer exists, and that has a snapshot, the snapshot's card fields, `favorited_at` and `is_unavailable = true`. Likes without a readable recipe and without a snapshot are not returned.
- The service runs both reads and merges them by `favorited_at` descending (ties by id). A recipe present in both (republished between the two reads) is kept as the readable one. The page counter is the length of the merged list.
- The existing «Тип блюда» filter matches a ghost by the dish types in its snapshot (owner, 2026-12-28); search and the other filters (#71, #109) will do the same when they are implemented.
- `get_recipe` and the other listings are unchanged: a hidden recipe stays unreadable for other users and its full content (ingredients, steps, full photo) is never part of a snapshot.

### Tests

Database tests: the role matrix of ADR 0023 plus hide → ghost for non-readers only; edit while hidden does not change the snapshot; republish → normal card and no snapshot; delete → ghost, deleter without ghost; hide then delete; administrator hides or deletes someone else's recipe; removing the last ghost deletes the snapshot; snapshot photo readable only by ghost owners; no function returns other users' likes. Service and UI tests per the frozen UI spec.

## Consequences

- The card fields of a hidden or deleted recipe, and its thumbnail, stay visible to the users who liked it until they remove the ghost. This is the intended exception to ADR 0016; the full recipe stays private.
- Deleting a recipe no longer removes every trace at once: the snapshot and the thumbnail copy live as long as a ghost does.
- Hiding and deleting gain a step for the client (copy the thumbnail). An older client during a release skips it; ghosts then have no photo.
- «Избранное» costs one extra request (the ghosts), run in parallel with the existing read.
- A save that changes the content and hides the recipe in one call snapshots the published content: since 2026-12-31 (0.5.0 release check) `save_recipe_v2` sets `is_published = false` before it writes the new content, so the snapshot trigger reads the recipe as it was published. Before that fix it snapshotted the new content, which the 0.5.0 edit wizard (it hides in the same call as the edits) would have exposed to likers and group owners. The wizard hide does not yet copy the thumbnail (#249).
- Thumbnail copies whose snapshot is deleted without a client to remove the file are technical debt TD-18.
