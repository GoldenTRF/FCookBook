import { supabase } from '../lib/supabase';
import { recipeDraftSchema, RECIPE_CATEGORY_IDS } from '../lib/recipe-rules';
import { processRecipeImage, type ProcessedRecipeImage } from '../lib/recipe-image-processing';
import { getThumbUrl, removeRecipeImageFiles, signThumbUrls, uploadRecipeImage } from './recipe-images';
import type {
    Category, MyRecipeListItem, Recipe, RecipeCreateOptions, RecipeDraft, RecipeGroup, RecipeImagePaths, RecipeListItem, RecipePhotoChange,
    RecipeSummary
} from '../types/recipes';

export class RecipeSavedReadError extends Error {
    readonly recipeId: string;
    constructor(recipeId: string, cause: unknown) {
        super('Saved recipe could not be loaded', { cause });
        this.recipeId = recipeId;
    }
}

/** The recipe was saved, but its photo change was not (upload or set_recipe_image failed); the previous photo stays. */
export class RecipePhotoSaveError extends Error {
    readonly recipeId: string;
    constructor(recipeId: string, cause: unknown) {
        super('Recipe was saved but its photo was not', { cause });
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

interface RecipeListRow extends Omit<RecipeSummary, keyof RecipeImagePaths | 'is_published'> {
    image_thumb_path?: unknown; image_full_path?: unknown; is_published?: unknown;
    recipe_category_memberships: { category: Category | null }[];
}

interface MyRecipeListRow extends RecipeListRow {
    recipe_group_memberships: unknown;
}

const RECIPE_LIST_COLUMNS = 'id,title,description,created_by,created_at,updated_at,is_published,' +
    'image_thumb_path,image_full_path,' +
    'recipe_category_memberships(category:recipe_categories(id,name))';
// A to-many embed is aggregated per recipe, so it neither repeats recipe rows nor changes the exact count. Row-level
// security returns only memberships of the caller's own groups (ADR 0014).
const MY_RECIPE_LIST_COLUMNS = `${RECIPE_LIST_COLUMNS},recipe_group_memberships(group_id)`;

function compareCategories(a: Category, b: Category) {
    return RECIPE_CATEGORY_IDS.findIndex(id => id === a.id) - RECIPE_CATEGORY_IDS.findIndex(id => id === b.id);
}

/** "All recipes" reads the published recipes (ADR 0016); "My recipes" reads all recipes of one creator. */
type RecipeRowFilter = ['is_published', true] | ['created_by', string];

function readRecipeRows<T extends RecipeListRow>(columns: string, [column, value]: RecipeRowFilter): Promise<T[]> {
    return collectPages<T>((from, to) => supabase.from('recipes').select(columns, { count: 'exact' })
        .eq(column, value)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
        .overrideTypes<T[], { merge: false }>());
}

/** Both paths when both are strings, otherwise no photo (the columns are paired by a database constraint). */
function imagePathsOf(value: { image_thumb_path?: unknown; image_full_path?: unknown }): RecipeImagePaths {
    const { image_thumb_path: thumb, image_full_path: full } = value;
    return typeof thumb === 'string' && typeof full === 'string'
        ? { image_thumb_path: thumb, image_full_path: full }
        : { image_thumb_path: null, image_full_path: null };
}

function publicationOf(value: { is_published?: unknown }): boolean {
    if (typeof value.is_published !== 'boolean') throw new Error('Recipe publication status is malformed');
    return value.is_published;
}

function toListItem({ recipe_category_memberships, ...recipe }: RecipeListRow): RecipeListItem {
    return {
        ...recipe, is_published: publicationOf(recipe), ...imagePathsOf(recipe), thumb_url: null,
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

/** Adds the signed thumbnail URLs; signing never fails the listing. */
async function withThumbUrls<T extends RecipeListItem>(items: T[]): Promise<T[]> {
    const urls = await signThumbUrls(items.map(item => item.image_thumb_path));
    return items.map(item => ({ ...item, thumb_url: item.image_thumb_path ? urls.get(item.image_thumb_path) ?? null : null }));
}

async function listRecipes(): Promise<RecipeListItem[]> {
    return withThumbUrls((await readRecipeRows<RecipeListRow>(RECIPE_LIST_COLUMNS, ['is_published', true])).map(toListItem));
}

/** The creator's recipes with the IDs of the caller's groups that contain each one, in one paginated read. */
async function listRecipesByCreator(creatorId: string): Promise<MyRecipeListItem[]> {
    if (!creatorId) throw new Error('Recipe creator is required');
    const rows = await readRecipeRows<MyRecipeListRow>(MY_RECIPE_LIST_COLUMNS, ['created_by', creatorId]);
    return withThumbUrls(rows.map(({ recipe_group_memberships, ...row }) => ({
        ...toListItem(row),
        group_ids: groupIdsOf(recipe_group_memberships)
    })));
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
    const paths = imagePathsOf(data);
    return { ...data, is_published: publicationOf(data), ...paths, thumb_url: await getThumbUrl(paths.image_thumb_path) };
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

async function setRecipeImage(recipeId: string, paths: RecipeImagePaths): Promise<RecipeImagePaths | null> {
    const { data, error } = await supabase.rpc('set_recipe_image', {
        p_recipe_id: recipeId, p_thumb_path: paths.image_thumb_path, p_full_path: paths.image_full_path
    });
    if (error) throw error;
    // The change is committed; an unreadable result only means the previous files are not known for removal.
    return typeof data === 'object' && data !== null ? imagePathsOf(data) : null;
}

/** A PostgREST error with a SQLSTATE: the database answered and rejected the call, so nothing was committed. */
function isServerRejection(error: unknown): boolean {
    if (typeof error !== 'object' || error === null || !('code' in error)) return false;
    return typeof error.code === 'string' && /^[0-9A-Z]{5}$/.test(error.code);
}

/**
 * Uploads and sets the new photo and returns the replaced paths. When set_recipe_image fails it throws; the uploaded
 * files are removed only after a definite rejection. A transport failure may hide a committed change that references
 * them, so they are kept and may become an orphan (TD-15).
 */
async function replaceRecipeImage(recipeId: string, image: ProcessedRecipeImage): Promise<RecipeImagePaths | null> {
    const uploaded = await uploadRecipeImage(recipeId, image);
    try {
        return await setRecipeImage(recipeId, uploaded);
    } catch (cause) {
        if (isServerRejection(cause)) await removeRecipeImageFiles([uploaded.image_thumb_path, uploaded.image_full_path]);
        throw cause;
    }
}

/**
 * publish: the status of a new recipe, set in the same save call. A create always sends it, because the column
 * default stays true for the previous frontend (ADR 0016, decision 7). null on update keeps the status.
 */
async function saveRecipe(
    id: string | null, draft: RecipeDraft, photo: RecipePhotoChange = { kind: 'keep' }, publish: boolean | null = null
): Promise<Recipe> {
    const normalized = recipeDraftSchema.parse(draft);
    // An unusable file stops the save before anything is written (RecipeImageValidationError).
    const image = photo.kind === 'replace' ? await processRecipeImage(photo.file) : null;
    const { data: recipeId, error } = await supabase.rpc('save_recipe', {
        p_recipe_id: id,
        p_title: normalized.title,
        p_description: normalized.description,
        p_category_ids: normalized.category_ids,
        p_ingredients: normalized.ingredients,
        p_links: normalized.links,
        p_group_ids: normalized.group_ids ?? null,
        p_is_published: publish
    });
    if (error) throw error;
    if (typeof recipeId !== 'string' || !recipeId) throw new Error('Recipe save was not confirmed');
    let replaced: RecipeImagePaths | null = null;
    try {
        if (image) replaced = await replaceRecipeImage(recipeId, image);
        else if (photo.kind === 'remove' && id !== null) {
            replaced = await setRecipeImage(recipeId, { image_thumb_path: null, image_full_path: null });
        }
    } catch (cause) {
        throw new RecipePhotoSaveError(recipeId, cause);
    }
    try {
        const recipe = await getRecipe(recipeId);
        if (!recipe) throw new Error('Saved recipe was not found');
        return recipe;
    } catch (cause) {
        throw new RecipeSavedReadError(recipeId, cause);
    } finally {
        // After the re-read, as the flow requires; removal never throws.
        if (replaced) await removeRecipeImageFiles([replaced.image_thumb_path, replaced.image_full_path]);
    }
}

/** Deletes the recipe, then removes its photo files (the paths the caller already holds) as best effort. */
async function deleteRecipe(id: string, images?: RecipeImagePaths): Promise<void> {
    const { data, error } = await supabase.rpc('delete_recipe', { p_recipe_id: id });
    if (error) throw error;
    if (data !== true) throw new Error('Recipe deletion was not confirmed');
    if (images) await removeRecipeImageFiles([images.image_thumb_path, images.image_full_path]);
}

/** Publishes or withdraws (the edit right, ADR 0016) and returns the stored status; 42501 for other callers. */
async function setRecipePublished(id: string, published: boolean): Promise<boolean> {
    const { data, error } = await supabase.rpc('set_recipe_published', { p_recipe_id: id, p_is_published: published });
    if (error) throw error;
    if (typeof data !== 'boolean') throw new Error('Recipe publication was not confirmed');
    return data;
}

export const recipeService = {
    listRecipes,
    listRecipesByCreator,
    getRecipe,
    listCategories,
    listGroups,
    createRecipe: (draft: RecipeDraft, photo?: RecipePhotoChange, options?: RecipeCreateOptions): Promise<Recipe> =>
        saveRecipe(null, draft, photo, options?.publish === true),
    updateRecipe: (id: string, draft: RecipeDraft, photo?: RecipePhotoChange): Promise<Recipe> => saveRecipe(id, draft, photo),
    deleteRecipe,
    setRecipePublished
};
