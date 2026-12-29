import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { CategoryFilterSelect, GroupFilterSelect } from '@/components/recipes/RecipePickers';
import { useEffect, useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { recipeService } from '@/services/recipes';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { RecipeCardGrid } from '@/components/recipes/RecipeCardGrid';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { recipeScopes } from '@/components/recipes/recipe-scope';
import type { RecipeScope } from '@/components/recipes/recipe-scope';
import { Button } from '@/components/ui/button';
import { GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { RecipeListNoResults, recipeStateButtonClass } from '@/components/recipes/RecipeListStates';
import { ReadError } from '@/components/recipes/recipe-ui';
import { Toasts } from '@/components/common/Toasts';
import { createdRecipeNotice, samePath } from '@/components/recipes/create-recipe-navigation';
import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import type { MyRecipeListItem, RecipeListItem } from '@/types/recipes';
import { useListFilter } from './useListFilter';
import { useRecipeListRoutes } from './useRecipeListRoutes';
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
    const { recipes: listed, container, heading, notify, toasts, cardProps, detailProps } = useRecipeListRoutes({
        list, id, editor, items: data.value, loading, onListChanged: () => setRevision(value => value + 1),
        // recipe-groups-dialog UI-036: a group created in the dialog and saved joins the group filter (one options re-read).
        onGroupsSaved: groups => {
            const known = groupFilter.options.value;
            if (scope === 'mine' && groups.some(group => !known?.some(option => option.id === group.id))) groupFilter.options.retry();
        }
    });
    // Within one filter OR, between the filters AND (issue #93 AC-2).
    const byCategory = filterBySelectedIds<RecipeListItem>(listed, categoryFilter.selectedIds, recipe => recipe.categories.map(({ id }) => id));
    const recipes = isMyRecipeList(byCategory) ? filterBySelectedIds(byCategory, groupFilter.selectedIds, recipe => recipe.group_ids) : byCategory;
    // Issue #89 GC-04: the group options count the whole listing, regardless of either filter, and follow each re-read.
    const groupRecipeCounts = countRecipesByGroup(isMyRecipeList(listed) ? listed : []);
    // recipe-list-states UI-009: no filters while the list has no recipes at all.
    const showFilter = !loading && !data.error && listed.length > 0;
    // UI-004: «Сбросить фильтры» empties every filter of this page and nothing else.
    const resetFilters = () => {
        categoryFilter.clear();
        if (scope === 'mine') groupFilter.clear();
    };
    // A create from the shell's dialog arrives here in that dialog's navigation transition (create-recipe-navigation.ts).
    // Adjusting state during render shows the notice in the same commit that removes the dialog.
    const created = scope === 'mine' ? createdRecipeNotice(location.state) : undefined;
    const [createdOn, setCreatedOn] = useState<string | null>(null);
    if (created !== undefined && createdOn !== location.key) {
        setCreatedOn(location.key);
        notify(created.message, created.tone);
    }
    // Consumed once: clearing the state keeps reload, Back and Forward from replaying the notice.
    useEffect(() => {
        if (created !== undefined) void navigate(samePath(location), { replace: true, state: null });
    }, [created, location, navigate]);
    return <><div ref={container}>
        {id ? <RecipeDetail key={id} id={id} {...detailProps(id)} />
        : <section className={showFilter ? 'space-y-8' : 'space-y-6'}>
            <h1 ref={heading} tabIndex={-1} className="font-serif outline-none text-3xl font-semibold">{list.title}</h1>
            {/* my-recipes-groups-filter UI-001, UI-002, issue #93 AC-3: each field full width and stacked below sm, a quarter
                of the list block in one row from sm; Тип блюда first. */}
            {showFilter && <div className="flex flex-col gap-4 sm:flex-row">
                <div className="w-full sm:w-1/4">
                    <CategoryFilterSelect categories={categoryFilter.options} selected={categoryFilter.selected} onToggle={categoryFilter.toggle} />
                </div>
                {/* groups-page UI-060: as wide as «Тип блюда»; groups are managed on the «Группы» pages (UI-059). */}
                {scope === 'mine' && <div className="w-full sm:w-1/4">
                    <GroupFilterSelect groups={groupFilter.options} recipeCounts={groupRecipeCounts} selected={groupFilter.selected} onToggle={groupFilter.toggle} />
                </div>}
            </div>}
            {/* recipe-list-states UI-001: loading and the read error first, then Empty, No results or the cards. */}
            {loading ? <p role="status">Загрузка рецептов…</p> : data.error ? <ReadError retry={data.retry} />
            : listed.length === 0 ? <EmptyRecipeList {...list.empty} />
            : recipes.length === 0 ? <RecipeListNoResults onReset={resetFilters} />
            : <RecipeCardGrid>
                {recipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} {...cardProps(recipe, recipes)} />)}
            </RecipeCardGrid>}
        </section>}
    </div>
    <Toasts {...toasts} /></>;
}

// recipe-list-states UI-007, UI-008: the button opens the shell's create dialog.
function EmptyRecipeList({ title, text }: { title: string; text: string }) {
    const { openCreateRecipe } = useCreateRecipe();
    return <GroupStateBlock>
        <BookOpen aria-hidden="true" className="size-6 text-icon" />
        <h2 className={groupStateTitleClass}>{title}</h2>
        <p className="text-sm text-muted-foreground">{text}</p>
        <Button aria-haspopup="dialog" onClick={event => openCreateRecipe(event.currentTarget)} className={recipeStateButtonClass}>
            <Plus aria-hidden="true" className="size-4" />Добавить рецепт
        </Button>
    </GroupStateBlock>;
}

// Only the My Recipes listing carries group membership; All Recipes items are never filtered.
function isMyRecipeList(items: readonly RecipeListItem[]): items is MyRecipeListItem[] {
    return items.every(item => 'group_ids' in item);
}
