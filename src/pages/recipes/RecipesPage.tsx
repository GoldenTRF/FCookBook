import { useRecipeRead } from '@/components/recipes/recipe-state';
import { GroupSelect } from '@/components/recipes/RecipePickers';
import { startTransition, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { recipeService } from '@/services/recipes';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { RecipeEditor } from '@/components/recipes/RecipeEditor';
import { recipeScopes } from '@/components/recipes/recipe-scope';
import type { RecipeScope } from '@/components/recipes/recipe-scope';
import { Button } from '@/components/ui/button';
import { ReadError } from '@/components/recipes/recipe-ui';
import { SuccessToast } from '@/components/recipes/SuccessToast';
import type { SuccessNotice } from '@/components/recipes/SuccessToast';
import { filterRecipesByGroups, keepKnownGroupIds } from '@/lib/recipe-group-filter-rules';
import { readSelectedGroupIds, writeSelectedGroupIds } from '@/lib/recipe-group-filter-storage';
import type { MyRecipeListItem, RecipeGroup, RecipeListItem } from '@/types/recipes';

// `<path>/:id` shows the recipe page instead of the list (docs/ui-specs/recipe-page.md). `editor` opens the create
// form (<path>/new) over the list or the edit form (<path>/:id/edit) over the recipe page. `scope` selects All Recipes
// (/recipes) or My Recipes (/my-recipes, only the current profile's recipes; issue #48).
export function RecipesPage({ editor = false, scope = 'all' }: { editor?: boolean; scope?: RecipeScope }) {
    const { profile, session } = useAuth();
    // All recipe routes share one outlet slot, so the scope is part of the key: switching between /recipes and
    // /my-recipes starts a fresh list, while navigation inside one scope keeps it (and its success notice).
    return <RecipeList editor={editor} scope={scope} key={`${scope}:${session?.user.id ?? ''}:${profile?.id ?? ''}:${profile?.status ?? ''}:${profile?.role ?? ''}`} />;
}
function RecipeList({ editor, scope }: { editor: boolean; scope: RecipeScope }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const { profile } = useAuth();
    const list = recipeScopes[scope];
    const [revision, setRevision] = useState(0);
    // The key above remounts the list on an account change, so the creator id is fixed for this instance.
    const creatorId = profile?.id ?? '';
    const data = useRecipeRead<MyRecipeListItem[] | RecipeListItem[]>(scope === 'mine' ? () => recipeService.listRecipesByCreator(creatorId) : recipeService.listRecipes, revision);
    const filter = useGroupFilter(creatorId, scope === 'mine');
    // The list waits for the first group read too, so a stored filter never flashes unfiltered results; a group retry
    // keeps the list as it is (my-recipes-groups-filter UI-009, UI-012).
    const loading = data.loading || (scope === 'mine' && !filter.groups.settled);
    const showFilter = scope === 'mine' && !loading && !data.error;
    const listed = data.value ?? [];
    const recipes = isMyRecipeList(listed) ? filterRecipesByGroups(listed, filter.selectedIds) : listed;
    // Lives here because all recipe routes render this component, so it survives the navigation that follows a success
    // (issue #53 T-12): to the list after create and delete, to the recipe page after an edit (recipe-page UI-008..UI-011).
    const [notice, setNotice] = useState<SuccessNotice | null>(null);
    // React Router navigates in a transition; the notice joins it so its text reaches the live region in the same
    // commit that removes the modal dialog, not earlier while assistive technology still treats the page as hidden.
    const succeed = (message: string, path: string = list.path) => startTransition(() => {
        setNotice(current => ({ id: (current?.id ?? 0) + 1, message }));
        navigate(path);
    });
    const container = useRef<HTMLDivElement | null>(null);
    const heading = useRef<HTMLHeadingElement | null>(null);
    // Recipe id of the card that opened the recipe page, and whether that page was shown (recipe-page UI-012).
    const openedFrom = useRef<string | null>(null);
    const pageShown = useRef(false);
    useEffect(() => {
        if (id || editor) { pageShown.current = Boolean(id); return; }
        if (!pageShown.current) return;
        pageShown.current = false;
        // Back on the list: focus the originating card, or the list h1 when that card is not rendered.
        const card = openedFrom.current ? container.current?.querySelector<HTMLElement>(`a[href="${list.path}/${openedFrom.current}"]`) : null;
        openedFrom.current = null;
        (card ?? heading.current)?.focus();
    }, [id, editor, list.path]);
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
            onPersisted={() => setRevision(value => value + 1)} onSaved={notice => succeed(notice ?? 'Успешно сохранено', `${list.path}/${id}`)}
            onDeleted={() => startTransition(() => {
                // One transition with the navigation: the page unmounts without re-reading the deleted recipe.
                setRevision(value => value + 1);
                succeed('Успешно удалено');
            })} />
        : <section className={showFilter ? 'space-y-8' : 'space-y-6'}>
            <h1 ref={heading} tabIndex={-1} className="font-serif text-3xl font-semibold">{list.title}</h1>
            {/* my-recipes-groups-filter UI-001, UI-002: full width below sm, a quarter of the list block from sm. */}
            {showFilter && <div className="w-full sm:w-1/4">
                <GroupSelect groups={filter.groups} selected={filter.selected} onToggle={filter.toggle} />
            </div>}
            {loading ? <p role="status">Загрузка рецептов…</p> : data.error ? <ReadError retry={data.retry} /> : recipes.length === 0 ? <div className="space-y-4">
                <p className="text-muted-foreground">{list.empty}</p>
                {scope === 'mine' && <Button asChild><Link to={`${list.path}/new`}>Добавить рецепт</Link></Button>}
            </div> : <div className="@container">
                <div className="grid gap-4 @min-[42rem]:grid-cols-2 @min-[64rem]:grid-cols-3 @min-[64rem]:gap-6">
                    {recipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} scope={scope}
                        onClick={() => { openedFrom.current = recipe.id; }} />)}
                </div>
            </div>}
        </section>}
        {editor && !id && <RecipeEditor scope={scope} onPersisted={() => setRevision(value => value + 1)} onSaved={(_id, notice) => succeed(notice ?? 'Успешно создано')} />}
    </div>
    <SuccessToast notice={notice} onDismiss={dismissed => setNotice(current => current?.id === dismissed ? null : current)} /></>;
}

