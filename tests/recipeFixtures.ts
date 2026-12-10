import type { Category, MyRecipeListItem, Recipe, RecipeDraft } from '../src/types/recipes';

export const recipeId = '10000000-0000-4000-8000-000000000001';
export const ingredientId = '20000000-0000-4000-8000-000000000001';
export const categories: Category[] = [
    ['breakfast', 'Завтрак'], ['lunch', 'Обед'], ['dinner', 'Ужин'],
    ['first-course', 'Первое'], ['main-course', 'Второе'], ['appetizer', 'Закуска'],
    ['snack', 'Перекус'], ['dessert', 'Десерт'], ['drink', 'Напиток']
].map(([id, name]) => ({ id, name }));
export function makeDraft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
    return { title: 'Пирог', description: 'Семейный рецепт', category_ids: ['dessert'],
        ingredients: [{ id: ingredientId, quantity: 250, unit: 'гр' }], links: [], ...overrides };
}
export function makeRecipe(overrides: Partial<Recipe> = {}): Recipe {
    return { id: recipeId, title: 'Пирог', description: 'Семейный рецепт', created_by: 'member-1',
        created_at: '2026-12-04T12:00:00Z', updated_at: '2026-12-04T12:00:00Z', is_published: true,
        categories: [categories[7]], ingredients: [{ id: ingredientId, name: 'Мука', quantity: 250, unit: 'гр' }],
        links: [{ url: 'https://example.test/pie', label: 'Рецепт бабушки' }], groups: [],
        image_thumb_path: null, image_full_path: null, thumb_url: null, ...overrides };
}

/** A recipe usable both as a "My recipes" listing item and as its detail. */
export function makeMyRecipe(overrides: Partial<Recipe & MyRecipeListItem> = {}): Recipe & MyRecipeListItem {
    return { ...makeRecipe(), group_ids: [], ...overrides };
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
