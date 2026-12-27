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
