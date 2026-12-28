import type { ReactNode } from 'react';
import { Heart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usernameInitial } from '@/components/common/account-identity';
import { HiddenBadge } from './recipe-card-parts';
import type { FavouriteView } from './useRecipeFavourites';

// recipe-page-0-5-0 UI-016: the outline icon button look shared with the ⋯ trigger (ActionMenu `page` variant).
const iconButtonClass = 'inline-flex size-11 shrink-0 items-center justify-center rounded-(--radius-control) border border-input bg-card text-foreground outline-none '
    + 'hover:bg-sidebar-hover active:bg-accent-pressed focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:size-9';

interface RecipeAuthorRowProps {
    /** The creator's username; null when the creator was deleted (UI-015). */
    username: string | null;
    published: boolean;
    /** The ♥ state the list holds and its toggle (favourites-page UI-025). */
    favourite: FavouriteView;
    /** The ⋯ menu, last in the row (UI-018). */
    actions: ReactNode;
}

/**
 * The row under the facts line (recipe-page-0-5-0 UI-014..UI-018): the author on the left; «Скрыт», ♥ and ⋯ on the right.
 * Only the name shrinks.
 */
export function RecipeAuthorRow({ username, published, favourite, actions }: RecipeAuthorRowProps) {
    return <div data-slot="recipe-author-row" className="flex items-center gap-4">
        {username !== null && <div className="flex min-w-[95px] flex-1 items-center gap-2">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-sidebar-active-item text-sm font-semibold text-foreground">
                {usernameInitial(username)}
            </span>
            <span className="flex min-w-0 flex-col">
                <span className="text-xs text-muted-foreground">Автор</span>{' '}
                <span className="truncate text-sm font-medium text-foreground">{username}</span>
            </span>
        </div>}
        <div className={cn('flex shrink-0 items-center gap-2', username === null && 'ml-auto')}>
            {!published && <HiddenBadge placement="page" />}
            <FavouriteToggle {...favourite} />
            {actions}
        </div>
    </div>;
}

/** The ♥ of the recipe page (UI-018; behaviour favourites-page UI-025..UI-030): always visible, never navigates. */
function FavouriteToggle({ on, toggle }: FavouriteView) {
    return <button type="button" aria-pressed={on} aria-label={on ? 'Убрать из избранного' : 'Добавить в избранное'}
        onClick={toggle} className={iconButtonClass}>
        <Heart aria-hidden="true" className={cn('size-5 lg:size-4', on && 'fill-destructive text-destructive')} />
    </button>;
}
