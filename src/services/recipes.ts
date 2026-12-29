import { supabase } from '../lib/supabase';
import { fullRecipeDraftSchema, recipeDraftSchema, RECIPE_CATEGORY_IDS } from '../lib/recipe-rules';
import { DEFAULT_RECIPE_GROUP_COLOR, isRecipeGroupColor, isRecipeGroupId } from '../lib/recipe-group-rules';
import { processRecipeImage, type ProcessedRecipeImage } from '../lib/recipe-image-processing';
import {
    copyRecipeImageFile, getThumbUrl, removeRecipeImageFiles, signThumbUrls, snapshotThumbPath, snapshotThumbPaths, uploadRecipeImage
} from './recipe-images';
import { RECIPE_REACTIONS } from '../types/recipes';
import type {
    Category, FavoriteListEntry, FullRecipeDraft, FavoriteRecipeListItem, GroupRecipeEntry, MyRecipeListItem, Recipe, RecipeCardFacts, RecipeCreateOptions, RecipeDifficulty, RecipeDraft, RecipeFacts, RecipeGroup, RecipeGroupColor, RecipeGroupSummary, RecipeImagePaths, RecipeListItem, RecipePhotoChange,
    RecipeReaction, RecipeReactionSummary, RecipeSummary, UnavailableFavoriteRecipe, UnavailableGroupRecipe, UnavailableRecipe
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

/** Group create or rename: another group of the user has this name ignoring case (database 23505). */
export class RecipeGroupNameTakenError extends Error {
    constructor(cause: unknown) { super('Recipe group name already exists', { cause }); }
}
/** Group create: the user already has the maximum number of groups (database 54000). */
export class RecipeGroupLimitError extends Error {
    constructor(cause: unknown) { super('Recipe group limit reached', { cause }); }
}
/** Group rename or delete: the group does not exist or is not the caller's, e.g. deleted elsewhere (database P0002). */
export class RecipeGroupNotFoundError extends Error {
    constructor(cause: unknown) { super('Recipe group not found', { cause }); }
}
/** Group create or rename: the trimmed name is empty or longer than 30 characters (database 22023). */
export class RecipeGroupNameInvalidError extends Error {
    constructor(cause: unknown) { super('Invalid group name', { cause }); }
}
/**
 * Group create or colour change: the colour is not one of 1-8 (issue #173). Checked before any request, and the database
 * rejection 22003 maps here too; never reported as RecipeGroupNameInvalidError.
 */
export class RecipeGroupColorInvalidError extends Error {
    constructor(cause: unknown) { super('Invalid group color', { cause }); }
}
/** Recipe save: a selected group no longer exists or is not the caller's, e.g. deleted in another tab (GM-11). */
export class RecipeGroupUnavailableError extends Error {
    constructor(cause: unknown) { super('A selected recipe group is unavailable', { cause }); }
}
/**
 * Recipe save or group selection of a recipe: a selected group that does not hold the recipe already has the maximum
 * number of readable recipes (issue #165, database FC001). Nothing was changed.
 */
export class RecipeGroupFullError extends Error {
    constructor(cause: unknown) { super('A selected recipe group is full', { cause }); }
}
/** Group selection of a recipe: the recipe no longer exists or is hidden from the caller (database P0002). */
export class RecipeUnavailableError extends Error {
    constructor(cause: unknown) { super('Recipe is unavailable', { cause }); }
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

type CardFactsColumns = Record<keyof RecipeCardFacts, unknown>;

interface RecipeListRow extends Omit<RecipeSummary, keyof RecipeImagePaths | 'is_published'>, Partial<CardFactsColumns> {
    image_thumb_path?: unknown; image_full_path?: unknown; is_published?: unknown; reactions?: unknown; favorited_at?: unknown;
    recipe_category_memberships: { category: Category | null }[];
}

interface MyRecipeListRow extends RecipeListRow {
    recipe_group_memberships: unknown;
}

const RECIPE_LIST_COLUMNS = 'id,title,description,created_by,created_at,updated_at,is_published,' +
    'image_thumb_path,image_full_path,' +
    // ingredient_count is the computed field public.ingredient_count(recipes): a count only, for readable recipes.
    'cooking_time_minutes,servings,difficulty,ingredient_count,' +
    // reactions is the computed field public.reactions(recipes): counts and the caller's own reaction (ADR 0022).
    'reactions,' +
    // favorited_at is the computed field public.favorited_at(recipes): the caller's own like date or null (ADR 0023).
    'favorited_at,' +
    'recipe_category_memberships(category:recipe_categories(id,name))';
// A to-many embed is aggregated per recipe, so it neither repeats recipe rows nor changes the exact count. Row-level
// security returns only memberships of the caller's own groups (ADR 0014).
const MY_RECIPE_LIST_COLUMNS = `${RECIPE_LIST_COLUMNS},recipe_group_memberships(group_id)`;
// The inner embed keeps only recipes with a membership matching the group filter; the membership policy admits only the
// caller's own groups and readable recipes (ADR 0014, ADR 0016). One membership per recipe and group (primary key).
const GROUP_RECIPE_LIST_COLUMNS = `${RECIPE_LIST_COLUMNS},recipe_group_memberships!inner(group_id)`;

function compareCategories(a: Category, b: Category) {
    return RECIPE_CATEGORY_IDS.findIndex(id => id === a.id) - RECIPE_CATEGORY_IDS.findIndex(id => id === b.id);
}

/**
 * "All recipes" reads the published recipes (ADR 0016); "My recipes" reads all recipes of one creator; a group page reads
 * the members of one group.
 */
type RecipeRowFilter = ['is_published', true] | ['created_by', string] | ['recipe_group_memberships.group_id', string];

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

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isString = (value: unknown): value is string => typeof value === 'string';
const isPositiveInteger = (value: unknown): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const isDifficulty = (value: unknown): value is RecipeDifficulty => value === 'easy' || value === 'medium' || value === 'hard';

function malformedCardFacts(): never {
    throw new Error('Recipe card facts are malformed');
}

/** The value must pass the check; null or a missing column is malformed. */
function requiredFact<T>(value: unknown, isValid: (value: unknown) => value is T): T {
    return isValid(value) ? value : malformedCardFacts();
}

/** null stays null (not set); anything else must pass the check. A missing column is malformed. */
function optionalFact<T>(value: unknown, isValid: (value: unknown) => value is T): T | null {
    return value === null ? null : requiredFact(value, isValid);
}

/**
 * Card facts of one listed row (issues #138, #146): time, servings and difficulty from the recipe columns, the ingredient
 * count from the computed field recipes.ingredient_count of the same select. Servings and difficulty are NOT NULL in the
 * database; only the time may be null. Malformed values fail the whole listing. The upper bounds (servings 100, time
 * 10080) are left to the database CHECKs, so a later widening of them does not break the listing of a released build.
 */
function cardFactsOf(row: Partial<CardFactsColumns>): RecipeCardFacts {
    const count = row.ingredient_count;
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) malformedCardFacts();
    return { ...recipeFactsOf(row), ingredient_count: count };
}

/** Time, servings and difficulty of a listed row or of the detail; the same rules as the card facts above. */
function recipeFactsOf(row: Partial<Record<keyof RecipeFacts, unknown>>): RecipeFacts {
    return {
        cooking_time_minutes: optionalFact(row.cooking_time_minutes, isPositiveInteger),
        servings: requiredFact(row.servings, isPositiveInteger),
        difficulty: requiredFact(row.difficulty, isDifficulty)
    };
}

const isReaction = (value: unknown): value is RecipeReaction => RECIPE_REACTIONS.some(code => code === value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function malformedReactions(): never {
    throw new Error('Recipe reactions are malformed');
}

/**
 * The reactions summary of the list field, get_recipe and set_recipe_reaction (ADR 0022). A missing count reads as 0
 * and count keys other than the five codes are ignored, so a later code added by the database does not break a
 * released build. Every present count of a known code must be an integer >= 0, and `own` one of the codes or null;
 * anything else fails the read.
 */
function reactionsOf(value: unknown): RecipeReactionSummary {
    if (!isRecord(value) || !isRecord(value.counts) || Array.isArray(value.counts)) malformedReactions();
    const { counts, own } = value;
    if (own !== null && !isReaction(own)) malformedReactions();
    const read = (code: RecipeReaction) => {
        const count = counts[code];
        return count === undefined ? 0 : isCount(count) ? count : malformedReactions();
    };
    return { counts: { like: read('like'), dislike: read('dislike'), love: read('love'), skull: read('skull'), star: read('star') }, own };
}

/**
 * The caller's like date of the list field or get_recipe (ADR 0023): a non-empty string or null (not liked). A missing
 * or other value fails the read.
 */
function favoritedAtOf(value: unknown): string | null {
    if (value === null || (isString(value) && value !== '')) return value;
    throw new Error('Recipe favorite state is malformed');
}

function toListItem({ recipe_category_memberships, favorited_at, ...recipe }: RecipeListRow): RecipeListItem {
    return {
        ...recipe, is_published: publicationOf(recipe), ...imagePathsOf(recipe), ...cardFactsOf(recipe), thumb_url: null,
        reactions: reactionsOf(recipe.reactions),
        is_favorite: favoritedAtOf(favorited_at) !== null,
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
async function withThumbUrls<T extends { image_thumb_path: string | null; thumb_url: string | null }>(items: T[]): Promise<T[]> {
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


/** Every element is an object whose listed fields are strings. */
function isListOf(value: unknown, fields: string[]): value is Record<string, string>[] {
    return Array.isArray(value) && value.every(item => isRecord(item) && fields.every(field => isString(item[field])));
}

/**
 * Issue #147: a quantity is positive, a unit is non-empty, either may be absent; «по вкусу» has no amount. The schema
 * allows a quantity without a unit and a group outside the recipe's groups (the page shows such an ingredient as
 * ungrouped), so both pass through.
 */
function hasValidIngredients(recipe: Record<string, unknown>): boolean {
    return Array.isArray(recipe.ingredients) && recipe.ingredients.every((ingredient: unknown) => {
        if (!isRecord(ingredient)) return false;
        const { id, name, quantity, unit, group_id: group, note, is_optional: optional, is_to_taste: toTaste } = ingredient;
        const validQuantity = quantity === null || (typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0);
        const validUnit = unit === null || (isString(unit) && unit !== '');
        return isString(id) && isString(name) && validQuantity && validUnit
            && typeof toTaste === 'boolean' && (!toTaste || (quantity === null && unit === null))
            && typeof optional === 'boolean' && isString(note) && (group === null || isString(group));
    });
}

function authorOf(value: unknown): string | null {
    if (value === null || (isString(value) && value !== '')) return value;
    throw new Error('Recipe author is malformed');
}

function hasValidGroups(recipe: Recipe): boolean {
    return Array.isArray(recipe.groups) && recipe.groups.every(group =>
        typeof group === 'object' && group !== null && typeof group.id === 'string' && typeof group.name === 'string');
}

async function getRecipe(id: string): Promise<Recipe | null> {
    const { data, error } = await supabase.rpc('get_recipe', { p_recipe_id: id });
    if (error) throw error;
    if (data === null) return null;
    if (!isRecord(data)) throw new Error('Recipe is malformed');
    const { favorited_at: favoritedAt, ...detail } = data;
    const facts = recipeFactsOf(data);
    const author_username = authorOf(data.author_username);
    if (!isListOf(data.steps, ['id', 'title', 'body'])) throw new Error('Recipe steps are malformed');
    if (!isListOf(data.ingredient_groups, ['id', 'name'])) throw new Error('Recipe ingredient groups are malformed');
    if (!hasValidIngredients(data)) throw new Error('Recipe ingredients are malformed');
    // The other fields pass through unvalidated, as before issue #147 (the RPC result is untyped).
    const recipe = detail as unknown as Recipe;
    if (!hasValidGroups(recipe)) throw new Error('Recipe groups are malformed');
    const paths = imagePathsOf(data);
    return {
        ...recipe, ...facts, author_username, is_published: publicationOf(data), ...paths,
        reactions: reactionsOf(data.reactions), is_favorite: favoritedAtOf(favoritedAt) !== null,
        thumb_url: await getThumbUrl(paths.image_thumb_path)
    };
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

function errorCodeOf(error: unknown): unknown {
    return typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
}

type GroupErrors = Record<string, new (cause: unknown) => Error>;

const groupErrors: GroupErrors = {
    '23505': RecipeGroupNameTakenError, '54000': RecipeGroupLimitError,
    'P0002': RecipeGroupNotFoundError, '22023': RecipeGroupNameInvalidError, '22003': RecipeGroupColorInvalidError
};

// set_recipe_group_color raises only these; any other code, including the name error 22023, passes through unchanged.
const groupColorErrors: GroupErrors = {
    'P0002': RecipeGroupNotFoundError, '22003': RecipeGroupColorInvalidError
};

/** Calls a group management RPC; known rejections become typed errors, anything else is rethrown unchanged. */
async function callGroupRpc(
    name: string, args: Record<string, string | number>, errors: GroupErrors = groupErrors
): Promise<unknown> {
    const { data, error } = await supabase.rpc(name, args);
    if (error) {
        const code = errorCodeOf(error);
        const TypedError = typeof code === 'string' && Object.hasOwn(errors, code) ? errors[code] : undefined;
        throw TypedError ? new TypedError(error) : error;
    }
    return data;
}

/**
 * The stored colour, or yellow for anything outside 1-8 (UI-058): the database guarantees 1-8, and a later widening of
 * the set must not break the group reads of a released build.
 */
function colorOf(value: object): RecipeGroupColor {
    const color = 'color' in value ? value.color : undefined;
    return isRecipeGroupColor(color) ? color : DEFAULT_RECIPE_GROUP_COLOR;
}

const GROUP_SUMMARY_COLUMNS = 'id,name,color,recipe_group_memberships(count)';

function toGroupSummary(value: unknown): RecipeGroupSummary {
    if (typeof value === 'object' && value !== null && 'id' in value && 'name' in value && 'recipe_group_memberships' in value) {
        const { id, name, recipe_group_memberships: embed } = value;
        const aggregate: unknown = Array.isArray(embed) && embed.length === 1 ? embed[0] : null;
        const count = typeof aggregate === 'object' && aggregate !== null && 'count' in aggregate ? aggregate.count : null;
        if (typeof id === 'string' && typeof name === 'string' && typeof count === 'number' && Number.isSafeInteger(count) &&
            count >= 0) {
            return { id, name, recipe_count: count, color: colorOf(value) };
        }
    }
    throw new Error('Recipe group summaries are malformed');
}

/**
 * The current user's groups by position with the number of their recipes the user can read (the membership
 * policy hides recipes that became unreadable, ADR 0016), in one paginated read.
 */
async function listGroupSummaries(): Promise<RecipeGroupSummary[]> {
    const rows = await collectPages<unknown>((from, to) => supabase
        .from('recipe_groups')
        .select(GROUP_SUMMARY_COLUMNS, { count: 'exact' })
        .order('position', { ascending: true })
        .range(from, to)
        .overrideTypes<unknown[], { merge: false }>());
    return rows.map(toGroupSummary);
}

/**
 * Creates a group after the user's last one in the given colour (default yellow 7) and returns it with recipe_count 0;
 * the database trims and validates the name. Errors: RecipeGroupNameTakenError, RecipeGroupLimitError,
 * RecipeGroupNameInvalidError, RecipeGroupColorInvalidError (no request); anything else is rethrown.
 */
async function createGroup(name: string, color?: RecipeGroupColor): Promise<RecipeGroupSummary> {
    if (color !== undefined && !isRecipeGroupColor(color)) throw new RecipeGroupColorInvalidError(color);
    // Without a colour the one-argument RPC applies the database default.
    const data = await callGroupRpc('create_recipe_group', color === undefined ? { p_name: name } : { p_name: name, p_color: color });
    if (typeof data !== 'object' || data === null || !('id' in data) || !('name' in data) ||
        typeof data.id !== 'string' || typeof data.name !== 'string') {
        throw new Error('Recipe group creation was not confirmed');
    }
    return { id: data.id, name: data.name, recipe_count: 0, color: colorOf(data) };
}

/**
 * Changes the colour of one of the caller's groups. Errors: RecipeGroupNotFoundError for an unknown or foreign group
 * (including a malformed id), RecipeGroupColorInvalidError (no request); anything else is rethrown.
 */
async function setGroupColor(id: string, color: RecipeGroupColor): Promise<void> {
    if (!isRecipeGroupColor(color)) throw new RecipeGroupColorInvalidError(color);
    if (!isRecipeGroupId(id)) throw new RecipeGroupNotFoundError(id);
    await callGroupRpc('set_recipe_group_color', { p_group_id: id, p_color: color }, groupColorErrors);
}

/**
 * One of the caller's groups with its visible recipe count and colour; null for an unknown, foreign or malformed
 * (non-UUID) id. Any other failure rejects.
 */
async function getGroup(id: string): Promise<RecipeGroupSummary | null> {
    // A non-UUID id would fail the uuid cast (22P02) instead of matching no row.
    if (!isRecipeGroupId(id)) return null;
    const { data, error } = await supabase.from('recipe_groups').select(GROUP_SUMMARY_COLUMNS).eq('id', id).maybeSingle();
    if (error) throw error;
    return data === null ? null : toGroupSummary(data);
}

/**
 * The recipes of one group that the caller can read, as list items (same fields, card facts, signed thumbnails and
 * order as the other lists: newest first), in one complete paginated read by membership. An unknown, foreign or
 * malformed group id gives an empty list; any failure rejects the whole read.
 */
async function listGroupRecipes(groupId: string): Promise<RecipeListItem[]> {
    if (!isRecipeGroupId(groupId)) return [];
    const rows = await readRecipeRows<MyRecipeListRow>(GROUP_RECIPE_LIST_COLUMNS, ['recipe_group_memberships.group_id', groupId]);
    // The membership embed only filters; it is not part of a list item.
    return withThumbUrls(rows.map(({ recipe_group_memberships: membership, ...row }) => { void membership; return toListItem(row); }));
}

async function renameGroup(id: string, name: string): Promise<void> {
    await callGroupRpc('rename_recipe_group', { p_group_id: id, p_name: name });
}

/** Deletes the group and its memberships; the recipes stay. */
async function deleteGroup(id: string): Promise<void> {
    await callGroupRpc('delete_recipe_group', { p_group_id: id });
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
 * A selected group is gone: either save_recipe's own check (22023) or, when delete_recipe_group commits between that
 * check and the membership insert, the group foreign key (23503). Other 23503 (ingredient unavailable) pass through.
 */
function isGroupSelectionRejection(error: { code?: string; message?: string }): boolean {
    if (error.code === '22023') return error.message === 'Invalid group selection';
    return error.code === '23503' && (error.message ?? '').includes('"recipe_group_memberships_group_id_fkey"');
}

/**
 * The common end of both saves: maps a rejection to its typed error, then sets or removes the photo and re-reads the
 * canonical recipe. A committed save whose photo or re-read fails throws RecipePhotoSaveError or RecipeSavedReadError.
 */
async function finishSave(
    id: string | null, recipeId: unknown, error: { code?: string; message?: string } | null,
    image: ProcessedRecipeImage | null, photo: RecipePhotoChange
): Promise<Recipe> {
    if (error) {
        if (isGroupSelectionRejection(error)) throw new RecipeGroupUnavailableError(error);
        if (error.code === 'FC001') throw new RecipeGroupFullError(error);
        throw error;
    }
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
    return finishSave(id, recipeId, error, image, photo);
}

/**
 * The wizard save (issue #187): save_recipe_v2 writes the full draft in one transaction; the photo and the canonical
 * re-read follow as in `saveRecipe`, with the same typed errors. publish as in `saveRecipe`.
 */
async function saveFullRecipe(
    id: string | null, draft: FullRecipeDraft, photo: RecipePhotoChange = { kind: 'keep' }, publish: boolean | null = null
): Promise<Recipe> {
    const normalized = fullRecipeDraftSchema.parse(draft);
    // An unusable file stops the save before anything is written (RecipeImageValidationError).
    const image = photo.kind === 'replace' ? await processRecipeImage(photo.file) : null;
    const { data: recipeId, error } = await supabase.rpc('save_recipe_v2', {
        p_recipe_id: id,
        p_title: normalized.title,
        p_description: normalized.description,
        p_category_ids: normalized.category_ids,
        p_cooking_time_minutes: normalized.cooking_time_minutes,
        p_servings: normalized.servings,
        p_difficulty: normalized.difficulty,
        p_ingredient_groups: normalized.ingredient_groups,
        p_ingredients: normalized.ingredients,
        p_steps: normalized.steps,
        p_links: normalized.links,
        p_group_ids: normalized.group_ids ?? null,
        p_is_published: publish
    });
    return finishSave(id, recipeId, error, image, photo);
}

/**
 * Attaches a snapshot copy (ADR 0024); true when the database took it. Never throws: on false or a failure the caller
 * removes the copy.
 */
async function attachSnapshotImage(recipeId: string, path: string): Promise<boolean> {
    try {
        const { data, error } = await supabase.rpc('set_recipe_snapshot_image', { p_recipe_id: recipeId, p_path: path });
        return !error && data === true;
    } catch {
        return false;
    }
}

/**
 * The only file a snapshot copy may be made from (ADR 0024): the public photo the database returns from
 * recipe_snapshot_pending_image, never a path the client holds. Null when there is none or the check fails.
 */
async function snapshotImageSource(recipeId: string): Promise<string | null> {
    try {
        const { data, error } = await supabase.rpc('recipe_snapshot_pending_image', { p_recipe_id: recipeId });
        return !error && isString(data) && data !== '' ? data : null;
    } catch {
        return null;
    }
}

/**
 * Copies the source into the snapshot folder and returns the copy's path, or null when nothing was copied. Leftovers of
 * an earlier snapshot are cleared first; Storage keeps a copy a snapshot still references. Best effort, never throws.
 */
async function copySnapshotSource(recipeId: string, source: string): Promise<string | null> {
    const path = snapshotThumbPath(recipeId, source);
    await removeRecipeImageFiles(snapshotThumbPaths(recipeId));
    return await copyRecipeImageFile(source, path) ? path : null;
}

/**
 * Deletes the recipe, then removes its photo files (the paths the caller holds) as best effort (ADR 0015). Before the
 * delete, the source the database returns is copied for a ghost snapshot, and the copy is attached after it (ADR
 * 0024); a copy the database does not take, or that a failed delete leaves, is removed. Copy failures never fail the
 * delete.
 */
async function deleteRecipe(id: string, images?: RecipeImagePaths): Promise<void> {
    const source = await snapshotImageSource(id);
    const copy = source ? await copySnapshotSource(id, source) : null;
    const { data, error } = await supabase.rpc('delete_recipe', { p_recipe_id: id });
    if (error || data !== true) {
        if (copy) await removeRecipeImageFiles([copy]);
        if (error) throw error;
        throw new Error('Recipe deletion was not confirmed');
    }
    if (copy && !await attachSnapshotImage(id, copy)) await removeRecipeImageFiles([copy]);
    if (images) await removeRecipeImageFiles([images.image_thumb_path, images.image_full_path]);
}

/**
 * After hiding (ADR 0024): when the recipe's snapshot has no photo yet, copies its public source into the snapshot
 * folder and attaches it. Best effort, never throws; the ghost otherwise shows the photo placeholder.
 */
async function copySnapshotImage(recipeId: string): Promise<void> {
    const source = await snapshotImageSource(recipeId);
    const copy = source ? await copySnapshotSource(recipeId, source) : null;
    if (copy && !await attachSnapshotImage(recipeId, copy)) await removeRecipeImageFiles([copy]);
}

/**
 * Publishes or withdraws (the edit right, ADR 0016) and returns the stored status; 42501 for other callers. A hidden
 * result copies the thumbnail for a ghost snapshot; a published one removes the snapshot copy (ADR 0024). Both are
 * best effort and never change the result.
 */
async function setRecipePublished(id: string, published: boolean): Promise<boolean> {
    const { data, error } = await supabase.rpc('set_recipe_published', { p_recipe_id: id, p_is_published: published });
    if (error) throw error;
    if (typeof data !== 'boolean') throw new Error('Recipe publication was not confirmed');
    if (data) await removeRecipeImageFiles(snapshotThumbPaths(id));
    else await copySnapshotImage(id);
    return data;
}

/**
 * Sets the current user's reaction to a recipe (issue #179, ADR 0022); `null` removes it. Sends the target state, so
 * repeated calls are safe. Resolves to the server's new summary of the recipe, including other users' reactions made
 * meanwhile. Rejects before any call on an empty recipe id or an unknown code, with the backend error (42501 for a
 * recipe the caller cannot read or an unapproved caller, 22023 for an unknown code), or on a malformed response.
 */
async function setRecipeReaction(recipeId: string, reaction: RecipeReaction | null): Promise<RecipeReactionSummary> {
    if (!recipeId) throw new Error('Recipe is required');
    if (reaction !== null && !isReaction(reaction)) throw new Error('Recipe reaction is unknown');
    const { data, error } = await supabase.rpc('set_recipe_reaction', { p_recipe_id: recipeId, p_reaction: reaction });
    if (error) throw error;
    return reactionsOf(data);
}

/**
 * The current user's «Избранное» (issue #158): every recipe the user marked and can still read, by date added, newest
 * first (ties by id), complete across pages like the other listings. Rejects with the backend error or on a malformed
 * row; an empty list is a valid result.
 */
async function listFavoriteRecipes(): Promise<FavoriteRecipeListItem[]> {
    // The filter and the order use the computed field; the recipes policy keeps only readable recipes (ADR 0023).
    const rows = await collectPages<RecipeListRow>((from, to) => supabase.from('recipes')
        .select(RECIPE_LIST_COLUMNS, { count: 'exact' })
        .not('favorited_at', 'is', null)
        .order('favorited_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
        .overrideTypes<RecipeListRow[], { merge: false }>());
    return withThumbUrls(rows.map(row => {
        const favorited_at = favoritedAtOf(row.favorited_at);
        if (favorited_at === null) throw new Error('Recipe favorite state is malformed');
        return { ...toListItem(row), favorited_at };
    }));
}

/**
 * Adds the recipe to the current user's «Избранное» (`true`) or removes it (`false`), issue #158. Sends the target state,
 * so repeated calls are safe, and resolves with the stored state. Rejects before any call on an empty recipe id, with the
 * backend error (42501 for an unapproved caller or a recipe the caller cannot read, including an unknown one), or on a
 * malformed response.
 */
async function setRecipeFavorite(recipeId: string, favorite: boolean): Promise<boolean> {
    if (!recipeId) throw new Error('Recipe is required');
    const { data, error } = await supabase.rpc('set_recipe_favorite', { p_recipe_id: recipeId, p_favorite: favorite });
    if (error) throw error;
    if (typeof data !== 'boolean') throw new Error('Recipe favorite was not confirmed');
    return data;
}

/**
 * The merged «Избранное» (issue #202, ADR 0024): the readable favourites of `listFavoriteRecipes` (`is_unavailable:
 * false`) and the current user's ghosts (`is_unavailable: true`), read in parallel and ordered by `favorited_at`, newest
 * first, ties by id. A recipe in both reads (republished meanwhile) is kept once, as the readable entry. Complete across
 * pages; rejects when either read fails or a row is malformed; an empty list is a valid result.
 */
async function listFavoriteEntries(): Promise<FavoriteListEntry[]> {
    const [readable, ghosts] = await Promise.all([listFavoriteRecipes(), listUnavailableFavorites()]);
    const readableIds = new Set(readable.map(item => item.id));
    const entries: FavoriteListEntry[] = [
        ...readable.map(item => ({ ...item, is_unavailable: false as const })),
        ...ghosts.filter(ghost => !readableIds.has(ghost.id))
    ];
    return entries.sort((a, b) => Date.parse(b.favorited_at) - Date.parse(a.favorited_at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function malformedUnavailableFavorite(): never {
    throw new Error('Unavailable favorite is malformed');
}

const isCategory = (value: unknown): value is Category => isRecord(value) && isString(value.id) && isString(value.name);
const isOptionalPath = (value: unknown): value is string | null => value === null || (isString(value) && value !== '');

/**
 * The card fields of one ghost of list_unavailable_favourites or list_unavailable_group_recipes (ADR 0024); any malformed
 * field calls `malformed`, which fails the whole read.
 */
function unavailableRecipeOf(value: unknown, malformed: () => never): { row: Record<string, unknown>; recipe: UnavailableRecipe } {
    if (!isRecord(value) || value.is_unavailable !== true || !isString(value.id) || value.id === '' || !isString(value.title)
        || !Array.isArray(value.categories) || !value.categories.every(isCategory)
        || !(value.creator_name === null || isString(value.creator_name)) || !isOptionalPath(value.image_thumb_path)) {
        malformed();
    }
    return {
        row: value,
        recipe: {
            id: value.id, title: value.title, ...cardFactsOf(value),
            categories: value.categories.map(({ id, name }) => ({ id, name })),
            creator_name: value.creator_name, image_thumb_path: value.image_thumb_path, thumb_url: null, is_unavailable: true
        }
    };
}

/** One ghost of list_unavailable_favourites (ADR 0024); any malformed field fails the whole read. */
function toUnavailableFavorite(value: unknown): UnavailableFavoriteRecipe {
    const { row, recipe } = unavailableRecipeOf(value, malformedUnavailableFavorite);
    const favorited_at = favoritedAtOf(row.favorited_at);
    if (favorited_at === null) malformedUnavailableFavorite();
    return { ...recipe, favorited_at };
}

/** The caller's ghosts, one complete array from the database, with signed photo URLs (signing never fails the read). */
async function listUnavailableFavorites(): Promise<UnavailableFavoriteRecipe[]> {
    const { data, error } = await supabase.rpc('list_unavailable_favourites');
    if (error) throw error;
    if (!Array.isArray(data)) malformedUnavailableFavorite();
    return withThumbUrls(data.map(toUnavailableFavorite));
}

/**
 * Removes a ghost from the current user's «Избранное» (ADR 0024). Idempotent: resolves when the like is gone, including
 * when it was already removed or the recipe became readable again meanwhile (then the like is removed as by
 * `setRecipeFavorite(id, false)`). When the last like goes, the snapshot is deleted and its thumbnail copy is removed as
 * best effort (a failed file removal does not reject). Rejects before any call on an empty recipe id, or with the backend
 * error (42501 for an unapproved caller).
 */
async function removeUnavailableFavorite(recipeId: string): Promise<void> {
    if (!recipeId) throw new Error('Recipe is required');
    const { data, error } = await supabase.rpc('remove_unavailable_favourite', { p_recipe_id: recipeId });
    if (error) throw error;
    if (data !== null && (!isString(data) || data === '')) throw new Error('Unavailable favorite removal was not confirmed');
    if (data !== null) await removeRecipeImageFiles([data]);
}

/**
 * The ids of the current user's groups that hold the recipe (unique, by id), in one complete paginated read for the
 * «Группы рецепта» dialog. Row-level security returns only memberships of the caller's own groups and readable recipes
 * (ADR 0014, ADR 0016). Rejects before any request on an empty recipe id, with the backend error, or on a missing count
 * or a malformed row; an empty list is a valid result.
 */
async function listRecipeGroupIds(recipeId: string): Promise<string[]> {
    if (!recipeId) throw new Error('Recipe is required');
    const rows = await collectPages<unknown>((from, to) => supabase
        .from('recipe_group_memberships')
        .select('group_id', { count: 'exact' })
        .eq('recipe_id', recipeId)
        .order('group_id', { ascending: true })
        .range(from, to)
        .overrideTypes<unknown[], { merge: false }>());
    return groupIdsOf(rows);
}

/**
 * Replaces, atomically, the recipe's memberships in the current user's groups with `groupIds` (issue #155): the caller's
 * own recipe or a published one of any creator; an empty list removes it from all of them; a repeated id is sent once;
 * other users' groups are untouched. Errors: RecipeGroupFullError (FC001: a selected group without the recipe holds 50
 * readable recipes; nothing changed), RecipeUnavailableError (P0002: the recipe is gone or hidden from the caller),
 * RecipeGroupUnavailableError (a selected group is unknown, foreign or was deleted; a malformed id fails without a
 * request); an empty recipe id rejects without a request; anything else (42501 for an unapproved caller, transport) is
 * rethrown unchanged.
 */
async function setRecipeGroups(recipeId: string, groupIds: readonly string[]): Promise<void> {
    if (!recipeId) throw new Error('Recipe is required');
    const selection = [...new Set(groupIds)];
    // A non-UUID id cannot name a group and would fail the uuid cast (22P02) instead of the selection check.
    if (!selection.every(isRecipeGroupId)) throw new RecipeGroupUnavailableError(groupIds);
    const { error } = await supabase.rpc('set_recipe_group_memberships', { p_recipe_id: recipeId, p_group_ids: selection });
    if (error) {
        if (isGroupSelectionRejection(error)) throw new RecipeGroupUnavailableError(error);
        if (error.code === 'FC001') throw new RecipeGroupFullError(error);
        if (error.code === 'P0002') throw new RecipeUnavailableError(error);
        throw error;
    }
}

function malformedUnavailableGroupRecipe(): never {
    throw new Error('Unavailable group recipe is malformed');
}

/** One ghost of list_unavailable_group_recipes; any malformed field fails the whole read. */
function toUnavailableGroupRecipe(value: unknown): UnavailableGroupRecipe {
    const { row, recipe } = unavailableRecipeOf(value, malformedUnavailableGroupRecipe);
    const { created_at: createdAt, added_at: addedAt } = row;
    if (!(createdAt === null || (isString(createdAt) && createdAt !== '')) || !isString(addedAt) || addedAt === '') {
        malformedUnavailableGroupRecipe();
    }
    return { ...recipe, created_at: createdAt, added_at: addedAt };
}

/**
 * The caller's ghosts in one of the caller's groups, with signed photo URLs (signing never fails the read). An unknown
 * or foreign group (P0002) gives an empty list, as the readable read does.
 */
async function listUnavailableGroupRecipes(groupId: string): Promise<UnavailableGroupRecipe[]> {
    const { data, error } = await supabase.rpc('list_unavailable_group_recipes', { p_group_id: groupId });
    if (error) {
        if (errorCodeOf(error) === 'P0002') return [];
        throw error;
    }
    if (!Array.isArray(data)) malformedUnavailableGroupRecipe();
    return withThumbUrls(data.map(toUnavailableGroupRecipe));
}

/** Milliseconds of a creation time, or null when it is unknown or unreadable (such entries are listed last). */
function creationTimeOf(entry: GroupRecipeEntry): number | null {
    const time = entry.created_at === null ? NaN : Date.parse(entry.created_at);
    return Number.isNaN(time) ? null : time;
}

function compareGroupEntries(a: GroupRecipeEntry, b: GroupRecipeEntry): number {
    const [timeA, timeB] = [creationTimeOf(a), creationTimeOf(b)];
    if (timeA !== timeB) {
        if (timeA === null) return 1;
        if (timeB === null) return -1;
        return timeB - timeA;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The entries of a group page (issue #155): the readable recipes of `listGroupRecipes` (`is_unavailable: false`) and the
 * caller's ghosts in the group (`is_unavailable: true`), read in parallel and ordered by the recipe's creation time,
 * newest first, unknown times last, ties by id. A recipe in both reads (republished meanwhile) is kept once, as the
 * readable entry. An unknown, foreign or malformed group id gives an empty list; rejects when either read fails or a row
 * is malformed.
 */
async function listGroupEntries(groupId: string): Promise<GroupRecipeEntry[]> {
    if (!isRecipeGroupId(groupId)) return [];
    const [readable, ghosts] = await Promise.all([listGroupRecipes(groupId), listUnavailableGroupRecipes(groupId)]);
    const readableIds = new Set(readable.map(item => item.id));
    const entries: GroupRecipeEntry[] = [
        ...readable.map(item => ({ ...item, is_unavailable: false as const })),
        ...ghosts.filter(ghost => !readableIds.has(ghost.id))
    ];
    return entries.sort(compareGroupEntries);
}

// remove_unavailable_group_recipe raises P0002 for an unknown or foreign group; 42501 and anything else pass through.
const groupEntryRemovalErrors: GroupErrors = { 'P0002': RecipeGroupNotFoundError };

/**
 * Removes one recipe (readable, hidden or deleted) from one of the current user's groups (issue #155). Idempotent:
 * resolves when the recipe is no longer in the group, including when it was already removed. When the last reference
 * goes, the snapshot is deleted and its thumbnail copy is removed as best effort (a failed file removal does not reject).
 * Errors: RecipeGroupNotFoundError for an unknown or foreign group (a malformed id without a request); an empty recipe id
 * rejects without a request; anything else (42501 for an unapproved caller) is rethrown unchanged.
 */
async function removeUnavailableGroupRecipe(groupId: string, recipeId: string): Promise<void> {
    if (!recipeId) throw new Error('Recipe is required');
    if (!isRecipeGroupId(groupId)) throw new RecipeGroupNotFoundError(groupId);
    const data = await callGroupRpc('remove_unavailable_group_recipe', { p_group_id: groupId, p_recipe_id: recipeId }, groupEntryRemovalErrors);
    if (data !== null && (!isString(data) || data === '')) throw new Error('Unavailable group recipe removal was not confirmed');
    if (data !== null) await removeRecipeImageFiles([data]);
}

export const recipeService = {
    listRecipes,
    listRecipesByCreator,
    getRecipe,
    listCategories,
    listGroups,
    listGroupSummaries,
    createGroup,
    setGroupColor,
    getGroup,
    listGroupRecipes,
    listGroupEntries,
    listRecipeGroupIds,
    setRecipeGroups,
    removeUnavailableGroupRecipe,
    renameGroup,
    deleteGroup,
    createRecipe: (draft: RecipeDraft, photo?: RecipePhotoChange, options?: RecipeCreateOptions): Promise<Recipe> =>
        saveRecipe(null, draft, photo, options?.publish === true),
    updateRecipe: (id: string, draft: RecipeDraft, photo?: RecipePhotoChange): Promise<Recipe> => saveRecipe(id, draft, photo),
    createFullRecipe: (draft: FullRecipeDraft, photo?: RecipePhotoChange, options?: RecipeCreateOptions): Promise<Recipe> =>
        saveFullRecipe(null, draft, photo, options?.publish === true),
    updateFullRecipe: (id: string, draft: FullRecipeDraft, photo?: RecipePhotoChange): Promise<Recipe> =>
        saveFullRecipe(id, draft, photo),
    deleteRecipe,
    setRecipePublished,
    setRecipeReaction,
    listFavoriteRecipes,
    setRecipeFavorite,
    listFavoriteEntries,
    removeUnavailableFavorite
};
