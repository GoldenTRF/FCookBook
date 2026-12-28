import { useEffect, useRef, useState } from 'react';
import { recipeService } from '@/services/recipes';

/** One recipe's ♥ as shown, and the way to change it (docs/ui-specs/favourites-page.md UI-025..UI-028, favourites-page-v2.md UI-001..UI-005). */
export interface FavouriteView {
    on: boolean;
    /** Flips the state at once and saves it; ignored while a save of this recipe is pending (UI-027). */
    toggle: () => void;
}

/**
 * The viewer's ♥ changes of one recipe list instance (favourites-page UI-025..UI-028, ADR 0023 item 6). A change shows at
 * once, is replaced by the state the server stored, or reverts on failure (`onFailed`). One save per recipe at a time. The
 * changes outlive the recipe page, so the card shows them too, and win over later reads of this instance: they are the
 * viewer's own stored choices. A result after the owner unmounted changes nothing and reports nothing.
 */
export function useRecipeFavourites(onFailed: () => void) {
    const [changed, setChanged] = useState<Record<string, boolean>>({});
    const saving = useRef(new Set<string>());
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

    function save(recipeId: string, before: boolean | undefined, next: boolean, onSaved?: (stored: boolean) => void) {
        if (saving.current.has(recipeId)) return;
        saving.current.add(recipeId);
        const settle = (value: boolean | undefined) => setChanged(all => {
            const updated = { ...all };
            if (value === undefined) delete updated[recipeId]; else updated[recipeId] = value;
            return updated;
        });
        settle(next);
        void recipeService.setRecipeFavorite(recipeId, next).then(stored => {
            if (!active.current) return;
            settle(stored);
            onSaved?.(stored);
        }, () => {
            if (!active.current) return;
            settle(before);
            onFailed();
        }).finally(() => saving.current.delete(recipeId));
    }

    /** The recipe's ♥: the viewer's change, else `read`. `onSaved` runs with the stored state after a successful save. */
    return function favouriteOf(recipeId: string, read: boolean, onSaved?: (stored: boolean) => void): FavouriteView {
        const change = changed[recipeId];
        const on = change ?? read;
        return { on, toggle: () => save(recipeId, change, !on, onSaved) };
    };
}
