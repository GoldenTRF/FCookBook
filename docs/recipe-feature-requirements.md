# Recipes — issue #11 requirements

The ingredient requirements in this document are superseded. Issue #21 replaced immediate ingredient creation, and issue #41 ([ADR 0011](decisions/0011-recipe-owned-ingredients.md)) then replaced the shared catalog with recipe-owned ingredients. The listing, permission, category and link requirements remain current.

The UI requirements are also partly superseded. The frozen UI specifications [dish-detail-v2](ui-specs/dish-detail-v2.md) (issue #46) and [create-dish-v2](ui-specs/create-dish-v2.md) (issue #47) replace the following parts:

- D1 and the byte parts of D3, line 48 and the `utf8ByteLength` contract: on 2026-12-09 the owner moved the limits to characters in the browser and in the database (title 1–50, description ≤ 1000, ingredient name 1–30, link label ≤ 30; migration `20261209100000_count_text_limits_in_characters`). The form shows a fixed "N / M символов" counter while the field has focus, see [create-dish-v2-v3](ui-specs/create-dish-v2-v3.md);
- the plain-text description: it is Markdown source and the detail view renders it (create-dish-v2-v3 UI-047 to UI-049);
- the plain description textarea of the form: superseded by the #55 Markdown controls, see [Issue #55 Markdown controls](#issue-55-markdown-controls);
- the D6 modal sizes;
- section C and the detail layout in section D;
- the `RecipeEditorPage` entry point: `/recipes/new` and `/recipes/:id/edit` now render `RecipesPage` with the editor over the list.

Status: **Owner-approved requirements; owner-confirmed behavioral Red and automated Green; visual/live acceptance pending.** Prepared 2026-12-04 on `feat/11-add-dish-creation`. All D1–D6 decisions below are agreed. The owner's current feature request expands the earlier minimal adding-dishes scope to listing, categories, editing and deletion. The approved request supersedes ADR 0003's shared edit/delete permissions: approved members read all recipes but modify only their own; approved administrators modify any recipe. Existing current requirements/ADR are maintained consistently by the coordinator.

## Evidence and protected boundaries

Source inspection: `/recipes`, `/recipes/new`, `/recipes/:id` and `/recipes/:id/edit` currently render placeholders. React/Router, React Hook Form/Zod, Radix and Lucide are available. Supabase Auth/profile guards and the administration backend exist. No recipe service/types/schema/migrations or database integration-test target exist locally. The owner supplied read-only catalog evidence: `public_tables = [profiles]`, `migration_history = NULL`; no existing public recipe tables were reported. Previous profile catalog capture is not a complete replayable database baseline.

Preserve AuthProvider race protection, approved-admin semantics, synthetic username authentication, profile RLS and hard account deletion. Browser permissions are presentation only. Current database authorization must enforce access on every operation, including after the UI becomes stale. Do not add dependencies, Storage, photographs, quantities, cooking steps, search/discovery, Realtime or a general cache without a separate requirement. Ingredient lookup is in scope; recipe search is not.

## Owner-approved decisions

| ID | Decision | Confirmed requirement |
| --- | --- | --- |
| D1 | Byte limits versus character counters | **Approved:** UTF-8 byte limits (title 100, description 300, ingredient 30) in browser and database; show used/max **bytes**, including Cyrillic/emoji correctly. |
| D2 | Required fields | **Approved:** nonblank title required; description and links optional; at least one category and ingredient required. Trim surrounding whitespace on text values; preserve internal whitespace. Empty optional description/label uses the empty string. |
| D3 | Link policy | **Approved:** absolute HTTP/HTTPS URLs only, maximum 2048 characters; optional label maximum 100 UTF-8 bytes. These are application limits, not a universal URL standard. Preserve submitted link order. |
| D4 | Deleting a recipe creator's account | **Approved:** keep recipes and shared ingredients; nullable creator reference becomes null. Only approved administrators can modify recipes without a creator. Preserve the existing account deletion flow. |
| D5 | Backend design | **Approved:** versioned PostgreSQL migration, relational recipe/category/ingredient/link records, current-profile authorization through RLS/authorized RPC and atomic recipe writes. No extra application server. Owner inspects/applies database changes. |
| D6 | Small UI/lookup details | **Approved:** `Отмена` left, `Создать`/`Сохранить` right; desktop modal 60% of page content width and near-full-width mobile; category `Десерт`; case-insensitive ingredient substring search and case-insensitive trimmed uniqueness. |

**Already specified:** selecting a new ingredient in the picker creates it in the shared database immediately and adds it to the unsaved recipe. Cancelling a recipe does not delete that reusable ingredient. Creation failure must not pretend the ingredient was persisted. Concurrent attempts to create the same normalized name must resolve to the same shared ingredient, not duplicate entries.

**Chosen route/order defaults:** newest recipes first, stable ID tie-breaker; `/recipes/:id` opens the recipe page (since issue #70 a page block instead of the list, also on direct navigation; see `docs/ui-specs/recipe-page.md`); `Назад` goes to the list of the same scope (`/recipes` or `/my-recipes`), since issue #82 without adding a history entry (`docs/ui-specs/recipe-page-v2.md`: back in history when opened from a list card, otherwise a replace; the same rule closes the edit dialog and follows a delete); `/recipes/:id/edit` opens a prefilled editor; cancelling editing returns to that recipe detail, cancelling creation returns to `/recipes`. Since #53 a successful create or delete returns to the refreshed list of the same scope with no dialog open; since #70 a successful edit returns to the refreshed recipe page `/recipes/:id` (or `/my-recipes/:id`), and the editor opens over that page; the editor gets the recipe already loaded by the page instead of reading it again, and the page shows the recipe returned by the save without another read (owner decision 2026-12-10, issue #70). On a direct `/recipes/:id/edit` the dialog opens only after the page has loaded the recipe; while it loads, on a read error or when the recipe is not found, only the recipe page with its own state and `Назад` is shown. This supersedes, for edit mode only, the loading, load-error and not-found states inside the editor in `docs/ui-specs/create-dish-v2.md` UI-027 (FROZEN, left unchanged); the no-permission state stays inside the dialog; and a confirmation toast appears at the top center: `Успешно создано`, `Успешно сохранено` or `Успешно удалено`. Since issue #57, saving an edit that changes nothing (the normalized draft equals the stored one, categories and groups compared as sets, and the photo is kept) sends no request and shows no toast; the editor closes as on cancel. The toast slides in from above the page, hides itself after 3 seconds or on click, and slides out slightly faster than it entered. This owner decision (2026-12-09, issue #53, no Figma design) supersedes the post-save navigation of `docs/ui-specs/create-dish-v2.md` UI-025 (FROZEN, left unchanged); the rest of UI-025 stays in force. It uses the recipe dialog card styles and a green `primary` check icon; icon and text sit in a row from `sm` and in a column below it.

No arbitrary maximum number of recipes, links, categories or selected ingredients is approved. The category set is finite. Any additional payload/service limits must be disclosed and approved before dependent implementation.

## A. Database and authorization

Required behavior:

- Only authenticated users with a **current approved profile** can read recipes, category options and shared ingredient data, create dishes or add shared ingredients. Administrator privileges require approved status, as in existing `is_admin()`.
- The database derives recipe authorship from authenticated identity. A caller cannot forge or later change the creator, bypass field validation, or modify another member's recipe by calling the API directly.
- Only the current creator or an approved administrator can update/delete a recipe. Deny guests, pending/rejected/blocked accounts and unrelated approved members. Deletion of creator accounts follows D4.
- Persist title, description, creator, category memberships, selected ingredient memberships and ordered links. Include stable identity and timestamps needed by the chosen API; exact schema still requires the remote inventory; D5 design is approved.
- Seed exactly these selectable categories: `Завтрак`, `Обед`, `Ужин`, `Первое`, `Второе`, `Закуска`, `Перекус`, `Десерт`, `Напиток` (D6 spelling). Superseded by issue #78 (owner decision 2026-12-11): the categories are shown to users as **dish types** (`Тип блюда`, lucide `Utensils` icon, in the recipe form, the list filters and the recipe page) and are exactly `Основное блюдо`, `Суп`, `Салат`, `Гарнир`, `Закуска`, `Десерт`, `Выпечка`, `Напиток`, in this order. `Второе` and `Первое` were renamed to `Основное блюдо` and `Суп` (IDs kept); `Завтрак`, `Обед`, `Ужин` and `Перекус` were removed; a recipe left without any category after the removal got `Основное блюдо`. Multiple selection and the internal identifiers (`recipe_categories`, `category_ids`) are unchanged.
- Ingredients are a shared reusable dictionary. A recipe cannot attach the same ingredient/category twice. New-ingredient persistence is independent of the later recipe save, as specified above.
- Recipe create/update must be atomic across the recipe and its memberships/links. An invalid/denied/failed write leaves no partial recipe or partially replaced relationships. Deletion removes recipe-owned relationships and links, while retaining shared categories/ingredients.
- Enforce agreed UTF-8 byte, empty-value, link and category/ingredient-reference constraints at the backend, not only in form validation.
- Migration must preserve existing accounts/data/authorization. Capture prerequisites and provide owner execution and rollback/recovery instructions; do not repair migration history or push remotely automatically.

Backend acceptance requires real database tests against an isolated database, including forged requests, status revocation, cross-owner writes, invalid payloads, concurrent ingredient creation, atomic rollback and account deletion compatibility. Mocked frontend SDK tests cannot establish RLS correctness. Establish the minimum DB test mechanism before dependent implementation; agents may run the isolated database suites under the AGENTS.md agent execution rule; the owner runs remote provisioning.

### Minimal owner-provided read-only inventory before schema design

Run in the intended Supabase SQL Editor; return results, not secrets:

```sql
select n.nspname as schema_name, c.relname as object_name, c.relkind,
       c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
order by c.relname;

select to_regclass('supabase_migrations.schema_migrations') as migration_history;
```

Completed owner evidence: `public_tables = [profiles]`, `migration_history = NULL`. The new public recipe tables have no name collision in this captured inventory. Preserve captured profile/function contracts; this targeted evidence is not a full database dump.

If recipe-related objects already exist, capture their columns, constraints, grants, policies, triggers and called functions before proposing a migration. If migration history exists, inspect its versions/names separately. The absence of a local migration is not evidence that a remote object is absent.

## B. Domain validation and browser API

- Use the explicit contract below for recipe summaries, full recipes, drafts, categories, ingredients and links. Database authorization remains authoritative.
- Recipe list returns complete visible results without silent server-limit truncation. Use the newest-first/ID-tie ordering above; use the pagination contract below; do not silently invent a hard recipe cap.
- Detail reads return the requested recipe, with category/ingredient/link data. Missing/deleted recipes produce an actionable not-found state.
- Create/update/delete await backend confirmation. Do not announce success or remove data optimistically before the backend accepts the operation.
- New ingredient lookup returns existing matches; show the entered-value creation option **only** when no exact normalized ingredient exists. Creation selects the returned persistent identity. Existing ingredients are selectable and selected ingredients can be removed from the draft.
- Input validation covers agreed boundaries, multibyte text, whitespace, optional/empty link labels, safe links and duplicate selections. A missing label displays the URL; a present label displays the label while linking to the URL.
- Safe Russian errors preserve the editable draft and allow retry; prevent duplicate submissions. Ignore obsolete list/detail/lookup results after navigation, account changes or a newer request. A failed mutation must not fabricate saved state.
- Never render external labels as HTML. Link navigation must not execute script/data protocols. New-tab behavior, if chosen, must protect the opener.

## C. Creation/editing UI

- Replace only approved recipe placeholders; existing shell/navigation and theme behavior remain.
- Title and optional description: ordinary labeled input controls, label upper left with clear foreground, agreed usage/max counter upper right in muted color. Accessible association and validation messages are required.
- Categories: add-category popover with fixed options and multi-select; each selected category is a pill with fully rounded border and text of its own stable color. Provide legible light/dark variants and non-color selection cues.
- Ingredients: separate section and add-ingredient popover with search. Existing matches and conditional new-value creation option follow B. Selected ingredient chips share one color. Loading/error/no-results and keyboard/touch behavior must work.
- Links: separate section; allow adding/editing/removing URL and optional label, preserve order, render valid links as accent-colored named buttons using the URL fallback. Exact link limits follow D3.
- Footer: red `Отмена`, green `Создать`; editing preloads all persisted fields and uses green `Сохранить`. Footer alignment follows D6. Cancel causes no recipe write; previously created shared ingredients remain.
- Keep fields on validation/API failure; disable conflicting operations during submission; announce errors and success accessibly. Successful creation/update refreshes the visible canonical data.

## D. Recipe list and detail UI

- `Все рецепты` shows responsive V2 cards for the recipes visible to approved users. Each card has the shared placeholder photo with a 70% black overlay and a centered white outlined `Placeholder` label, followed by category pills and the recipe title. The grid uses one, two, or three columns as space allows. On hover the card border and shadow highlight the card while the title keeps its color. Keyboard focus has its own visible cue.
- Activating a card opens the recipe page at the scoped URL (`/recipes/:id` or `/my-recipes/:id`): the detail card is a page block stretched to the content container, edge to edge below `sm`, and the page scrolls as a whole. Superseded by issue #70; the frozen spec `docs/ui-specs/recipe-page.md` is authoritative (it replaced the earlier blocking modal).
- Upper-left `Назад` includes a default chevron-left icon (no arrow shaft). Display the creation fields as read-only content with category/ingredient/link treatments retained.
- Only creator/approved administrator sees bottom-left `Удалить` and `Редактировать`. Backend denial still handles stale permissions safely.
- Delete opens a second accessible confirmation naming the dish. Cancel keeps the dish. Confirm awaits backend deletion, then closes/updates the list. Failure preserves the dish and shows retryable error.
- Edit opens the prefilled editor; save returns to the refreshed list with canonical values and the success toast (#53). Direct URLs, closing and cancel destinations follow the chosen route defaults above.
- Include loading, empty, not-found, load/mutation error and retry states. Support keyboard activation, popover/dialog focus management and focus restoration, screen-reader labels, touch, both themes and narrow viewports.

## Shared implementation contract

Names/interfaces below are shared contracts for Test-creator and implementators; implementation files do not exist yet. If inventory reveals conflicting existing objects, coordinator revises the contract before dependent tests/implementation rather than overwriting live objects.

### Types and domain (`src/types/recipes.ts`, `src/lib/recipe-rules.ts`)

```ts
interface RecipeSummary {
    id: string; title: string; description: string; created_by: string | null;
    created_at: string; updated_at: string;
}
interface Category { id: string; name: string }
interface RecipeListItem extends RecipeSummary { categories: Category[] }
interface Ingredient { id: string; name: string }
interface RecipeLink { url: string; label: string }
interface Recipe extends RecipeListItem {
    ingredients: Ingredient[]; links: RecipeLink[];
}
interface RecipeDraft {
    title: string; description: string;
    category_ids: string[]; ingredient_ids: string[]; links: RecipeLink[];
}
```

Export all types. Fixed category IDs (issue #78): `main-course`, `first-course`, `salad`, `side-dish`, `appetizer`, `dessert`, `baking`, `drink`, in the approved Russian display order. Ingredient/recipe IDs are UUID strings. Category display colors live in the UI, not user-editable data.

Export `utf8ByteLength(value: string): number`, `recipeDraftSchema` (Zod schema accepting/normalizing the draft above), and `ingredientNameSchema`. Zod validates required title, byte limits, nonempty unique category/ingredient selections, exact category IDs and links. Ingredient names are nonblank after trimming; matching/uniqueness is case-insensitive after trimming, with original display case retained. URL limit counts Unicode characters; browser and database agree. No title truncation or silent invalid-value coercion. Browser edit authorization derives from the current `useAuth` profile and immutable `created_by`; server repeats authorization independently.

### Browser service (`src/services/recipes.ts`)

Export `recipeService` with Promise methods:

```ts
listRecipes(): Promise<RecipeListItem[]>;
getRecipe(id: string): Promise<Recipe | null>;
listCategories(): Promise<Category[]>;
searchIngredients(query: string): Promise<Ingredient[]>;
createIngredient(name: string): Promise<Ingredient>;
createRecipe(draft: RecipeDraft): Promise<Recipe>;
updateRecipe(id: string, draft: RecipeDraft): Promise<Recipe>;
deleteRecipe(id: string): Promise<void>;
```

SDK boundary errors reject; UI maps them to safe Russian feedback. Missing detail returns null. Create/update return the canonical detail after successful save, not a fabricated local object. If the save RPC confirms an ID but the detail reload fails or returns null, reject with exported `RecipeSavedReadError` carrying readonly `recipeId: string` and the original `cause`. The editor treats it as a successful save: it refreshes the list, returns to `/recipes` with the success toast (#53) and does not offer to repeat creation. A detail reload failure after save is a load error, not proof that the write failed. Delete resolves only on confirmed backend success.

List reads `recipes` summary columns and embeds categories through `recipe_category_memberships` in the same request. The exact count, `created_at DESC, id ASC` order, and bounded ranges (100 requested rows) apply to recipes. Advance by the actual returned length until the exact count is reached, and reject missing counts, stalled or incomplete reads, and page errors. Map embedded categories to the fixed approved display order. Ingredient search trims the query, matches literal case-insensitive substrings (escape SQL wildcard characters), sorts `name ASC, id ASC`, paginates completely using the same count contract, and handles an empty query as all dictionary options. No hidden result cap. Search response staleness is handled by the picker caller.

### Database wire contract

Proposed migration owns `recipes`, `recipe_categories`, `ingredients`, `recipe_category_memberships`, `recipe_ingredient_memberships`, `recipe_links`. `recipes.created_by` references `profiles(id) ON DELETE SET NULL`; recipe-owned children cascade on recipe deletion. Category keys are fixed text IDs; shared ingredient IDs are UUIDs; dictionary normalized-name uniqueness is enforced in PostgreSQL. Recipe summaries expose exactly the fields above. Relationship rows preserve uniqueness; links have an ordinal for submitted order. Detail categories use fixed category order; ingredients preserve selected order for editing.

Authenticated clients receive approved-only RLS SELECT on recipe/dictionary/relationship tables and EXECUTE only on authorized RPC; no direct INSERT/UPDATE/DELETE grant on feature tables. RPC functions use explicit authorization, fully qualified objects and a fixed empty search path. Derive author from `auth.uid()`, never payload metadata. Serialize update/delete against the target recipe row so a concurrent delete cannot produce partial replacement data. Subsequent accepted edits may replace the prior saved version; no separate merge/version conflict UI is introduced.

| RPC | Input | Result |
| --- | --- | --- |
| `get_recipe` | `p_recipe_id: uuid` | `jsonb` Recipe object (since issue #147 with facts, `author_username`, `steps`, `ingredient_groups` and extended ingredients; `Recipe` in `src/types/recipes.ts`), or null if missing or unreadable |
| `save_recipe` | `p_recipe_id: uuid or null`, `p_title: text`, `p_description: text`, `p_category_ids: text[]`, `p_ingredient_ids: uuid[]`, `p_links: jsonb` array of `{url,label}` | UUID of the saved recipe; null input ID means create |
| `delete_recipe` | `p_recipe_id: uuid` | true after successful deletion |
| `create_ingredient` | `p_name: text` | `jsonb` Ingredient object; an existing normalized match returns the existing identity |

Use SQLSTATE `42501` for denied access, `22023` for invalid payload/references and `P0002` for missing update/delete targets. `get_recipe` still denies nonapproved callers before exposing any object. SDK error objects stay internal to services/UI error mapping; do not display raw SQL details. Validate the entire save payload before committing any recipe/relationship changes. Ingredient creation remains a separate immediate operation. Database and API-agent contracts must be reviewed together before implementation begins.

### UI entry points and shared ownership

`src/pages/recipes/RecipesPage.tsx` exports `RecipesPage` for `/recipes` and `/recipes/:id`; it renders the list and, for an ID, the recipe page instead of the list (issue #70). The original `RecipeEditorPage` no longer exists: `/recipes/:id/edit` renders `RecipesPage` with the editor over the recipe page, and `/recipes/new` redirects to `/my-recipes` with the create dialog open (see [requirements](requirements.md), «Create a recipe from any page»). Pages have no mandatory external props: router/useAuth/service supply state. Internal components may be split by the sole UI owner without inventing a public API for each widget. Keep `/` and `/random` placeholders. Router tests must mock the new service boundary, preserving importability with no Supabase environment configuration.

Use accessible Russian names: `Название блюда`, `Описание` (issue #104), `Категории`, `Ингредиенты`, `Ссылки`, `Добавить категорию`, `Добавить ингредиент`, `Поиск ингредиента`, `Добавить ссылку`, `Ссылка`, `Название ссылки`, `Отмена`, `Создать`, `Сохранить`, `Назад`, `Удалить`, `Редактировать`. Since issue #78 the category field, the list filters and the recipe page section are named `Тип блюда` (form heading `Выберите тип блюда`, option list `Типы блюд`, error `Выберите хотя бы один тип блюда.`). Recipe page block (article) accessible name is the recipe title. Ingredient creation result carries the entered ingredient name; category/ingredient removals have names identifying their target. These names provide behavioral test selectors; tests must not depend on arbitrary component structure or private helpers.

## Isolated database test mechanism

Host `psql` is absent; `/usr/bin/docker` is available, but daemon/image availability has not been checked. Use owner-started disposable PostgreSQL (no package dependency/install): Docker container with an explicit test-only name/database, then `docker exec … psql -v ON_ERROR_STOP=1`. Test-creator owns SQL tests and an explicit Node-built-in runner under `tests/recipes-db/`; the database implementator owns only migration SQL. Runner takes the disposable container name explicitly, applies the existing-auth fixture, optionally applies feature migrations when present, then executes real SQL assertions. Missing feature migration must not abort before assertions or count as behavioral Red: bootstrap only legacy contracts, then assertions explicitly diagnose missing feature capabilities. Missing PostgreSQL/tooling is a blocker, not expected Red. No silently skipped DB success.

The legacy fixture recreates only the captured prerequisite contracts: auth users, authenticated role/JWT `auth.uid()`, profile enum/table/FKs and `is_approved()`/`is_admin()` behavior. It does not implement recipe capabilities. Assertions use distinct disposable approved members/admin and denied statuses, set role/JWT identity, and exercise actual SQL reads/RPC/writes. Transaction rollback isolates normal cases; concurrent ingredient creation/update-delete tests use separate psql sessions and explicit cleanup. Verify real constraints, grants/RLS, RPC denial, payload validation, ownership forgery resistance, cross-owner access, atomic failures and creator deletion. Expose an explicit DB test command separately from Vitest; owner provisioning/test commands and expected assertion counts are supplied with the test package. Do not target or reset the production database. This fixture verifies recipe integration with captured Auth SQL contracts; real Supabase Auth deletion remains an owner live acceptance check.

## Acceptance and test grouping

| Group | Required observable scenarios | Appropriate level |
| --- | --- | --- |
| Authorization/persistence | Approved creation/read; denied nonapproved access; owner/admin writes; denied other-owner writes/forged author; atomic create/update/delete; account deletion compatibility; ingredient uniqueness | Real isolated PostgreSQL integration; UI guard tests supplement |
| Validation | Exact boundaries and overflows for ASCII/Cyrillic/emoji; required values; links/labels/fallback; duplicate memberships | Domain unit plus backend integration |
| API | Correct payload/results; complete pagination; lookup/new ingredient behavior; safe failures; stale responses and duplicate writes | Service contract/integration |
| Editor | Fields/counters; all category options; ingredient lookup/create/failure; links; cancel; create/edit/save and retained draft | Testing Library component integration |
| List/detail | Cards/hover-focus styling; modal open/back/focus; owner/admin controls; confirmation success/failure; refresh; missing/loading/empty/error | Component integration and owner visual/live acceptance |
| Regression | Existing authentication/admin/navigation; route graph with absent Supabase environment configuration | Existing bounded suites plus owner full regression |

Explicit expected test counts can be stated only after the approved test package is written and reviewed. Do not claim predetermined counts are observed results. Missing dependencies/import typos or zero discovered tests are not behavioral Red.

## Agent handoff and execution gates

1. **Doc-validator:** owns this document only. Owner decisions are agreed. Coordinator updates canonical requirements and ADR consistency; the working isolated DB test execution remains a prerequisite for dependent implementation.
2. **Test-creator:** receives approved requirements and agreed public interfaces; owns new recipe test files and necessary regression-test changes only. It writes tests first, reports exact commands and predicted Red/Green counts; no feature implementation. The owner executes and confirms actual Red before implementation.
3. **Implementator — database:** owns new migration/DB tests support, schema/RPC/RLS and DB setup documentation. Must first establish the test mechanism against the captured remote inventory. Publishes agreed wire contracts for frontend agents.
4. **Implementator — domain/API:** owns new recipe types, validation and service files. Depends on agreed DB contract; no route/UI edits.
5. **Implementator — UI:** owns new recipe components/pages and recipe routing changes. Depends on agreed typed API; no DB/service/test-owned file edits. UI can proceed concurrently only after interfaces are fixed.
6. **Coordinator:** assigns disjoint file ownership, reviews real changes/tests/security boundaries, integrates documentation, requests corrections and provides commands. No concurrent edits to shared files. New agents handle subsequent owner-reported Red fixes.

The owner's task-specific requested test-package workflow is recorded above; actual Red remains a prerequisite, and no implementation begins before verified Red. Owner executes full/lengthy checks and all remote changes. Final owner regression commands from repository root remain `npm test`, `npm run lint`, `npm run build`; isolated DB setup/testing and live acceptance commands must be added when the approved backend/test mechanism is known. No commit, push, release or deployment is performed by this requirements phase.

## Issue #55 Markdown controls

Owner decision of 2026-12-09. There is no Figma design; the reference is GitHub's comment field. The frozen specs stay unchanged. Code and tests cite these IDs.

- **M-01:** the description field has the tabs `Текст` (the default, with the textarea) and `Просмотр`. Switching between them keeps the text.
- **M-02:** `Просмотр` renders the description with the detail view's `RecipeMarkdown`, with the same sanitising. An empty or whitespace-only description shows `Нечего показывать`. The area is at least 118px high and scrolls inside itself.
- **M-03:** a toolbar labelled `Форматирование` is visible only on `Текст`. Its icon buttons, in order, are Заголовок, Жирный, Курсив, Ссылка, then a separator, then Маркированный список, Нумерованный список and Чек-лист. Each button has a Russian `aria-label` and a `title`.
- **M-04:** the buttons work like GitHub's:
  - Заголовок toggles `### ` on the selected lines.
  - Жирный (`**…**`) and Курсив (`_…_`) wrap or unwrap the selection, or insert the markers around the caret.
  - Ссылка turns a selection into `[text](url)` with `url` selected, or inserts `[](url)` with the caret inside the brackets.
  - The list buttons toggle `- `, `1. ` (numbered in sequence) or `- [ ] ` on the selected lines. A list started mid-line begins on a new line.
- **M-05:** toolbar edits go through the same path as typing: the error is cleared and the counter updates. An action whose result would exceed the 1000-character limit changes nothing.
- **M-06:** the buttons do not take the textarea's selection. The toolbar is one Tab stop, and the arrow keys move between its buttons.
- **M-07:** a description validation error while `Просмотр` is open switches back to `Текст` and focuses the textarea.
- **M-08:** while the recipe is saving, the tabs and buttons are disabled.
- **M-09:** one bordered frame in the field tokens holds the tabs, the toolbar and the textarea or preview. The frame shows the rest, hover, focus, invalid and disabled states. The hint, counter and error stay outside the frame. The tabs and buttons are 32px.
- **M-10:** below `sm` the toolbar has its own row and scrolls horizontally in one line. From `sm`, the tabs and the toolbar share a row.
- **M-11:** the tabs follow the tablist semantics. The textarea keeps its label, `aria-describedby` and `aria-invalid`. The toolbar has `aria-controls` pointing at the textarea.
- **M-12:** Ctrl+Z / Cmd+Z right after a toolbar action undoes it, and Redo applies it again, as with typed text. This uses the browser's own undo stack: `execCommand('insertText')`, or `execCommand('delete')` for a pure removal. Where the browser does not support it, the edit is still applied, but without undo.

Owner corrections after the first manual check (2026-12-09):

- **M-13:** the frame looks disabled only while the form is saving, on either tab: when the textarea or the tabs are disabled. Disabled elements inside the preview, such as task-list checkboxes, do not dim it.
- **M-14:** Enter in a list item of the textarea continues the list, as on GitHub:
  - In a bulleted, numbered or task item with text, Enter starts the next item with the same indentation and marker. A numbered item gets the next number, and a task item always gets an unchecked box. Text after the caret moves into the new item.
  - Enter in an empty item removes its marker and leaves an empty line, so the second Enter leaves the list.
  - Shift+Enter, IME composition, a non-empty selection, a caret inside the marker and a result over the limit keep the default newline.
  - The edit is undoable, as in M-12.
- **M-15:** in the recipe card, task-list checkboxes can be ticked by any user who can open the recipe. Ticks are kept on the device (`localStorage` key `fcookbook:recipe-tasks:<recipeId>`, value `{ hash, ticks }`: a hash of the description, never its text, and ticks by task-item order in the document) and never change the recipe or the database. Each box starts from its `[ ]` or `[x]` in the text. Saved ticks reset when the description text changes. When storage is unavailable, ticks work until the card is closed. Each checkbox is named by its item text. The editor preview keeps its checkboxes disabled.

This section supersedes the following frozen requirements:

- create-dish-v2-v3: the "no preview, no toolbar" scope and the details of UI-037 and UI-042.
- create-dish-v2 UI-029: the tab order is now title, `Текст` tab, toolbar, textarea, category. The 44px target size does not apply to these controls; they are 32px.
- create-dish-v2 UI-007 and create-dish-v2-v2 UI-032, for the description field only: the border and its states belong to the frame, not the textarea.
- create-dish-v2-v3 UI-043: the hint sits directly below the frame.
- create-dish-v2-v3 UI-047, in the recipe card only: task-list checkboxes can be ticked (M-15).
