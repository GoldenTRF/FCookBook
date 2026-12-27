import { RECIPE_REACTIONS } from '@/types/recipes';
import type { RecipeReaction, RecipeReactionSummary } from '@/types/recipes';

// docs/ui-specs/recipe-reactions.md: the reaction set, the count format and the optimistic summary.

export interface ReactionOption { code: RecipeReaction; emoji: string; name: string }
const reactionLook: Record<RecipeReaction, Omit<ReactionOption, 'code'>> = {
    like: { emoji: '👍', name: 'Нравится' },
    dislike: { emoji: '👎', name: 'Не нравится' },
    love: { emoji: '❤️', name: 'Люблю' },
    skull: { emoji: '💀', name: 'Жуть' },
    star: { emoji: '⭐', name: 'Звезда' }
};
/** The five reactions in display order (UI-001), shared by the summary rows and the picker. */
export const reactionOptions: readonly ReactionOption[] = RECIPE_REACTIONS.map(code => ({ code, ...reactionLook[code] }));

/**
 * The visible count (UI-003): exact below 1 000; then one decimal rounded down below 10K / 10M with «.0» dropped, and
 * whole units rounded down above. The accessible label uses the exact number instead.
 */
export function formatReactionCount(count: number): string {
    if (count < 1000) return String(count);
    const [unit, suffix] = count < 1_000_000 ? [1000, 'K'] : [1_000_000, 'M'];
    const tenths = Math.floor(count / (unit / 10));
    const value = tenths < 100 ? tenths / 10 : Math.floor(tenths / 10);
    return `${value}${suffix}`;
}

/** The summary after the viewer chooses `reaction` (null removes theirs), before the server confirms it (UI-030). */
export function nextReactionSummary(summary: RecipeReactionSummary, reaction: RecipeReaction | null): RecipeReactionSummary {
    if (summary.own === reaction) return summary;
    const counts = { ...summary.counts };
    if (summary.own) counts[summary.own] = Math.max(0, counts[summary.own] - 1);
    if (reaction) counts[reaction] += 1;
    return { counts, own: reaction };
}

/** True when at least one count is above 0, i.e. a summary row is shown (UI-002). */
export function hasReactions(summary: RecipeReactionSummary): boolean {
    return RECIPE_REACTIONS.some(code => summary.counts[code] > 0);
}
