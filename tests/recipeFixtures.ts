import type { Category, FavoriteRecipeListItem, MyRecipeListItem, Recipe, RecipeCardFacts, RecipeDraft, RecipeIngredient } from '../src/types/recipes';

export const recipeId = '10000000-0000-4000-8000-000000000001';
export const ingredientId = '20000000-0000-4000-8000-000000000001';
export const categories: Category[] = [
    ['main-course', 'Основное блюдо'], ['first-course', 'Суп'], ['salad', 'Салат'], ['side-dish', 'Гарнир'],
    ['appetizer', 'Закуска'], ['dessert', 'Десерт'], ['baking', 'Выпечка'], ['drink', 'Напиток']
].map(([id, name]) => ({ id, name }));
export function makeDraft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
    return { title: 'Пирог', description: 'Семейный рецепт', category_ids: ['dessert'],
        ingredients: [{ id: ingredientId, quantity: 250, unit: 'гр' }], links: [], ...overrides };
}
/** A stored recipe ingredient (issue #147): ungrouped, no note, not optional, not «по вкусу» unless overridden. */
export function makeIngredient(overrides: Partial<RecipeIngredient> = {}): RecipeIngredient {
    return { id: ingredientId, name: 'Мука', quantity: 250, unit: 'гр',
        group_id: null, note: '', is_optional: false, is_to_taste: false, ...overrides };
}
/** A recipe usable both as a listing item (with the card facts, issue #138) and as its detail. */
export function makeRecipe(overrides: Partial<Recipe & RecipeCardFacts> = {}): Recipe & RecipeCardFacts {
    return { id: recipeId, title: 'Пирог', description: 'Семейный рецепт', created_by: 'member-1',
        created_at: '2026-12-04T12:00:00Z', updated_at: '2026-12-04T12:00:00Z', is_published: true,
        categories: [categories[5]], ingredients: [makeIngredient()], ingredient_groups: [], steps: [], author_username: 'marina',
        links: [{ url: 'https://example.test/pie', label: 'Рецепт бабушки' }], groups: [],
        image_thumb_path: null, image_full_path: null, thumb_url: null,
        cooking_time_minutes: null, servings: 1, difficulty: 'medium', ingredient_count: 1,
        reactions: { counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0 }, own: null }, is_favorite: false,
        ...overrides };
}

/** A recipe usable both as a "My recipes" listing item and as its detail. */
export function makeMyRecipe(overrides: Partial<Recipe & MyRecipeListItem> = {}): Recipe & MyRecipeListItem {
    return { ...makeRecipe(), group_ids: [], ...overrides };
}

/** A recipe usable both as a «Избранное» listing item (issue #158) and as its detail. */
export function makeFavoriteRecipe(overrides: Partial<Recipe & FavoriteRecipeListItem> = {}): Recipe & FavoriteRecipeListItem {
    return { ...makeRecipe(), is_favorite: true, favorited_at: '2026-12-05T12:00:00Z', ...overrides };
}

// Boundary error type supplied by the mocked recipe service; no SDK import required.
export class MockRecipeSavedReadError extends Error {
    readonly recipeId: string;
    constructor(recipeId: string, cause: unknown) {
        super('Saved recipe could not be loaded', { cause });
        this.recipeId = recipeId;
    }
}
export class MockRecipePhotoSaveError extends Error {
    readonly recipeId: string;
    constructor(recipeId: string, cause: unknown) {
        super('Recipe was saved but its photo was not', { cause });
        this.recipeId = recipeId;
    }
}
// Group management errors of the mocked recipe service (docs/requirements.md GM-05, GM-08, GM-11).
export class MockRecipeGroupNameTakenError extends Error {}
export class MockRecipeGroupLimitError extends Error {}
export class MockRecipeGroupNotFoundError extends Error {}
export class MockRecipeGroupNameInvalidError extends Error {}
export class MockRecipeGroupUnavailableError extends Error {}
