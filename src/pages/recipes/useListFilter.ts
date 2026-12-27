import { useState } from 'react';
import { useRecipeRead } from '@/components/recipes/recipe-state';
import { keepKnownIds } from '@/lib/recipe-list-filter-rules';
import { readSelectedIds, writeSelectedIds } from '@/lib/recipe-list-filter-storage';
import type { ListFilterName } from '@/lib/recipe-list-filter-storage';

interface FilterOption { id: string; name: string }

/**
 * One multiselect list filter (my-recipes-groups-filter UI-010, UI-013; issue #93 AC-2, AC-6): the options are read once
 * with the list, the selection is stored per filter and profile and limited to existing options. A failed option read
 * leaves the stored selection as is and filters nothing until a retry succeeds; a pending re-read keeps the last options.
 * A `null` filter name keeps the selection for this page instance only (the group page, owner decision 2026-12-27).
 */
export function useListFilter<T extends FilterOption>(read: () => Promise<T[]>, filter: ListFilterName | null, profileId: string, enabled = true) {
    const options = useRecipeRead<T[]>(!enabled ? noOptions : filter === null ? read : () => readKeepingKnownSelection(read, filter, profileId));
    const [chosenIds, setChosenIds] = useState(() => enabled && filter !== null ? readSelectedIds(filter, profileId) : []);
    // A re-read (e.g. after the groups dialog changed them, GM-09) keeps the last read options until it settles, so the
    // list does not flash unfiltered; the first read and a failed read still filter nothing.
    const [lastValue, setLastValue] = useState<T[]>();
    if (options.value && options.value !== lastValue) setLastValue(options.value);
    const known = options.value ?? (options.loading ? lastValue : undefined);
    const selectedIds = known ? keepKnownIds(chosenIds, known) : [];
    const selected = known?.filter(option => selectedIds.includes(option.id)) ?? [];
    const choose = (next: string[]) => {
        setChosenIds(next);
        if (filter !== null) writeSelectedIds(filter, profileId, next);
    };
    const toggle = (option: T) => choose(selectedIds.includes(option.id) ? selectedIds.filter(id => id !== option.id) : [...selectedIds, option.id]);
    return { options, selectedIds, selected, toggle, clear: () => choose([]) };
}

const noOptions = () => Promise.resolve([]);
async function readKeepingKnownSelection<T extends FilterOption>(read: () => Promise<T[]>, filter: ListFilterName, profileId: string) {
    const options = await read();
    const stored = readSelectedIds(filter, profileId);
    const known = keepKnownIds(stored, options);
    if (known.length !== stored.length) writeSelectedIds(filter, profileId, known);
    return options;
}
