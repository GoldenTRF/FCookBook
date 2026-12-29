import { useState } from 'react';
import type { MouseEventHandler } from 'react';
import { Link } from 'react-router';
import { getThumbUrl } from '@/services/recipe-images';
import { cn } from '@/lib/utils';
import type { RecipeListItem } from '@/types/recipes';
import { recipeScopes } from './recipe-scope';
import { recipeEntryState } from './recipe-history';
import { CardCategories, CardMeta, FavouriteButton, HiddenBadge, PhotoPlaceholder } from './recipe-card-parts';
import { RecipeCardActions } from './RecipeCardActions';
import type { RecipeCardActionHandlers } from './RecipeCardActions';
import { recipeCardActionsId, recipeCardFavouriteId, recipeCardTitleId } from './recipe-card-ids';
import type { FavouriteView } from './useRecipeFavourites';
import { CardReactions } from './RecipeReactions';
import type { ReactionView } from './RecipeReactions';

// docs/ui-specs/recipe-card-0-5-0.md. The card is the query container of its own parts (UI-012) and the hover/focus
// group of ♥ (UI-017). The keyboard ring is drawn by the card around the link (UI-021): the clipped card would cut a
// ring drawn by the link. Hover is limited to hover devices by Tailwind's `hover:` variant (UI-020).
const cardClass = 'group/card @container relative min-w-0 overflow-hidden rounded-[8px] bg-card text-card-foreground transition-shadow '
    + 'hover:shadow-(--shadow-card-hover) dark:hover:shadow-(--shadow-bar) '
    + 'has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-solid has-[>a:focus-visible]:outline-offset-2 has-[>a:focus-visible]:outline-ring';

interface RecipeCardProps {
    recipe: RecipeListItem;
    onClick: MouseEventHandler<HTMLAnchorElement>;
    /** The list path the card links into (`<path>/:id`); All Recipes by default. */
    listPath?: string;
    /** The ⋯ menu's handlers; the lists give them for every card (recipe-action-menu UI-015). Without them the card has no ⋯. */
    actions?: RecipeCardActionHandlers;
    /** The summary to show instead of the listed one, e.g. while the viewer's change saves (recipe-reactions UI-030, UI-031). */
    reactions?: ReactionView;
    /** The ♥ state the list holds and its toggle (favourites-page UI-025). */
    favourite: FavouriteView;
}

export function RecipeCard({ recipe, onClick, listPath = recipeScopes.all.path, actions, reactions, favourite }: RecipeCardProps) {
    const [menuOpen, setMenuOpen] = useState(false);
    const titleId = recipeCardTitleId(recipe.id);
    const categoryListId = recipe.categories.length ? `recipe-card-${recipe.id}-categories` : undefined;
    const photoUrl = useCardPhoto(recipe);
    const shownReactions = reactions ?? { summary: recipe.reactions, pending: false };
    // ♥ and ⋯ are buttons over the card after the link, never inside it (UI-003): Tab goes link, ♥, ⋯.
    return <div data-slot="recipe-card" className={cardClass}>
        {/* The pushed recipe page entry is marked as opened from the list (recipe-page-v2 UI-017). */}
        <Link to={`${listPath}/${recipe.id}`} state={recipeEntryState('list')} onClick={onClick} aria-labelledby={titleId}
            aria-describedby={categoryListId} className="block outline-none">
            <div className="relative">
                {photoUrl.url ? <div className="aspect-[4/3] bg-muted">
                    <img src={photoUrl.url} alt="" loading="lazy" decoding="async" className="size-full object-cover" onError={photoUrl.onError} />
                </div> : <PhotoPlaceholder />}
                {!recipe.is_published && <HiddenBadge />}
            </div>
            <div data-slot="recipe-card-body" className="flex flex-col gap-2 pt-3 px-4 pb-4">
                <h2 id={titleId} className={cn('line-clamp-2 text-lg font-semibold leading-6 text-card-foreground wrap-anywhere', actions && 'pr-9')}>{recipe.title}</h2>
                <CardMeta facts={recipe} />
                {categoryListId && <CardCategories id={categoryListId} categories={recipe.categories} />}
                {/* recipe-reactions UI-011, UI-012: the last body row, only with reactions. */}
                <CardReactions {...shownReactions} />
            </div>
        </Link>
        <FavouriteButton id={recipeCardFavouriteId(recipe.id)} title={recipe.title} menuOpen={menuOpen} favourite={favourite} />
        {/* At the right end of the title row (UI-008): below the 4:3 photo (75% of the card width), the 28px button centred on
            the first 24px title line that starts after the body's 12px top padding. */}
        {actions && <div className="absolute top-[calc(75cqw+10px)] right-4">
            <RecipeCardActions {...actions} recipe={recipe} ownReaction={shownReactions.summary.own} triggerId={recipeCardActionsId(recipe.id)}
                onOpenChange={setMenuOpen} />
        </div>}
    </div>;
}

/**
 * ADR 0015: the signed thumbnail, or null for the placeholder without a photo. Lazy cards may load after their URL
 * expired, so the first load error signs the path again once; a second error, no URL or the same URL shows the
 * placeholder. The state belongs to one list URL: a new URL (a re-signed list) starts over, a late result is ignored.
 */
function useCardPhoto(recipe: RecipeListItem) {
    const [retry, setRetry] = useState<{ listUrl: string; url: string | null; failed: boolean } | null>(null);
    const current = retry && retry.listUrl === recipe.thumb_url ? retry : null;
    const url = current?.failed ? null : current?.url ?? recipe.thumb_url;

    function onError() {
        const listUrl = recipe.thumb_url;
        if (!listUrl || current?.failed) return;
        if (current) {
            // The fresh URL failed too, or the image failed again while signing: no further attempt.
            if (current.url) setRetry({ ...current, failed: true });
            return;
        }
        setRetry({ listUrl, url: null, failed: false });
        void getThumbUrl(recipe.image_thumb_path, { refresh: true }).then(fresh => {
            setRetry(previous => previous?.listUrl !== listUrl || previous.url || previous.failed ? previous
                : fresh && fresh !== listUrl ? { listUrl, url: fresh, failed: false } : { listUrl, url: null, failed: true });
        });
    }
    return { url, onError };
}
