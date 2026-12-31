import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Compass, Heart } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { GroupLoadError, GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { Skeleton } from '@/components/common/Skeleton';
import { formatRecipeCount } from '@/components/recipes/formatRecipeCount';
import { FavouriteGhostCard } from '@/components/recipes/FavouriteGhostCard';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { recipeCardFavouriteId, recipeCardFirstControl } from '@/components/recipes/recipe-card-ids';
import { RecipeCardGrid, RecipeCardGridSkeleton } from '@/components/recipes/RecipeCardGrid';
import { RecipeListFilters } from '@/components/recipes/filters';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { RecipeListNoResults, recipeStateButtonClass } from '@/components/recipes/RecipeListStates';
import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { Toasts } from '@/components/common/Toasts';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import { recipeService } from '@/services/recipes';
import { categoryFilterSection } from '@/pages/recipes/listFilterSections';
import { useListFilter } from '@/pages/recipes/useListFilter';
import { useCardFactFilters } from '@/pages/recipes/useCardFactFilters';
import { useGhostRemoval } from '@/pages/recipes/useGhostRemoval';
import { useRecipeListRoutes } from '@/pages/recipes/useRecipeListRoutes';
import type { AvailableFavoriteRecipe, FavoriteListEntry } from '@/types/recipes';

const list = { path: '/favourites', title: 'Избранное' };

/**
 * «Избранное» at `/favourites`, its recipes at `/favourites/:id` and `/favourites/:id/edit` (docs/ui-specs/favourites-page.md).
 * Keyed by account, so no state crosses accounts.
 */
export function FavouritesPage({ editor = false }: { editor?: boolean }) {
    const { profile, session } = useAuth();
    return <FavouritesView key={recipeAccessKey(session?.user.id, profile)} editor={editor} />;
}

function FavouritesView({ editor }: { editor: boolean }) {
    const { id } = useParams();
    const { profile } = useAuth();
    const profileId = profile?.id ?? '';
    // Read once on mount and on «Повторить» (UI-037); a ♥ change never re-reads (UI-020..UI-022). Edits and deletes re-read
    // like the other lists (UI-017, UI-031).
    const [revision, setRevision] = useState(0);
    const read = useRecipeRead<FavoriteListEntry[]>(recipeService.listFavoriteEntries, revision);
    // One array per read: the list routes keep their card patches per read identity.
    const readable = useMemo(() => read.value?.filter((entry): entry is AvailableFavoriteRecipe => !entry.is_unavailable), [read.value]);
    // UI-012: stored per user under its own name.
    const categoryFilter = useListFilter(recipeService.listCategories, 'favourites-categories', profileId);
    // recipe-filters-difficulty-time UI-008: «Сложность» and «Время приготовления» stored per user too.
    const factFilters = useCardFactFilters('favourites', profileId);
    const resetFilters = () => { categoryFilter.clear(); factFilters.clear(); };
    // The list waits for the first category read too, so a stored filter never flashes unfiltered results.
    const loading = read.loading || !categoryFilter.options.settled;
    const { recipes, container, heading, notify, fail, toasts, cardProps, detailProps, favouriteOf } = useRecipeListRoutes({
        list, id, editor, items: readable, loading, onListChanged: () => setRevision(value => value + 1)
    });
    // favourites-ghost-card UI-014, UI-015: a ghost leaves at once and returns after a failed save, with the ♥ toasts.
    const ghosts = useGhostRemoval({ save: recipeId => recipeService.removeUnavailableFavorite(recipeId), onRemoved: () => notify('Рецепт убран из «Избранного»'), onFailed: () => fail('Не удалось обновить «Избранное»') });
    // UI-020, UI-022, UI-032: a recipe the viewer turned off (saving or saved) leaves the list at once; a failed save turns it
    // on again, so it returns to its place. The merged read gives the order of readable cards and ghosts (ghost UI-001).
    const readableById = new Map(recipes.map(recipe => [recipe.id, recipe]));
    const favourites = (read.value ?? []).flatMap((entry): FavoriteListEntry[] => {
        if (entry.is_unavailable) return ghosts.isRemoved(entry.id) ? [] : [entry];
        const recipe = readableById.get(entry.id);
        return recipe && favouriteOf(recipe.id, recipe.is_favorite).on ? [recipe] : [];
    });
    // Ghost UI-002, recipe-filters-difficulty-time UI-006: a ghost matches by the dish types, difficulty and time of its snapshot.
    const shown = filterBySelectedIds(factFilters.apply(favourites), categoryFilter.selectedIds, entry => entry.categories.map(({ id: categoryId }) => categoryId));
    const shownReadable = shown.filter((entry): entry is AvailableFavoriteRecipe => !entry.is_unavailable);

    // UI-023: when the ♥ of a leaving card had focus, the ♥ of the card that took its place, else of the one before it, else
    // the H1 takes it once the card is gone. Ghost UI-016: after a ghost's removal, the first control of those cards.
    const focusAfterRemoval = useRef<{ removed: string; candidates: string[]; target: (recipeId: string) => HTMLElement | null } | null>(null);
    useEffect(() => {
        const pending = focusAfterRemoval.current;
        if (!pending) return;
        focusAfterRemoval.current = null;
        if (document.getElementById(recipeCardFavouriteId(pending.removed))) return;
        const next = pending.candidates.map(pending.target).find(element => element);
        (next ?? heading.current)?.focus();
    });
    const neighbours = (recipeId: string) => {
        const index = shown.findIndex(({ id: shownId }) => shownId === recipeId);
        return [shown[index + 1], shown[index - 1]].flatMap(card => card ? [card.id] : []);
    };
    function favouriteFor(recipe: AvailableFavoriteRecipe) {
        // UI-021: the removal's success toast comes from the shared ♥ (favourites-page-v2 UI-002).
        const favourite = favouriteOf(recipe.id, recipe.is_favorite);
        return { on: favourite.on, toggle: () => {
            if (document.activeElement?.id === recipeCardFavouriteId(recipe.id)) {
                focusAfterRemoval.current = { removed: recipe.id, candidates: neighbours(recipe.id), target: favouriteHeart };
            }
            favourite.toggle();
        } };
    }
    function removeGhost(recipeId: string) {
        focusAfterRemoval.current = { removed: recipeId, candidates: neighbours(recipeId), target: recipeCardFirstControl };
        ghosts.remove(recipeId);
    }

    let content: ReactNode;
    if (id) content = <RecipeDetail key={id} id={id} {...detailProps(id)} />;
    else {
        let body: ReactNode;
        let description: ReactNode = null;
        let toolbar = true;
        if (read.error) body = <GroupLoadError title="Не удалось загрузить «Избранное»" onRetry={read.retry} />;
        else if (loading) {
            description = <Skeleton className="h-5 w-24" />;
            body = <CardsSkeleton />;
        } else if (favourites.length === 0) {
            toolbar = false;
            body = <EmptyFavourites />;
        } else {
            description = <p className="text-sm text-muted-foreground">{formatRecipeCount(favourites.length)}</p>;
            // recipe-list-states UI-003: the shared No results block. Ghost UI-009: a ghost is taller by its button; the cards of a row keep their own height.
            body = shown.length === 0 ? <RecipeListNoResults onReset={resetFilters} /> : <RecipeCardGrid className="items-start">
                {shown.map(entry => entry.is_unavailable
                    ? <FavouriteGhostCard key={entry.id} recipe={entry} onRemove={() => removeGhost(entry.id)} />
                    : <RecipeCard key={entry.id} recipe={entry} {...cardProps(entry, shownReadable)} favourite={favouriteFor(entry)} />)}
            </RecipeCardGrid>;
        }
        content = <section className="flex flex-col gap-4 lg:gap-6">
            <header className="flex flex-col gap-1 lg:gap-2">
                <h1 ref={heading} tabIndex={-1}
                    className="font-serif text-2xl leading-8 font-semibold text-foreground outline-none lg:text-[30px] lg:leading-[37.5px] lg:tracking-[-0.75px]">
                    {list.title}
                </h1>
                {description}
            </header>
            {/* UI-011, UI-013, recipe-filters-panel UI-003: the filters in every state but Empty. */}
            {toolbar && <RecipeListFilters sections={[categoryFilterSection(categoryFilter), ...factFilters.sections]} resultCount={shown.length} onReset={resetFilters} />}
            {body}
        </section>;
    }

    return <>
        <div ref={container}>{content}</div>
        <Toasts {...toasts} />
    </>;
}

const favouriteHeart = (recipeId: string) => document.getElementById(recipeCardFavouriteId(recipeId));

// UI-034: the card skeletons announce the loading state once.
function CardsSkeleton() {
    return <div role="status" aria-busy="true">
        <span className="sr-only">Загрузка «Избранного»…</span>
        <RecipeCardGridSkeleton />
    </div>;
}

// UI-035.
function EmptyFavourites() {
    return <GroupStateBlock>
        <Heart aria-hidden="true" className="size-6 text-icon" />
        <h2 className={groupStateTitleClass}>В «Избранном» пока пусто</h2>
        <p className="text-sm text-muted-foreground">Отмечайте рецепты сердечком на карточке или на странице рецепта — они появятся здесь.</p>
        <Button asChild className={recipeStateButtonClass}>
            <Link to="/recipes"><Compass aria-hidden="true" className="size-4" />Все рецепты</Link>
        </Button>
    </GroupStateBlock>;
}
