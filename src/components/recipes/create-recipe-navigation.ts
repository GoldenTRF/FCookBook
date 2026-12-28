import type { Path } from 'react-router';
import { isToastTone, type ToastMessage } from '@/components/common/useToasts';

// Router location state of the shared create dialog (owner decisions 2026-12-10). Both kinds are consumed once and then
// cleared with a replace, so reload, Back and Forward never replay them.

/** The old create URLs (/recipes/new, /my-recipes/new) redirect to My Recipes with this state: open the create dialog. */
export const createRecipeRequest = { createRecipe: true } as const;

export function isCreateRecipeRequest(state: unknown): boolean {
    return typeof state === 'object' && state !== null && 'createRecipe' in state && state.createRecipe === true;
}

/** A create succeeded: My Recipes shows `notice` once and re-reads its list once if it was already shown. */
export function createdRecipeState(notice: ToastMessage) {
    return { createdRecipeNotice: notice.message, createdRecipeTone: notice.tone };
}

export function createdRecipeNotice(state: unknown): ToastMessage | undefined {
    if (typeof state !== 'object' || state === null || !('createdRecipeNotice' in state) || typeof state.createdRecipeNotice !== 'string') return undefined;
    const tone = 'createdRecipeTone' in state && isToastTone(state.createdRecipeTone) ? state.createdRecipeTone : 'success';
    return { message: state.createdRecipeNotice, tone };
}

/** The current URL without its state: the target of the replace that clears a consumed state. */
export function samePath({ pathname, search, hash }: Path): Path {
    return { pathname, search, hash };
}
