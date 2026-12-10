/**
 * Multiselect list filters of My Recipes and All Recipes (groups: issue #91; categories: issue #93). An empty selection
 * keeps every item; otherwise an item is kept once when it has at least one selected ID (OR within one filter). Applying
 * two filters one after the other combines them with AND. The original order is kept.
 */
export function filterBySelectedIds<T>(items: readonly T[], selectedIds: readonly string[], idsOf: (item: T) => readonly string[]): T[] {
    if (selectedIds.length === 0) return [...items];
    const selected = new Set(selectedIds);
    return items.filter(item => idsOf(item).some(id => selected.has(id)));
}

/** The IDs that still name one of the given options, in the given order, each once (drops deleted groups or categories). */
export function keepKnownIds(ids: readonly string[], options: readonly { id: string }[]): string[] {
    const known = new Set(options.map(({ id }) => id));
    return [...new Set(ids)].filter(id => known.has(id));
}
