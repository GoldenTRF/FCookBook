# ADR 0014 — Personal recipe groups

Date 2026-12-09. Owner decisions of 2026-12-09 for issue #49. Accepted; implemented on branch, unreleased. Verified in isolated PostgreSQL and focused frontend tests; local-stack, browser and visual acceptance pending.

## Context

Users want personal groups for recipes, such as "На неделю" or "Любимые". The first release covers only recipes the user created and only through the recipe create/edit form. Group management (create, rename, delete) is not part of this task. The owner plans two later extensions:

1. Adding any recipe, including someone else's, to one's own groups through a recipe context menu ("three dots" on the card or in the recipe dialog). The recipe is referenced, never copied.
2. Possibly shared groups that several participants can edit.

## Decision

Storage:

- `recipe_groups`: `id uuid`, `owner_id → profiles ON DELETE CASCADE`, `name` (trimmed, 1-30 characters), `position integer` (display order within the owner), `created_at`. A name is unique per owner after trimming and case folding.
- `recipe_group_memberships`: `group_id → recipe_groups ON DELETE CASCADE`, `recipe_id → recipes ON DELETE CASCADE`, `added_by → profiles ON DELETE SET NULL`, `added_at`; primary key `(group_id, recipe_id)`. A membership is a reference: deleting a recipe removes it from every group.
- The schema has no "own recipe only" constraint. That rule of the first release lives in the RPC, so extension 1 removes one check and needs no data migration.

Default groups: every profile receives the groups "На неделю", "Любимые", "Для гостей", "Попробовать", in this order. A trigger on `profiles` seeds new users, and the migration backfills existing profiles. They are ordinary user-owned rows, so future group management can rename or delete them.

Authorization (enforced in the database; the UI only controls presentation):

- One helper, `can_edit_recipe_group(group_id)`, decides whether the caller may change a group's contents. It currently means an approved caller who owns the group. Extension 2 adds a participant table and extends only this helper.
- RLS allows approved users to select only their own groups and the memberships of those groups. There are no direct table writes; all changes go through `SECURITY DEFINER` RPCs.
- Administrators have no extra rights over groups. An administrator who edits someone else's recipe neither sees nor changes anyone's groups.

API:

- `save_recipe` gains an optional group list in a new overload. The previous signature remains as a wrapper for old clients during the release window (ADR 0010). `NULL` means "leave memberships unchanged"; an array replaces the caller's memberships for that recipe atomically with the recipe save. A non-null list is accepted only when the caller created the recipe and may edit every listed group. Memberships in groups the caller cannot edit are never changed.
- `get_recipe` returns `groups`: the caller's groups that contain the recipe, ordered by `position`.
- A list of the caller's groups is read directly under RLS for the form selector.

Presentation: the "Группы" block in the form and in the recipe detail is shown only for a new recipe or a recipe the viewer created. Someone else's recipe never shows group controls in those places; extension 1 uses the context menu instead.

## Consequences

- The group model, its authorization helper and the reference semantics already fit both extensions.
- Each profile owns four seeded rows. Deleting a user removes their groups and memberships; their recipes stay, as before.
- `save_recipe` now has one more overload to keep compatible until the wrapper can be removed in a later staged change.
