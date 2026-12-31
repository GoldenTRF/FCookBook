import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import type { RecipeCardFacts } from '@/types/recipes';
import { cookingTimeFilterSection, cookingTimeOptions, cookingTimeRangeIds, difficultyFilterSection, difficultyOptions } from './listFilterSections';
import { useFixedListFilter } from './useFixedListFilter';

/** The list page whose selection is stored; `null` keeps it for the page instance only (the group page). */
export type CardFactFilterPage = 'my-recipes' | 'all-recipes' | 'favourites';

/**
 * The «Сложность» and «Время приготовления» filters of a recipe list (recipe-filters-difficulty-time UI-001…008): their
 * panel sections, the matching (OR within, AND with each other; a ghost by its snapshot facts) and a reset of both.
 */
export function useCardFactFilters(page: CardFactFilterPage | null, profileId: string) {
    const difficulty = useFixedListFilter(difficultyOptions, page && `${page}-difficulty`, profileId);
    const time = useFixedListFilter(cookingTimeOptions, page && `${page}-time`, profileId);
    return {
        sections: [difficultyFilterSection(difficulty), cookingTimeFilterSection(time)],
        apply: <T extends RecipeCardFacts>(items: readonly T[]): T[] => filterBySelectedIds(
            filterBySelectedIds(items, difficulty.selectedIds, ({ difficulty: level }) => [level]),
            time.selectedIds, ({ cooking_time_minutes: minutes }) => cookingTimeRangeIds(minutes)),
        clear: () => { difficulty.clear(); time.clear(); }
    };
}
