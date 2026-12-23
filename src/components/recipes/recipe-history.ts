import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';

// History marks of recipe-page-v2 UI-017..UI-019 (issue #82). A card of the same-scope list marks the recipe page entry
// it pushes ('list'), and so does its ⋯ «Изменить» for the edit dialog entry (recipe-card-0-5-0 UI-027); "Изменить" on
// the recipe page marks the edit dialog entry it pushes ('page'). Any other entry is direct. Router state is untrusted input, so only this exact shape counts as a mark.
export type RecipeEntryOrigin = 'list' | 'page';

export function recipeEntryState(origin: RecipeEntryOrigin) {
    return { recipeOpenedFrom: origin };
}

/** Whether router `state` marks its entry as opened from `origin`. */
export function isOpenedFrom(state: unknown, origin: RecipeEntryOrigin): boolean {
    return typeof state === 'object' && state !== null && 'recipeOpenedFrom' in state && state.recipeOpenedFrom === origin;
}

export type LeaveRecipeEntry = (origin: RecipeEntryOrigin, path: string) => boolean;

/**
 * Leaves the current entry without pushing one: one step back when it was opened from `origin`, which is then the
 * previous entry, otherwise a replacement with `path`. A browser reports the step back later (popstate), so until the
 * location changes a further leave of the same entry is ignored; it would queue another step and go back twice. Returns
 * whether this call left. One instance serves every way out of the entry (Назад, Отмена, Escape, save, delete).
 */
export function useLeaveRecipeEntry(): LeaveRecipeEntry {
    const navigate = useNavigate();
    const location = useLocation();
    // The key of the entry being left. Reset once the location changed: Forward may show the same entry (key) again.
    const leaving = useRef<string | null>(null);
    useEffect(() => { leaving.current = null; }, [location.key]);
    return (origin, path) => {
        if (leaving.current === location.key) return false;
        leaving.current = location.key;
        if (isOpenedFrom(location.state, origin)) void navigate(-1);
        else void navigate(path, { replace: true });
        return true;
    };
}
