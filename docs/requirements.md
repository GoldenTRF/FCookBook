# Approved requirements

Owner-approved product direction from the 2026-12-03 handover. Status belongs in [roadmap](roadmap.md); architecture and risks have separate documents.

## v1.0.0 release boundary

The owner explicitly narrowed the usable v1.0.0 target on 2026-12-03 to:

- Login and registration, preserving manual approval, account statuses and existing authentication contracts.
- An administration panel for managing user access. Issue #10 defines the status table and actions below; advanced admin search/filtering is not automatically part of v1.0.0.
- Adding dishes without photographs. The fields, validation, persistence and minimal way to verify a saved dish must be designed before schema/UI implementation. This does not approve full recipe CRUD or a discovery interface for v1.0.0.

Photos/Storage, recipe editing/deletion, search, filtering, categories/tags, discovery, random meal selection and other additions move to later minor releases. Do not assign exact minor versions or dates without owner approval.

Release readiness still includes appropriate authorization, migrations, validation, tests, reliable deployment and owner acceptance of these flows. Existing themes/responsive shells remain the foundation. Long-term shared recipe permissions below remain approved product direction, not a requirement to implement every CRUD operation before v1.0.0. Selecting this target does not authorize publication or deployment.

## Product and permissions

- Private collaborative cookbook for an approved community; username/password self-registration, no real email/phone/confirmation, manual admin approval.
- Reject registration, block approved users and restore access. Roles admin/member; statuses pending/approved/rejected/blocked. Privileged fields cannot come from untrusted metadata.
- Username normalization/rules and eight-character registration minimum remain established contracts; preserve existing auth behavior and administrator protection unless change is approved.
- Issue #11 supersedes shared edit/delete permissions: all approved users read/create recipes; only the creator or an approved administrator may edit/delete. No artificial application user limit; service quotas apply.
- Plan user pagination/search/filter/review; recipe CRUD/images/categories/metadata; search/filter/sort/discovery/random selection.
- Recipe fields, units, normalization, relationships, indexes, image lifecycle and RLS need design approval. Suggested fields are not an approved schema.
- Recipe photos: the owner chose a private Supabase Storage bucket and one photo per recipe (2026-12-10). The image lifecycle, storage RLS and the narrowed first scope (minimal upload UI, thumbnails on cards only) are accepted in [ADR 0015](decisions/0015-recipe-photos-storage.md).
- Storage and justified Realtime are planned. TanStack Query may be evaluated for concrete caching/invalidation needs; immediate installation is not approved.
- Email recovery is unavailable; administrator-assisted reset is future separate design.

## Experience

