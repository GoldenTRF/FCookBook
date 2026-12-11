import type { MyRecipeListItem } from '@/types/recipes';

/** Number of listed recipes per group id (issue #89 GC-04); a recipe holds each group id once. Absent groups have none. */
export function countRecipesByGroup(recipes: readonly MyRecipeListItem[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const recipe of recipes) for (const id of recipe.group_ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
}
