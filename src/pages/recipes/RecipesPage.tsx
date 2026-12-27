import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { CategoryFilterSelect, GroupFilterSelect } from '@/components/recipes/RecipePickers';
import { startTransition, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { recipeService } from '@/services/recipes';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { recipeCardActionsId } from '@/components/recipes/recipe-card-ids';
import type { RecipeCardActionHandlers } from '@/components/recipes/RecipeCardActions';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { RecipeGroupsDialog } from '@/components/recipes/RecipeGroupsDialog';
import { recipeScopes } from '@/components/recipes/recipe-scope';
import type { RecipeScope } from '@/components/recipes/recipe-scope';
import { Button } from '@/components/ui/button';
import { ReadError } from '@/components/recipes/recipe-ui';
import { ErrorToast, SuccessToast } from '@/components/recipes/SuccessToast';
import { useRecipeReactions } from '@/components/recipes/useRecipeReactions';
import type { SuccessNotice } from '@/components/recipes/SuccessToast';
import { createdRecipeNotice, samePath } from '@/components/recipes/create-recipe-navigation';
import { isOpenedFrom, recipeEntryState, useLeaveRecipeEntry } from '@/components/recipes/recipe-history';
import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import type { MyRecipeListItem, RecipeListItem } from '@/types/recipes';
import { useListFilter } from './useListFilter';
import { countRecipesByGroup } from './groupRecipeCounts';

// `<path>/:id` shows the recipe page instead of the list (docs/ui-specs/recipe-page.md). `editor` opens the edit form
// (<path>/:id/edit) over the recipe page; the create dialog belongs to the app shell (CreateRecipeProvider). `scope`
// selects All Recipes (/recipes) or My Recipes (/my-recipes, only the current profile's recipes; issue #48).
export function RecipesPage({ editor = false, scope = 'all' }: { editor?: boolean; scope?: RecipeScope }) {
    const { profile, session } = useAuth();
    // All recipe routes share one outlet slot, so the scope is part of the key: switching between /recipes and
    // /my-recipes starts a fresh list, while navigation inside one scope keeps it (and its success notice).
    return <RecipeList editor={editor} scope={scope} key={`${scope}:${recipeAccessKey(session?.user.id, profile)}`} />;
}
function RecipeList({ editor, scope }: { editor: boolean; scope: RecipeScope }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const { profile } = useAuth();
    const list = recipeScopes[scope];
    const location = useLocation();
    const [revision, setRevision] = useState(0);
    // A recipe created in the shell's dialog re-reads the list (exactly once, CreateRecipeProvider).
    const { createdRevision } = useCreateRecipe();
    // The key above remounts the list on an account change, so the creator id is fixed for this instance.
    const creatorId = profile?.id ?? '';
    const data = useRecipeRead<MyRecipeListItem[] | RecipeListItem[]>(scope === 'mine' ? () => recipeService.listRecipesByCreator(creatorId) : recipeService.listRecipes,
        `${revision}:${createdRevision}`);
    // Categories filter both scopes, each page with its own stored selection; groups filter My Recipes only (issue #93).
    const categoryFilter = useListFilter(recipeService.listCategories, scope === 'mine' ? 'my-recipes-categories' : 'all-recipes-categories', creatorId);
    const groupFilter = useListFilter(recipeService.listGroups, 'my-recipes-groups', creatorId, scope === 'mine');
    // The list waits for the first category and group reads too, so a stored filter never flashes unfiltered results; a
    // retry of either keeps the list as it is (my-recipes-groups-filter UI-009, UI-012; issue #93 AC-4).
    const loading = data.loading || !categoryFilter.options.settled || (scope === 'mine' && !groupFilter.options.settled);
    const showFilter = !loading && !data.error;
    // A publication change from a card patches its status here, without a re-read (recipe-card-0-5-0 UI-032); the patches
    // belong to one list read, so the next read drops them.
    const [published, setPublished] = useState<{ list: typeof data.value; byId: Record<string, boolean> }>({ list: undefined, byId: {} });
    const patches = published.list === data.value ? published.byId : {};
    const listed = (data.value ?? []).map(recipe => recipe.id in patches ? { ...recipe, is_published: patches[recipe.id] } : recipe);
    // Within one filter OR, between the filters AND (issue #93 AC-2).
    const byCategory = filterBySelectedIds<RecipeListItem>(listed, categoryFilter.selectedIds, recipe => recipe.categories.map(({ id }) => id));
    const recipes = isMyRecipeList(byCategory) ? filterBySelectedIds(byCategory, groupFilter.selectedIds, recipe => recipe.group_ids) : byCategory;
    // Issue #89 GC-04: the group options count the whole listing, regardless of either filter, and follow each re-read.
    const groupRecipeCounts = countRecipesByGroup(isMyRecipeList(listed) ? listed : []);
    // Lives here because all recipe routes render this component, so it survives the navigation that follows a success
    // (issue #53 T-12): to the list after create and delete, to the recipe page after an edit (recipe-page UI-010, UI-011; recipe-page-v2 UI-018, UI-019).
    const [notice, setNotice] = useState<SuccessNotice | null>(null);
    const notify = (message: string) => setNotice(current => ({ id: (current?.id ?? 0) + 1, message }));
    // Reaction changes from the recipe page (and the picker) live here, so the card shows them too (recipe-reactions UI-030..UI-033).
    const [reactionError, setReactionError] = useState<SuccessNotice | null>(null);
    const reactionsOf = useRecipeReactions(data.value, () => setReactionError(current => ({ id: (current?.id ?? 0) + 1, message: 'Не удалось сохранить реакцию' })));
    // A success leaves its entry by going back or by a replace (recipe-page-v2 UI-017..UI-019). The notice waits for
    // the location to change and is set while rendering that change, so its text reaches the live region in the same
    // commit that removes the modal dialog, not earlier while assistive technology still treats the page as hidden.
    // A browser reports Back as a later popstate, so a notice set together with the navigate call would come too early.
    const [leaving, setLeaving] = useState<{ from: string; message: string } | null>(null);
    if (leaving && leaving.from !== location.key) {
        setLeaving(null);
        notify(leaving.message);
    }
    // Shared by the page's own ways out, so a second one before the first lands is ignored (recipe-history.ts).
    const leave = useLeaveRecipeEntry();
    const succeed = (message: string, origin: 'list' | 'page', path: string) => startTransition(() => {
        if (leave(origin, path)) setLeaving({ from: location.key, message });
    });
    // A create from the shell's dialog arrives here in that dialog's navigation transition (create-recipe-navigation.ts).
    // Adjusting state during render shows the notice in the same commit that removes the dialog.
    const created = scope === 'mine' ? createdRecipeNotice(location.state) : undefined;
    const [createdOn, setCreatedOn] = useState<string | null>(null);
    if (created !== undefined && createdOn !== location.key) {
        setCreatedOn(location.key);
        notify(created);
    }
    // Consumed once: clearing the state keeps reload, Back and Forward from replaying the notice.
    useEffect(() => {
        if (created !== undefined) void navigate(samePath(location), { replace: true, state: null });
    }, [created, location, navigate]);
    const container = useRef<HTMLDivElement | null>(null);
    const heading = useRef<HTMLHeadingElement | null>(null);
    // The card that opened the recipe page (its link) or the edit form (its ⋯), and whether that page was shown
    // (recipe-page UI-012, recipe-card-0-5-0 UI-027).
    const openedFrom = useRef<{ id: string; target: 'link' | 'actions' } | null>(null);
    const pageShown = useRef(false);
    useEffect(() => {
        if (id || editor) { pageShown.current = Boolean(id); return; }
        // A list re-read (after a save or delete) is awaited, so the card it shows can take focus.
        if (!pageShown.current || loading) return;
        pageShown.current = false;
        // Back on the list: focus the originating card link or ⋯, or the list h1 when that card is not rendered.
        const origin = openedFrom.current;
        const selector = origin && (origin.target === 'actions' ? `[id="${recipeCardActionsId(origin.id)}"]` : `a[href="${list.path}/${origin.id}"]`);
        const card = selector ? container.current?.querySelector<HTMLElement>(selector) : null;
        openedFrom.current = null;
        (card ?? heading.current)?.focus();
    }, [id, editor, list.path, loading]);
    // The edit form opened from a card returns to the list, otherwise to the recipe page (recipe-card-0-5-0 UI-027).
    const editorOrigin = isOpenedFrom(location.state, 'list') ? 'list' : 'page';
    const editorExit = (recipeId: string) => editorOrigin === 'list' ? list.path : `${list.path}/${recipeId}`;
    // recipe-card-0-5-0 UI-019: the card ⋯ only on the current user's own recipes (administrators included).
    // Shared by the card and the recipe page, so a change on either one shows on the card (UI-032).
    const patchPublished = (recipeId: string, value: boolean) =>
        setPublished(current => ({ list: data.value, byId: { ...(current.list === data.value ? current.byId : {}), [recipeId]: value } }));
    const ownActions = (recipe: RecipeListItem): RecipeCardActionHandlers | undefined => recipe.created_by === null || recipe.created_by !== profile?.id ? undefined : {
        onEdit: () => {
            openedFrom.current = { id: recipe.id, target: 'actions' };
            void navigate(`${list.path}/${recipe.id}/edit`, { state: recipeEntryState('list') });
        },
        onPublished: value => {
            patchPublished(recipe.id, value);
            notify(value ? 'Рецепт опубликован' : 'Рецепт скрыт');
        },
        // recipe-reactions UI-029: the card picker saves through the same list-level reactions as the recipe page.
        onReact: reaction => { reactionsOf(recipe.id, recipe.reactions).choose(reaction); }
    };
    useEffect(() => {
        const element = container.current;
        if (!element) return;
        const measure = () => {
            const width = element.getBoundingClientRect().width;
            if (width > 0) element.style.setProperty('--recipe-content-width', `${width}px`);
        };
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(element);
        window.addEventListener('resize', measure);
        return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
    }, []);
    return <><div ref={container}>
        {id ? <RecipeDetail key={id} id={id} editing={editor} scope={scope}
            onBack={() => leave('list', list.path)} onCloseEditor={() => leave(editorOrigin, editorExit(id))}
            onPersisted={() => setRevision(value => value + 1)} onSaved={notice => succeed(notice ?? 'Успешно сохранено', editorOrigin, editorExit(id))}
            // The page stays where it is: only the notice, no navigation (recipe-context-menu-v2 UI-024).
            onPublished={published => { patchPublished(id, published); notify(published ? 'Рецепт опубликован' : 'Рецепт скрыт'); }}
            reactionsOf={read => reactionsOf(id, read)}
            onDeleted={() => startTransition(() => {
                // The list re-reads once; the page reads by recipe id only, so the deleted recipe is never re-read.
                setRevision(value => value + 1);
                succeed('Успешно удалено', 'list', list.path);
            })} />
        : <section className={showFilter ? 'space-y-8' : 'space-y-6'}>
            <h1 ref={heading} tabIndex={-1} className="font-serif outline-none text-3xl font-semibold">{list.title}</h1>
            {/* my-recipes-groups-filter UI-001, UI-002, issue #93 AC-3: each field full width and stacked below sm, a quarter
                of the list block in one row from sm; Тип блюда first. */}
            {showFilter && <div className="flex flex-col gap-4 sm:flex-row">
                <div className="w-full sm:w-1/4">
                    <CategoryFilterSelect categories={categoryFilter.options} selected={categoryFilter.selected} onToggle={categoryFilter.toggle} />
                </div>
                {/* GM-01: the icon-only «Настроить группы» sits 4px after «Группы» (owner change 2026-12-10). From sm the group
                    is a quarter of the list block plus the gap and the 44px button, so the field stays as wide as «Тип блюда».
                    GM-09: after a change the page re-reads only its group list; the filter drops deleted groups. */}
                {scope === 'mine' && <div className="flex w-full items-center gap-1 sm:w-[calc(25%+3rem)]">
                    <div className="min-w-0 flex-1">
                        <GroupFilterSelect groups={groupFilter.options} recipeCounts={groupRecipeCounts} selected={groupFilter.selected} onToggle={groupFilter.toggle} />
                    </div>
                    <RecipeGroupsDialog onChanged={groupFilter.options.retry} />
                </div>}
            </div>}
            {loading ? <p role="status">Загрузка рецептов…</p> : data.error ? <ReadError retry={data.retry} /> : recipes.length === 0 ? <div className="space-y-4">
                <p className="text-muted-foreground">{list.empty}</p>
                {scope === 'mine' && <AddRecipeButton />}
            </div> : <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3 min-[100rem]:grid-cols-4">
                {/* recipe-card-0-5-0 UI-001 with app-shell-margins-v2 UI-008: one column, two from 768px, three from 1280px,
                    four from 1600px (viewport breakpoints). */}
                {recipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} scope={scope} actions={ownActions(recipe)}
                    reactions={reactionsOf(recipe.id, recipe.reactions)}
                    onClick={() => { openedFrom.current = { id: recipe.id, target: 'link' }; }} />)}
            </div>}
        </section>}
    </div>
    <SuccessToast notice={notice} onDismiss={dismissed => setNotice(current => current?.id === dismissed ? null : current)} />
    <ErrorToast notice={reactionError} onDismiss={dismissed => setReactionError(current => current?.id === dismissed ? null : current)} /></>;
}

function AddRecipeButton() {
    const { openCreateRecipe } = useCreateRecipe();
    return <Button aria-haspopup="dialog" onClick={event => openCreateRecipe(event.currentTarget)}>Добавить рецепт</Button>;
}

// Only the My Recipes listing carries group membership; All Recipes items are never filtered.
function isMyRecipeList(items: readonly RecipeListItem[]): items is MyRecipeListItem[] {
    return items.every(item => 'group_ids' in item);
}