- Russian UI; English identifiers/documentation/tasks/commits.
- Warm/Cozy: warm neutrals, olive/terracotta accents, calm composition, spacing, restrained rounding/borders, semantic tokens. Accessible variants may differ from reference hex values.
- Persistent light/dark/system theme, OS synchronization in system mode.
- Issue #9: display the loaded application's build version as `vX.Y.Z` below the login button, and below sign-out on the account status page. Keep the version left aligned in muted text. On desktop it appears as «Версия X.Y.Z» at the end of the account menu (issue #132), and below `lg` as the last line of `/account` (issue #133). Read it from the build's `package.json` so an already open application reports the version it loaded.
- Mobile/desktop equal priority; persistent desktop sidebar, accessible mobile drawer, keyboard/focus/labels, clear loading/errors.
- The desktop sidebar ends with the account button, which opens the account menu with the theme choice, sign-out and the version (issue #132, `docs/ui-specs/sidebar-desktop.md`). Below `lg` (issue #133; `docs/ui-specs/mobile-top-bar-sheet.md`, `mobile-bottom-bar.md`, `account-page.md`) a sticky top bar, a ☰ sheet and, on phones, a bottom bar replace the old header and drawer; the sheet's account button leads to `/account`, which holds the theme choice, sign-out and the version. These specs supersede sidebar-desktop UI-054 (below `lg` unchanged) and the 69 px top-bar height assumed in recipe-page UI-003 (now 56 px). On phones and tablets the scrolled top-bar title is a button that scrolls back to the start of its block and focuses the heading (issue #145, `docs/ui-specs/top-bar-title-scroll.md`, which supersedes the plain-text clause of mobile-top-bar-sheet UI-011 and the scrolled-state Tab order of UI-047); recipe section headings in the bar are part of #147.
- WCAG 2.2 AA where practical, with no unverified compliance claim.
- Safe internal return navigation, direct URL reload and browser history. Explicit placeholders until features are approved; no fabricated content.

## Administration — issue #10

Owner-approved on 2026-12-04:

- `/admin/users`: a borderless table with subtly alternating Warm/Cozy row backgrounds; show all seven existing `public.profiles` fields: `id`, `username`, `role`, `status`, `created_at`, `reviewed_at`, `reviewed_by`.
- Status tabs and action labels remain **English**, an explicit exception to the general Russian interface rule. Other explanatory/error text remains Russian.
- Actions appear at the right of the hovered/focused row and remain available on touch devices. Delete is the rightmost separate trash button, with a row-colored background/red border/red icon, changing to red background/white icon on hover.
- Administrator targets remain protected. Role promotion/demotion is outside scope.

| Tab | Member actions |
| --- | --- |
| Approved | Revoke → Pending; Block; Delete |
| Pending | Approve; Reject; Block; **no Delete** |
| Rejected | Revoke → Pending; Block; Delete |
| Blocked | Revoke → Pending; Delete |

Deletion requires explicit confirmation naming the account. An authenticated Supabase Edge Function must verify the caller's current approved-admin profile, protect administrators, and hard-delete the Auth identity. Existing inspected foreign keys remove the profile and null references from other profiles' `reviewed_by`. A deleted user cannot log in with the old credentials and may register the same username anew as a pending member. Do not expose Auth secrets, password hashes, session data or private administrative credentials in the table or bundle. The owner applies/deploys backend changes and performs real-account acceptance using disposable accounts.

## Recipes — issue #11

The owner approved [the detailed recipe requirements](recipe-feature-requirements.md) on 2026-12-04, including listing, creation, editing/deletion, categories, shared ingredients and links. This expands the earlier creation-only feature scope; release publication/version selection remains separate. Title is required (100 UTF-8 bytes), description optional (300 bytes), with at least one category and ingredient (30 bytes per ingredient). Links are optional, absolute HTTP/HTTPS URLs up to 2048 characters, with optional labels up to 100 UTF-8 bytes. The owner applies database changes. Requirements approval does not imply implementation or live verification.

Issue #41 replaces the [issue #21 shared catalog](history/ingredient-management-requirements.md) with recipe-owned ingredients. A new name remains local until the recipe is saved. Store name, quantity and unit separately, with `1` and `ч\л` as defaults in the existing editor. Approved administrators can open the editor from the recipe menu for local acceptance. See [ADR 0011](decisions/0011-recipe-owned-ingredients.md).

Issue #46 redesigns the recipe detail view after the Figma "Dish Detail V2" design. The frozen [UI specification](ui-specs/dish-detail-v2.md) defines it: a dialog on desktop and a full page below 640px, a fixed header and action bar, and ingredient rows that show the stored quantity and unit. The detail read returns and validates `quantity` and `unit`. Access rules are unchanged.

Issue #70 turns the recipe detail into a page. The frozen [UI specification](ui-specs/recipe-page.md) supersedes dish-detail-v2 UI-001, UI-002, UI-005 and UI-017. `/recipes/:id` and `/my-recipes/:id` show the card as a block stretched to the content container instead of the list. Below 640px the block spans the full width under the app top bar. The page scrolls as a whole (its sticky action bar was replaced by the issue #69 header menu). `Назад` and delete return to the list of the same scope. The edit dialog opens over the recipe page, and saving returns to it with `Успешно сохранено`. Create stays over the list. The card content and access rules are unchanged.

Issue #69 moves the recipe actions into a context menu. The frozen [UI specification](ui-specs/recipe-context-menu.md) supersedes recipe-page UI-007, the focus target of UI-009 and the Tab order of UI-012, and dish-detail-v2 UI-011 to UI-013. The action bar is removed. A "⋯" button (`Действия с рецептом`) in the recipe page header opens a menu with `Изменить` and `Удалить`. Each item is shown only to a user with that right (the creator or an approved administrator, issue #11), and without any item there is no button. The menu exists only on the recipe page. Menu items have a type, Default or Destructive, that changes only their colours (`src/components/common/ActionMenu.tsx`). The delete confirmation and the edit dialog are unchanged; after they close, focus returns to the menu button. Publishing from the menu, shown in the Figma "Dish Detail V3" design, is out of scope. Access rules are unchanged. Superseded in part by issue #203: the recipe ⋯ menu is now one menu on the recipe card and the recipe page, shown to every viewer, with items by the viewer's role and the publication state ([recipe-action-menu](ui-specs/recipe-action-menu.md), see the [register](ui-specs/README.md)).

Issue #82 stops the history loop between the recipe page and its edit dialog. The frozen [UI specification](ui-specs/recipe-page-v2.md) supersedes recipe-page UI-006, UI-008 and UI-009. Opening a recipe from a list card and opening `Изменить` push a marked history entry. `Назад`, delete, and cancelling or saving an edit leave that entry by going one step back. An entry opened by a direct URL is replaced with the list or the recipe page instead. Browser Back from a recipe therefore returns to the list it came from. Notices and focus rules are unchanged.

Issue #47 redesigns the recipe create and edit form after the Figma "Create Dish V2" design. The frozen [UI specification](ui-specs/create-dish-v2.md) defines it. `/recipes/new` and `/recipes/:id/edit` open the form over the recipe list: a dialog on desktop and a full page below 640px. Each ingredient row has a name, a required quantity greater than zero and a unit from the form's list (default `шт`). A stored unit outside the list is shown and saved unchanged. Access rules are unchanged. The frozen [validation supplement](ui-specs/create-dish-v2-v3.md) (UI-037 to UI-050) sets character limits in the browser and the database (title 50, description 1000, ingredient name 30, link label 30) with a fixed counter shown while a field has focus, replacing the earlier byte limits above. It also restricts the quantity to a number of at most 5 characters, validates link URLs on blur, makes the description resizable and renders the description as Markdown in the detail view (`react-markdown` and `remark-gfm`, no raw HTML or images). The frozen [field-state supplement](ui-specs/create-dish-v2-v2.md) (UI-031 to UI-036) uses the exact Figma border colours for the form fields and triggers, with no focus ring on text fields. This is an owner-accepted exception (2026-12-09) to the rule that accessible token variants take precedence over reference hex values: these borders stay below the WCAG 1.4.11 3:1 contrast ratio by the owner's decision.

Issue #48 enables **Мои рецепты** at `/my-recipes`. It lists the recipes whose `created_by` is the current user, with the same cards, order, detail and editor as All Recipes; recipes whose creator was deleted appear only in All Recipes. Detail and editor open at `/my-recipes/:id`, `/my-recipes/:id/edit` and `/my-recipes/new` and return to `/my-recipes`. The empty state reads «У вас пока нет рецептов»; it also offers a «Добавить рецепт» button to `/my-recipes/new`. «Добавить рецепт» in the navigation and in this empty state is available to every approved user, matching issue #11. The creator filter (`recipeService.listRecipesByCreator`) narrows the display only: RLS lets every approved user read every published recipe; unpublished recipes are limited to the creator and administrators (issue #75). No schema change. All Recipes is unchanged.

Issue #91 adds a «Группы» multiselect filter to **Мои рецепты**. The frozen [UI specification](ui-specs/my-recipes-groups-filter.md) defines it, and the owner decisions are recorded in the [ADR 0014 amendment for issue #91](decisions/0014-personal-recipe-groups.md#amendment-2026-12-10-issue-91). With no group selected, all of the user's recipes are shown. With groups selected, each recipe in at least one of them is shown once (OR). A filter that matches none of the user's recipes shows the shared «Ничего не найдено» state with «Сбросить фильтры» under the visible filters ([recipe-list-states](ui-specs/recipe-list-states.md), issue #206). The selection is stored per user in `localStorage`, and IDs of deleted groups are dropped. The listing reads each recipe's group IDs in its single paginated request, and the page reads the user's groups once; filtering runs in the browser. The shared multiselect gains an optional icon: a folder icon on the filter and on the form's «Группы» selector. The filter narrows the display only. No schema or authorization change. All Recipes is unchanged.

Issue #93 adds a «Категории» multiselect filter to **Мои рецепты** and **Все рецепты**. There is no Figma design: it reuses the component, states, styles, visibility rules and accessibility of the issue #91 groups filter. Owner decisions (2026-12-10):

- Within one filter a recipe matches when it has at least one selected value (OR). On Мои рецепты the category and group filters combine with AND. An empty selection does not restrict.
- On Мои рецепты the two fields stand in one row, «Категории» first, then «Группы», each a quarter of the list width from 640px and full width, stacked, below. Все рецепты shows only «Категории», in the same place and width; it gets no groups filter. The fields are 16px apart. This layout supersedes the single-field parts of UI-002, UI-014 (tab order h1 → «Категории» → «Группы» → cards) and UI-016 (All Recipes now shows the categories filter) of the frozen groups filter spec.
- The trigger reads «Категории» with a `Tag` icon. The recipe form's «Категория» selector shows the same icon; this supersedes only the "category has no icon" part of UI-006 and UI-007 in the frozen [groups filter spec](ui-specs/my-recipes-groups-filter.md).
- The category selection is stored in `localStorage` per user and per page (Мои рецепты and Все рецепты are independent); IDs of unknown categories are dropped. A filter that matches nothing shows the shared «Ничего не найдено» state; a page with no recipes at all shows its empty state without filters ([recipe-list-states](ui-specs/recipe-list-states.md), issue #206).
- List items already carry their categories, and the page reads the category list once; filtering runs in the browser. No service, schema or authorization change.

Issue #78 (owner decision 2026-12-11) supersedes the naming above: the categories are shown as dish types. The filter on both pages and the recipe form selector read «Тип блюда» (option list «Типы блюд») with a lucide `Utensils` icon instead of `Tag`, the recipe page section is «Тип блюда», and the tab order is h1 → «Тип блюда» → «Группы» → cards. The values are «Основное блюдо», «Суп», «Салат», «Гарнир», «Закуска», «Десерт», «Выпечка», «Напиток»; the migration and data rules are in [recipe feature requirements](recipe-feature-requirements.md). Filter behaviour, layout and storage are unchanged; stored IDs of removed categories are dropped as before.

Issue #75 lets authors publish recipes or keep them private ([ADR 0016](decisions/0016-published-and-private-recipes.md); frozen UI specs [recipe-context-menu-v2](ui-specs/recipe-context-menu-v2.md), [create-dish-v2-v4](ui-specs/create-dish-v2-v4.md), [create-dish-v2-v5](ui-specs/create-dish-v2-v5.md)). **Все рецепты** lists only published recipes, and the filters apply on top of that list. **Мои рецепты** is unchanged. A recipe that is not published is readable only by its creator and approved administrators, as enforced by RLS, `get_recipe` and the storage policy. The creator or an administrator switches the status with «Опубликовать» / «Отозвать» in the recipe page menu. The create dialog has «Создать» (not published), an icon button «Создать и опубликовать» and, in place of «Отмена», a red trash button. Existing recipes stay published.

## Create a recipe from any page

Owner decisions of 2026-12-10. No Figma design. They supersede the create-route parts of the frozen specs: create-dish-v2 UI-003 and UI-026, recipe-page UI-011, my-recipes-groups-filter UI-011, create-dish-v2-v5 UI-071, the scope lines of create-dish-v2-v4 and create-dish-v2-v5, and the issue #47 and #48 statements above that create opens at `/recipes/new` or `/my-recipes/new` and returns to the list it opened over.

- «Добавить рецепт» in the sidebar and the mobile menu opens the create dialog over the current page, on any page of the app shell. The URL does not change, and browser Back leaves the page as usual, closing the dialog with it. The item is a button with `aria-haspopup="dialog"` and is never marked as the current page.
- Cancel or Esc closes the dialog and keeps the page as it was. Focus returns to «Добавить рецепт», or on mobile to the menu button.
- After a successful create the app opens the **Мои рецепты** list with «Успешно создано» (or the photo-not-saved notice) shown once; the new recipe is listed after exactly one list read. Reload, Back and Forward do not show the notice again.
- `/recipes/new` and `/my-recipes/new` redirect to `/my-recipes` with the create dialog open. The request is used once: Back, Forward or reload never reopen the dialog. Cancel focuses the «Мои рецепты» heading. The empty-state «Добавить рецепт» on Мои рецепты opens the same dialog.
- The edit dialog is unchanged.

Issue #195 (epic #185, 2026-12-29) replaces the create dialog with the create-recipe wizard ([create-recipe-wizard](ui-specs/create-recipe-wizard.md), [create-recipe-ingredients](ui-specs/create-recipe-ingredients.md), [create-recipe-steps](ui-specs/create-recipe-steps.md)); the triggers above and the one-time `/recipes/new` and `/my-recipes/new` request stay. The wizard opens as a full-screen view over the current page without a URL of its own (wizard UI-001), so the triggers no longer carry `aria-haspopup="dialog"`. Leaving it, including browser Back, follows wizard UI-064 instead of the Cancel, Esc and Back rules above. A successful create opens the new recipe's page with «Рецепт создан» (wizard UI-054) instead of the **Мои рецепты** notice; the lists shown re-read once. The old form only edits recipes until #197.

Issue #197 (epic #185, 2026-12-29) moves editing to the wizard as well ([create-recipe-wizard-edit](ui-specs/create-recipe-wizard-edit.md), design #196) and removes the old recipe form (`RecipeEditor`, `RecipeForm`). The edit action still opens `<path>/:id/edit` and closing still goes back by history (recipe-page-v2 UI-019); the wizard opens prefilled from the saved recipe, with all stages «готово», including recipes created before 0.5.0 (no steps, no groups, no notes). A stored unit or cooking time outside the wizard's options is shown as an extra selected option and saved unchanged. «Положить в группу» shows only to the recipe's creator; an administrator's save leaves memberships unchanged. Visibility is saved in the same call (`save_recipe_v2` `p_is_published`), with a warning when a published recipe is switched to «Только я». The local draft is kept per user and recipe («Продолжить черновик?»). Leaving with changes asks «Закрыть редактирование рецепта?»; a successful save shows «Изменения сохранены». The old RPC `save_recipe` is dropped.

## Recipe group management

Owner decisions of 2026-12-10, recorded in the [ADR 0014 amendment for group management](decisions/0014-personal-recipe-groups.md#amendment-2026-12-10-group-management). No Figma design; the UI reuses existing components, Warm/Cozy tokens and the modal pattern of the recipe editor.

> Superseded 2026-12-25 (issue #150): GM-01…GM-09 and GM-12 (the «Мои группы» dialog and its «Настроить группы» button) are replaced by the «Группы» page, [groups-page](ui-specs/groups-page.md) and [groups-page-v2](ui-specs/groups-page-v2.md). The GM-10 copy is replaced by groups-page UI-062. GM-11 stays in force. Implemented 2026-12-27 (issue #173): the dialog and its button are removed from the app. In GC-03, «the group summaries read of the «Мои группы» dialog» now means the same group summaries read used by the «Группы» page.

- GM-01 On **Мои рецепты**, directly after the «Группы» filter and 4px from it, an icon-only button with the accessible name «Настроить группы» (`Settings` icon, the ghost icon style of «Выйти» and the theme switcher; owner change 2026-12-10) opens the dialog «Мои группы». From 640px the «Группы» field stays a quarter of the list width, as «Категории»; below that the field and the button share one row. All Recipes and the recipe form have no entry point.
- GM-02 The dialog lists the user's groups by position. Each row shows the name, the number of recipes («3 рецепта», with Russian plural forms) and the buttons «Переименовать группу «<name>»» and «Удалить группу «<name>»» (accessible names; icons may be visual).
- GM-03 Loading shows «Загрузка групп…»; a failed read shows «Не удалось загрузить группы» with «Повторить»; no groups shows «У вас пока нет групп».
- GM-04 Below the list: a field «Название новой группы» and the button «Добавить», with the counter «<N> из 20». At 20 groups the field and button are disabled and the hint «Можно создать не больше 20 групп» is shown.
- GM-05 Validation before sending (trimmed value): empty → «Введите название»; over 30 characters → «Не больше 30 символов»; the same name as another group ignoring case → «Такая группа уже есть». The same messages come from the corresponding database errors; the limit error shows the GM-04 hint; anything else shows «Не удалось сохранить. Попробуйте ещё раз.» The error is linked to its field (`aria-invalid`, `aria-describedby`).
- GM-06 Rename happens in the row: the name becomes a filled field with focus, Enter or «Сохранить» saves, Esc or «Отмена» cancels and returns focus to the rename button. An unchanged name closes the field without a request.
- GM-07 Delete asks in the row: «Удалить группу «<name>»? Рецепты останутся.» with the number of recipes in it, and the buttons «Удалить» and «Отмена». After deletion focus moves to the next row, else the previous one, else the new group field.
- GM-08 Only one change runs at a time: while it is pending, the dialog's controls are disabled and the dialog cannot be closed (Esc, overlay and close button do nothing). A group missing on the server (deleted elsewhere) shows «Группа уже удалена» and the list is read again.
- GM-09 After the dialog closes with at least one change, the page re-reads its group list once; the filter keeps only existing selected groups. The recipe list is not re-read. Focus returns to «Настроить группы».
- GM-10 The recipe form's group selector with no groups shows «Групп пока нет. Создайте их в разделе «Мои рецепты».»
- GM-11 Saving a recipe with a group that was deleted meanwhile shows «Одна из выбранных групп удалена. Выберите группы заново.» and keeps the form open.
- GM-12 Mobile and desktop are equally supported: the dialog fits a 360px screen without horizontal scrolling, and every action works by keyboard and touch.

### Group recipe counts in group selectors (issue #89)

Owner decisions of 2026-12-11. No Figma design. Every «Группы» multiselect shows, in each group option, how many recipes the group holds. Categories get no count.

> Superseded 2026-12-28 (issues #155, #165) for the recipe form menu only: GC-01, GC-02 and the «stored number» of GC-03 are replaced by [recipe-groups-dialog](ui-specs/recipe-groups-dialog.md) UI-041…043 (counter «N/50» in the option name, a full group that does not hold the recipe is disabled, the count is available recipes only and excludes unavailable ones). The «Мои рецепты» group filter keeps GC-01, GC-02 and GC-04.

- GC-01 Each group option shows its recipe count as a bare number at the right end of the option. It is styled like the selected-count of the multiselect trigger (text size, weight and colour) and keeps the existing option layout, wrapping and states.
- GC-02 The option's accessible name stays the group name; the count is announced as the option's description in the GM-02 form («3 рецепта», Russian plural forms).
- GC-03 Recipe form: the count is the stored number of recipes in the group, read with the groups each time the menu opens (the group summaries read, the same one the «Группы» page uses). Selecting or clearing a group in the unsaved form does not change it. Loading, error, empty and GM-11 behaviour are unchanged.
- GC-04 Мои рецепты filter: the count is the number of the user's recipes in the page's listing that belong to the group, computed in the browser from the group IDs the listing already holds. No additional request. It follows each re-read of the listing (create, edit, delete) and ignores the category filter and the group selection.
- GC-05 No schema, authorization or service change.

### Recipe form and recipe page clean-up (issues #87, #98, #104, #111, #112)

Owner decisions of 2026-12-11. No Figma design. They supersede only the named points of the frozen UI specs; everything else in them stays in force.

- CU-01 (#104) The description field of the create and edit dialogs is labelled «Описание» (was «Краткое описание»); its accessible name follows. Its placeholder is «Расскажите о блюде и как его готовить» (was «Расскажите о блюде»). Supersedes the label and placeholder in create-dish-v2 UI-006/UI-009, create-dish-v2-v3 UI-043 and recipe-groups UI-052.
- CU-02 (#98) Every section heading on the recipe page («Описание», «Группы», «Категории», «Ингредиенты», «Ссылки») uses the look of the «Описание» heading: 14/20 medium, `--muted-foreground`. Supersedes the foreground heading colour in dish-detail-v2 UI-008..UI-010 and recipe-groups UI-062.
- CU-03 (#111) «Добавить ссылку» has the same look as «Добавить ингредиент»: a borderless text button with a trailing plus icon, 44px high (create-dish-v2 UI-017). Both use one shared component. The gap between the last link pair and the button is 8px, as between the last ingredient row and «Добавить ингредиент»; link pairs stay 16px apart. Behaviour (create-dish-v2 UI-020) is unchanged. Supersedes the dashed ghost button of create-dish-v2 UI-020.
- CU-04 (#87) The delete confirmation text is «Рецепт будет удалён, вы уверены?» (was «Рецепт будет удалён. Общие ингредиенты останутся доступны.»). Title, buttons and behaviour are unchanged.
- CU-05 (#112) The helper «Поддерживается Markdown» under the description is a link in the helper's own colour and size (12/16, `--muted-foreground`), underlined at rest and not underlined on hover, preceded by a decorative 10x10 question-mark-in-a-circle icon in the same colour, to https://www.markdownguide.org/cheat-sheet/. It opens in a new tab (`noopener noreferrer`) so the open form keeps its draft. The helper paragraph stays in the description's `aria-describedby`. The link is a Tab stop between the description textarea and the groups trigger (amends the tab order of create-dish-v2 UI-029 as corrected by issue #55 and recipe-groups UI-065). Supersedes the plain helper text of create-dish-v2-v3 UI-043.
- CU-06 No data, authorization or service change.

## Engineering/operations

- Simple, secure, maintainable, inexpensive. Supabase and static Cloudflare hosting; no separate server without demonstrated need.
- Strict TypeScript, mandatory TDD per [AGENTS.md](../AGENTS.md). Backend Auth/RLS/grants/RPC enforce authorization.
- Browser publishable key is expected; no secret/service-role keys in frontend/artifacts. Actual env files remain ignored.
- Version-controlled migrations before substantial recipe DB work; inspect actual remote schema/history first. No unapproved account/history/schema mutations.
- Approved release direction: GitHub Flow/master, Conventional Commits, SemVer, Release Please/changelog/tags/releases, Actions, Issues/Milestones, exact-release deploy, metadata, retry/rollback and Supabase migrations. Current implementation/verification status is tracked in the roadmap; local CI does not imply hosted release/deployment readiness.
- The owner confirmed GitHub Free for the private repository on 2026-12-03. Do not depend on paid private-repository branch protection or protected environments. CI provides checks; the owner follows green-CI-before-squash as a procedure. Future release publication must have its own explicit validation gate. Do not change subscriptions or billing settings.
- Node 24 LTS agreed target; global OS changes need approval.
- The owner selected intermediate v0.1.0 on 2026-12-04 to exercise delivery, with automatic deployment after publication and manual deployment retry. Before 1.0.0, fix/perf increments patch and feature/breaking increments minor; transition to usable 1.0.0 remains explicit. The owner-approved usable v1.0.0 scope is defined above. The previous tentative v0.2.0 administration assignment is superseded; no additional feature-version numbers or dates are assigned. Actual publication/deployment still requires owner authorization.
- Owner approves significant architectural/security/infrastructure/cost/breaking decisions and commit/push/release/deploy operations.
