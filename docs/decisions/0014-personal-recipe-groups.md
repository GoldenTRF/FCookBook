# ADR 0014 — Personal recipe groups

Date 2026-12-09. Owner decisions of 2026-12-09 for issue #49. Accepted; implemented on branch, unreleased. Verified in isolated PostgreSQL and focused frontend tests; local-stack, browser and visual acceptance pending.

## Context

Users want personal groups for recipes, such as "Любимые" or "Попробую". The first release covers only recipes the user created and only through the recipe create/edit form. Group management (create, rename, delete) is not part of this task. The owner plans two later extensions:

1. Adding any recipe, including someone else's, to one's own groups through a recipe context menu ("three dots" on the card or in the recipe dialog). The recipe is referenced, never copied.
2. Possibly shared groups that several participants can edit.

## Decision

Storage:

- `recipe_groups`: `id uuid`, `owner_id → profiles ON DELETE CASCADE`, `name` (trimmed, 1-30 characters), `position integer` (display order within the owner), `created_at`. A name is unique per owner after trimming and case folding.
- `recipe_group_memberships`: `group_id → recipe_groups ON DELETE CASCADE`, `recipe_id → recipes ON DELETE CASCADE`, `added_by → profiles ON DELETE SET NULL`, `added_at`; primary key `(group_id, recipe_id)`. A membership is a reference: deleting a recipe removes it from every group.
- The schema has no "own recipe only" constraint. That rule of the first release lives in the RPC, so extension 1 removes one check and needs no data migration.

