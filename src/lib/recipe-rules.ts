import { z } from 'zod';
import type { RecipeDraft } from '../types/recipes';

export const RECIPE_CATEGORY_IDS = [
    'breakfast', 'lunch', 'dinner', 'first-course', 'main-course',
    'appetizer', 'snack', 'dessert', 'drink'
] as const;

export function utf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

function byteLimitedString(limit: number) {
    return z.string().trim().refine(value => utf8ByteLength(value) <= limit, {
        message: `Must not exceed ${limit} UTF-8 bytes`
    });
}

export const ingredientNameSchema = byteLimitedString(30).refine(value => value.length > 0, {
    message: 'Ingredient name is required'
});

const linkSchema = z.object({
    url: z.string().trim().refine(value => {
        if (Array.from(value).length > 2048 || !/^https?:\/\//i.test(value)) return false;
        try {
            const url = new URL(value);
            return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0;
        } catch {
            return false;
        }
    }, { message: 'An absolute HTTP(S) URL of at most 2048 characters is required' }),
    label: byteLimitedString(100)
});

const ingredientSelectionSchema = z.union([
    z.strictObject({ id: z.uuid() }),
    z.strictObject({ name: ingredientNameSchema })
]);

export const recipeDraftSchema: z.ZodType<RecipeDraft, RecipeDraft> = z.object({
    title: byteLimitedString(100).refine(value => value.length > 0, { message: 'Title is required' }),
    description: byteLimitedString(300),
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
    links: z.array(linkSchema)
});
