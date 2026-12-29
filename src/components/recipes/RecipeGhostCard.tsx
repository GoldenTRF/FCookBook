import { useRef, useState } from 'react';
import { EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UnavailableRecipe } from '@/types/recipes';
import { CardCategories, CardMeta, FavouriteButton, PhotoPlaceholder } from './recipe-card-parts';
import { recipeCardFavouriteId, recipeCardTitleId } from './recipe-card-ids';
import { RemoveGhostDialog, type GhostRemovalCopy } from './RemoveGhostDialog';

// docs/ui-specs/favourites-ghost-card.md UI-003..UI-013 (group-ghost-card.md UI-006..UI-010): the card of a recipe that
// was hidden or deleted. It shows the snapshot with the normal card parts, is not a link and has no hover look (UI-004);
// its only action is removal from the list after a confirmation; the texts belong to the list.

interface RecipeGhostCardProps {
    recipe: UnavailableRecipe;
    copy: GhostRemovalCopy;
    /** «Избранное»: the ♥ shows on and opens the confirmation too (favourites UI-008); a group ghost has none (group UI-006). */
    favourite?: boolean;
    /** The removal was confirmed; the list removes the entry (UI-014). */
    onRemove: () => void;
}

export function RecipeGhostCard({ recipe, copy, favourite = false, onRemove }: RecipeGhostCardProps) {
    const [confirming, setConfirming] = useState(false);
    // The control that opened the confirmation takes focus back when it closes without removal (UI-013).
    const opener = useRef<HTMLElement | null>(null);
    const titleId = recipeCardTitleId(recipe.id);
    const statusId = `recipe-card-${recipe.id}-status`;
    const favouriteId = recipeCardFavouriteId(recipe.id);
    const categoryListId = recipe.categories.length ? `recipe-card-${recipe.id}-categories` : undefined;
    function confirmFrom(element: HTMLElement | null) {
        opener.current = element;
        setConfirming(true);
    }
    return <article data-slot="recipe-card" aria-labelledby={titleId} aria-describedby={statusId}
        className="@container relative min-w-0 overflow-hidden rounded-[8px] bg-card text-card-foreground">
        <div className="relative">
            <GhostPhoto url={recipe.thumb_url} />
            <div className="pointer-events-none absolute inset-0 grid place-items-center px-4">
                <StatusLabel id={statusId} />
            </div>
            {/* Favourites UI-008: the ♥ stays on and opens the confirmation instead of toggling. */}
            {favourite && <FavouriteButton id={favouriteId} title={recipe.title} menuOpen={false}
                favourite={{ on: true, toggle: () => confirmFrom(document.getElementById(favouriteId)) }} />}
        </div>
        <div data-slot="recipe-card-body" className="flex flex-col gap-2 px-4 pt-3 pb-4">
            <h2 id={titleId} className="truncate text-lg leading-6 font-semibold text-card-foreground">{recipe.title}</h2>
            <CardMeta facts={recipe} />
            {categoryListId && <CardCategories id={categoryListId} categories={recipe.categories} />}
        </div>
        <div className="px-4 pb-4">
            <Button type="button" variant="outline" aria-label={`${copy.action}: ${recipe.title}`}
                onClick={event => confirmFrom(event.currentTarget)}
                className="h-11 w-full rounded-(--radius-control) border-input bg-card text-foreground md:h-10">{copy.action}</Button>
        </div>
        <RemoveGhostDialog open={confirming} onOpenChange={setConfirming} copy={copy} onConfirm={onRemove} returnFocus={opener} />
    </article>;
}

/** UI-006: the snapshot photo dimmed on the card colour, or the placeholder without a photo or when it fails to load. */
function GhostPhoto({ url }: { url: string | null }) {
    const [failed, setFailed] = useState<string | null>(null);
    if (!url || failed === url) return <PhotoPlaceholder />;
    return <div className="aspect-[4/3] bg-card">
        <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover opacity-40" onError={() => setFailed(url)} />
    </div>;
}

/** UI-005: «Рецепт удалён или скрыт автором» centred on the photo; a longer line wraps and stays centred. */
function StatusLabel({ id }: { id: string }) {
    return <span data-slot="recipe-status-label"
        className="inline-flex min-h-7 max-w-full items-center justify-center gap-2 rounded-full bg-foreground px-3 py-1 text-center text-sm leading-5 font-semibold text-card">
        <EyeOff aria-hidden="true" className="size-4 shrink-0" />
        <span id={id}>Рецепт удалён или скрыт автором</span>
    </span>;
}