Default groups: every profile receives the groups "Любимые", "Попробую", in this order (amended 2026-12-10, issue #79; originally "На неделю", "Любимые", "Для гостей", "Попробовать"). A trigger on `profiles` seeds new users, and the migration backfills existing profiles. They are ordinary user-owned rows, so future group management can rename or delete them.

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
- Each profile owns two seeded rows (four until the 2026-12-10 amendment). Deleting a user removes their groups and memberships; their recipes stay, as before.
- `save_recipe` now has one more overload to keep compatible until the wrapper can be removed in a later staged change.

## Amendment 2026-12-10 (issue #79)

Owner decision: the default groups become "Любимые" and "Попробую". A new migration redefines `create_default_recipe_groups`, removes every group membership, deletes the groups "На неделю", "Для гостей" and "Попробовать", keeps each existing "Любимые" row at position 0 and adds "Попробую" at position 1. Emptying all groups is acceptable because groups were never released: only the local test database holds memberships, and users cannot create their own groups.

## Amendment 2026-12-10 (issue #91)

Owner decisions: "Мои рецепты" gets a "Группы" multiselect filter (spec `docs/ui-specs/my-recipes-groups-filter.md`).

- No group selected shows all of the user's recipes. Several selected groups show each recipe that is in at least one of them, once (OR).
- An empty result shows the page's usual empty block ("У вас пока нет рецептов" with "Добавить рецепт"); the filter stays visible.
- The selection is stored in the browser (`localStorage`) per user; IDs of groups that no longer exist are dropped.
- Data: the creator listing embeds `recipe_group_memberships(group_id)` in its single paginated read (RLS returns only the caller's memberships), and the page reads the caller's groups once; filtering runs in the browser with no request per toggle. No schema or authorization change.

## Amendment 2026-12-10 (group management)

Owner decisions: users create, rename and delete their own groups, including the defaults "Любимые" and "Попробую". There is no Figma design and no GitHub issue; the acceptance criteria are in [requirements](../requirements.md#recipe-group-management). Adding other users' recipes to groups (extension 1) stays out of scope.

- Limit: at most 20 groups per user, enforced in the database. Names follow the existing rules: trimmed, 1-30 characters, unique per owner ignoring case.
- API: three `SECURITY DEFINER` RPCs for approved callers, `create_recipe_group(p_name)`, `rename_recipe_group(p_group_id, p_name)` and `delete_recipe_group(p_group_id)`. Rename and delete require the caller to own the group, not `can_edit_recipe_group`: future participants of shared groups (extension 2) may change contents but not rename or delete. An unknown group and someone else's group fail with the same error. A new group goes after the user's last one (`max(position) + 1`); positions may have gaps. The limit check and the insert serialize per owner, so parallel creates cannot exceed 20.
- Deleting a group removes its memberships through the existing cascade; recipes stay. A deleted default group is not recreated: seeding runs only when a profile is created.
- Group order is not editable in this version.
- (Replaced 2026-12-27, issue #173: the dialog is removed; groups are managed on the «Группы» pages per [groups-page](../ui-specs/groups-page.md), see the amendment below. The rest of this item describes the removed dialog.) The management dialog «Мои группы» opened only from **Мои рецепты**. It reads the groups with their visible recipe counts when it opens. After it closes with changes, the page re-reads its group list once; the filter already drops deleted group IDs, and the recipe list is not re-read. One change runs at a time, and the dialog cannot be closed while a change is in flight.
- A recipe save that names a group deleted meanwhile (for example in another tab) is rejected by the existing check; the form reports it with its own message instead of the generic save error.

## Amendment 2026-12-27 (issue #173, group colours)

Owner decisions (specs `docs/ui-specs/groups-page.md` UI-017, UI-058, UI-063 and `groups-page-v2.md` UI-018): every group has one of eight colours, the UI tokens `--group-1` … `--group-8`; a new group is yellow 7 unless the user picks another colour, and the owner can change it later. The «Группы» page and the group page read the groups and the recipes of one group.

- Storage: `recipe_groups.color smallint NOT NULL DEFAULT 7 CHECK (color BETWEEN 1 AND 8)` (`recipe_groups_color_check`). Existing groups and the seeded defaults get 7 through the column default; `create_default_recipe_groups` is unchanged.
- API: a new overload `create_recipe_group(p_name, p_color)` with the existing rules plus the colour, returning `id`, `name` and `color`; the previous `create_recipe_group(p_name)` delegates with 7, so the previous frontend keeps working (its result gains `color`). New `set_recipe_group_color(p_group_id, p_color)`: approved owner only, like rename (an unknown and a foreign group fail alike with `P0002`; administrators get no extra rights). An invalid or null colour fails with `22003 Invalid group color`, never with the name error `22023`. Both are `SECURITY DEFINER` and executable only by `authenticated`.
- Reads use the existing policies; no policy or grant changes. One group is a `recipe_groups` row of the caller. The recipes of a group are a paginated `recipes` read with an inner embed of `recipe_group_memberships` filtered by the group, so it returns exactly the group's members the caller can read, also when groups later hold other users' recipes (extension 1).

## Amendment 2026-12-28 (issues #155, #164, #165: other users' recipes, limits, unavailable recipes in groups)

Owner decisions of 2026-12-28. Dialog design #172 (Figma «0.5.0 — Реализация» → «16 · Диалог «Группы рецепта» (Recipe Groups Dialog)»); the group ghost card is a delta of [ADR 0024](0024-unavailable-favourites.md) (Figma «17 · Призрак рецепта в группе (Group Ghost Card)», accepted 2026-12-28). Extension 1 is implemented by this amendment; extension 2 (shared groups, #74) and administrators adding other users' hidden recipes (#199) stay out of scope.

Rules:

- **Extension 1.** An approved user puts into their own groups their own recipes (published or hidden) and other users' **published** recipes. Other users' hidden recipes are refused, administrators included, until #199 (for approved administrators superseded by the amendment of 2026-12-31). Only the caller's groups change (`can_edit_recipe_group`), and a membership gives no right on the recipe.
- **Groups per user: 100** (was 20), in both `create_recipe_group` overloads; locking and errors unchanged.
- **Recipes per group: 50.** The count is the group's memberships whose recipe the group owner can read (`can_read_recipe`), the same number the UI shows everywhere. Only *new* memberships are checked: a group that already holds 50 or more keeps them (no trimming) and accepts no new recipe until it falls below 50; keeping or removing a recipe in a full group always works. Every path that adds a membership enforces it (`save_recipe` and the RPC below), serialized per group so parallel adds cannot exceed it. A call that would add a recipe to any full group changes nothing and fails with a distinct SQLSTATE (`Recipe group is full`), mapped to a typed service error.
- **Unavailable recipes in groups (ghosts),** as ADR 0024 for likes: when a recipe in a user's group becomes unreadable for that user (its author or an administrator hides or deletes it), the membership stays and the group page shows a ghost card from the recipe snapshot («Рецепт удалён или скрыт автором»), not a link, no ⋯ menu. Its only action is «Убрать из группы» with confirmation («Убрать из группы?», «Оставить» / «Убрать»; Figma section «17 · Призрак рецепта в группе (Group Ghost Card)»), followed by the usual success toast «Рецепт убран из группы «<группа>»». A ghost in a group has no ♥. Republishing makes it a normal card again. Ghosts are **not counted** anywhere: not in the limit, not in the folder tile, the group page subtitle, the dialog counter or the form menu. A republished recipe may therefore push a group over 50; it then accepts no new recipes, as above.
- «Мои рецепты» lists only the user's own recipes; its group filter is unchanged and shows no other users' recipes.
- Known gap until #199 (owner, 2026-12-28; closed by the amendment of 2026-12-31): an approved administrator who put another user's published recipe into their group, which its author later hid, still reads it (ADR 0016), so it is a normal card, not a ghost; «Группы…» stays disabled for it and `set_recipe_group_memberships` refuses it, so the administrator cannot remove it and it counts toward 50. #199 closes this.

Data and API:

- New `SECURITY DEFINER` RPC `set_recipe_group_memberships(p_recipe_id, p_group_ids)`: replaces, atomically, the caller's memberships of one recipe in the groups the caller can edit. Allowed for an approved caller when the recipe is the caller's own or is published; a missing recipe and someone else's hidden recipe fail alike (no existence leak); a group the caller cannot edit fails as in `save_recipe`. `save_recipe` keeps its signature and behaviour plus the limit check.
- Ghosts of deleted recipes (owner, 2026-12-28): `recipe_group_memberships.recipe_id` keeps its foreign key and cascade, because the group page and the «Мои рецепты» filter embed `recipes → recipe_group_memberships` through it (previous and current frontend, ADR 0010). Before a recipe is deleted, the memberships in groups owned by anyone other than the deleter move to `recipe_group_ghosts (group_id → recipe_groups ON DELETE CASCADE, recipe_id without a foreign key, added_by, added_at, primary key (group_id, recipe_id))`, RLS on, no policies, no client grants, reached only through the RPCs below; the deleter's own memberships go with the cascade. A ghost of a hidden recipe stays a normal membership (invisible under the membership policy). The snapshot triggers of ADR 0024 also fire when a membership exists in a group owned by someone other than the creator (on hide) or the deleter (on delete). A snapshot is deleted when the last ghost reference to it (a like, a membership of an unreadable recipe or a `recipe_group_ghosts` row) is removed, or when the recipe is republished. Snapshot photo copies are readable by users who own a ghost of that recipe through a like or a group.
- Reads: the existing group recipe read is unchanged (readable members only, membership RLS unchanged, so counts stay "readable only"). New RPC `list_unavailable_group_recipes(p_group_id)` returns the caller's ghosts of one of the caller's groups (memberships of recipes the caller cannot read, and `recipe_group_ghosts` rows) from the snapshots; the service merges them into the group list in the list's order. New RPC `remove_unavailable_group_recipe(p_group_id, p_recipe_id)` removes one ghost (membership or ghost row) and returns the snapshot's photo path when it deleted the snapshot.
- The dialog «Группы рецепта» opens from the recipe ⋯ menu on cards and on the recipe page; it reads the caller's groups with counts and the caller's memberships of the recipe, and saves once through the new RPC. The recipe form group menu shows the same «N/50» and disables a full group that does not hold the recipe.

Tests: role matrix (member, administrator, pending, rejected, blocked, anonymous) × own, other's published, other's hidden recipe; boundaries 100/101 groups and 50/51 recipes, parallel adds, re-saving a recipe already in a full group, a mixed call with one full group; ghost life cycle (hide, delete, hide then delete, republish, removal, last reference — like, membership or ghost row — deletes the snapshot), group and profile deletion remove ghost rows; no function returns or changes other users' groups.

## Amendment 2026-12-31 (issue #199: administrators and other users' hidden recipes)

Owner decisions of 2026-12-27 (made in #177) and 2026-12-31. Supersedes, for approved administrators, the «other users' hidden recipes are refused, administrators included» clause of extension 1 and closes the known gap of 2026-12-28.

Rules:

- An approved administrator puts into their own groups, and removes from them, any recipe they can read (`can_read_recipe`, ADR 0016): own recipes, other users' published recipes and other users' hidden recipes. Regular approved users keep extension 1: own recipes and other users' published recipes only. Only the caller's groups change; administrators still cannot read or change other users' groups.
- `set_recipe_group_memberships` allows the recipe when the caller can read it; a missing recipe and a recipe the caller cannot read still fail alike (`P0002`, no existence leak). Unapproved callers, blocked administrators included, still fail with `42501`.
- Limit: such a recipe is readable by the group owner, so it counts toward the 50 recipes of the group, like every readable member.
- Role loss (owner, 2026-12-31): when the administrator later loses the role or approval and can no longer read the recipe, the membership stays and becomes a group ghost as in the amendment of 2026-12-28 (ghost card «Рецепт удалён или скрыт автором», only «Убрать из группы», not counted anywhere). A ghost needs a recipe snapshot, which until now was written only when a recipe is hidden or deleted; a recipe that was already hidden when the administrator added it had none. Therefore a snapshot is written when a membership of a hidden recipe is created in a group not owned by its creator and no snapshot exists yet. It is written by the `AFTER INSERT` trigger `recipe_group_memberships_snapshot_hidden_recipe` (`snapshot_hidden_recipe_on_group_add`), which covers every insert path; an existing snapshot is kept. Such a snapshot has no photo: the database cannot prove that the current photo of a recipe that was already hidden was ever public, and ADR 0024 never returns a photo that was never public, so the ghost card shows the placeholder. The snapshot life cycle is unchanged: republishing deletes it, and it is deleted with its last ghost reference.
- `set_recipe_group_memberships` inserts the new memberships before it deletes the deselected ones, so moving a hidden recipe between the caller's groups keeps the snapshot made at hide time and its photo copy (ADR 0024).
- Known limitation (architect, 2026-12-31): when an administrator removes another user's hidden recipe from all their groups and that membership was the snapshot's last ghost reference, the snapshot row is deleted, but the RPC returns nothing, so a photo copy already made for it stays in storage unreferenced. No data is exposed (the copy is readable only through a snapshot); cleanup is left to a later storage housekeeping task. The like counterpart of this issue is #245.
- UI: the recipe ⋯ menu enables «Группы…» for an approved administrator on another user's hidden recipe; the `TODO(#199)` is removed.

Tests: role matrix (member, administrator, pending, rejected, blocked member, blocked administrator, anonymous) × own, other's published, other's hidden recipe, for adding and removing; the limit counts the administrator's hidden foreign member; an already hidden recipe added by an administrator gets a snapshot; after demotion it is listed as a ghost, not counted, removable, and its snapshot goes with the last reference; republishing and deletion behave as in the amendment of 2026-12-28.
