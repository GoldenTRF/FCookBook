import { useRef, useState } from 'react';
import { recipeService } from '@/services/recipes';
import type { RecipeReaction, RecipeReactionSummary } from '@/types/recipes';
import { nextReactionSummary } from './recipe-reactions';
import type { ReactionView } from './RecipeReactions';

/** The reactions of one recipe as shown, and the viewer's way to change them (page chips; the picker of UI-029). */
export interface RecipeReactions extends ReactionView {
    /** Sets the viewer's reaction (null removes it); false, and nothing happens, while a save of this recipe is pending (UI-031). */
    choose: (reaction: RecipeReaction | null) => boolean;
}

/** A viewer's change and the reads it replaces once saved: those held when it was chosen (ADR 0022 decision 6). */
interface ReactionChange extends ReactionView {
    replaces: readonly RecipeReactionSummary[];
}

/**
 * The viewer's reaction changes of one recipe list instance (docs/ui-specs/recipe-reactions.md UI-030..UI-033, ADR 0022).
 * A change replaces the read summary at once, then by the summary the server returned, or the summary before it on
 * failure (`onFailed`). One save per recipe at a time. The changes outlive the recipe page, so the card shows them too;
 * a result after the owner unmounted (e.g. an account change remounts the list) updates nothing: React drops state updates
 * of an unmounted component.
 *
 * A saved change only replaces the reads held when it was chosen: the read it was chosen on and the list read (`listed`).
 * Any other read is newer and wins, as the next list read drops the publication patches (RecipesPage). Edge case: a read
 * that arrives between the choice and the result (a list re-read, or the page reopened meanwhile) also wins once the save
 * settles, and so does a list read requested before the choice that resolves after it; either may miss the change.
 */
export function useRecipeReactions(listed: readonly { id: string; reactions: RecipeReactionSummary }[] | undefined, onFailed: () => void) {
    const [changed, setChanged] = useState<Record<string, ReactionChange>>({});
    const saving = useRef(new Set<string>());

    function save(recipeId: string, before: ReactionChange | undefined, current: RecipeReactionSummary, reaction: RecipeReaction | null,
        replaces: readonly RecipeReactionSummary[]) {
        if (saving.current.has(recipeId)) return false;
        saving.current.add(recipeId);
        const settle = (change: ReactionChange | undefined) => setChanged(all => {
            const next = { ...all };
            if (change) next[recipeId] = change; else delete next[recipeId];
            return next;
        });
        settle({ summary: nextReactionSummary(current, reaction), pending: true, replaces });
        void recipeService.setRecipeReaction(recipeId, reaction).then(stored => {
            settle({ summary: stored, pending: false, replaces });
        }, () => {
            settle(before);
            onFailed();
        }).finally(() => saving.current.delete(recipeId));
        return true;
    }

    /** The recipe's reactions: the viewer's pending change, or the saved one over the reads it replaces, else `read`. */
    return function reactionsOf(recipeId: string, read: RecipeReactionSummary): RecipeReactions {
        const change = changed[recipeId];
        const shown = change && (change.pending || change.replaces.includes(read)) ? change : undefined;
        const summary = shown?.summary ?? read;
        return { summary, pending: shown?.pending ?? false, choose: reaction => {
            const listRead = listed?.find(recipe => recipe.id === recipeId)?.reactions;
            return save(recipeId, shown, summary, reaction, [read, ...(listRead ? [listRead] : []), ...(shown?.replaces ?? [])]);
        } };
    }
}