const noGroups = () => Promise.resolve<RecipeGroup[]>([]);
// Only the My Recipes listing carries group membership; All Recipes items are never filtered.
function isMyRecipeList(items: readonly RecipeListItem[]): items is MyRecipeListItem[] {
    return items.every(item => 'group_ids' in item);
}
// Group filter of My Recipes (my-recipes-groups-filter UI-010, UI-013): the groups are read once with the list, the
// selection is stored per profile and limited to existing groups. A failed group read leaves the stored selection as is.
function useGroupFilter(profileId: string, enabled: boolean) {
    const groups = useRecipeRead(enabled ? () => readGroupsKeepingKnownSelection(profileId) : noGroups);
    const [chosenIds, setChosenIds] = useState(() => enabled ? readSelectedGroupIds(profileId) : []);
    const selectedIds = groups.value ? keepKnownGroupIds(chosenIds, groups.value) : [];
    const selected = groups.value?.filter(group => selectedIds.includes(group.id)) ?? [];
    const toggle = (group: RecipeGroup) => {
        const next = selectedIds.includes(group.id) ? selectedIds.filter(id => id !== group.id) : [...selectedIds, group.id];
        setChosenIds(next);
        writeSelectedGroupIds(profileId, next);
    };
    return { groups, selectedIds, selected, toggle };
}
async function readGroupsKeepingKnownSelection(profileId: string) {
    const groups = await recipeService.listGroups();
    const stored = readSelectedGroupIds(profileId);
    const known = keepKnownGroupIds(stored, groups);
    if (known.length !== stored.length) writeSelectedGroupIds(profileId, known);
    return groups;
}
