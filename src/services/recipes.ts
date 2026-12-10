import { supabase } from '../lib/supabase';
import { recipeDraftSchema, RECIPE_CATEGORY_IDS } from '../lib/recipe-rules';
import type {
    Category, MyRecipeListItem, Recipe, RecipeDraft, RecipeGroup, RecipeListItem, RecipeSummary
} from '../types/recipes';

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

interface RecipeListRow extends RecipeSummary {
    recipe_category_memberships: { category: Category | null }[];
}

interface MyRecipeListRow extends RecipeListRow {
    recipe_group_memberships: unknown;
}

const RECIPE_LIST_COLUMNS =
    'id,title,description,created_by,created_at,updated_at,recipe_category_memberships(category:recipe_categories(id,name))';
// A to-many embed is aggregated per recipe, so it neither repeats recipe rows nor changes the exact count. Row-level
// security returns only memberships of the caller's own groups (ADR 0014).
const MY_RECIPE_LIST_COLUMNS = `${RECIPE_LIST_COLUMNS},recipe_group_memberships(group_id)`;

function compareCategories(a: Category, b: Category) {
    return RECIPE_CATEGORY_IDS.findIndex(id => id === a.id) - RECIPE_CATEGORY_IDS.findIndex(id => id === b.id);
}

function readRecipeRows<T extends RecipeListRow>(columns: string, creatorId?: string): Promise<T[]> {
    return collectPages<T>((from, to) => {
        const query = supabase.from('recipes').select(columns, { count: 'exact' });
        return (creatorId === undefined ? query : query.eq('created_by', creatorId))
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to)
            .overrideTypes<T[], { merge: false }>();
    });
}

function toListItem({ recipe_category_memberships, ...recipe }: RecipeListRow): RecipeListItem {
    return {
        ...recipe,
        categories: recipe_category_memberships.flatMap(({ category }) => category ? [category] : []).sort(compareCategories)
    };
}

function groupIdsOf(memberships: unknown): string[] {
    if (!Array.isArray(memberships)) throw new Error('Recipe group memberships are malformed');
    const ids = memberships.map((membership: unknown) => {
        if (typeof membership !== 'object' || membership === null || !('group_id' in membership) ||
            typeof membership.group_id !== 'string') {
            throw new Error('Recipe group memberships are malformed');
        }
        return membership.group_id;
    });
    return [...new Set(ids)];
}

async function listRecipes(): Promise<RecipeListItem[]> {
    return (await readRecipeRows<RecipeListRow>(RECIPE_LIST_COLUMNS)).map(toListItem);
}

/** The creator's recipes with the IDs of the caller's groups that contain each one, in one paginated read. */
async function listRecipesByCreator(creatorId: string): Promise<MyRecipeListItem[]> {
    if (!creatorId) throw new Error('Recipe creator is required');
    const rows = await readRecipeRows<MyRecipeListRow>(MY_RECIPE_LIST_COLUMNS, creatorId);
    return rows.map(({ recipe_group_memberships, ...row }) => ({
        ...toListItem(row),
        group_ids: groupIdsOf(recipe_group_memberships)
    }));
}

function hasValidIngredientAmounts(recipe: Recipe): boolean {
    return Array.isArray(recipe.ingredients) && recipe.ingredients.every(ingredient => {
        if (typeof ingredient !== 'object' || ingredient === null) return false;
        const { quantity, unit } = ingredient;
        return typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0 &&
        typeof unit === 'string' && unit !== '';
    });
}

function hasValidGroups(recipe: Recipe): boolean {
    return Array.isArray(recipe.groups) && recipe.groups.every(group =>
        typeof group === 'object' && group !== null && typeof group.id === 'string' && typeof group.name === 'string');
}

async function getRecipe(id: string): Promise<Recipe | null> {
    const { data, error } = await supabase.rpc('get_recipe', { p_recipe_id: id });
    if (error) throw error;
    if (data === null) return null;
    if (!hasValidIngredientAmounts(data)) throw new Error('Recipe ingredients are malformed');
    if (!hasValidGroups(data)) throw new Error('Recipe groups are malformed');
    return data;
}

/** The current user's recipe groups, by position. Row-level security returns only the caller's own groups. */
function listGroups(): Promise<RecipeGroup[]> {
    return collectPages<RecipeGroup>((from, to) => supabase
        .from('recipe_groups')
        .select('id,name', { count: 'exact' })
        .order('position', { ascending: true })
        .range(from, to)
        .overrideTypes<RecipeGroup[], { merge: false }>());
}

async function listCategories(): Promise<Category[]> {
    const { data, error } = await supabase.from('recipe_categories').select('id,name');
    if (error) throw error;
    if (!data) throw new Error('Categories could not be loaded');
    const categories: Category[] = data;
    return categories.sort(compareCategories);
}

async function saveRecipe(id: string | null, draft: RecipeDraft): Promise<Recipe> {
    const normalized = recipeDraftSchema.parse(draft);
    const { data: recipeId, error } = await supabase.rpc('save_recipe', {
        p_recipe_id: id,
        p_title: normalized.title,
        p_description: normalized.description,
        p_category_ids: normalized.category_ids,
        p_ingredients: normalized.ingredients,
        p_links: normalized.links,
        p_group_ids: normalized.group_ids ?? null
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
    listRecipesByCreator,
    getRecipe,
    listCategories,
    listGroups,
    createRecipe: (draft: RecipeDraft): Promise<Recipe> => saveRecipe(null, draft),
    updateRecipe: (id: string, draft: RecipeDraft): Promise<Recipe> => saveRecipe(id, draft),
    deleteRecipe
};
