import { supabase } from '../lib/supabase';
import { ingredientNameSchema, recipeDraftSchema, RECIPE_CATEGORY_IDS } from '../lib/recipe-rules';
import type { Category, Ingredient, Recipe, RecipeDraft, RecipeSummary } from '../types/recipes';

export class RecipeSavedReadError extends Error {
    readonly recipeId: string;
    constructor(recipeId: string, cause: unknown) {
        super('Saved recipe could not be loaded', { cause });
        this.recipeId = recipeId;
    }
}

interface CountedPage<T> {
    data: T[] | null;
    count: number | null;
    error: unknown;
}

async function collectPages<T>(
    readPage: (from: number, to: number) => PromiseLike<CountedPage<T>>
): Promise<T[]> {
    const items: T[] = [];
    for (;;) {
        const { data, count, error } = await readPage(items.length, items.length + 99);
        if (error) throw error;
        if (!data || count === null || (data.length === 0 && items.length < count)) {
            throw new Error('Listing could not be completed');
        }
        items.push(...data);
        if (items.length >= count) return items;
    }
}

function listRecipes(): Promise<RecipeSummary[]> {
    return collectPages<RecipeSummary>((from, to) => supabase
        .from('recipes')
        .select('id,title,description,created_by,created_at,updated_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to));
}

async function getRecipe(id: string): Promise<Recipe | null> {
    const { data, error } = await supabase.rpc('get_recipe', { p_recipe_id: id });
    if (error) throw error;
    return data;
}

async function listCategories(): Promise<Category[]> {
    const { data, error } = await supabase.from('recipe_categories').select('id,name');
    if (error) throw error;
    if (!data) throw new Error('Categories could not be loaded');
    const categories: Category[] = data;
    return categories.sort((a, b) =>
        RECIPE_CATEGORY_IDS.findIndex(id => id === a.id) - RECIPE_CATEGORY_IDS.findIndex(id => id === b.id)
    );
}

function searchIngredients(query: string): Promise<Ingredient[]> {
    const literalQuery = query.trim().replace(/[\\%_]/g, '\\$&');
    return collectPages<Ingredient>((from, to) => supabase
        .from('ingredients')
        .select('id,name', { count: 'exact' })
        .ilike('name', `%${literalQuery}%`)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to));
}

async function createIngredient(name: string): Promise<Ingredient> {
    const { data, error } = await supabase.rpc('create_ingredient', {
        p_name: ingredientNameSchema.parse(name)
    });
    if (error) throw error;
    return data;
}

async function saveRecipe(id: string | null, draft: RecipeDraft): Promise<Recipe> {
    const normalized = recipeDraftSchema.parse(draft);
    const { data: recipeId, error } = await supabase.rpc('save_recipe', {
        p_recipe_id: id,
        p_title: normalized.title,
        p_description: normalized.description,
        p_category_ids: normalized.category_ids,
        p_ingredient_ids: normalized.ingredient_ids,
        p_links: normalized.links
    });
    if (error) throw error;
    if (typeof recipeId !== 'string' || !recipeId) throw new Error('Recipe save was not confirmed');
    try {
        const recipe = await getRecipe(recipeId);
        if (!recipe) throw new Error('Saved recipe was not found');
        return recipe;
    } catch (cause) {
        throw new RecipeSavedReadError(recipeId, cause);
    }
}

async function deleteRecipe(id: string): Promise<void> {
    const { data, error } = await supabase.rpc('delete_recipe', { p_recipe_id: id });
    if (error) throw error;
    if (data !== true) throw new Error('Recipe deletion was not confirmed');
}

export const recipeService = {
    listRecipes,
    getRecipe,
    listCategories,
    searchIngredients,
    createIngredient,
    createRecipe: (draft: RecipeDraft): Promise<Recipe> => saveRecipe(null, draft),
    updateRecipe: (id: string, draft: RecipeDraft): Promise<Recipe> => saveRecipe(id, draft),
    deleteRecipe
};
