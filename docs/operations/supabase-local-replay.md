# Local Supabase replay

The owner confirmed the Auth/profile baseline replay in the disposable PostgreSQL suite with two passing checks. The owner also started the full Supabase stack from an isolated workspace using CLI 3.5.0. The architect verified the migration history and ran a local Auth API smoke check. The [verification record](../verification/supabase-local-replay-2026-12-07.md) describes successful signup and the recipe-grant discrepancy. Save any status output privately because it includes local keys.

From the FCookBook repository root in zsh, create a temporary workspace and copy the four migrations.

```zsh
FCOOKBOOK_REPLAY_DIR="$(mktemp -d "${TMPDIR:-/tmp}/fcookbook-supabase-replay-XXXXXXXX")"
npx --yes supabase@3.5.0 init --workdir "$FCOOKBOOK_REPLAY_DIR" --agent no
mkdir -p "$FCOOKBOOK_REPLAY_DIR/supabase/migrations"
cp supabase/migrations/20261204000000_auth_profiles_baseline.sql \
   supabase/migrations/20261204000100_recipes.sql \
   supabase/migrations/20261204000200_recipe_ingredients.sql \
   supabase/migrations/20261207000000_align_recipe_api_grants.sql \
   "$FCOOKBOOK_REPLAY_DIR/supabase/migrations/"
printf 'Local replay directory: %s\n' "$FCOOKBOOK_REPLAY_DIR"
```

Start the stack in the same terminal. Initial startup may pull Docker images. If startup reports occupied ports, report the error and retain the other local stack.

```zsh
npx --yes supabase@3.5.0 start --workdir "$FCOOKBOOK_REPLAY_DIR"
```

Expected result is a healthy local stack after applying the four migrations in timestamp order. Report success and the temporary directory path, or the relevant error with credentials removed. Keep the stack running for local Auth, least-privilege and migration-history checks. The temporary workspace contains its own CLI configuration and uses no hosted project link.

The local Auth API check used a synthetic account to verify pending profile creation and metadata isolation. The owner then applied the ACL migration to the running stack and MCP/API-side catalog comparison confirmed local and production schema parity for the application objects covered by the manifest. The PostgreSQL fixture remains useful for checking approved-member writes and Auth deletion.

