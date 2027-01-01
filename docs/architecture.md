# Current architecture

This document describes the repository at `master` a7fd42d, package version 0.3.0, as of 2026-12-09. Other information lives elsewhere:

- Status: [roadmap](roadmap.md).
- Risks: [technical debt](technical-debt.md).
- Decisions: [ADRs](decisions/README.md).
- Dated evidence: `docs/verification/` and `docs/operations/`.

## Overview

The project is a single-page React application. A Cloudflare Worker serves it as static assets. Supabase provides Auth, PostgreSQL, RLS, RPC and one Edge Function. There is no separate application server.

**Auth, PostgreSQL RLS, grants and authorized RPC are the security boundary.** Route guards, navigation state and TypeScript types only control what the browser shows.

## Frontend boundaries

`src/main.tsx` nests the providers in this order: StrictMode → ThemeProvider → AuthProvider → App/BrowserRouter. `src/app/router.tsx` combines guards, layouts and pages.

| Area | Responsibility |
| --- | --- |
| `src/lib/supabase.ts` | The single browser SDK client, built from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `src/services/auth.ts` | Username mapping; sign-in, sign-up and sign-out; the user's own profile; complete paginated user listing; the `review_user` RPC |
| `src/services/admin-users.ts` | Calls the server-side account deletion |
| `src/services/update-notifications.ts`, `src/lib/versions.ts` | Account-wide News acknowledgement (`get_update_acknowledgement`, `acknowledge_update`), the deployed version from `/version.json`, and plain `X.Y.Z` comparison ([ADR 0009](decisions/0009-update-notifier.md)) |
| `src/services/recipes.ts`, `src/types/recipes.ts`, `src/lib/recipe-rules.ts` | Recipe contracts, character-limit validation (exported `*_MAX_LENGTH` constants), complete paginated listing, and the `get_recipe` (full recipe page data, issue #147), `save_recipe_v2` (the wizard, the only recipe write: `createFullRecipe`/`updateFullRecipe` with `FullRecipeDraft`, issue #187; the old `save_recipe` was dropped in #197), `delete_recipe`, `set_recipe_published`, `set_recipe_reaction` (issue #179) and `set_recipe_favorite` (issue #158) RPCs; every listing item and the detail carry the caller's `is_favorite`, and `listFavoriteRecipes` reads the readable «Избранное»; `listFavoriteEntries` merges it with the caller's ghost cards (`list_unavailable_favourites`, issue #202, ADR 0024) and `removeUnavailableFavorite` removes a ghost (`remove_unavailable_favourite`). `setRecipePublished` and `deleteRecipe` copy into the snapshot folder of a ghost, as best effort, only the source the database returns from `recipe_snapshot_pending_image` (the photo that was public), then attach it with `set_recipe_snapshot_image`. A save that committed but whose canonical re-read failed is reported separately as `RecipeSavedReadError`. |
| `src/contexts/AuthProvider.tsx`, `AuthContext`, `useAuth` | Session, verified profile, derived access, loading and error state, and request revision protection |
| `src/lib/auth-rules.ts`, `auth-schemas.ts`, `auth-errors.ts` | Shared rules, Zod validation and safe Russian error messages |
| `src/routes/auth-guards.tsx`, `src/lib/redirect.ts` | Route access for display and validated return destinations |
| `src/contexts/ThemeProvider.tsx`, `public/theme-init.js` | Light, dark and system themes; `theme-init.js` applies the theme before React renders |
| `src/layouts`, `src/components/common` | Auth, app and admin layouts; responsive shell and navigation; account controls; the version label |
| `src/components/ui` | Local shadcn components built on Radix; classes are merged with the `cn` package |
| `src/pages/auth` | Login, registration, account status and profile recovery |
| `src/pages/admin/UsersPage.tsx`, `src/components/admin` | User administration and confirmed account deletion |
| `src/pages/recipes`, `src/components/recipes` | Recipe list with cards; the recipe page (detail block, issue #70) with a delete confirmation dialog; the editor dialog with category and ingredient pickers |
| `src/pages/news`, `src/components/news`, `src/content/news.ts` | The News page built from bundled release notes ([ADR 0013](decisions/0013-user-facing-news-and-release-gate.md)) |
| `src/pages/guide`, `src/components/guide`, `src/content/guide.ts` | The static user guide «Инструкция»: a contents block with anchor links and one block per section, in the look of News (`ContentList`, `ContentText` for page links, `content-block.ts` in `src/components/common`). Its text repeats interface labels, so a change to a described screen updates it too, with its screenshots in `src/assets/guide` |
| `src/layouts/UpdateNotifierLayout.tsx`, `NewsIndicatorProvider`, `useNewerDeployment`, `UpdatePrompt` | Unread-News dot and the blocking new-version prompt for approved users ([ADR 0009](decisions/0009-update-notifier.md)) |
| `PlaceholderPage` | Placeholder pages for Random Recipe and the administration overview |

## Authentication and access

**Usernames.** The client trims and lowercases usernames, which must match `[a-z0-9_]{3,24}`. It maps each one to `<username>@fcookbook.invalid`. Registration requires a password of at least eight characters. The app collects no real email address or phone number.

**New profiles.** The registration trigger creates every new profile as a pending member, regardless of what the client sends ([ADR 0002](decisions/0002-username-authentication.md)). The backend does not yet enforce the synthetic-email rule (TD-04).

**AuthProvider:**
- It tracks initialization, profile and operation loading separately and exposes a single `isLoading` flag.
- Request, auth and identity revision counters stop a late result from restoring a session or profile that has since been replaced.
- Auth callbacks are synchronous. Profile requests are deferred past the SDK callback lock, and cleanup unsubscribes and invalidates pending work, including under StrictMode.
- The profile ID must match the authenticated user.
- The approved and admin flags require the current user's profile to be approved; the role alone is not enough.
- Profile status is refreshed manually. There is no Realtime synchronization (TD-08).

## Routing

| Access | Routes | Content |
| --- | --- | --- |
| Guest | `/login`, `/register` | Forms |
| Authenticated | `/account/status` | Pending, rejected or blocked state; profile recovery; refresh and logout |
| Approved | `/news`, `/guide`, `/random` | News, the user guide and the Random Recipe placeholder |
| Approved | `/account` | Account page below `lg` (issue #133, `docs/ui-specs/account-page.md`): profile, theme, sign-out, version. While the viewport is 1024 px or wider it renders the full-screen Not found page; unrelated to `/account/status` |
| Approved | `/` | Redirects to `/recipes`, the home page since issue #19 |
| Approved | `/recipes`, `/recipes/:id` | Shared list; `/recipes/:id` is the recipe page, shown instead of the list (issue #70, `docs/ui-specs/recipe-page.md`) |
| Approved | `/recipes/:id/edit` | Editing requires the creator or an approved admin; the edit dialog opens over the recipe page. Creation has no route of its own: the create dialog opens over the current page (see **Добавить рецепт** below) |
| Approved | `/recipes/new`, `/my-recipes/new` | Legacy create URLs: redirect (replace) to `/my-recipes` with the create dialog open |
| Approved | `/my-recipes`, `/my-recipes/:id`, `/my-recipes/:id/edit` | The current user's own recipes (issue #48), with the same recipe page and editor dialogs; back navigation stays in this scope |
| Approved | `/groups`, `/groups/:groupId`, `/groups/:groupId/:recipeId`, `/groups/:groupId/:recipeId/edit` | The current user's recipe groups (issue #173, [groups-page](ui-specs/groups-page.md)): the folder list, one group with its readable recipes, and those recipes with the same recipe page and editor; back navigation stays in the group |
| Approved admin | `/admin` | Overview placeholder |
| Approved admin | `/admin/users` | User administration |
| Any | `*` | Not found |

The guards nest through Outlet: AuthenticatedRoute → ApprovedRoute → AdminRoute. Access that was already verified stays in place while an operation or token refresh is loading.

Return-destination validation accepts known internal paths, including query and hash. It rejects:
- External and protocol-relative URLs
- Backslashes and control characters
- Redirect loops back to the auth pages
- Admin destinations for users without admin rights
- The retired `/admin/ingredients` path

Hosting provides the SPA fallback through `wrangler.json`.

The member navigation appears in the desktop sidebar (`lg` and wider, `DesktopSidebar`, spec `docs/ui-specs/sidebar-desktop.md`, issue #132) and below `lg` in the top bar, the ☰ sheet and the phone bottom bar (issue #133, specs `docs/ui-specs/mobile-top-bar-sheet.md` and `docs/ui-specs/mobile-bottom-bar.md`). `useViewport` picks phone (< 768 px), tablet (768–1023 px) or desktop, and the shell renders only that layout. On phones the sheet opens from the right with «Новости», «Администрирование» and the account link; «Все рецепты», «Мои рецепты» and «Добавить рецепт» are in the bottom bar, shown on `/recipes`, `/my-recipes`, `/news` and `/account`. On tablets the sheet opens from the left with the desktop panel's contents, and the top bar has «+» (except in the admin area). The sticky 56 px top bar replaces the logo with the page `h1` text once the heading scrolls under it. That title is a button: tapping it scrolls back to the page top and moves focus to the `h1`, which every in-shell page makes focusable with `tabindex="-1"` (issue #145, `docs/ui-specs/top-bar-title-scroll.md`). On desktop, «Добавить рецепт» is a primary button above the navigation; the navigation has the group «Рецепты» (Все рецепты, Мои рецепты, Случайный рецепт) at the top and «Новости» and «Администрирование» pinned to the bottom. The items are:

- **Новости** (`/news`): active. A red dot marks it, and the mobile menu button, while the account has not seen News for the current version (issue #19).
- **Инструкция** (`/guide`): active, directly below «Новости» in the sidebar and in both sheets. The phone bottom bar is shown on it with no active tab.
- **Все рецепты** (`/recipes`): active. It is the home page: `/` and the default destination after login redirect here.
- **Мои рецепты** (`/my-recipes`): active. It is current on every `/my-recipes` path.
- **Добавить рецепт**: a button (not a link, never the current page) for every approved user. It opens the create dialog over the current page without changing the URL; `CreateRecipeProvider` in the app shell owns the single dialog (`useCreateRecipe`). Cancel leaves the user where they were; a successful create goes to `/my-recipes` with the success notice, carried once in location state and then cleared.
- **Случайный рецепт** (`/random`): disabled.
- **Администрирование**: shown to approved administrators.

Disabled items are marked `aria-disabled` and skipped in the tab order. On desktop, the account button (avatar, username, «Администратор» for administrators) opens the account menu (`AccountMenu`): the theme radio group «Тема» (the menu stays open on choice), «Выйти» (while signing out the item reads «Выходим…» and the menu cannot close; a failure closes it and shows an error toast) and «Версия <version>». Below `lg`, the sheet's account button is a link to `/account`, which holds the theme radio group, «Выйти» (`Destructive Outline` button; «Выходим…» while pending, an inline `role="alert"` error on failure) and «Версия <version>». `AppVersion` shows the version bundled from `package.json`. It appears below the login button, on the account status page and on `/account`; the desktop menu shows the same value as «Версия <version>».

## Recipes

**Permissions.** Approved users can read all recipes and create new ones. Only the creator or an approved administrator can edit or delete a recipe ([ADR 0007](decisions/0007-recipes-and-author-permissions.md)).

**Data:**
- Categories come from a fixed list.
- Each recipe owns its ingredients, in order, with name, quantity and unit stored separately. The editor submits typed names, and the database fills in the defaults `1` and `ч\л` ([ADR 0011](decisions/0011-recipe-owned-ingredients.md)).
- Links are stored per recipe.
- Deleting an author's profile clears `created_by` and keeps the recipe.

**Personal groups** ([ADR 0014](decisions/0014-personal-recipe-groups.md)). Each user owns groups, seeded with "Любимые" and "Попробую". A group references recipes and never copies them. Only the creator of a recipe can set its groups, through the recipe form. Administrators have no extra rights over groups. `get_recipe` returns only the caller's groups. The groups block in the form and the detail view is shown only for a new recipe or the viewer's own recipe. Users create, rename and delete their own groups (at most 20, defaults included) on the «Группы» pages (`/groups`, `/groups/:groupId`, issue #173; the earlier «Мои группы» dialog on My Recipes is removed), through `create_recipe_group`, `rename_recipe_group`, `set_recipe_group_color` and `delete_recipe_group`. Each group has a stored colour 1–8 (default 7). Adding someone else's recipe to a group is not implemented yet.

**Publication** ([ADR 0016](decisions/0016-published-and-private-recipes.md)). `recipes.is_published` decides whether other approved users can read a recipe. A hidden recipe is readable only by its creator and approved administrators; `public.can_read_recipe(uuid)` is the single check used by the read policies, `get_recipe` (null for an unreadable recipe) and the `recipe-images` read policy. Accepted exception (decision 8): that Storage policy is `can_read_recipe(...) OR can_delete_recipe_image(name)`, because Storage deletes only rows the caller can select, so approved users can still read files left behind by a recipe that no longer exists; photos of existing hidden recipes stay protected. "Все рецепты" (`listRecipes`) reads only published recipes; "Мои рецепты" reads all of the creator's recipes. The column keeps `DEFAULT true` so that the previous frontend's `save_recipe` calls still publish during the release interval (decision 7); the new client always sends the status on create, `false` unless created with `createRecipe(draft, photo, { publish: true })`; the status changes through `set_recipe_published` (`recipeService.setRecipePublished`), with the edit right.

**List and cards.** The list reads `recipes` together with their category memberships and photo paths. It loads bounded pages with an exact count and stable ordering. Each card shows the recipe thumbnail through a signed URL. It falls back to the bundled placeholder photo with its English "Placeholder" overlay when the recipe has no photo, or when signing or loading fails.

**Photos** ([ADR 0015](decisions/0015-recipe-photos-storage.md)). Each recipe has at most one photo. It is stored as a thumbnail and a full image in the private Storage bucket `recipe-images`, and `recipes.image_thumb_path` and `image_full_path` hold the object names. The browser compresses the chosen file (`src/lib/recipe-image-processing.ts`) before anything is saved. `src/services/recipe-images.ts` uploads the files, signs URLs in batches and caches them in memory, and removes replaced or deleted files as best effort. A photo that fails to upload after the recipe was saved is reported as `RecipePhotoSaveError`. The form has a minimal photo field, first in the form, that will be redesigned. The recipe page shows the full image (ADR 0015 amendment). Orphaned files are not cleaned up (TD-15).

## Administration

`/admin/users` shows status tabs with all profile fields, review actions and confirmed deletion. The directory remounts when the signed-in identity changes, ignores obsolete requests and reloads from the server after each change ([ADR 0006](decisions/0006-user-administration-and-deletion.md)).

The `admin-delete-user` Edge Function works in this order:
1. It verifies the caller's token through Auth `getUser`.
2. Through a client scoped to the caller's JWT, and under the existing RLS, it reads the caller's profile, which must be an approved admin, and the target's profile.
3. It deletes the target with `auth.admin.deleteUser(id, false)`. This is the only call that uses the service-role client.

Pending and administrator targets are refused. Errors return safe HTTP responses.

## Database

The migrations in `supabase/migrations` make up the complete application schema ([ADR 0010](decisions/0010-supabase-environments-and-migrations.md)):

| Migration | Content |
| --- | --- |
| `20261204000000_auth_profiles_baseline` | `user_role` and `user_status` enums, `profiles`, the `handle_new_user` trigger, `is_admin`, `is_approved`, `review_user`, and read policies for the user's own profile and for admins |
| `20261204000100_recipes` | Recipes, fixed categories, links, read RLS for approved users, `get_recipe`, `save_recipe`, `delete_recipe` |
| `20261204000200_recipe_ingredients` | Ingredients saved together with the recipe (issue #21) |
| `20261207000000_align_recipe_api_grants` | Aligns grants for the recipe API |
| `20261208090000_describe_recipe_creator` | Adds a column description to `recipes.created_by` |
| `20261208100000_scope_ingredients` | Creates recipe-owned `recipe_ingredients` and migrates existing memberships into it |
| `20261208110000_remove_ingredient_catalog` | Drops the retired catalog, its archive tables and catalog RPCs |
| `20261209100000_count_text_limits_in_characters` | Counts recipe text limits in characters. Validated table checks: title 1–100 (safety bound), description ≤ 1000, ingredient name 1–30. `save_recipe` enforces the product limits: title 1–50, description ≤ 1000, ingredient name 1–30, link label ≤ 30. No `NOT VALID` constraints |
| `20261209120000_update_acknowledgements` | `update_acknowledgements` (one highest seen version per account), the approved own-account RPCs `get_update_acknowledgement` and `acknowledge_update` (never lowers the version), and a `0.3.0` backfill for accounts approved at migration time (issue #19) |
| `20261209140000_recipe_groups` | `recipe_groups` and `recipe_group_memberships`, owner-only read RLS, the `can_edit_recipe_group` helper, default groups seeded by a `profiles` trigger with a backfill, `get_recipe` returning the caller's `groups`, and a `save_recipe` overload with `p_group_ids` (`NULL` leaves memberships unchanged; the previous signature delegates with `NULL`) (issue #49) |
| `20261210090000_change_default_recipe_groups` | Default groups become "Любимые" and "Попробую" (issue #79) |
| `20261210120000_recipe_images` | Paired photo path columns on `recipes`; the private `recipe-images` bucket (2 MB, WebP/JPEG); the `can_edit_recipe` helper; `storage.objects` policies (SELECT for approved users; INSERT for the recipe editor, by the first folder; DELETE for the editor, or for any approved user once the recipe is gone; no UPDATE); `set_recipe_image`; `get_recipe` returning the paths (ADR 0015) |
| `20261210150000_recipe_publication` | `recipes.is_published` (existing rows published, `DEFAULT true`) with a partial list index; `can_read_recipe`; read policies of `recipes`, category memberships, links, group memberships and `recipe-images` objects use it (the storage policy also admits `can_delete_recipe_image`, so files of a deleted recipe stay readable for cleanup, decision 8); `get_recipe` returns null for an unreadable recipe and `is_published`; `set_recipe_published`; a `save_recipe` overload with `p_is_published` (`NULL` keeps the status; the previous signatures create published recipes) (ADR 0016) |
| `20261210180000_recipe_group_management` | `create_recipe_group`, `rename_recipe_group`, `delete_recipe_group`: approved owner only, names trimmed 1–30 and unique ignoring case, at most 20 groups per owner, new groups after the last position; `EXECUTE` for `authenticated` only (ADR 0014 amendment "group management") |
| `20261223100000_recipe_redesign_schema` | 0.5.0 database objects, unreachable from clients until the feature tasks add RPC or policies (issue #130): nullable `recipes.cooking_time_minutes`, `servings`, `difficulty` (enum `recipe_difficulty`); `recipe_ingredients.note` (≤ 50), `is_optional`, `is_to_taste` (requires `NULL` quantity and unit, which become nullable) and `group_id`; tables `recipe_ingredient_groups` (name ≤ 50), `recipe_steps` (title ≤ 50, body ≤ 150) and `recipe_favorites`, cascading from the recipe (favourites also from the profile). Table checks: title 1–50 (was 1–100), ingredient name and personal group name 1–50 (were 1–30); RPC and client limits unchanged. No function, policy or existing grant changes |
| `20261224110000_recipe_card_fact_defaults` | Card facts always present (issue #146): `recipes.servings` `DEFAULT 1` `NOT NULL` with `CHECK` 1–100, `recipes.difficulty` `DEFAULT 'medium'` `NOT NULL`, existing `NULL`s backfilled (other values never rewritten; an out-of-range existing value stops the migration); `recipes.cooking_time_minutes` stays nullable (`NULL` = not specified) with `CHECK` 1–10080 minutes. No function, policy or grant changes |
| `20261225100000_recipe_page_read` | `get_recipe` also returns the recipe page data (issue #147): `cooking_time_minutes`, `servings`, `difficulty`, `author_username` (the creator's `profiles.username`, `null` when the creator was deleted), ordered `steps` and `ingredient_groups`, and per ingredient `group_id`, `note`, `is_optional`, `is_to_taste` with nullable quantity and unit. Same security behaviour and signature; no grant or policy changes |
| `20261227100000_recipe_reactions` | `recipe_reactions` (one reaction per user and recipe, codes `like`, `dislike`, `love`, `skull`, `star`, cascading from `profiles` and `recipes`, RLS on and no client grants); the internal `recipe_reaction_summary` helper; the computed field `reactions(recipes)` (null when `can_read_recipe` is false) read by both list selects; `get_recipe` also returns `reactions`; `set_recipe_reaction(p_recipe_id, p_reaction)` sets, replaces or (with `NULL`) removes the caller's reaction and returns the new summary (`42501` unapproved or unreadable, `22023` unknown code). Summaries hold only counts and the caller's own code (ADR 0022, issue #179) |
| `20261227120000_recipe_group_colors` | `recipe_groups.color` (`smallint NOT NULL DEFAULT 7`, CHECK 1–8; existing groups and defaults become 7); `create_recipe_group(p_name, p_color)` overload returning `id`, `name`, `color` (the one-argument signature delegates with 7); `set_recipe_group_color(p_group_id, p_color)`: approved owner only, `P0002` for unknown and foreign groups, `22003` for an invalid colour; `EXECUTE` for `authenticated` only. No policy or grant changes (issue #173, ADR 0014 amendment "group colours") |
| `20261228100000_recipe_favorites` | Favourites («Избранное», issue #158, ADR 0023) on the existing `recipe_favorites`, which keeps no client grants or policies: the computed field `favorited_at(recipes)` (`STABLE SECURITY DEFINER`, the caller's own like date or `NULL`, never another user's) read by every recipe list select and used by «Избранное» as filter (`not is null`) and order (descending, then `id`); `get_recipe` also returns `favorited_at`; `set_recipe_favorite(p_recipe_id, p_favorite)` sets the caller's target state and returns it (`42501` unapproved or unreadable, unknown recipes alike; `22023` for a null state; it share-locks the recipe row so a concurrent hide cannot be bypassed); the trigger `recipes_reset_favorites_on_hide` (`AFTER UPDATE OF is_published`, published → hidden on any path) deletes every like on the recipe except the creator's and those of approved administrators at that moment. No other function, policy or grant changes |
| `20261228120000_favourite_ghosts` | Ghost cards in «Избранное» (issue #202, ADR 0024): table `recipe_snapshots` (one row per unavailable liked recipe: card fields, dish types, creator username, thumbnail copy path, the public source thumbnail it may be copied from, deleter; RLS on, no policies, no client grants); `recipe_favorites.recipe_id` no longer references `recipes`; the hide reset trigger of `20261228100000` is replaced by `recipes_snapshot_on_publication_change` (hide keeps every like and snapshots the card when someone other than the creator likes it; publish deletes the snapshot), `recipes_snapshot_on_delete` (`BEFORE DELETE`: the deleter's like goes, a snapshot is written with the thumbnail as source only if the recipe is published, or the existing one records the deleter and drops a source replaced while hidden, when others' likes remain) and `recipe_favorites_drop_snapshot_without_ghosts` (the snapshot goes with the last like of a user other than the creator). RPCs for `authenticated`: `list_unavailable_favourites()` (jsonb, the caller's own ghosts), `remove_unavailable_favourite(p_recipe_id)` (the snapshot photo path when the removal deleted the snapshot, else `NULL`), `recipe_snapshot_pending_image(p_recipe_id)` (editors only; the snapshot source while it is still the recipe photo, or, without a snapshot, the thumbnail of a published recipe that a like of a user other than the caller keeps a delete snapshot for; never a photo that was not public), `set_recipe_snapshot_image(p_recipe_id, p_path)` (editors of an existing recipe or its deleter; only for a snapshot with a source and no photo). Storage policies `recipe_snapshot_images_*` on `recipe-images/snapshots/<recipe_id>/`. `set_recipe_favorite`, `set_recipe_published`, `save_recipe`, `delete_recipe` and `get_recipe` are unchanged |
| `20261228140000_recipe_groups_dialog` | Other users' recipes, limits and ghosts in groups (issues #155, #164, #165, ADR 0014 amendment 2026-12-28): at most 100 groups per user (`create_recipe_group`); at most 50 recipes the owner can read per group, checked for new memberships in `save_recipe` and the new RPC and serialized per group (SQLSTATE `FC001` `Recipe group is full`); RPCs for `authenticated`: `set_recipe_group_memberships(p_recipe_id, p_group_ids)` (void; replaces the caller's memberships of an own or published recipe), `list_unavailable_group_recipes(p_group_id)` (jsonb, the caller's ghosts in one own group) and `remove_unavailable_group_recipe(p_group_id, p_recipe_id)` (snapshot photo path when the removal deleted the snapshot, else `NULL`); `recipe_snapshots.recipe_created_at`; table `recipe_group_ghosts` (memberships of deleted recipes in groups not owned by the deleter, written by `recipes_snapshot_on_delete`; group cascade, no recipe foreign key, RLS on, no policies, no client grants); the snapshot triggers of `20261228120000` also count memberships in other users' groups and ghost rows (`recipe_group_memberships_drop_snapshot_without_ghosts`, `recipe_group_ghosts_drop_snapshot_without_ghosts`), and `recipe_snapshot_pending_image` and the snapshot photo read policy consider them. Existing RPC signatures and results are unchanged |
| `20261229100000_recipe_save_v2` | Wizard save (issue #187): `save_recipe_v2(p_recipe_id, p_title, p_description, p_category_ids, p_cooking_time_minutes, p_servings, p_difficulty, p_ingredient_groups, p_ingredients, p_steps, p_links, p_group_ids, p_is_published)` for `authenticated` writes facts, ordered ingredient groups (name 1–50), ingredients (name 1–50, note ≤ 50, `is_optional`, `is_to_taste` without amount, optional quantity > 0 and unit, group by position) and steps (title ≤ 50, body ≤ 150, not both empty) in one transaction; an update replaces them; invalid input fails with `22023`. Ingredient names are unique per (recipe, group), ungrouped ones forming one group (`recipe_ingredients_group_name`, `NULLS NOT DISTINCT`, replaces `recipe_ingredients_normalized_name`). The old `save_recipe` signatures stay; an update through them keeps steps, ingredient groups, facts and the group, note and flags of ingredients kept by id (a «по вкусу» ingredient keeps no amount). Shared checks move to internal helpers `recipe_save_authorize`, `recipe_save_check_text`, `recipe_save_links`, `recipe_save_memberships` (no client grants) with unchanged errors |
| `20261229120000_wizard_units` | Wizard units (issue #195, owner decision 2026-12-29): stored `recipe_ingredients.unit` values are rewritten once to the wizard vocabulary: `гр`→`г`, `шт`→`шт.`, `с/л`→`ст. л.`, `ч/л`→`ч. л.`, `щип`→`щепотка`, including case, slash/backslash, dot and space variants (an explicit key table, no fuzzy match); `кг`, `мл`, `л`, wizard values, unknown units and `NULL` stay. The column default changes from `ч\л` to `ч. л.`. A re-run changes nothing. The old `save_recipe` (its name-only path still writes `ч\л`) and the old edit form stay until #197 |
| `20261229130000_drop_save_recipe` | Drops every old `save_recipe` overload (issue #197, owner decision 2026-12-29): `(uuid, text, text, text[], jsonb, jsonb, uuid[], boolean)`, `(uuid, text, text, text[], jsonb, jsonb, uuid[])`, `(uuid, text, text, text[], jsonb, jsonb)` and the catalog-era `(uuid, text, text, text[], uuid[], jsonb)`; the client saves only through `save_recipe_v2`, whose helpers stay. Repeats the unit rewrite of `20261229120000_wizard_units` for `ч\л` rows the old function stored in between; a re-run changes nothing. Not compatible with the previous frontend: its recipe form fails to save between the migration and the frontend publication of the same release |
| `20261231100000_admin_hidden_recipe_groups` | Issue #199: `set_recipe_group_memberships` admits any recipe the caller can read (`can_read_recipe`), so an approved administrator adds and removes other users' hidden recipes in their own groups; the `AFTER INSERT` trigger `recipe_group_memberships_snapshot_hidden_recipe` (`snapshot_hidden_recipe_on_group_add`) writes the snapshot, without a photo source, of a hidden recipe entering a group of a user other than its creator, so it becomes a group ghost after a role loss. Compatible with the previous frontend |

All tables have RLS enabled. Direct reads follow these rules:

- `recipe_categories`: SELECT for approved users, through `is_approved()`.
- `recipes`, `recipe_category_memberships`, `recipe_links`: SELECT through `can_read_recipe` (approved; published, or the caller's own recipe, or an approved administrator; ADR 0016).
- `profiles`: a user can read their own row, which lets pending users see their status; approved administrators can read all rows. Other members see only the creator's `username` of a recipe they can read, returned by `get_recipe` as `author_username` (owner decision 2026-12-24, issue #147); the table itself stays closed to them.
- `recipe_ingredients`, `recipe_ingredient_groups`, `recipe_steps`: no direct grants. They are read only through `get_recipe`, which checks approval and `can_read_recipe` itself (issue #147).
- `recipe_reactions`: no direct grants and no policies. Clients read the counts and their own reaction through the `reactions` computed field and `get_recipe`, and write only through `set_recipe_reaction`; no function returns who reacted (ADR 0022).
- `recipe_groups`, `recipe_group_memberships`: SELECT only for approved owners (memberships through `can_edit_recipe_group`, and only of readable recipes). No direct writes; memberships change only through `save_recipe` and `set_recipe_group_memberships` (at most 50 readable recipes per group for new memberships), groups only through the owner-only RPCs `create_recipe_group`, `rename_recipe_group`, `set_recipe_group_color` and `delete_recipe_group` (approved owner; an unknown and a foreign group fail alike; the limit of 100 is serialized per owner by a profile row lock). The «Группы» page and the recipe form's group menu read `recipe_groups` with an embedded `recipe_group_memberships(count)` (only readable recipes are counted). The "My recipes" listing (`listRecipesByCreator`) embeds `recipe_group_memberships(group_id)` in its paginated `recipes` read, so each item carries only the caller's `group_ids`; the group filter then runs in the browser (issue #91). The «Группы» page and the group page (issue #173) read the same group summaries with `color`, one group by id (`getGroup`, a non-UUID id is answered with `null` without a request), and the recipes of one group (`listGroupRecipes`) as a paginated `recipes` read with `recipe_group_memberships!inner(group_id)` filtered by the group, so only the caller's own group and readable recipes are returned. The «Группы рецепта» dialog (issue #155) reads the caller's group ids of one recipe (`listRecipeGroupIds`, a paginated `recipe_group_memberships` read under the same policy) with the summaries and saves through `setRecipeGroups` (`set_recipe_group_memberships`; FC001 → `RecipeGroupFullError`, P0002 → `RecipeUnavailableError`, a deleted or foreign group → `RecipeGroupUnavailableError`; `save_recipe` maps FC001 the same way). The group page reads `listGroupEntries`: `listGroupRecipes` merged with the caller's ghosts (`list_unavailable_group_recipes`) by recipe creation time, newest first, unknown last; `removeUnavailableGroupRecipe` (`remove_unavailable_group_recipe`) removes an entry and, best effort, the photo of a snapshot it deleted.
- `recipe_ingredient_groups`, `recipe_steps`, `recipe_favorites`: RLS enabled, no policies, all privileges revoked from `PUBLIC`, `anon`, `authenticated` and `service_role` (issue #130). Groups and steps are read through `get_recipe` (above). Favourites (issue #158, ADR 0023) are read only as the caller's own like date through the `favorited_at` computed field and `get_recipe`, and written only through `set_recipe_favorite`; no function returns another user's likes or a count. «Избранное» (`listFavoriteRecipes`) is the paginated `recipes` read filtered on `favorited_at` not null and ordered by it, so the recipes policy keeps only readable recipes.
- `recipe_snapshots` (issue #202, ADR 0024; groups: ADR 0014 amendment 2026-12-28): RLS enabled, no policies, no client privileges. Read only as the caller's own ghosts through `list_unavailable_favourites` (likes on recipes the caller cannot read or that no longer exist) and `list_unavailable_group_recipes` (members of one own group the caller cannot read, and its `recipe_group_ghosts` rows); `recipe_group_ghosts` has RLS enabled, no policies and no client privileges; the snapshot thumbnail copies under `recipe-images/snapshots/<recipe_id>/` are readable by the editors of the existing recipe and by the ghost owners (a like, a group membership or a ghost row) whose snapshot references them, uploadable by editors, and deletable (hence also listable) once no snapshot references them by editors, or by any approved user once the recipe no longer exists (ADR 0015 pattern); while a hidden recipe exists an unreferenced copy stays private to its editors (ADR 0016), so a former ghost owner's best-effort cleanup is refused and the leftover is TD-18.
- `update_acknowledgements`: no direct grants. It is read and written only through its own-account RPCs, which check approval.

Writes go through SECURITY DEFINER RPCs with an empty `search_path`. These RPCs check creator or approved-admin rights and lock the target recipe. There are no generated database types.

## Delivery

- **CI** (`ci.yml`, which calls the reusable `verify.yml`; issue #215): on PRs a `changes` job (`scripts/ci-changed-paths.mjs`) classifies the changed paths. `verify.yml` runs a locked install, lint, tests and build, using placeholder Vite values, Node from `.nvmrc` and read-only permissions, then secret-free PostgreSQL checks in one disposable container through `tests/recipes-db/run-all.mjs` (the suite list lives in the repository, so each revision runs its own list). PRs that change only the docs-only allowlist skip both jobs, and PRs without database paths skip the database job; a skipped job keeps its check name. Pushes to `master` always run everything. The PR title is checked by the separate `pr-title.yml` (also on `edited`). The allowlists are in [release-process.md](release-process.md). The other suites (`tests/supabase-recovery`, `tests/update-notification-db`) are run by the owner separately in disposable containers.
- **Release** (`release.yml`, started by `workflow_run` of a successful CI push run on `master`): reuses that CI result when the candidate SHA equals the verified `head_sha` and verifies any other candidate first. Release Please proposes PRs with the version and changelog. `scripts/release-publish.mjs` publishes only the exact verified candidate SHA and keeps the build artifact ([ADR 0005](decisions/0005-exact-candidate-publication.md)).
- **Deploy** (`deploy.yml`, called by the release workflow or run manually as a retry):
  1. Resolves the published tag.
  2. Applies pending SQL on staging.
  3. Checks that production receives the same migration files, then applies them on production.
  4. Deploys the retained artifact with Wrangler and checks `/version.json`.

  Both repository variables `STAGING_MIGRATIONS_ENABLED` and `PRODUCTION_MIGRATION_APPLY_ENABLED` must be `true`. Otherwise the staging job fails, and the release deployment stops before the frontend is deployed. Enabling production SQL is a separate owner action, and its hosted activation is pending.
- **Staging migrations** (`staging-migrations.yml`): applies migrations to staging after a successful CI run for a push to `master` (`workflow_run`, exact `head_sha`, no second verification), when the repository variable `STAGING_MIGRATIONS_ENABLED` is `true`.
- **Environments:**
  - Supabase: production project `yzjuwjcurtxiqhfdmfsk`, staging project `ysncsphnwaizkeilvcvp`.
  - Cloudflare: Worker `fcookbook`, on its `workers.dev` address, with SPA fallback.
  - Vite values are substituted at build time.

Policy and procedures are in the [release process](release-process.md), the [GitHub/Cloudflare setup](history/github-cloudflare-setup.md) and [production migration promotion](operations/supabase-production-promotion.md).

## Theme and UI

The semantic Warm/Cozy tokens live in `src/index.css`. ThemeProvider stores the choice in `fcookbook-theme`, follows the OS setting only in system mode and tolerates storage failures. Text uses Inter and headings use Lora, self-hosted from the Fontsource variable packages with the system stacks as fallbacks; no external font provider is used ([ADR 0021](decisions/0021-self-hosted-inter-and-lora.md)). WCAG 2.2 AA is the target; the checks done so far do not establish full compliance.

## Tests

The Vitest suite uses jsdom and Testing Library. It covers services, AuthProvider, guards, routing, navigation, pages, scripts and workflow files. `npm test` also runs strict `tsc -p tsconfig.test.json`. Application tests mock the Supabase client.

The PostgreSQL suites run real assertions on authorization, atomicity and concurrency. Neither kind of test replaces checks against live Supabase or visual acceptance.
