import { useState } from 'react';
import { keepKnownIds } from '@/lib/recipe-list-filter-rules';
import { readSelectedIds, writeSelectedIds } from '@/lib/recipe-list-filter-storage';
import type { ListFilterName } from '@/lib/recipe-list-filter-storage';
import type { FilterChoice } from '@/components/recipes/filters';
import type { FixedOptions } from './listFilterSections';

/**
 * A multiselect list filter over fixed options (recipe-filters-difficulty-time UI-005, UI-008): stored like useListFilter,
 * but with nothing to read, so the stored selection applies at once. A stored id that is no option is ignored and
 * left out of the next write. A `null` filter name keeps the selection for this page instance only (the group page).
 */
export function useFixedListFilter(options: FixedOptions, filter: ListFilterName | null, profileId: string) {
    const [chosenIds, setChosenIds] = useState(() => filter !== null ? readSelectedIds(filter, profileId) : []);
    const selectedIds = keepKnownIds(chosenIds, options.value);
    const selected = options.value.filter(option => selectedIds.includes(option.id));
    const choose = (next: string[]) => {
        setChosenIds(next);
        if (filter !== null) writeSelectedIds(filter, profileId, next);
    };
    const toggle = (option: FilterChoice) => choose(selectedIds.includes(option.id) ? selectedIds.filter(id => id !== option.id) : [...selectedIds, option.id]);
    return { options, selectedIds, selected, toggle, clear: () => choose([]) };
}
