# ADR 0023 — Recipe favourites («Избранное»)

Date 2026-12-28. Owner-approved 2026-12-28. Issue #158, design #157, UI spec [favourites-page.md](../ui-specs/favourites-page.md). Builds on [ADR 0016](0016-published-and-private-recipes.md) (`can_read_recipe`) and follows the pattern of [ADR 0022](0022-recipe-reactions.md).

## Context

An approved user marks recipes with ♥. The marked recipes appear on the «Избранное» page (`/favourites`). A like is a private mark: only its owner sees it, nobody sees counts, and it gives no rights on the recipe (issue #11). The table `public.recipe_favorites (user_id, recipe_id, created_at)` exists since migration `20261223100000` (#130) with RLS enabled, no policies and no client grants; both foreign keys cascade on delete. The default group «Любимые» (ADR 0014) is unrelated and stays.

Owner decisions (2026-12-28):

- Every approved user can like and unlike any recipe they can read: their own (published or hidden) and other users' published recipes. Approved administrators may also like hidden recipes they can read. Pending, rejected and blocked users and anonymous visitors cannot.
- When a recipe is hidden, likes on it are reset, except the creator's and approved administrators' (both can still read it); for the others it disappears from «Избранное». A visible state for such recipes is deferred to #201 (design) and #202 (implementation).
- No like counts anywhere.
- «Избранное» is ordered by the date the recipe was added, newest first.

## Decision

1. **Storage.** The existing `recipe_favorites` table, primary key `(user_id, recipe_id)`. Clients still have no table privileges; they reach it only through the functions below.
2. **Read.** A computed field `public.favorited_at(public.recipes)` returns the caller's `created_at` for that recipe, or `NULL`. It is `STABLE SECURITY DEFINER` with an empty `search_path` and reads only the caller's own row, so no other user's likes are ever returned. The listings select it; «Избранное» is the same paginated recipe read filtered on `favorited_at` not null and ordered by it descending, so it lists only recipes the caller can read under the existing RLS. `get_recipe` returns the same value additively.
3. **Write.** The RPC `public.set_recipe_favorite(p_recipe_id uuid, p_favorite boolean)` takes the target state, not a toggle, and returns the stored state. The caller must be an approved user who can read the recipe; otherwise it fails with `42501`, and an unreadable recipe is reported like an unknown one. A `NULL` target fails with `22023`. Repeated or concurrent calls leave one row or none; a repeated like keeps its original date. The RPC share-locks the recipe row before its read check, so a like cannot slip in after a concurrent hide has reset the likes.
4. **Hiding.** When a recipe changes from published to hidden, on every path that can hide it, all likes on it are deleted except the creator's own and those of users who are approved administrators at that moment (both can still read it). Deleting a recipe or a profile removes its likes by the existing cascade.
5. **Privacy and rights.** No function returns other users' likes or any count. A like changes nothing in the recipe's authorization. Database tests cover the role matrix (member, administrator, pending, rejected, blocked, anonymous × own, foreign published, foreign hidden recipe), privacy, the absence of rights and the reset on hiding.
6. **Client.** The ♥ shows the new state at once; while the save is pending, further taps on that ♥ are ignored. On failure the ♥ returns to its previous state with an error toast, and on «Избранное» the removed card comes back. The stored state the RPC returns replaces the optimistic one.

## Consequences

- Each listed recipe costs one indexed lookup on `(user_id, recipe_id)`.
- The creator's and approved administrators' likes survive hiding; other users' likes are lost when the recipe is hidden and do not return when it is published again. An administrator who loses the role keeps a like on a hidden recipe in the table, but it is not listed while they cannot read the recipe. #201/#202 may revisit this.
- The `like` reaction of ADR 0022 is unrelated to favourites.
