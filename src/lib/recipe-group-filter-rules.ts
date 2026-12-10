/**
 * Group filter of "My recipes" (issue #91): an empty selection shows every recipe; otherwise a recipe is shown
 * once when it is in at least one selected group. The original order is kept.
 */
export function filterRecipesByGroups<T extends { group_ids: readonly string[] }>(
    recipes: readonly T[], selectedGroupIds: readonly string[]
): T[] {
    if (selectedGroupIds.length === 0) return [...recipes];
    const selected = new Set(selectedGroupIds);
    return recipes.filter(recipe => recipe.group_ids.some(id => selected.has(id)));
}

/** The IDs that still name one of the given groups, in the given order, each once (drops deleted groups). */
export function keepKnownGroupIds(ids: readonly string[], groups: readonly { id: string }[]): string[] {
    const known = new Set(groups.map(({ id }) => id));
    return [...new Set(ids)].filter(id => known.has(id));
}
