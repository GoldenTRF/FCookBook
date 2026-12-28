import { RECIPE_GROUP_COLORS, type RecipeGroupColor } from '../types/recipes';

/** At most this many groups per user; enforced by create_recipe_group (ADR 0014, group management). */
export const RECIPE_GROUP_LIMIT = 20;
/** Maximum group name length in characters (code points) after trimming, as the database check counts it. */
export const RECIPE_GROUP_NAME_MAX = 30;

/** Colour of a new group and of every group created before colours were stored (yellow, `--group-7`, issue #173). */
export const DEFAULT_RECIPE_GROUP_COLOR: RecipeGroupColor = 7;

/** True for one of the stored group colours 1-8 (the database CHECK). */
export function isRecipeGroupColor(value: unknown): value is RecipeGroupColor {
    return RECIPE_GROUP_COLORS.some(color => color === value);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** True for a value PostgreSQL accepts as a uuid in its canonical form; anything else cannot name a group. */
export function isRecipeGroupId(value: string): boolean {
    return UUID_PATTERN.test(value);
}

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