See the [Supabase CLI local development guide](https://supabase.com/docs/guides/local-development/cli/getting-started).

CI runs every isolated PostgreSQL suite through `tests/recipes-db/run-all.mjs` (issue #215): the baseline suite first, then the recipe suites in the order of its list. "CI runs it after …" in the sections below refers to that list. Add a new suite runner to `run-all.mjs`, not to `verify.yml`. The same command runs them all locally; the baseline suite accepts only the container name `fcookbook-recipes-test-baseline`:

```zsh
node tests/recipes-db/run-all.mjs --container fcookbook-recipes-test-baseline
```

## Recipe-owned ingredients

Run these commands from the FCookBook repository root. To keep the test accounts and recipes in your existing isolated stack, set `FCOOKBOOK_REPLAY_DIR` to its original local project directory. Copy the current migration chain and apply only the pending versions.

```zsh
: "${FCOOKBOOK_REPLAY_DIR:?Set this to your existing local Supabase project directory}"
cp supabase/migrations/*.sql "$FCOOKBOOK_REPLAY_DIR/supabase/migrations/"
npx --yes supabase@3.5.0 migration list --workdir "$FCOOKBOOK_REPLAY_DIR"
```

Confirm the target is `local stack (127.0.0.1:54322)` for the existing Docker setup. Then apply the pending migrations and verify the list again.

```zsh
npx --yes supabase@3.5.0 migration up --workdir "$FCOOKBOOK_REPLAY_DIR"
npx --yes supabase@3.5.0 migration list --workdir "$FCOOKBOOK_REPLAY_DIR"
```

Expect versions `20261208100000` and `20261208110000` in both columns. A stack with the first version already applied runs only the cleanup. To start with an empty local database, use the temporary-workspace initialization above, copy `supabase/migrations/*.sql` into it and run `start` with its `--workdir`. The stack applies the full chain when it starts. See the [Supabase CLI reference](https://supabase.com/docs/reference/cli/introduction).

Use the loopback API URL and local publishable key printed by `supabase start` or `supabase status` for the Vite process. With default ports, the command is as follows.

```zsh
VITE_SUPABASE_URL=http://127.0.0.1:54321 \
VITE_SUPABASE_PUBLISHABLE_KEY='<local publishable key>' npm run dev
```

Sign in with an existing approved test administrator. For a fresh local stack, register a disposable account named `local_recipe_admin` through the app, then run this query in the local Studio SQL Editor. Sign back in after the query returns the disposable account.

```sql
UPDATE public.profiles
SET role = 'admin', status = 'approved'
WHERE username = 'local_recipe_admin' AND role = 'member' AND status = 'pending'
RETURNING username, role, status;
```

1. Open **Добавить рецепт** from the administrator menu on desktop and in the mobile drawer. Add a category, enter `Картошка` in **Название ингредиента** and add it to the draft. Save the recipe.
2. Create a second recipe with the same ingredient name. Reopen both details and check their ingredient names and order. Open and save an existing migrated recipe to verify that its ingredient IDs remain usable after reload.
3. Confirm independent IDs and separate default fields in local Studio. Substitute the exact titles of the two test recipes if they differ from the example.

```sql
SELECT r.title, i.id, i.name, i.quantity, i.unit, i.ordinal
FROM public.recipe_ingredients i
JOIN public.recipes r ON r.id = i.recipe_id
WHERE r.title IN ('Ingredient test A', 'Ingredient test B')
ORDER BY r.title, i.ordinal;
```

Expect different ingredient IDs, `quantity = 1` and `unit = 'ч\л'` for the two test rows. Removing the ingredient from one recipe, while retaining at least one ingredient there, should leave the other recipe's row intact. In Studio, confirm the two `legacy_recipe_ingredient_*` tables and the `ingredients` view are gone. The administration menu should no longer offer a global ingredient page.

The storage migration initially produced two expected failures on the previous schema. Existing recipe data lacked separate quantity and unit, and an explicit quantity/unit save was rejected. Before cleanup, its test failed on the three remaining catalog relations. With both migrations present, all five checks passed with `BASELINE_TEST_CONTAINER=fcookbook-recipes-test-baseline node --test tests/supabase-baseline/auth-profiles.integration.mjs`.

The editor test initially failed because typing requested the shared catalog. Five navigation and return-path checks failed because the old catalog was still accessible. The combined targeted run passed all 184 tests with `npx --no-install vitest run tests/adminIngredients.test.tsx tests/recipeService.test.ts tests/router.test.tsx tests/redirect.test.ts tests/navigation.test.tsx tests/recipeEditor.test.tsx tests/App.test.tsx tests/recipePages.test.tsx tests/adminUsers.test.tsx`. The real localhost browser flow and owner-run `npm test`, `npm run lint` and `npm run build` remain pending.

## Character text limits

Migration `20261209100000_count_text_limits_in_characters` counts recipe text limits in characters. It rewrites no data and adds no `NOT VALID` constraint. The validated table checks are a title of 1–100 characters, a description of up to 1000 and an ingredient name of 1–30. Every existing row satisfies them, because a character count never exceeds the old byte count. `save_recipe`, the only write path, enforces the product limits: title 1–50, description up to 1000, ingredient name 1–30 and link label up to 30. The 100-character title bound is a safety limit only, so deleting the author of a recipe with a longer legacy title still succeeds and clears `created_by`.

Before applying it to an existing stack, list the rows over the new limits with this read-only query in local Studio. Only titles and labels can appear. Such a recipe stays readable, and deleting its author is unaffected. Saving it through the form is blocked until the title and label are shortened.

```sql
SELECT 'recipes.title' AS field, r.id::text AS row_ref, char_length(r.title) AS chars, 50 AS max_chars
FROM public.recipes r WHERE char_length(r.title) > 50
UNION ALL SELECT 'recipes.description', r.id::text, char_length(r.description), 1000
FROM public.recipes r WHERE char_length(r.description) > 1000
UNION ALL SELECT 'recipe_ingredients.name', i.recipe_id::text || '/' || i.id::text, char_length(i.name), 30
FROM public.recipe_ingredients i WHERE char_length(i.name) > 30
UNION ALL SELECT 'recipe_links.label', l.recipe_id::text || '/' || l.ordinal::text, char_length(l.label), 30
FROM public.recipe_links l WHERE char_length(l.label) > 30
ORDER BY 1, 2;
```

Copy the migrations and apply the pending version with the same `cp`, `migration up` and `migration list` commands as in the section above. Expect `20261209100000` in both columns. In the app, a title of 50 Cyrillic characters, a description of 1000 characters, and an ingredient name and link label of 30 Cyrillic characters each save. One more character in any of them is rejected.

Against the unchanged schema the isolated baseline suite had 5 passing checks and 1 failure (`22023 Invalid recipe text`). The suite was then extended with author deletion for an over-limit recipe and the 100-character table bound. On 2026-12-09, in fresh isolated `postgres:17-alpine` containers, `BASELINE_TEST_CONTAINER=fcookbook-recipes-test-baseline node --test tests/supabase-baseline/auth-profiles.integration.mjs` gave 5 passing checks and 1 failure with the earlier `NOT VALID` 50-character title check (author deletion rejected by `recipes_title_check`), and 6 passing checks with the current migration. Local stack replay and staging application remain pending.

## Personal recipe groups

Migration `20261209140000_recipe_groups` ([ADR 0014](../decisions/0014-personal-recipe-groups.md)) adds `recipe_groups` and `recipe_group_memberships`, seeds the groups "На неделю", "Любимые", "Для гостей" and "Попробовать" for every existing profile and, through an `AFTER INSERT` trigger on `public.profiles`, for every new one. It adds the overload `save_recipe(..., p_group_ids uuid[])` and the field `groups` of `get_recipe`. The previous six-argument `save_recipe` becomes a wrapper that never changes groups, so the previous frontend keeps working. No existing row is rewritten.

Verify it in a disposable container (no network, guarded name) before applying it to a stack:

```zsh
docker run --detach --rm --name fcookbook-recipes-test-groups --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-groups pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-groups.mjs --container fcookbook-recipes-test-groups
docker stop fcookbook-recipes-test-groups
```

Migration `20261210090000_change_default_recipe_groups` (issue #79) replaces the defaults with "Любимые" (position 0) and "Попробую" (position 1). It redefines `create_default_recipe_groups` with the same signature and privileges, so the trigger seeds new profiles with the two groups. For existing profiles it deletes every row of `recipe_group_memberships` and the groups "На неделю", "Для гостей" and "Попробовать", moves the existing "Любимые" row (same id) to position 0 and adds "Попробую". A profile without "Любимые" gets both groups. Recipes are not changed. The migration takes an `EXCLUSIVE` lock on `profiles`, `recipe_groups` and `recipe_group_memberships` for its short duration; reads continue. The data deletion is intentional: groups were not released yet.

The same runner covers both migrations: it seeds the old four groups with memberships (and a profile without "Любимые") between them and checks the result. Expect 9 passing checks. The baseline suite (`tests/supabase-baseline/README.md`) applies both migrations and expects 7 passing checks. Apply them to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section and expect `20261209140000` and `20261210090000` in both columns. After that, every profile has exactly the two groups and no group has members:

```sql
SELECT owner_id FROM public.recipe_groups GROUP BY owner_id
HAVING array_agg(name || '@' || position ORDER BY position) <> ARRAY['Любимые@0', 'Попробую@1'];
SELECT count(*) FROM public.recipe_group_memberships;
```

The first query returns no rows and the second returns 0.

## Recipe photos

Migration `20261210120000_recipe_images` ([ADR 0015](../decisions/0015-recipe-photos-storage.md), issue #43) adds the nullable, paired columns `recipes.image_thumb_path` and `recipes.image_full_path` (check `recipes_image_paths_paired`; existing recipes stay without a photo), the private Storage bucket `recipe-images` (2 MB, `image/webp` and `image/jpeg`), the functions `can_edit_recipe(uuid)`, `recipe_image_recipe_id(text)`, `can_delete_recipe_image(text)` and the RPC `set_recipe_image(uuid, text, text)`, three policies on `storage.objects` (`SELECT`, `INSERT`, `DELETE`; no `UPDATE`) and the two path fields of `get_recipe`. `save_recipe` and `delete_recipe` are unchanged, so the previous frontend keeps working.

The isolated suite uses the minimal Storage stand-in at the end of `tests/recipes-db/legacy.sql` (`storage.buckets`, `storage.objects`, `storage.foldername`). Expect 6 passing checks; the groups suite, which replays every later migration, still expects 9. CI (`verify.yml`, `database` job) runs this suite after the groups suite, in the same disposable container.

```zsh
docker run --detach --rm --name fcookbook-recipes-test-images --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-images pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-images.mjs --container fcookbook-recipes-test-images
docker stop fcookbook-recipes-test-images
```

Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261210120000` in both columns, then reload the PostgREST schema cache with `NOTIFY pgrst, 'reload schema';`. The real Storage schema blocks direct SQL deletes from `storage.objects` (`storage.protect_delete`), so file deletion is checked through the Storage API from the app, not in SQL.

## Published and private recipes

Migration `20261210150000_recipe_publication` ([ADR 0016](../decisions/0016-published-and-private-recipes.md), issue #75) adds `recipes.is_published` (every existing recipe becomes published; the column keeps `DEFAULT true`, decision 7), the partial index `recipes_published_list_order`, the helper `can_read_recipe(uuid)` and the RPC `set_recipe_published(uuid, boolean)`. It replaces the read policies of `recipes`, `recipe_category_memberships`, `recipe_links`, `recipe_group_memberships` and the `recipe-images` objects so that a hidden recipe, its child rows and its photo files are readable only by its creator and approved administrators (accepted exception, decision 8: the `recipe-images` select policy is `can_read_recipe(...) OR can_delete_recipe_image(name)`, because Storage deletes only rows the caller can select; photo files of a deleted recipe therefore stay readable for approved users, as before). `get_recipe` returns `null` for an unreadable recipe and adds `is_published`. A new overload `save_recipe(..., p_group_ids uuid[], p_is_published boolean)` saves through the seven-argument function and then stores the status in the same transaction; `NULL` keeps it (a create with `NULL` gets the published default). The new frontend always sends `true` or `false` on create and `NULL` on update.

Compatibility: the previous frontend keeps working. Recipes it creates through the six- and seven-argument `save_recipe` in the interval before the new frontend is published are published, as before the release (decision 7). Its "Все рецепты" listing shows only what RLS returns: no hidden recipes exist until the new frontend creates or withdraws one, after which the old listing also shows the caller's own hidden recipes (and all hidden recipes to administrators) until it is replaced.

```zsh
docker run --detach --rm --name fcookbook-recipes-test-publication --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-publication pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-publication.mjs --container fcookbook-recipes-test-publication
docker stop fcookbook-recipes-test-publication
```

Expect 7 passing checks; in the same container the baseline (7), recipes (38), groups (9) and images (6) suites still pass. CI runs it after the images suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261210150000` in both columns, then run `NOTIFY pgrst, 'reload schema';`. After that `SELECT count(*) FROM public.recipes WHERE NOT is_published;` returns 0 until someone creates a hidden recipe.

## Recipe group management

Migration `20261210180000_recipe_group_management` ([ADR 0014, amendment "group management"](../decisions/0014-personal-recipe-groups.md#amendment-2026-12-10-group-management)) adds the RPCs `create_recipe_group(text)`, `rename_recipe_group(uuid, text)` and `delete_recipe_group(uuid)`: `SECURITY DEFINER`, executable only by `authenticated`, for approved callers who own the group (administrators get no extra rights). A name is trimmed with `recipe_trim`, 1-30 characters (`22023 Invalid group name`) and unique per owner ignoring case (`23505`); the 21st group fails with `54000 Recipe group limit reached`; an unknown or foreign group fails with `P0002 Recipe group not found`. Creates of one owner serialize on the owner's `profiles` row (`FOR NO KEY UPDATE`). No table, policy or existing row changes, so the previous frontend keeps working.

```zsh
docker run --detach --rm --name fcookbook-recipes-test-group-management --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-group-management pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-group-management.mjs --container fcookbook-recipes-test-group-management
docker stop fcookbook-recipes-test-group-management
```

Expect 9 passing checks; in the same container the groups (9) and publication (7) suites still pass. CI runs it after the publication suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261210180000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe dish types

Migration `20261211100000_recipe_dish_types` (issue #78) replaces the rows of `recipe_categories` with the eight dish types, in display order: `main-course` "Основное блюдо", `first-course` "Суп", `salad` "Салат", `side-dish` "Гарнир", `appetizer` "Закуска", `dessert` "Десерт", `baking` "Выпечка", `drink` "Напиток" (`sort_order` 0..7). It deletes `breakfast`, `lunch`, `dinner` and `snack` with their memberships and gives `main-course` to every recipe left without a category; recipes, table, column and RPC names, policies and grants do not change. Both tables are locked in `SHARE ROW EXCLUSIVE` mode for the transaction, so concurrent saves wait. Compatibility: the previous frontend lists the new types but its client validation rejects `salad`, `side-dish` and `baking` (category error under the field) until the new frontend is published; saves with the remaining types keep working.

```sh
node tests/recipes-db/run-dish-types.mjs --container fcookbook-recipes-test-dish-types
```

Expect 11 passing checks. CI runs it after the group management suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261211100000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe redesign schema

Migration `20261223100000_recipe_redesign_schema` (issue #130) adds the 0.5.0 database objects without any function, policy or existing grant change and without rewriting data. `recipes` gets nullable `cooking_time_minutes integer`, `servings integer` and `difficulty public.recipe_difficulty` (enum `easy`, `medium`, `hard`). `recipe_ingredients` gets `note text NOT NULL DEFAULT ''` (0-50 characters), `is_optional` and `is_to_taste` (`boolean NOT NULL DEFAULT false`) and `group_id` (`ON DELETE CASCADE`, indexed); `quantity` and `unit` become nullable, and `recipe_ingredients_to_taste_check` requires both to be `NULL` when `is_to_taste`. New tables `recipe_ingredient_groups` (name 0-50), `recipe_steps` (title 0-50, body 0-150) and `recipe_favorites` (primary key `user_id, recipe_id`, index on `recipe_id`) cascade from their recipe (favourites also from the profile), have RLS enabled without policies, and all privileges are revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`, including those hosted Supabase default privileges grant to new tables. Text limits are replaced under their existing names: `recipes_title_check` 1-100 -> 1-50, `recipe_ingredients_name_check` and `recipe_groups_name_check` 1-30 -> 1-50; all keep the `recipe_trim` rule and count characters. `save_recipe`, `create_recipe_group`, `rename_recipe_group` and the client keep 30 and 50, so the previous frontend keeps working.

Before applying it to staging or production the owner runs the read-only check `SELECT count(*) FROM public.recipes WHERE char_length(title) > 50;`; the migration validates the tightened title check and fails on such rows, which are never rewritten. If the count is not `0`, the migration is not applied until the owner decides.

```sh
node tests/recipes-db/run-recipe-schema.mjs --container fcookbook-recipes-test-recipe-schema
```

Expect 16 passing checks. The suite applies the migration on top of existing recipes and ingredients and simulates the Supabase default privileges first. CI runs it after the dish types suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261223100000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe ingredient count

Migration `20261224100000_recipe_ingredient_count` (issue #138) adds `public.ingredient_count(public.recipes) RETURNS integer`, which PostgREST exposes as the computed field `recipes.ingredient_count`. The list select reads it on the same request as each page, so there is no second call. It is `STABLE`, `SECURITY DEFINER` with `search_path = ''`, and executable only by `authenticated`: execute is revoked from `PUBLIC`, `anon` and `service_role`, which also removes the grants that hosted default privileges give new functions. For a recipe the caller can read (`can_read_recipe`: approved caller; a hidden recipe only for its creator or an approved administrator) it returns the number of the recipe's `recipe_ingredients` rows, with 0 included and grouped ingredients counted. For any other recipe it returns `NULL`, so a direct call with a row built by the caller reveals nothing. `recipe_ingredients` stays unreadable for clients. No table, policy, grant or other function changes and no data changes, so the previous frontend keeps working.

Rollout order: the frontend of issue #138 selects `ingredient_count` (and the #130 card columns) in both recipe lists, and without the field both lists show the read error. No manual step is needed: `staging-migrations.yml` applies the migration to staging on the push to master, and the release `deploy.yml` promotes verified migrations to production before it deploys the frontend. The manual `NOTIFY pgrst` is only for the local stack.

```sh
docker run --detach --rm --name fcookbook-recipes-test-ingredient-count --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-ingredient-count pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-ingredient-count.mjs --container fcookbook-recipes-test-ingredient-count
docker stop fcookbook-recipes-test-ingredient-count
```

Expect 7 passing checks. In the same container the recipes (38), groups (9), images (6), publication (7), group management (9), dish types (11) and recipe schema (16) suites still pass. The recipe schema suite now snapshots existing functions right after its own migration, so later migrations do not count as changes there. CI runs it after the recipe schema suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261224100000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe card fact defaults

Migration `20261224110000_recipe_card_fact_defaults` (issue #146) makes servings and difficulty always present. It sets `recipes.servings` to 1 and `recipes.difficulty` to `medium` where they are `NULL`, adds `DEFAULT 1` and `DEFAULT 'medium'` and `NOT NULL` to both, and adds `CHECK (servings BETWEEN 1 AND 100)` and `CHECK (cooking_time_minutes BETWEEN 1 AND 10080)`. `cooking_time_minutes` stays nullable: `NULL` means «not specified». Only `NULL` is backfilled and `updated_at` is not touched. The migration locks `recipes` (`ACCESS EXCLUSIVE`) for its short duration. If an existing row has servings or a cooking time outside these ranges, the migration stops with `Issue #146: N recipe(s) have servings outside 1-100 or cooking_time_minutes outside 1-10080` (SQLSTATE `23514`) and changes nothing. Released clients never write these columns, so such rows are not expected; to check beforehand, count `servings NOT BETWEEN 1 AND 100 OR cooking_time_minutes NOT BETWEEN 1 AND 10080` in `public.recipes`. No function, policy or grant changes. The previous frontend keeps working: `save_recipe` inserts without these columns and gets the defaults, and the previous list reader accepts the non-null values.

Rollout needs no manual step: `staging-migrations.yml` applies the migration to staging on the push to master, and the release `deploy.yml` promotes it to production before it deploys the frontend.

```sh
docker run --detach --rm --name fcookbook-recipes-test-recipe-defaults --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-recipe-defaults pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-recipe-defaults.mjs --container fcookbook-recipes-test-recipe-defaults
docker stop fcookbook-recipes-test-recipe-defaults
```

Expect 9 passing checks. The suite replays every earlier migration, inserts recipes with `NULL`, set and partly set facts, shows that an out-of-range existing value stops the migration without changes, then applies it. In the same container the recipes (38), groups (9), images (6), publication (7), group management (9), dish types (11), recipe schema (16) and ingredient count (7) suites still pass. The recipe schema suite now stops its replay before this migration, because it checks the state that `20261223100000` leaves. CI runs the suite after the ingredient count suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261224110000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe page read

Migration `20261225100000_recipe_page_read` (issue #147) replaces `public.get_recipe(uuid)` with `CREATE OR REPLACE`. The result keeps every previous field and adds `cooking_time_minutes`, `servings`, `difficulty`, `author_username` (the creator's `profiles.username`, `NULL` when `created_by` is `NULL`), `steps` (`id`, `title`, `body`, by `ordinal`) and `ingredient_groups` (`id`, `name`, by `ordinal`). Each ingredient also carries `group_id`, `note`, `is_optional` and `is_to_taste`, and its `quantity` and `unit` may be `NULL`. Authorization is the same: an unapproved or anonymous caller gets `42501`, an unreadable recipe (`can_read_recipe`) returns `NULL`, and `groups` lists only the caller's own groups. The function stays `SECURITY DEFINER` with `search_path = ''`, and `CREATE OR REPLACE` keeps its owner and grants. No table, policy, grant or other function changes and no data changes. The change only adds fields, so the previous frontend keeps working. Its ingredient check rejects `NULL` amounts, but released clients never write them.

Rollout needs no manual step: `staging-migrations.yml` applies the migration to staging on the push to master, and the release `deploy.yml` promotes it to production before it deploys the frontend.

```sh
docker run --detach --rm --name fcookbook-recipes-test-recipe-page-read --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-recipe-page-read pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-recipe-page-read.mjs --container fcookbook-recipes-test-recipe-page-read
docker stop fcookbook-recipes-test-recipe-page-read
```

Expect 9 passing checks. The suite replays every earlier migration and inserts recipes before it applies this one: a recipe with every page field (rows stored out of `ordinal` order), a hidden recipe, a recipe whose creator was deleted and a pre-0.5.0 recipe. It checks the exact key set, the order, the defaults, own-groups-only, the role matrix (creator, other member, administrator, anonymous, pending, rejected, blocked) and that nothing but the function body changed. The ingredient count and card fact defaults suites now stop their replay before this migration, because their "nothing else changed" snapshots cover every function. In the same container the baseline (7), recipes (38), groups (9), images (6), publication (7), group management (9), dish types (11), recipe schema (16), ingredient count (7) and card fact defaults (9) suites still pass. CI runs the suite after the card fact defaults suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261225100000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe reactions

Migration `20261227100000_recipe_reactions` (issue #179, [ADR 0022](../decisions/0022-recipe-reactions.md)) adds the table `public.recipe_reactions (user_id, recipe_id, reaction, created_at, updated_at)` with the primary key `(user_id, recipe_id)`, an index on `recipe_id`, foreign keys to `profiles` and `recipes` that cascade on delete and a CHECK on the codes `like`, `dislike`, `love`, `skull`, `star`. Row-level security is on and every table privilege is revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`; there are no policies. It adds the internal helper `public.recipe_reaction_summary(uuid)` (no client execute), which returns `{"counts": {all five codes}, "own": <code> | null}`; the computed field `public.reactions(public.recipes)` (`STABLE SECURITY DEFINER`, empty `search_path`, execute for `authenticated` only), which returns that summary or `NULL` when `can_read_recipe` is false; and `public.set_recipe_reaction(p_recipe_id uuid, p_reaction text) RETURNS jsonb` (execute for `authenticated` only). The RPC fails with `42501` for an unapproved caller or a recipe the caller cannot read (unknown recipes look the same) and with `22023` for an unknown code; a code upserts the caller's row (`ON CONFLICT ... DO UPDATE`, `updated_at` refreshed), `NULL` deletes it, and it returns the new summary. `get_recipe` is replaced with `CREATE OR REPLACE` and also returns `reactions`; its authorization, owner and grants stay the same. No other table, policy, grant or function changes and no data changes. The changes only add objects and a key, so the previous frontend keeps working.

Rollout needs no manual step: `staging-migrations.yml` applies the migration to staging on the push to master, and the release `deploy.yml` promotes it to production before it deploys the frontend. The new frontend selects `reactions` in both recipe lists, so it must not run against a database without this migration.

```sh
docker run --detach --rm --name fcookbook-recipes-test-reactions --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-reactions pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-reactions.mjs --container fcookbook-recipes-test-reactions
docker stop fcookbook-recipes-test-reactions
```

Expect 17 passing checks: table shape and privileges, function attributes and grants, no direct table access for `authenticated` or `anon`, set/replace/remove/repeated remove, every code and unknown codes, own and other published recipes, hidden recipes (creator, administrator, other member), anonymous/pending/rejected/blocked callers, counts across users with the caller's own reaction, empty summaries, `NULL` for unreadable recipes, no reactor ids or usernames in any result, the `get_recipe` key set and security attributes, cascades from recipes and profiles, two parallel calls of one user leaving one row, and that nothing else changed. The recipe page read suite now stops its replay before this migration, because it checks the exact `get_recipe` key set and a snapshot of every other function. In the same container the recipes (38), groups (9), images (6), publication (7), group management (9), dish types (11), recipe schema (16), ingredient count (7), card fact defaults (9) and recipe page read (9) suites still pass. Its own replay stops before `20261227120000_recipe_group_colors` (issue #173), so its "nothing else changed" snapshot does not catch that migration. CI runs the suite after the recipe page read suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261227100000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe group colours

Migration `20261227120000_recipe_group_colors` (issue #173, [ADR 0014, amendment "group colours"](../decisions/0014-personal-recipe-groups.md#amendment-2026-12-27-issue-173-group-colours)) adds `recipe_groups.color smallint NOT NULL DEFAULT 7` with `recipe_groups_color_check` (1-8). The constant default adds the column without rewriting the table; existing groups and the defaults seeded later become 7. It adds the overload `create_recipe_group(text, integer)` (result `id`, `name`, `color`; invalid or null colour `22003 Invalid group color`; the other rules and errors as before) and `set_recipe_group_color(uuid, integer)` (approved owner only; `42501` for callers without an approved profile, `P0002` for an unknown or foreign group, `22003` for an invalid colour). Both are `SECURITY DEFINER` with `search_path = ''` and executable only by `authenticated`. `create_recipe_group(text)` keeps its signature and grants and delegates with 7, so its result gains `color`. No policy, grant or data change beyond the new column.

Compatibility: the previous frontend calls `create_recipe_group` with only `p_name`, which PostgREST resolves to the one-argument function (`p_color` has no default, so there is no ambiguity); it ignores the extra `color` key and the new column. The new frontend needs this migration first, which the release order guarantees (staging on the push to master, production before the frontend in `deploy.yml`).

```sh
docker run --detach --rm --name fcookbook-recipes-test-group-colors --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-group-colors pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-group-colors.mjs --container fcookbook-recipes-test-group-colors
docker stop fcookbook-recipes-test-group-colors
```

Expect 6 passing checks. The suite replays the earlier migrations, creates a group before applying this one, and covers the upgrade to 7, the CHECK bounds 1 and 8 (0, 9, -1 and `NULL` rejected), both create signatures, the colour change and its denials for every account state, and the read of one group's recipes (owner only; hidden recipes of others excluded). The group management suite now expects `color` in the create result, and the recipe page read suite stops its replay before this migration, because it asserts that nothing but `get_recipe` changes. In the same container, after the baseline (7), the recipes (38), groups (9), images (6), publication (7), group management (9), dish types (11), recipe schema (16), ingredient count (7), card fact defaults (9) and recipe page read (9) suites pass. CI runs this suite last in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261227120000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

## Recipe favourites

Migration `20261228100000_recipe_favorites` (issue #158, [ADR 0023](../decisions/0023-recipe-favourites.md)) makes the existing `public.recipe_favorites (user_id, recipe_id, created_at)` (migration `20261223100000`, RLS on, no policies, no client privileges, both foreign keys cascading) usable without granting anything on the table. It adds the computed field `public.favorited_at(public.recipes) RETURNS timestamptz` (`STABLE SECURITY DEFINER`, empty `search_path`, execute for `authenticated` only), which returns the caller's own like date or `NULL` and never another user's; `public.set_recipe_favorite(p_recipe_id uuid, p_favorite boolean) RETURNS boolean` (execute for `authenticated` only), which fails with `42501` for an unapproved caller or a recipe the caller cannot read (unknown recipes look the same) and with `22023` for a `NULL` state, share-locks the recipe row, then inserts (`ON CONFLICT DO NOTHING`, an existing like keeps its date) or deletes the caller's row and returns the stored state; and the trigger `recipes_reset_favorites_on_hide` on `public.recipes` (`AFTER UPDATE OF is_published`, only published → hidden) with the definer function `public.reset_recipe_favorites_on_hide()` (no client execute), which deletes every like on the recipe except the creator's and those of users who are approved administrators at that moment. `get_recipe` is replaced with `CREATE OR REPLACE` and also returns `favorited_at`; its authorization, owner and grants stay the same. No other table, policy, grant, trigger or function changes and no data changes.

Compatibility: the previous frontend does not select `favorited_at` and ignores the extra `get_recipe` key, so it keeps working. The new frontend selects `favorited_at` in every recipe list and requires the `get_recipe` key, so it must not run against a database without this migration; the release order guarantees that (staging on the push to master, production before the frontend in `deploy.yml`). No manual step.

```sh
docker run --detach --rm --name fcookbook-recipes-test-favorites --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-favorites pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-favorites.mjs --container fcookbook-recipes-test-favorites
docker stop fcookbook-recipes-test-favorites
```

Expect 16 passing checks: function attributes, grants and the trigger definition; no direct table access for `authenticated` or `anon`; add/remove by target state with repeats keeping one row and its date and a `NULL` state rejected; the role matrix (members on their own published and hidden and on others' published recipes, administrators also on hidden recipes; pending, rejected, blocked member, blocked administrator and anonymous denied even on their own recipe; unknown and hidden-foreign recipes denied alike); `favorited_at` returning only the caller's own like in the field, a built row and `get_recipe`; the «Избранное» read (own readable likes only, newest first, ties by id); the `get_recipe` key set and security attributes; the reset on hiding through `set_recipe_published` and `save_recipe` (creator's and approved administrators' likes kept, a member's and a blocked administrator's deleted, nothing restored on publishing again), an administrator hiding a recipe and a former administrator losing the like; no reset without a published → hidden change; no rights gained by a like; cascades from recipes and profiles; two parallel likes leaving one row; a like waiting for a concurrent hide being denied; and that nothing else changed. CI runs the suite after the group colours suite in the database job of `verify.yml`. Apply it to the local stack with the same `cp`, `migration up` and `migration list` commands as in the first section, expect `20261228100000` in both columns, then run `NOTIFY pgrst, 'reload schema';`.

Migration `20261228120000_favourite_ghosts` (issue #202, [ADR 0024](../decisions/0024-unavailable-favourites.md)) keeps likes on recipes that become hidden or are deleted and stores the last public card as `public.recipe_snapshots` (RLS on, no policies, no client privileges), including `source_thumb_path`, the thumbnail that was public when the snapshot was written and the only file a ghost photo may be copied from (a photo added or replaced while hidden is never offered or attached). It drops the foreign key `recipe_favorites_recipe_id_fkey`, replaces the trigger `recipes_reset_favorites_on_hide` and its function with `recipes_snapshot_on_publication_change` and adds `recipes_snapshot_on_delete` (`BEFORE DELETE` on `recipes`) and `recipe_favorites_drop_snapshot_without_ghosts` (`AFTER DELETE` on `recipe_favorites`). New definer functions for `authenticated`: `list_unavailable_favourites()`, `remove_unavailable_favourite(uuid)`, `recipe_snapshot_pending_image(uuid)`, `set_recipe_snapshot_image(uuid, text)` and the storage helpers `recipe_snapshot_image_recipe_id(text)`, `can_read_recipe_snapshot_image(text)`, `can_delete_recipe_snapshot_image(text)`, used by the new policies `recipe_snapshot_images_select`, `_insert` and `_delete` on `storage.objects`. No data changes.

Compatibility: `set_recipe_favorite`, `set_recipe_published`, `save_recipe`, `delete_recipe` and `get_recipe` keep their signatures and results, so the previous frontend keeps working. With it, users who liked a recipe that is hidden or deleted during the release interval keep the like and get a ghost without a photo once the new frontend is live (the old client does not copy the thumbnail). `tests/recipes-db/favorites.integration.mjs` now replays only up to this migration (the behaviour it replaces is covered by the new suite).

```sh
docker run --detach --rm --name fcookbook-recipes-test-ghosts --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-ghosts pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-favourite-ghosts.mjs --container fcookbook-recipes-test-ghosts
docker stop fcookbook-recipes-test-ghosts
```

Expect 21 passing checks (20 before `20261231110000`, which adds the hide-and-edit case): table and function security (definer, empty `search_path`, execute only for `authenticated`, no client table access, the old reset gone, likes no longer referencing recipes); hide keeps every like and shows a ghost only to likers who cannot read the recipe (not to the creator or an approved administrator; unapproved and anonymous callers denied); hiding through `save_recipe`; no snapshot when only the creator likes it; edits while hidden do not change the snapshot; republishing restores a normal card; deletion leaves a ghost for other likers only; hide then delete keeps the hidden-time snapshot; administrator hide and delete; ghost removal, idempotence and snapshot deletion with the last ghost; profile deletion; the pending-photo check (without a snapshot, a published thumbnail only when a like of a user other than the caller exists, exactly when that caller's delete writes a snapshot) and the attach rules; a photo added while hidden never offered or attached (deleted by the creator or an administrator, including a stale repeated hide); a photo replaced while hidden giving the hide-time copy or the placeholder, never the new photo; the snapshot folder storage policies (an unreferenced copy readable and deletable only by editors while the recipe exists, by any approved user after its deletion; a former ghost owner's cleanup refused while the recipe exists); concurrent removal of the last two ghosts; a hide that waits for a concurrent like; no other function, policy, grant or trigger changed. CI runs the suite after the favourites suite in the database job of `verify.yml`.

## Recipe groups dialog, limits and group ghosts

Migration `20261228140000_recipe_groups_dialog` (issues #155, #164, #165, [ADR 0014, amendment 2026-12-28](../decisions/0014-personal-recipe-groups.md#amendment-2026-12-28-issues-155-164-165-other-users-recipes-limits-unavailable-recipes-in-groups)) raises the group limit to 100 in `create_recipe_group(text, integer)` (the one-argument overload delegates), and adds the limit of 50 recipes per group, counted over members the group owner can read (ghosts not counted, groups above 50 keep their recipes), to `save_recipe` (seven-argument definition; the other overloads delegate) and the new RPC. A refused add fails the whole call with SQLSTATE `FC001` `Recipe group is full`; checks of one group serialize on a `FOR NO KEY UPDATE` lock of the group rows in id order. New definer RPCs for `authenticated`: `set_recipe_group_memberships(uuid, uuid[])`, `list_unavailable_group_recipes(uuid)` and `remove_unavailable_group_recipe(uuid, uuid)`; internal helpers without client grants: `recipe_has_ghost_references(uuid)` and `assert_recipe_groups_have_room(uuid, uuid[])`. `recipe_snapshots` gains the nullable `recipe_created_at` (filled for existing snapshots of existing recipes). The hide trigger also snapshots a recipe that is in another user's group (after a `FOR KEY SHARE` lock of those group rows, so a concurrent group deletion cannot leave a snapshot without references), the new trigger `recipe_group_memberships_drop_snapshot_without_ghosts` (`AFTER DELETE` on `recipe_group_memberships`) and the like trigger delete the snapshot with the last ghost reference of either kind, and snapshot photo copies are readable by ghost owners through a group. Memberships still cascade on recipe deletion, but first `snapshot_recipe_on_delete` moves those in groups not owned by the deleter to the new table `recipe_group_ghosts` (group cascade, no recipe foreign key, `added_by` set null, RLS on, no policies, no client grants; trigger `recipe_group_ghosts_drop_snapshot_without_ghosts`), and a snapshot is written or kept when a like or such a ghost row remains; `recipe_snapshot_pending_image` also offers the photo when a group not owned by the caller holds a published recipe; `list_unavailable_group_recipes` and `remove_unavailable_group_recipe` include ghost rows.

Compatibility: no existing RPC changes its signature or result, so the previous frontend keeps working; it only meets the new limits (generic save or create error). `tests/recipes-db/group-management.integration.mjs`, `group-colors.integration.mjs` and `favourite-ghosts.integration.mjs` replay the full chain and expect the 100-group limit; `favourite-ghosts` takes its "no other change" fingerprint around its own migration only.

```sh
docker run --detach --rm --name fcookbook-recipes-test-groups-dialog --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-groups-dialog pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-recipe-groups-dialog.mjs --container fcookbook-recipes-test-groups-dialog
docker stop fcookbook-recipes-test-groups-dialog
```

Expect 26 passing checks (24 before `20261231110000`, which adds the hide-and-edit group ghost case and its rollback when a full own group refuses the save): function security (definer, empty `search_path`, execute only for `authenticated`, internal helpers not executable by clients, the new snapshot column); 100 groups in both create overloads; adding own (published or hidden) and other users' published recipes to the caller's groups with replace semantics that keep dates and other users' memberships; refusals (another user's hidden or a missing recipe alike, administrators included; foreign, unknown, `NULL`, duplicate, null-element and multi-dimensional group lists; unapproved and anonymous callers); 50 recipes per group on `save_recipe` and the RPC (mixed call with one full group changes nothing, keeping and removing always work, an over-full group stays closed until below 50); only readable members counted (a ghost frees a place, a republished recipe may overfill, the owner's own hidden recipe counts); parallel adds serialized; group ghosts after a hide, only for the group owner who cannot read the recipe, newest recipe first, with errors for foreign groups; no snapshot when only the creator's groups hold the recipe and none after republishing; ghost removal and snapshot deletion with the last like or membership; group and profile deletion; snapshot photo access through a group; a hide that waits for a concurrent add; the `recipe_group_ghosts` table security; deletion by the creator or an administrator moving other owners' memberships to ghost rows (dates kept, the deleter's own dropped, no ghost or snapshot when only the deleter's groups hold it); ghost rows and hidden-recipe ghosts in one list, hide then delete keeping the hide snapshot and photo; ghost row removal and snapshot deletion with the last reference (ghost row or like); ghost rows removed by group and profile deletion; the pending photo for a delete when another owner's group holds the recipe; snapshot photo access through a ghost row; a delete that waits for a concurrent add; a hide and a deletion of the only other user's group holding the recipe, in either order, leaving no snapshot; no other function, policy, grant or trigger changed. CI runs the suite after the favourite-ghosts suite in the database job of `verify.yml`.

Migration `20261229100000_recipe_save_v2` (issue #187) adds the wizard save `save_recipe_v2` for `authenticated` and replaces the recipe-wide ingredient name index with `recipe_ingredients_group_name` (unique per recipe and group, ungrouped ingredients forming one group). The old `save_recipe` signatures keep working; an update through them keeps steps, ingredient groups, facts and the group, note and flags of the ingredients it keeps by id. No data is rewritten. Isolated check:

```sh
docker run --detach --rm --name fcookbook-recipes-test-save-v2 --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-save-v2 pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-recipe-save-v2.mjs --container fcookbook-recipes-test-save-v2
docker stop fcookbook-recipes-test-save-v2
```

Expect 8 passing checks: function security and the per-group name index; a full round trip through `get_recipe`; replacement of facts, steps, groups and ingredients on update; names unique per group; every limit and CHECK at its boundary (`22023`); authorization for anonymous, unapproved, other member, creator and administrator callers; the 50-recipe group limit; the old signature keeping wizard data. `tests/recipes-db/run-all.mjs` runs it after the groups-dialog suite.

Migration `20261229120000_wizard_units` (issue #195) rewrites stored legacy ingredient units to the wizard vocabulary (`гр`→`г`, `шт`→`шт.`, `с/л`→`ст. л.`, `ч/л`→`ч. л.`, `щип`→`щепотка`, with case, slash/backslash, dot and space variants) and sets the `unit` column default to `ч. л.`. `кг`, `мл`, `л`, wizard values, unknown units and `NULL` stay. This is a permanent data rewrite (owner decision 2026-12-29); a re-run changes nothing. Isolated check:

```sh
docker run --detach --rm --name fcookbook-recipes-test-units --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-units pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-wizard-units.mjs --container fcookbook-recipes-test-units
docker stop fcookbook-recipes-test-units
```

Expect 4 passing checks: every legacy unit and spelling variant mapped (the migration applied twice); `кг`, `мл`, `л`, wizard and unknown units unchanged; a «по вкусу» ingredient keeping `NULL` with every unit still trimmed and non-empty; the new column default. `tests/recipes-db/run-all.mjs` runs it after the save-v2 suite.

Migration `20261229130000_drop_save_recipe` (issue #197, owner decision 2026-12-29) drops all four old `save_recipe` overloads; the client saves only through `save_recipe_v2`, whose internal helpers stay. It repeats the unit rewrite of `20261229120000_wizard_units` for `ч\л` rows the old function stored in between; a re-run changes nothing. Compatibility: not compatible with the previous frontend. Its recipe create and edit form fails to save between this migration and the publication of the new frontend in the same release (#195 and #197 ship together). Suites that test `save_recipe` signatures at their own migration (`groups`, `publication`, `images`) stop before this migration; the others save through `saveV2` in `tests/recipes-db/support.mjs`. Isolated check:

```sh
docker run --detach --rm --name fcookbook-recipes-test-drop-save --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-drop-save pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-drop-save-recipe.mjs --container fcookbook-recipes-test-drop-save
docker stop fcookbook-recipes-test-drop-save
```

Expect 5 passing checks: no `save_recipe` overload remains; `save_recipe_v2` keeps its `authenticated`-only grant and its helpers stay internal; an approved member saves through it; a `ч\л` unit stored by the old function after `20261229120000` becomes `ч. л.`; other legacy units are mapped again while `мл`, unknown units, wizard units and `NULL` stay (the migration applied twice). `tests/recipes-db/run-all.mjs` runs it after the wizard units suite.

Migration `20261231100000_admin_hidden_recipe_groups` (issue #199, owner decisions 2026-12-27 and 2026-12-31) lets an approved administrator put into and remove from their own groups any recipe they can read, other users' hidden recipes included (`set_recipe_group_memberships` now checks `can_read_recipe`; signature, errors and grants unchanged). The new `AFTER INSERT` trigger `recipe_group_memberships_snapshot_hidden_recipe` writes the snapshot of a hidden recipe that enters a group of a user other than its creator, without a photo source, so the recipe becomes a normal group ghost when the administrator loses the role. Compatible with the previous frontend: it only refuses fewer calls. Isolated check:

```sh
docker run --detach --rm --name fcookbook-recipes-test-admin-hidden --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-admin-hidden pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-admin-hidden-recipe-groups.mjs --container fcookbook-recipes-test-admin-hidden
docker stop fcookbook-recipes-test-admin-hidden
```

Expect 14 passing checks: the setter keeps its grants and the trigger function is internal; adding and removing for member, administrator, pending, rejected, blocked member, blocked administrator and anonymous callers on own, other users' published and hidden recipes; a readable hidden recipe counting toward the 50 and no longer after the role loss; the snapshot written on such an add (none for own or published recipes, an existing one kept); after demotion or blocking the recipe a ghost, removable, the snapshot dropped with the last reference; republishing, hiding again and the author's deletion; no other object changed. `tests/recipes-db/run-all.mjs` runs it after the drop-save suite.

Migration `20261231110000_recipe_save_hide_before_edit` (ADR 0024 decision 5, issue #11) replaces `save_recipe_v2` (same signature, errors, validation order, locks and `authenticated`-only grant). An update with `p_is_published = false` now hides the recipe before it writes the new content, so the snapshot the hide trigger takes holds the card as it was published (title, facts, dish types, ingredient count, photo source) and users with a like or group membership never see the unpublished edits in their ghost. Publishing (`true`) and the status of a create are still set after the content; `NULL` keeps the status. The hide is part of the same transaction, so a failure later in the call rolls it back. Compatible with the previous frontend: same contract, only the snapshot content differs. Isolated check (both suites replay the full chain):

```sh
docker run --detach --rm --name fcookbook-recipes-test-hidesnap --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-hidesnap pg_isready -U postgres -d recipes_test
node tests/recipes-db/run-favourite-ghosts.mjs --container fcookbook-recipes-test-hidesnap
node tests/recipes-db/run-recipe-groups-dialog.mjs --container fcookbook-recipes-test-hidesnap
docker stop fcookbook-recipes-test-hidesnap
```

Expect 21 and 26 passing checks; the hide-and-edit cases in both suites fail against the chain without this migration (the rollback case in the groups suite is a characterization check that passes either way). `tests/recipes-db/run-all.mjs` needs no new runner.
