/** At most this many groups per user; enforced by create_recipe_group (ADR 0014, group management). */
export const RECIPE_GROUP_LIMIT = 20;
/** Maximum group name length in characters (code points) after trimming, as the database check counts it. */
export const RECIPE_GROUP_NAME_MAX = 30;

export type RecipeGroupNameError = 'empty' | 'too-long' | 'taken';

/**
 * The browser copy of the database name rules (GM-05): trimmed, 1-30 characters, unique per user ignoring case.
 * ownId excludes the renamed group, so changing only the case of its own name is allowed.
 */
export function recipeGroupNameError(
    name: string, existing: readonly { id: string; name: string }[], ownId?: string
): RecipeGroupNameError | null {
    const value = name.trim();
    if (value === '') return 'empty';
    if (Array.from(value).length > RECIPE_GROUP_NAME_MAX) return 'too-long';
    const key = value.toLowerCase();
    return existing.some(group => group.id !== ownId && group.name.toLowerCase() === key) ? 'taken' : null;
}
