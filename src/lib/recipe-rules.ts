import { z } from 'zod';
import type { Ingredient, RecipeDraft, RecipeIngredientSelection } from '../types/recipes';

/** Dish types (issue #78) in display order; the ids mirror `recipe_categories` and its `sort_order`. */
export const RECIPE_CATEGORY_IDS = [
    'main-course', 'first-course', 'salad', 'side-dish', 'appetizer', 'dessert', 'baking', 'drink'
] as const;

/**
 * Text limits in characters (owner decision 2026-12-09). The database counts `char_length` (code points); the
 * client counts JavaScript `String.length` (UTF-16 code units), which is never smaller, so the client is never
 * looser than the database.
 */
export const RECIPE_TITLE_MAX_LENGTH = 50;
export const RECIPE_DESCRIPTION_MAX_LENGTH = 1000;
export const INGREDIENT_NAME_MAX_LENGTH = 30;
export const LINK_LABEL_MAX_LENGTH = 30;
/** Maximum length of the typed quantity text, after trimming; see `parseIngredientQuantity`. */
export const INGREDIENT_QUANTITY_MAX_LENGTH = 5;

function lengthLimitedString(limit: number) {
    // `String.length` on purpose: Zod's `.max()` counts code points, which would let emoji exceed the UTF-16 limit.
    return z.string().trim().refine(value => value.length <= limit, { message: `Must not exceed ${limit} characters` });
}

export const ingredientNameSchema = lengthLimitedString(INGREDIENT_NAME_MAX_LENGTH).refine(value => value.length > 0, {
    message: 'Ingredient name is required'
});

/**
 * Whether a link URL is saved: after trimming, an absolute HTTP(S) URL with a host, at most 2048 characters
 * (code points, as the database `char_length`). The draft schema uses the same check.
 */
export function isRecipeLinkUrl(url: string): boolean {
    const value = url.trim();
    if (Array.from(value).length > 2048 || !/^https?:\/\//i.test(value)) return false;
    try {
        const parsed = new URL(value);
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0;
    } catch {
        return false;
    }
}

const linkSchema = z.object({
    url: z.string().trim().refine(isRecipeLinkUrl, { message: 'An absolute HTTP(S) URL of at most 2048 characters is required' }),
    label: lengthLimitedString(LINK_LABEL_MAX_LENGTH)
});

const ingredientAmountShape = {
    quantity: z.number().positive(),
    unit: z.string().trim().min(1)
};

const ingredientSelectionSchema = z.union([
    z.strictObject({ id: z.uuid(), ...ingredientAmountShape }),
    z.strictObject({ name: ingredientNameSchema, ...ingredientAmountShape })
]);

export const recipeDraftSchema: z.ZodType<RecipeDraft, RecipeDraft> = z.object({
    title: lengthLimitedString(RECIPE_TITLE_MAX_LENGTH).refine(value => value.length > 0, { message: 'Title is required' }),
    description: lengthLimitedString(RECIPE_DESCRIPTION_MAX_LENGTH),
    category_ids: z.array(z.enum(RECIPE_CATEGORY_IDS)).min(1).refine(
        values => new Set(values).size === values.length,
        { message: 'Categories must be unique' }
    ),
    ingredients: z.array(ingredientSelectionSchema).min(1).refine(
        values => new Set(values.map(value => 'id' in value
            ? `id:${value.id.toLowerCase()}`
            : `name:${value.name.toLowerCase()}`)).size === values.length,
        { message: 'Ingredients must be unique' }
    ),
    links: z.array(linkSchema),
    // Absent or null leaves the caller's group memberships unchanged (ADR 0014).
    group_ids: z.array(z.uuid()).refine(
        values => new Set(values.map(value => value.toLowerCase())).size === values.length,
        { message: 'Groups must be unique' }
    ).nullable().optional()
});

/** Units offered by the form. The database stores any trimmed non-empty text, so stored units outside this list stay valid. */
export const RECIPE_UNITS = ['шт', 'с/л', 'ч/л', 'гр', 'кг', 'щип', 'мл', 'л'] as const;
export const DEFAULT_RECIPE_UNIT: (typeof RECIPE_UNITS)[number] = 'шт';

/**
 * Parses an ingredient amount: ASCII digits with at most one decimal comma or dot, which may stand at either
 * end (".5" is 0.5, "5," is 5), surrounding whitespace ignored. Returns null for anything else and for values
 * that are not finite and > 0. No length cap, so stored quantities longer than the typing limit still parse.
 */
export function parseIngredientAmount(input: string): number | null {
    const value = input.trim();
    if (!/^(?:\d+[.,]?\d*|[.,]\d+)$/.test(value)) return null;
    const quantity = Number(value.replace(',', '.'));
    return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
}

/** Parses a quantity typed by the user: `parseIngredientAmount` limited to `INGREDIENT_QUANTITY_MAX_LENGTH` characters after trimming. */
export function parseIngredientQuantity(input: string): number | null {
    return input.trim().length > INGREDIENT_QUANTITY_MAX_LENGTH ? null : parseIngredientAmount(input);
}

/**
 * Draft selection for a form row. A stored ingredient whose trimmed name is unchanged is sent by `id`; a new or
 * renamed row (including a change of letter case) is sent by `name`, because the save RPC keeps the stored name
 * for an `id` and gives a named row a new recipe-owned ingredient.
 */
export function toIngredientSelection(
    row: { name: string; quantity: number; unit: string }, stored?: Ingredient | null
): RecipeIngredientSelection {
    const { name, quantity, unit } = row;
    return stored && name.trim() === stored.name ? { id: stored.id, quantity, unit } : { name, quantity, unit };
}
