# ADR 0022 — Emoji reactions on recipes

Date 2026-12-27. Owner-approved. Issue #179, design #77, UI spec [recipe-reactions.md](../ui-specs/recipe-reactions.md). Builds on [ADR 0016](0016-published-and-private-recipes.md) (`can_read_recipe`).

## Context

Approved users can react to a recipe with one of five emoji: 👍 👎 ❤️ 💀 ⭐. Each user has at most one reaction per recipe. Picking a different reaction replaces it, and picking the same one again removes it. Users can react to any recipe they can read. Clients see only the count of each reaction and their own reaction, never who reacted. The card list and the recipe page must show the summary without an extra request per card.

## Decision

1. **Storage.** A new migration adds the table `public.recipe_reactions (user_id, recipe_id, reaction, created_at, updated_at)`.
   - The primary key is `(user_id, recipe_id)`, which enforces one reaction per user and recipe. A separate index on `recipe_id` serves the counts and the cascade.
   - Both foreign keys cascade on delete, from `profiles` and from `recipes`.
   - `reaction` is `text` with a CHECK limiting it to the codes `like`, `dislike`, `love`, `skull`, `star`, in that display order.
   - RLS is enabled, and all table privileges are revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`. Clients reach the table only through the functions below.
2. **Read in the list.** A computed field `public.reactions(public.recipes)` returns `jsonb {"counts": {<code>: n, …}, "own": <code> | null}`. It is `STABLE SECURITY DEFINER` with an empty `search_path`, and `EXECUTE` is granted to `authenticated` only. For a recipe the caller cannot read (`can_read_recipe`), it returns `NULL`, like `ingredient_count`. The list selects add it to the existing paginated read, so there is no second request.
3. **Read on the page.** `get_recipe` also returns the same object under the key `reactions`, from the same helper. This change is additive.
4. **Write.** The RPC `public.set_recipe_reaction(p_recipe_id uuid, p_reaction text)` takes the caller's target state: a code sets or replaces the reaction, and `NULL` removes it.
   - The caller must be an approved user who can read the recipe. Otherwise the call fails with `42501`, and a recipe that cannot be read is reported like an unknown one.
   - An unknown code fails with `22023`.
   - Setting a reaction uses `INSERT … ON CONFLICT (user_id, recipe_id) DO UPDATE`, and removing one uses `DELETE`.
   - The RPC returns the recipe's new summary in the shape of item 2.
   - Because the client sends a target state rather than a toggle, repeated or concurrent calls always leave one row or none.
5. **Privacy.** No function returns user ids or names of reactors. Tests check this.
6. **Client.** The UI updates the summary optimistically while a save is pending. When the save succeeds, the client replaces the summary with the one the server returned, which also brings in reactions other users made meanwhile. When the save fails, the client restores the summary it had before the change.
   - The saved summary replaces only the reads the client held when the user chose. Any read that arrives later wins, whether it is a list re-read or a reopened recipe page.
   - Edge case: a read that arrives while the save is pending, or a list read requested before the choice, also wins once the save settles. Either one may not include the change yet. This is accepted, because the next read corrects it.

## Consequences

- Each listed recipe costs one aggregate subquery on an indexed column. This is acceptable at the app's scale, and a counter column can replace it later without changing the contract.
- When a recipe is unpublished, its reactions stay but become readable only by those who can still read the recipe.
- The `like` code is unrelated to the planned likes in issues #157 and #158.
