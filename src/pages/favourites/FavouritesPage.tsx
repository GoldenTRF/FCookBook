import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Compass, Heart, SearchX } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { GroupLoadError, GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { Skeleton } from '@/components/common/Skeleton';
import { formatRecipeCount } from '@/components/recipes/formatRecipeCount';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { recipeCardFavouriteId } from '@/components/recipes/recipe-card-ids';
import { RecipeCardGrid, RecipeCardGridSkeleton } from '@/components/recipes/RecipeCardGrid';
import { CategoryFilterToolbar } from '@/components/recipes/CategoryFilterToolbar';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { ErrorToast, SuccessToast } from '@/components/recipes/SuccessToast';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import { recipeService } from '@/services/recipes';
import { useListFilter } from '@/pages/recipes/useListFilter';
import { useRecipeListRoutes } from '@/pages/recipes/useRecipeListRoutes';
import type { FavoriteRecipeListItem } from '@/types/recipes';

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
    const read = useRecipeRead<FavoriteRecipeListItem[]>(recipeService.listFavoriteRecipes, revision);
    // UI-012: stored per user under its own name.
    const categoryFilter = useListFilter(recipeService.listCategories, 'favourites-categories', profileId);
    // The list waits for the first category read too, so a stored filter never flashes unfiltered results.
    const loading = read.loading || !categoryFilter.options.settled;
    const { recipes, container, heading, toast, errorToast, cardProps, detailProps, favouriteOf } = useRecipeListRoutes({
        list, id, editor, items: read.value, loading, onListChanged: () => setRevision(value => value + 1)
    });
    // UI-020, UI-022, UI-032: a recipe the viewer turned off (saving or saved) leaves the list at once; a failed save turns it
    // on again, so it returns to its place.
    const favourites = recipes.filter(recipe => favouriteOf(recipe.id, recipe.is_favorite).on);
    const shown = filterBySelectedIds(favourites, categoryFilter.selectedIds, recipe => recipe.categories.map(({ id: categoryId }) => categoryId));

    // UI-023: when the ♥ of a leaving card had focus, the ♥ of the card that took its place, else of the one before it, else
    // the H1 takes it once the card is gone.
    const focusAfterRemoval = useRef<{ removed: string; candidates: string[] } | null>(null);
    useEffect(() => {
        const pending = focusAfterRemoval.current;
        if (!pending) return;
        focusAfterRemoval.current = null;
        if (document.getElementById(recipeCardFavouriteId(pending.removed))) return;
        const next = pending.candidates.map(candidate => document.getElementById(recipeCardFavouriteId(candidate))).find(element => element);
        (next ?? heading.current)?.focus();
    });
    function favouriteFor(recipe: FavoriteRecipeListItem) {
        // UI-021: the removal's success toast comes from the shared ♥ (favourites-page-v2 UI-002).
        const favourite = favouriteOf(recipe.id, recipe.is_favorite);
        return { on: favourite.on, toggle: () => {
            if (document.activeElement?.id === recipeCardFavouriteId(recipe.id)) {
                const index = shown.findIndex(({ id: shownId }) => shownId === recipe.id);
                focusAfterRemoval.current = { removed: recipe.id, candidates: [shown[index + 1], shown[index - 1]].flatMap(card => card ? [card.id] : []) };
            }
            favourite.toggle();
        } };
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
            body = shown.length === 0 ? <NoResults onReset={categoryFilter.clear} /> : <RecipeCardGrid>
                {shown.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} {...cardProps(recipe, shown)} favourite={favouriteFor(recipe)} />)}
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
            {/* UI-011, UI-013: the «Все рецепты» toolbar of today, without it only in the empty state. */}
            {toolbar && <CategoryFilterToolbar categories={categoryFilter.options} selected={categoryFilter.selected} onToggle={categoryFilter.toggle} />}
            {body}
        </section>;
    }

    return <>
        <div ref={container}>{content}</div>
        <SuccessToast {...toast} />
        <ErrorToast {...errorToast} />
    </>;
}

// UI-034: the card skeletons announce the loading state once.
function CardsSkeleton() {
    return <div role="status" aria-busy="true">
        <span className="sr-only">Загрузка «Избранного»…</span>
        <RecipeCardGridSkeleton />
    </div>;
}

// UI-033: state block buttons are 44px below 768px and 40px from 768px, padded 16px.
const stateButtonClass = 'mt-2 h-11 gap-2 rounded-(--radius-control) px-4 md:h-10';

// UI-035.
function EmptyFavourites() {
    return <GroupStateBlock>
        <Heart aria-hidden="true" className="size-6 text-icon" />
        <h2 className={groupStateTitleClass}>В «Избранном» пока пусто</h2>
        <p className="text-sm text-muted-foreground">Отмечайте рецепты сердечком на карточке или на странице рецепта — они появятся здесь.</p>
        <Button asChild className={stateButtonClass}>
            <Link to="/recipes"><Compass aria-hidden="true" className="size-4" />Все рецепты</Link>
        </Button>
    </GroupStateBlock>;
}

// UI-036 (copy unified later, #206).
function NoResults({ onReset }: { onReset: () => void }) {
    return <GroupStateBlock>
        <SearchX aria-hidden="true" className="size-6 text-icon" />
        <h2 className={groupStateTitleClass}>Ничего не найдено</h2>
        <p className="text-sm text-muted-foreground">В «Избранном» нет рецептов по выбранным фильтрам.</p>
        <Button variant="outline" onClick={onReset} className={stateButtonClass}>Сбросить фильтры</Button>
    </GroupStateBlock>;
}
