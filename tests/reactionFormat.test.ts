import { describe, expect, it } from 'vitest';
import { formatReactionCount, nextReactionSummary, reactionOptions } from '../src/components/recipes/recipe-reactions';
import type { RecipeReactionSummary } from '../src/types/recipes';

// docs/ui-specs/recipe-reactions.md: the fixed set (UI-001), the count format (UI-003) and the optimistic summary (UI-030).
const summary = (counts: Partial<RecipeReactionSummary['counts']>, own: RecipeReactionSummary['own'] = null): RecipeReactionSummary =>
    ({ counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0, ...counts }, own });

describe('reaction set (UI-001)', () => {
    it('UI-001 lists the five reactions in display order with their emoji and names', () => {
        expect(reactionOptions.map(({ code, emoji, name }) => [code, emoji, name])).toEqual([
            ['like', '👍', 'Нравится'], ['dislike', '👎', 'Не нравится'], ['love', '❤️', 'Люблю'], ['skull', '💀', 'Жуть'], ['star', '⭐', 'Звезда']
        ]);
    });
});

describe('count format (UI-003)', () => {
    it.each([
        [0, '0'], [3, '3'], [12, '12'], [999, '999'], [1000, '1K'], [1099, '1K'], [1250, '1.2K'], [1999, '1.9K'], [9999, '9.9K'],
        [10000, '10K'], [12345, '12K'], [999999, '999K'], [1000000, '1M'], [1250000, '1.2M'], [9999999, '9.9M'], [12000000, '12M'],
        [123456789, '123M']
    ])('UI-003 shows %i as «%s»', (count, text) => {
        expect(formatReactionCount(count)).toBe(text);
    });
});

describe('optimistic summary (UI-030)', () => {
    it('UI-030 sets a reaction: its count +1 and the own mark', () => {
        expect(nextReactionSummary(summary({ like: 12 }), 'love')).toEqual(summary({ like: 12, love: 1 }, 'love'));
    });
    it('UI-030 replaces a reaction: the old count −1, the new +1, the own mark moves', () => {
        expect(nextReactionSummary(summary({ like: 12, love: 3 }, 'love'), 'like')).toEqual(summary({ like: 13, love: 2 }, 'like'));
    });
    it('UI-030 removes a reaction: its count −1 and no own mark', () => {
        expect(nextReactionSummary(summary({ star: 1 }, 'star'), null)).toEqual(summary({}, null));
    });
    it('UI-030 never lowers a count below 0 and leaves the given summary unchanged', () => {
        const before = summary({}, 'skull');
        expect(nextReactionSummary(before, null)).toEqual(summary({}, null));
        expect(before).toEqual(summary({}, 'skull'));
    });
    it('UI-030 choosing the own reaction again keeps the summary', () => {
        expect(nextReactionSummary(summary({ like: 2 }, 'like'), 'like')).toEqual(summary({ like: 2 }, 'like'));
    });
});
