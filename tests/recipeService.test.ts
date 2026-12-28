import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeDraft } from '../src/types/recipes';
import { categories, ingredientId, makeDraft, makeIngredient, makeRecipe, recipeId } from './recipeFixtures';

function draft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
    return { ...makeDraft(), ingredients: [{ id: ingredientId, quantity: 250, unit: 'гр' }], ...overrides };
}

const groupA = '40000000-0000-4000-8000-00000000000a';
const groupB = '40000000-0000-4000-8000-00000000000b';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import { recipeService, RecipeSavedReadError } from '../src/services/recipes';
import { clearRecipeImageUrlCache } from '../src/services/recipe-images';
// get_recipe always returns favorited_at (issue #158); a recipe fixture reads as not liked unless it sets the key.
const asDetail = (recipe: object) => ({ favorited_at: null, ...recipe });

function queryPages(pages: { data: unknown; count?: number | null; error: unknown }[]) {
    const next = () => Promise.resolve(pages.shift() ?? { data: [], count: 0, error: null });
    const query = {
        select: vi.fn(), eq: vi.fn(), not: vi.fn(), order: vi.fn(), range: vi.fn(), overrideTypes: vi.fn(),
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => next().then(resolve, reject)
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.not.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.range.mockReturnValue(query);
    query.overrideTypes.mockReturnValue(query);
    sdk.from.mockReturnValue(query);
    return query;
}
// Every recipe listing select returns favorited_at (issue #158); a recipe row (it has a title; category and group rows
// do not) reads as not liked unless it sets the key.
const withFavoriteColumn = (row: unknown) => typeof row === 'object' && row !== null && 'title' in row && !('favorited_at' in row)
    ? { ...row, favorited_at: null } : row;
const page = (data: unknown[], count: number | null = data.length) => ({ data: data.map(withFavoriteColumn), count, error: null });
// Listing rows without photo columns read as recipes without a photo (ADR 0015).
const noPhoto = { image_thumb_path: null, image_full_path: null, thumb_url: null };
// The reactions summary of a recipe nobody reacted to (ADR 0022).
const noReactions = { reactions: { counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0 }, own: null } };
// The favourite state of a listed row without a like (favorited_at null, issue #158).
const notFavorite = { is_favorite: false };
// Card facts of a recipe saved before 0.5.0 (issues #138, #146): no time, the database defaults for servings (1) and
// difficulty (medium), no ingredients.
const noFacts = { cooking_time_minutes: null, servings: 1, difficulty: 'medium', ingredient_count: 0 };
const LIST_COLUMNS = 'id,title,description,created_by,created_at,updated_at,is_published,image_thumb_path,image_full_path,' +
    'cooking_time_minutes,servings,difficulty,ingredient_count,reactions,favorited_at,recipe_category_memberships(category:recipe_categories(id,name))';
beforeEach(() => vi.resetAllMocks());

describe('recipe browser service', () => {
    it('collects each recipe with its categories across shorter pages in stable order', async () => {
        const metadata = { description: '', created_by: 'member-1', created_at: '', updated_at: '', is_published: true, ...noFacts, ...noReactions };
        const a = { ...metadata, id: recipeId, title: 'Пирог' };
        const b = { ...metadata, id: 'second', title: 'Рис' };
        const c = { ...metadata, id: 'third', title: 'Суп' };
        const query = queryPages([
            page([
                { ...a, recipe_category_memberships: [{ category: categories[7] }, { category: categories[0] }] },
                { ...b, recipe_category_memberships: [] }
            ], 3),
            page([{ ...c, recipe_category_memberships: [{ category: null }, { category: categories[3] }] }], 3)
        ]);

        expect(await recipeService.listRecipes()).toEqual([
            { ...a, ...noPhoto, ...noReactions, ...notFavorite, categories: [categories[0], categories[7]] },
            { ...b, ...noPhoto, ...noReactions, ...notFavorite, categories: [] },
            { ...c, ...noPhoto, ...noReactions, ...notFavorite, categories: [categories[3]] }
        ]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith(
            LIST_COLUMNS,
            { count: 'exact' }
        );
        expect(query.order.mock.calls).toContainEqual(['created_at', { ascending: false }]);
        expect(query.order.mock.calls).toContainEqual(['id', { ascending: true }]);
        expect(query.range.mock.calls).toEqual([[0, 99], [2, 101]]);
        expect(query.eq.mock.calls).toEqual([['is_published', true], ['is_published', true]]);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('returns an empty list only when the backend confirms zero rows', async () => {
        queryPages([page([], 0)]);
        expect(await recipeService.listRecipes()).toEqual([]);
    });
    it.each([
        [page([makeRecipe()], null)],
        [page([makeRecipe()], 2), page([], 2)],
        [{ data: null, count: 1, error: new Error('network') }],
        [page([makeRecipe()], 2), { data: null, count: 2, error: new Error('second page') }]
    ])('rejects missing-count, stalled or failed list reads %#', async (...pages) => {
        queryPages(pages);
        await expect(recipeService.listRecipes()).rejects.toThrow();
        expect(sdk.from).toHaveBeenCalledWith('recipes');
    });
    it('loads detail with canonical relationships and preserves ordered links', async () => {
        const canonical = makeRecipe(); sdk.rpc.mockResolvedValue({ data: asDetail(canonical), error: null });
        expect(await recipeService.getRecipe(recipeId)).toEqual(canonical);
        expect(sdk.rpc).toHaveBeenCalledWith('get_recipe', { p_recipe_id: recipeId });
    });
    it('returns quantity and unit of each ingredient from the detail read', async () => {
        const canonical = makeRecipe({ ingredients: [
            makeIngredient({ quantity: 0.5, unit: 'кг' }),
            makeIngredient({ id: recipeId, name: 'Соль', quantity: 1.25, unit: 'ч\\л' })
        ] });
        sdk.rpc.mockResolvedValue({ data: asDetail(canonical), error: null });
        const recipe = await recipeService.getRecipe(recipeId);
        expect(recipe?.ingredients.map(({ quantity, unit }) => [quantity, unit])).toEqual([[0.5, 'кг'], [1.25, 'ч\\л']]);
    });
    it.each([
        ['missing quantity', { id: ingredientId, name: 'Мука', unit: 'кг' }],
        ['string quantity', { id: ingredientId, name: 'Мука', quantity: '2', unit: 'кг' }],
        ['non-positive quantity', { id: ingredientId, name: 'Мука', quantity: 0, unit: 'кг' }],
        ['missing unit', { id: ingredientId, name: 'Мука', quantity: 1 }],
        ['empty unit', { id: ingredientId, name: 'Мука', quantity: 1, unit: '' }],
        ['numeric unit', { id: ingredientId, name: 'Мука', quantity: 1, unit: 3 }],
        ['null ingredient', null]
    ])('rejects a detail with an ingredient with %s', async (_label, ingredient) => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), ingredients: [ingredient] }), error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe ingredients are malformed');
    });
    // Issue #147: the recipe page fields of the detail read.
    const groupDough = '30000000-0000-4000-8000-000000000001';
    const pageRecipe = () => makeRecipe({
        cooking_time_minutes: 90, servings: 6, difficulty: 'hard', author_username: 'marina',
        steps: [{ id: 'step-1', title: 'Тесто', body: 'Замесить' }, { id: 'step-2', title: '', body: 'Выпекать 40 минут' }],
        ingredient_groups: [{ id: groupDough, name: 'Для теста' }, { id: 'group-2', name: '' }],
        ingredients: [
            makeIngredient({ group_id: groupDough, note: 'холодное', quantity: 150, unit: 'г' }),
            makeIngredient({ id: 'salt', name: 'Соль', quantity: null, unit: null, is_to_taste: true }),
            makeIngredient({ id: 'pinch', name: 'Перец', quantity: null, unit: 'щепотка', group_id: 'group-2' }),
            makeIngredient({ id: 'water', name: 'Вода', quantity: null, unit: null, note: 'чтобы покрыла овощи' }),
            makeIngredient({ id: 'greens', name: 'Зелень', is_optional: true })
        ]
    });
    it('loads the recipe page fields: facts, author, ordered steps and groups, ingredients with optional amounts', async () => {
        const canonical = pageRecipe(); sdk.rpc.mockResolvedValue({ data: asDetail(canonical), error: null });
        expect(await recipeService.getRecipe(recipeId)).toEqual(canonical);
    });
    it('returns a null author and no time for a recipe whose creator was deleted', async () => {
        const canonical = makeRecipe({ created_by: null, author_username: null, cooking_time_minutes: null });
        sdk.rpc.mockResolvedValue({ data: asDetail(canonical), error: null });
        expect(await recipeService.getRecipe(recipeId)).toEqual(canonical);
    });
    it.each([
        ['missing servings', { servings: undefined }], ['zero servings', { servings: 0 }], ['fractional servings', { servings: 1.5 }],
        ['unknown difficulty', { difficulty: 'extreme' }], ['null difficulty', { difficulty: null }],
        ['missing cooking time', { cooking_time_minutes: undefined }], ['string cooking time', { cooking_time_minutes: '30' }]
    ])('rejects a detail with %s', async (_label, facts) => {
        sdk.rpc.mockResolvedValue({ data: { ...pageRecipe(), ingredients: [makeIngredient()], ...facts }, error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe card facts are malformed');
    });
    it.each([['missing', undefined], ['numeric', 3], ['empty', '']])('rejects a detail with a %s author username', async (_label, author) => {
        sdk.rpc.mockResolvedValue({ data: { ...pageRecipe(), ingredients: [makeIngredient()], author_username: author }, error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe author is malformed');
    });
    it.each([
        ['not an array', null], ['a null step', [null]], ['a step without id', [{ title: '', body: 'Текст' }]],
        ['a null title', [{ id: 'step-1', title: null, body: 'Текст' }]], ['a numeric body', [{ id: 'step-1', title: '', body: 1 }]]
    ])('rejects a detail whose steps are %s', async (_label, steps) => {
        sdk.rpc.mockResolvedValue({ data: { ...pageRecipe(), ingredients: [makeIngredient()], steps }, error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe steps are malformed');
    });
    it.each([
        ['not an array', undefined], ['a null group', [null]], ['a numeric id', [{ id: 1, name: '' }]],
        ['a null name', [{ id: groupDough, name: null }]]
    ])('rejects a detail whose ingredient groups are %s', async (_label, groups) => {
        sdk.rpc.mockResolvedValue({ data: { ...pageRecipe(), ingredients: [makeIngredient()], ingredient_groups: groups }, error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe ingredient groups are malformed');
    });
    it.each([
        ['«по вкусу» with a quantity', { is_to_taste: true, quantity: 1, unit: null }],
        ['«по вкусу» with a full amount', { is_to_taste: true, quantity: 1, unit: 'г' }],
        ['«по вкусу» with a unit', { is_to_taste: true, quantity: null, unit: 'г' }],
        ['a missing note', { note: undefined }], ['a null note', { note: null }],
        ['a string optional flag', { is_optional: 'no' }], ['a missing to-taste flag', { is_to_taste: undefined }],
        ['a numeric group', { group_id: 5 }],
        ['a missing group', { group_id: undefined }], ['a numeric name', { name: 7 }], ['a missing id', { id: undefined }]
    ])('rejects a detail with an ingredient with %s', async (_label, fields) => {
        const recipe = pageRecipe();
        sdk.rpc.mockResolvedValue({ data: { ...recipe, ingredients: [{ ...recipe.ingredients[0], ...fields }] }, error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe ingredients are malformed');
    });
    // The schema allows both states; the page shows a bare quantity and treats an unknown group as ungrouped.
    it.each([
        ['a quantity without a unit', { quantity: 2, unit: null }],
        ['a group outside the recipe groups', { group_id: 'group-unknown' }]
    ])('accepts a detail with an ingredient with %s', async (_label, fields) => {
        const recipe = pageRecipe();
        const canonical = { ...recipe, ingredients: [{ ...recipe.ingredients[0], ...fields }, ...recipe.ingredients.slice(1)] };
        sdk.rpc.mockResolvedValue({ data: asDetail(canonical), error: null });
        expect(await recipeService.getRecipe(recipeId)).toEqual(canonical);
    });
    it('rejects a detail whose ingredients are not an array', async () => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), ingredients: null }), error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe ingredients are malformed');
    });
    it('returns null for a missing detail', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        expect(await recipeService.getRecipe(recipeId)).toBeNull();
    });
    it('propagates detail denial', async () => {
        const error = new Error('denied'); sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.getRecipe(recipeId)).rejects.toBe(error);
    });
    it('returns all eight dish types in the approved display order', async () => {
        queryPages([page([...categories].reverse())]);
        expect(await recipeService.listCategories()).toEqual(categories);
        expect(sdk.from).toHaveBeenCalledWith('recipe_categories');
    });
    it.each(['create', 'update'] as const)('saves %s through atomic RPC and reloads canonical detail', async mode => {
        const value = draft({ ingredients: [
            { name: '  Корица  ', quantity: 0.5, unit: ' ч/л ' },
            mode === 'create' ? { name: 'Мука', quantity: 2, unit: 'гр' } : { id: ingredientId, quantity: 2, unit: 'ч\\л' }
        ] });
        const canonical = makeRecipe({ title: 'Канонический пирог', ingredients: [
            makeIngredient({ id: recipeId, name: 'Корица', quantity: 1, unit: 'ч\\л' }), makeIngredient({ quantity: 2, unit: 'гр' })
        ] });
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(canonical), error: null });
        const result = mode === 'create' ? await recipeService.createRecipe(value) : await recipeService.updateRecipe(recipeId, value);
        expect(result).toEqual(canonical);
        expect(sdk.rpc.mock.calls).toEqual([
            ['save_recipe', { p_recipe_id: mode === 'create' ? null : recipeId, p_title: value.title, p_description: value.description,
                p_category_ids: value.category_ids,
                p_ingredients: [
                    { name: 'Корица', quantity: 0.5, unit: 'ч/л' },
                    mode === 'create' ? { name: 'Мука', quantity: 2, unit: 'гр' } : { id: ingredientId, quantity: 2, unit: 'ч\\л' }
                ],
                p_links: value.links, p_group_ids: null, p_is_published: mode === 'create' ? false : null }],
            ['get_recipe', { p_recipe_id: recipeId }]
        ]);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it.each([
        ['create', 'absent', undefined, null], ['update', 'absent', undefined, null],
        ['create', 'null', null, null], ['update', 'null', null, null],
        ['create', 'empty', [], []], ['update', 'empty', [], []],
        ['create', 'listed', [groupB, groupA], [groupB, groupA]], ['update', 'listed', [groupB, groupA], [groupB, groupA]]
    ] as const)('on %s sends an %s group selection as p_group_ids', async (mode, _label, group_ids, expected) => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
        const value = draft({ group_ids: group_ids === undefined || group_ids === null ? group_ids : [...group_ids] });
        await (mode === 'create' ? recipeService.createRecipe(value) : recipeService.updateRecipe(recipeId, value));
        expect(sdk.rpc).toHaveBeenNthCalledWith(1, 'save_recipe', expect.objectContaining({
            p_recipe_id: mode === 'create' ? null : recipeId, p_group_ids: expected
        }));
    });
    it('rejects a duplicate group selection before calling the backend', async () => {
        await expect(recipeService.createRecipe(draft({ group_ids: [groupA, groupA] }))).rejects.toThrow();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('returns the caller groups of the recipe from the detail read', async () => {
        const groups = [{ id: groupA, name: 'На неделю' }, { id: groupB, name: 'Любимые' }];
        sdk.rpc.mockResolvedValue({ data: asDetail(makeRecipe({ groups })), error: null });
        expect((await recipeService.getRecipe(recipeId))?.groups).toEqual(groups);
    });
    it.each([
        ['missing groups', undefined], ['null groups', null], ['a null group', [null]],
        ['a group without a name', [{ id: groupA }]], ['a numeric group id', [{ id: 1, name: 'Любимые' }]]
    ])('rejects a detail with %s', async (_label, groups) => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), groups }), error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe groups are malformed');
    });
    it.each([
        ['zero quantity', { name: 'Корица', quantity: 0, unit: 'шт' }],
        ['blank unit', { id: ingredientId, quantity: 1, unit: ' ' }]
    ])('rejects a draft with %s before calling the backend', async (_label, ingredient) => {
        await expect(recipeService.createRecipe(draft({ ingredients: [ingredient] }))).rejects.toThrow();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it.each(['create', 'update'] as const)('does not reload or fabricate state after denied %s', async mode => {
        const error = new Error('denied'); sdk.rpc.mockResolvedValue({ data: null, error });
        const value = draft({ ingredients: [{ name: 'Корица', quantity: 1, unit: 'шт' }] });
        const result = mode === 'create' ? recipeService.createRecipe(value) : recipeService.updateRecipe(recipeId, value);
        await expect(result).rejects.toBe(error);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
    });
    it.each(['create', 'update'] as const)('distinguishes confirmed %s from a failed detail reload', async mode => {
        const cause = new Error('detail unavailable');
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: cause });
        const result = mode === 'create' ? recipeService.createRecipe(draft()) : recipeService.updateRecipe(recipeId, draft());
        await expect(result).rejects.toMatchObject({ recipeId, cause });
        expect(sdk.rpc).toHaveBeenCalledTimes(2);
    });
    it('identifies a confirmed save with a missing canonical detail as a read error', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: null });
        const error = await recipeService.createRecipe(draft()).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(RecipeSavedReadError);
        expect(error).toMatchObject({ recipeId });
    });
    it('waits for explicit delete confirmation', async () => {
        sdk.rpc.mockResolvedValue({ data: true, error: null });
        await expect(recipeService.deleteRecipe(recipeId)).resolves.toBeUndefined();
        expect(sdk.rpc).toHaveBeenCalledWith('delete_recipe', { p_recipe_id: recipeId });
    });
    it.each([null, false])('rejects unconfirmed deletion %j', async data => {
        sdk.rpc.mockResolvedValue({ data, error: null });
        await expect(recipeService.deleteRecipe(recipeId)).rejects.toThrow();
        expect(sdk.rpc).toHaveBeenCalledWith('delete_recipe', { p_recipe_id: recipeId });
    });
    it('propagates rejected deletion without claiming success', async () => {
        const error = new Error('denied'); sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.deleteRecipe(recipeId)).rejects.toBe(error);
    });
});

describe('recipe groups', () => {
    it('lists the caller groups in the order the backend returns them by position', async () => {
        const groups = [{ id: groupB, name: 'На неделю' }, { id: groupA, name: 'Любимые' }];
        const query = queryPages([page(groups)]);
        expect(await recipeService.listGroups()).toEqual(groups);
        expect(sdk.from).toHaveBeenCalledWith('recipe_groups');
        expect(query.select).toHaveBeenCalledWith('id,name', { count: 'exact' });
        expect(query.order.mock.calls).toEqual([['position', { ascending: true }]]);
        expect(query.range.mock.calls).toEqual([[0, 99]]);
        expect(query.eq).not.toHaveBeenCalled();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('collects every page of groups', async () => {
        queryPages([page([{ id: groupA, name: 'На неделю' }], 2), page([{ id: groupB, name: 'Любимые' }], 2)]);
        expect((await recipeService.listGroups()).map(({ id }) => id)).toEqual([groupA, groupB]);
    });
    it('returns an empty list only when the backend confirms zero groups', async () => {
        queryPages([page([], 0)]);
        expect(await recipeService.listGroups()).toEqual([]);
    });
    it('propagates a backend error', async () => {
        const error = new Error('denied');
        queryPages([{ data: null, count: null, error }]);
        await expect(recipeService.listGroups()).rejects.toBe(error);
    });
    it('rejects a read without a count', async () => {
        queryPages([page([{ id: groupA, name: 'На неделю' }], null)]);
        await expect(recipeService.listGroups()).rejects.toThrow('Listing could not be completed');
    });
});

describe('recipes by creator', () => {
    const creatorId = 'member-1';
    const metadata = { description: '', created_by: creatorId, created_at: '', updated_at: '', is_published: false, ...noFacts, ...noReactions };
    const noGroups = { recipe_group_memberships: [] };

    it('filters by the given creator and returns items with sorted categories', async () => {
        const a = { ...metadata, id: recipeId, title: 'Пирог' };
        const query = queryPages([
            page([{ ...a, ...noGroups, recipe_category_memberships: [{ category: categories[5] }, { category: null }, { category: categories[1] }] }])
        ]);

        expect(await recipeService.listRecipesByCreator(creatorId)).toEqual([{ ...a, ...noPhoto, ...noReactions, ...notFavorite, categories: [categories[1], categories[5]], group_ids: [] }]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith(
            `${LIST_COLUMNS},recipe_group_memberships(group_id)`,
            { count: 'exact' }
        );
        expect(query.eq.mock.calls).toEqual([['created_by', creatorId]]);
        expect(query.order.mock.calls).toEqual([['created_at', { ascending: false }], ['id', { ascending: true }]]);
        expect(query.range.mock.calls).toEqual([[0, 99]]);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('applies the creator filter on every page of a multi-page listing', async () => {
        const a = { ...metadata, ...noGroups, id: recipeId, title: 'Пирог', recipe_category_memberships: [] };
        const b = { ...metadata, ...noGroups, id: 'second', title: 'Рис', recipe_category_memberships: [] };
        const query = queryPages([page([a], 2), page([b], 2)]);

        expect((await recipeService.listRecipesByCreator(creatorId)).map(({ id }) => id)).toEqual([recipeId, 'second']);
        expect(sdk.from).toHaveBeenCalledTimes(2);
        expect(query.eq.mock.calls).toEqual([['created_by', creatorId], ['created_by', creatorId]]);
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
    });
    it('returns the caller group IDs of each recipe from the same paginated read, once per group', async () => {
        const a = { ...metadata, id: recipeId, title: 'Пирог', recipe_category_memberships: [] };
        const b = { ...metadata, id: 'second', title: 'Рис', recipe_category_memberships: [] };
        const c = { ...metadata, id: 'third', title: 'Суп', recipe_category_memberships: [] };
        const query = queryPages([
            page([
                { ...a, recipe_group_memberships: [{ group_id: groupB }, { group_id: groupA }, { group_id: groupB }] },
                { ...b, recipe_group_memberships: [] }
            ], 3),
            page([{ ...c, recipe_group_memberships: [{ group_id: groupA }] }], 3)
        ]);

        const items = await recipeService.listRecipesByCreator(creatorId);
        expect(items.map(({ id, group_ids }) => [id, [...group_ids].sort()])).toEqual([
            [recipeId, [groupA, groupB]], ['second', []], ['third', [groupA]]
        ]);
        expect(items[0]).not.toHaveProperty('recipe_group_memberships');
        expect(query.range.mock.calls).toEqual([[0, 99], [2, 101]]);
        expect(sdk.from).toHaveBeenCalledTimes(2);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('does not add group IDs to the all-recipes listing', async () => {
        const query = queryPages([page([{ ...metadata, id: recipeId, title: 'Пирог', recipe_category_memberships: [] }])]);
        const [item] = await recipeService.listRecipes();
        expect(item).not.toHaveProperty('group_ids');
        expect(query.select).toHaveBeenCalledWith(expect.not.stringContaining('recipe_group_memberships'), { count: 'exact' });
    });
    it.each([
        ['missing memberships', undefined], ['null memberships', null], ['a null membership', [null]],
        ['a membership without a group', [{}]], ['a null group id', [{ group_id: null }]], ['a numeric group id', [{ group_id: 1 }]]
    ])('rejects a listing with %s', async (_label, memberships) => {
        queryPages([page([{ ...metadata, id: recipeId, title: 'Пирог', recipe_category_memberships: [], recipe_group_memberships: memberships }])]);
        await expect(recipeService.listRecipesByCreator(creatorId)).rejects.toThrow('Recipe group memberships are malformed');
    });
    it('returns an empty list for a creator without recipes', async () => {
        const query = queryPages([page([], 0)]);
        expect(await recipeService.listRecipesByCreator(creatorId)).toEqual([]);
        expect(query.eq).toHaveBeenCalledWith('created_by', creatorId);
    });
    it('propagates a backend error', async () => {
        const error = new Error('denied');
        queryPages([{ data: null, count: null, error }]);
        await expect(recipeService.listRecipesByCreator(creatorId)).rejects.toBe(error);
    });
    it.each([
        [page([makeRecipe()], null)],
        [page([makeRecipe()], 2), page([], 2)]
    ])('rejects missing-count or stalled reads %#', async (...pages) => {
        queryPages(pages);
        await expect(recipeService.listRecipesByCreator(creatorId)).rejects.toThrow('Listing could not be completed');
    });
    it('rejects an empty creator id without querying the backend', async () => {
        await expect(recipeService.listRecipesByCreator('')).rejects.toThrow('Recipe creator is required');
        expect(sdk.from).not.toHaveBeenCalled();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
});

describe('recipe card facts (issue #138)', () => {
    const base = { id: recipeId, title: 'Пирог', description: '', created_by: 'member-1', created_at: '', updated_at: '',
        is_published: true, image_thumb_path: null, image_full_path: null, recipe_category_memberships: [], recipe_group_memberships: [],
        ...noReactions };
    const facts = { cooking_time_minutes: 120, servings: 4, difficulty: 'medium', ingredient_count: 12 };
    const listings = [
        ['"All recipes"', () => recipeService.listRecipes()],
        ['"My recipes"', () => recipeService.listRecipesByCreator('member-1')]
    ] as const;

    it.each(listings)('%s returns time, servings, difficulty and the ingredient count from the same paginated read', async (_name, list) => {
        const query = queryPages([page([{ ...base, ...facts }], 2), page([{ ...base, id: 'second', ...noFacts }], 2)]);
        const items = await list();
        expect(items.map(({ id, cooking_time_minutes, servings, difficulty, ingredient_count }) =>
            ({ id, cooking_time_minutes, servings, difficulty, ingredient_count }))).toEqual([
            { id: recipeId, ...facts }, { id: 'second', ...noFacts }
        ]);
        expect(query.select).toHaveBeenCalledWith(expect.stringContaining('cooking_time_minutes,servings,difficulty,ingredient_count,'),
            { count: 'exact' });
        expect(sdk.from).toHaveBeenCalledTimes(2);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it.each(['easy', 'medium', 'hard'])('accepts the difficulty %s', async difficulty => {
        queryPages([page([{ ...base, ...facts, difficulty }])]);
        expect((await recipeService.listRecipes())[0].difficulty).toBe(difficulty);
    });
    it('accepts the boundaries: one minute, one serving and no ingredients', async () => {
        queryPages([page([{ ...base, cooking_time_minutes: 1, servings: 1, difficulty: 'easy', ingredient_count: 0 }])]);
        const [item] = await recipeService.listRecipes();
        expect([item.cooking_time_minutes, item.servings, item.difficulty, item.ingredient_count]).toEqual([1, 1, 'easy', 0]);
    });
    it.each([
        ['a missing time', { cooking_time_minutes: undefined }], ['a zero time', { cooking_time_minutes: 0 }],
        ['a fractional time', { cooking_time_minutes: 1.5 }], ['a string time', { cooking_time_minutes: '20' }],
        ['missing servings', { servings: undefined }], ['null servings', { servings: null }], ['zero servings', { servings: 0 }],
        ['negative servings', { servings: -1 }], ['fractional servings', { servings: 1.5 }], ['string servings', { servings: '4' }],
        ['a missing difficulty', { difficulty: undefined }], ['a null difficulty', { difficulty: null }],
        ['an unknown difficulty', { difficulty: 'expert' }],
        ['a numeric difficulty', { difficulty: 1 }],
        ['a missing ingredient count', { ingredient_count: undefined }], ['a null ingredient count', { ingredient_count: null }],
        ['a negative ingredient count', { ingredient_count: -1 }], ['a fractional ingredient count', { ingredient_count: 0.5 }],
        ['a string ingredient count', { ingredient_count: '3' }]
    ])('rejects a listing row with %s', async (_label, override) => {
        for (const [, list] of listings) {
            queryPages([page([{ ...base, ...facts, ...override }])]);
            await expect(list()).rejects.toThrow('Recipe card facts are malformed');
        }
    });
});

describe('recipe reactions (issue #179)', () => {
    const base = { id: recipeId, title: 'Пирог', description: '', created_by: 'member-1', created_at: '', updated_at: '',
        is_published: true, image_thumb_path: null, image_full_path: null, recipe_category_memberships: [], recipe_group_memberships: [],
        ...noFacts };
    const listings = [
        ['"All recipes"', () => recipeService.listRecipes()],
        ['"My recipes"', () => recipeService.listRecipesByCreator('member-1')],
        ['a group page', () => recipeService.listGroupRecipes('40000000-0000-4000-8000-00000000000a')]
    ] as const;
    const full = { counts: { like: 2, dislike: 0, love: 1, skull: 0, star: 7 }, own: 'star' };
    const malformed: [string, unknown][] = [
        ['a missing summary', undefined], ['a null summary', null], ['a string summary', 'like'],
        ['missing counts', { own: null }], ['null counts', { counts: null, own: null }], ['array counts', { counts: [1], own: null }],
        ['a negative count', { counts: { like: -1 }, own: null }], ['a fractional count', { counts: { like: 1.5 }, own: null }],
        ['a string count', { counts: { like: '2' }, own: null }], ['a null count', { counts: { like: null }, own: null }],
        ['an unknown own reaction', { counts: {}, own: 'heart' }], ['a missing own reaction', { counts: {} }],
        ['a numeric own reaction', { counts: {}, own: 1 }]
    ];

    it.each(listings)('%s returns each recipe\'s reactions from the same paginated read', async (_name, list) => {
        const query = queryPages([page([{ ...base, reactions: full }, { ...base, id: 'second', ...noReactions }])]);
        expect((await list()).map(({ id, reactions }) => ({ id, reactions }))).toEqual([
            { id: recipeId, reactions: full }, { id: 'second', ...noReactions }
        ]);
        expect(query.select).toHaveBeenCalledWith(expect.stringContaining(',reactions,'), { count: 'exact' });
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('reads a missing count as 0 and ignores unknown count keys', async () => {
        queryPages([page([{ ...base, reactions: { counts: { love: 3, heart: 9 }, own: 'love' } }])]);
        expect((await recipeService.listRecipes())[0].reactions)
            .toEqual({ counts: { like: 0, dislike: 0, love: 3, skull: 0, star: 0 }, own: 'love' });
    });
    it.each(malformed)('rejects a listing row with %s', async (_label, reactions) => {
        for (const [, list] of listings) {
            queryPages([page([{ ...base, reactions }])]);
            await expect(list()).rejects.toThrow('Recipe reactions are malformed');
        }
    });
    it('loads the reactions of the detail', async () => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), reactions: full }), error: null });
        expect((await recipeService.getRecipe(recipeId))?.reactions).toEqual(full);
    });
    it.each(malformed)('rejects a detail with %s', async (_label, reactions) => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), reactions }), error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe reactions are malformed');
    });
    it.each(['like', 'dislike', 'love', 'skull', 'star'] as const)('sets the reaction %s and returns the server summary', async code => {
        sdk.rpc.mockResolvedValue({ data: full, error: null });
        expect(await recipeService.setRecipeReaction(recipeId, code)).toEqual(full);
        expect(sdk.rpc).toHaveBeenCalledWith('set_recipe_reaction', { p_recipe_id: recipeId, p_reaction: code });
    });
    it('removes the reaction with null and returns the summary with own null', async () => {
        sdk.rpc.mockResolvedValue({ data: { counts: { like: 1 }, own: null }, error: null });
        expect(await recipeService.setRecipeReaction(recipeId, null))
            .toEqual({ counts: { like: 1, dislike: 0, love: 0, skull: 0, star: 0 }, own: null });
        expect(sdk.rpc).toHaveBeenCalledWith('set_recipe_reaction', { p_recipe_id: recipeId, p_reaction: null });
    });
    it('rejects with the backend error', async () => {
        const error = { code: '42501', message: 'Recipe reaction denied' };
        sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.setRecipeReaction(recipeId, 'like')).rejects.toBe(error);
    });
    it.each(malformed)('rejects a reaction response with %s', async (_label, data) => {
        sdk.rpc.mockResolvedValue({ data, error: null });
        await expect(recipeService.setRecipeReaction(recipeId, 'like')).rejects.toThrow('Recipe reactions are malformed');
    });
    it.each([
        ['an empty recipe id', '', 'like'], ['an unknown code', recipeId, 'heart'], ['an empty code', recipeId, ''],
        ['an inherited property name', recipeId, 'toString']
    ])('rejects %s before calling the backend', async (_label, id, code) => {
        await expect(recipeService.setRecipeReaction(id, code as 'like')).rejects.toThrow();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
});

describe('recipe favourites (issue #158)', () => {
    const at = '2026-12-05T12:00:00+00:00';
    // A row of the favourites select, which embeds no group memberships, and the same row as "My recipes" reads it.
    const favoriteRow = { id: recipeId, title: 'Пирог', description: '', created_by: 'member-1', created_at: '', updated_at: '',
        is_published: true, image_thumb_path: null, image_full_path: null, recipe_category_memberships: [], ...noFacts, ...noReactions };
    const base = { ...favoriteRow, recipe_group_memberships: [] };
    const listings = [
        ['"All recipes"', () => recipeService.listRecipes()],
        ['"My recipes"', () => recipeService.listRecipesByCreator('member-1')],
        ['a group page', () => recipeService.listGroupRecipes(groupA)]
    ] as const;
    const malformed: [string, unknown][] = [['a missing date', undefined], ['an empty date', ''], ['a numeric date', 1], ['a boolean date', true]];

    it.each(listings)('%s derives is_favorite from favorited_at of the same paginated read', async (_name, list) => {
        const query = queryPages([page([{ ...base, favorited_at: at }, { ...base, id: 'second', favorited_at: null }])]);
        const items = await list();
        expect(items.map(({ id, is_favorite }) => ({ id, is_favorite }))).toEqual([
            { id: recipeId, is_favorite: true }, { id: 'second', is_favorite: false }
        ]);
        expect(items.every(item => !('favorited_at' in item))).toBe(true);
        expect(query.select).toHaveBeenCalledWith(expect.stringContaining(',favorited_at,'), { count: 'exact' });
    });
    it.each(malformed)('rejects a listing row with %s', async (_label, favorited_at) => {
        for (const [, list] of listings) {
            queryPages([page([{ ...base, favorited_at }])]);
            await expect(list()).rejects.toThrow('Recipe favorite state is malformed');
        }
    });
    it('reads the favourite state of the detail without exposing the date', async () => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), favorited_at: at }), error: null });
        const liked = await recipeService.getRecipe(recipeId);
        expect(liked?.is_favorite).toBe(true);
        expect(liked && 'favorited_at' in liked).toBe(false);
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), favorited_at: null }), error: null });
        expect((await recipeService.getRecipe(recipeId))?.is_favorite).toBe(false);
    });
    it.each(malformed)('rejects a detail with %s', async (_label, favorited_at) => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), favorited_at }), error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe favorite state is malformed');
    });

    it('lists the caller\'s favourites across pages, newest like first, with the date and is_favorite true', async () => {
        const query = queryPages([
            page([{ ...favoriteRow, favorited_at: at }], 2),
            page([{ ...favoriteRow, id: 'second', favorited_at: '2026-12-01T08:00:00+00:00' }], 2)
        ]);
        expect(await recipeService.listFavoriteRecipes()).toEqual([
            { ...makeRecipeListItem(recipeId), favorited_at: at },
            { ...makeRecipeListItem('second'), favorited_at: '2026-12-01T08:00:00+00:00' }
        ]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith('id,title,description,created_by,created_at,updated_at,is_published,' +
            'image_thumb_path,image_full_path,cooking_time_minutes,servings,difficulty,ingredient_count,reactions,favorited_at,' +
            'recipe_category_memberships(category:recipe_categories(id,name))', { count: 'exact' });
        expect(query.not.mock.calls).toEqual([['favorited_at', 'is', null], ['favorited_at', 'is', null]]);
        expect(query.order.mock.calls).toEqual([
            ['favorited_at', { ascending: false }], ['id', { ascending: true }],
            ['favorited_at', { ascending: false }], ['id', { ascending: true }]
        ]);
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
        expect(query.eq).not.toHaveBeenCalled();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('returns an empty favourites list when the backend confirms zero rows', async () => {
        queryPages([page([], 0)]);
        expect(await recipeService.listFavoriteRecipes()).toEqual([]);
    });
    it.each([
        ['a page error', [{ data: null, count: 1, error: new Error('network') }]],
        ['a missing count', [page([{ ...base, favorited_at: at }], null)]],
        ['a short final page', [page([{ ...base, favorited_at: at }], 2), page([], 2)]]
    ])('rejects the favourites list on %s', async (_label, pages) => {
        queryPages(pages);
        await expect(recipeService.listFavoriteRecipes()).rejects.toThrow();
    });
    it.each([...malformed, ['a null date', null]] as [string, unknown][])('rejects a favourites row with %s', async (_label, favorited_at) => {
        queryPages([page([{ ...base, favorited_at }])]);
        await expect(recipeService.listFavoriteRecipes()).rejects.toThrow('Recipe favorite state is malformed');
    });

    it.each([true, false])('sets the favourite state %s and resolves with the stored state', async favorite => {
        sdk.rpc.mockResolvedValue({ data: favorite, error: null });
        expect(await recipeService.setRecipeFavorite(recipeId, favorite)).toBe(favorite);
        expect(sdk.rpc).toHaveBeenCalledWith('set_recipe_favorite', { p_recipe_id: recipeId, p_favorite: favorite });
    });
    it('rejects with the backend error', async () => {
        const error = { code: '42501', message: 'Recipe favorite denied' };
        sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.setRecipeFavorite(recipeId, true)).rejects.toBe(error);
    });
    it.each([null, 'true', 1, undefined])('rejects a non-boolean response %s', async data => {
        sdk.rpc.mockResolvedValue({ data, error: null });
        await expect(recipeService.setRecipeFavorite(recipeId, true)).rejects.toThrow('Recipe favorite was not confirmed');
    });
    it('rejects an empty recipe id before calling the backend', async () => {
        await expect(recipeService.setRecipeFavorite('', true)).rejects.toThrow('Recipe is required');
        expect(sdk.rpc).not.toHaveBeenCalled();
    });

    function makeRecipeListItem(id: string) {
        const { recipe_category_memberships: memberships, ...item } = favoriteRow;
        return { ...item, id, categories: memberships, thumb_url: null, is_favorite: true };
    }
});

describe('unavailable favourites (issue #202, ADR 0024)', () => {
    const bucket = { remove: vi.fn(), createSignedUrls: vi.fn() };
    const readableRow = (id: string, favorited_at: string) => ({ id, title: 'Пирог', description: '', created_by: 'member-1',
        created_at: '', updated_at: '', is_published: true, image_thumb_path: null, image_full_path: null,
        recipe_category_memberships: [], ...noFacts, ...noReactions, favorited_at });
    const ghostPath = 'snapshots/ghost-1/thumb.webp';
    const ghostRow = (id: string, favorited_at: string, overrides: Record<string, unknown> = {}) => ({
        id, title: 'Суп', cooking_time_minutes: 30, servings: 2, difficulty: 'easy', ingredient_count: 3,
        categories: [categories[1]], creator_name: 'anna', image_thumb_path: null, favorited_at, is_unavailable: true, ...overrides
    });
    const expectedReadable = (id: string, favorited_at: string) => ({ id, title: 'Пирог', description: '', created_by: 'member-1',
        created_at: '', updated_at: '', is_published: true, image_thumb_path: null, image_full_path: null, ...noFacts, ...noReactions,
        favorited_at, categories: [], thumb_url: null, is_favorite: true, is_unavailable: false });
    function backend(readableRows: unknown[], ghosts: { data: unknown; error: unknown }) {
        const query = queryPages([page(readableRows)]);
        sdk.rpc.mockResolvedValue(ghosts);
        return query;
    }
    beforeEach(() => {
        clearRecipeImageUrlCache();
        sdk.storage.from.mockReturnValue(bucket);
        bucket.remove.mockResolvedValue({ data: [], error: null });
        bucket.createSignedUrls.mockImplementation((paths: string[]) => Promise.resolve({
            data: paths.map(path => ({ path, signedUrl: `https://storage.test/${path}`, error: null })), error: null
        }));
    });

    it('merges readable favourites and ghosts by like date, newest first, ties by id, with signed ghost photos', async () => {
        backend([readableRow('r-1', '2026-12-05T12:00:00+00:00'), readableRow('r-2', '2026-12-01T08:00:00+00:00')], {
            data: [ghostRow('ghost-1', '2026-12-03T10:00:00+00:00', { image_thumb_path: ghostPath }),
                ghostRow('a-ghost', '2026-12-01T08:00:00+00:00')], error: null
        });
        expect(await recipeService.listFavoriteEntries()).toEqual([
            expectedReadable('r-1', '2026-12-05T12:00:00+00:00'),
            { ...ghostRow('ghost-1', '2026-12-03T10:00:00+00:00', { image_thumb_path: ghostPath }), thumb_url: `https://storage.test/${ghostPath}` },
            { ...ghostRow('a-ghost', '2026-12-01T08:00:00+00:00'), thumb_url: null },
            expectedReadable('r-2', '2026-12-01T08:00:00+00:00')
        ]);
        expect(sdk.rpc.mock.calls).toEqual([['list_unavailable_favourites']]);
        expect(bucket.createSignedUrls).toHaveBeenCalledWith([ghostPath], 3600);
    });
    it('keeps a recipe present in both reads once, as the readable entry', async () => {
        backend([readableRow('r-1', '2026-12-05T12:00:00+00:00')], { data: [ghostRow('r-1', '2026-12-05T12:00:00+00:00')], error: null });
        expect(await recipeService.listFavoriteEntries()).toEqual([expectedReadable('r-1', '2026-12-05T12:00:00+00:00')]);
    });
    it('returns an empty list when both reads are empty', async () => {
        backend([], { data: [], error: null });
        expect(await recipeService.listFavoriteEntries()).toEqual([]);
    });
    it('keeps a ghost without a URL when signing fails', async () => {
        bucket.createSignedUrls.mockRejectedValue(new Error('offline'));
        backend([], { data: [ghostRow('ghost-1', '2026-12-03T10:00:00+00:00', { image_thumb_path: ghostPath })], error: null });
        expect((await recipeService.listFavoriteEntries())[0]).toMatchObject({ id: 'ghost-1', image_thumb_path: ghostPath, thumb_url: null });
    });
    it('rejects with the ghost read error or a failed readable read', async () => {
        const error = { code: '42501', message: 'Recipe favorite denied' };
        backend([], { data: null, error });
        await expect(recipeService.listFavoriteEntries()).rejects.toBe(error);
        queryPages([{ data: null, count: 1, error: new Error('network') }]);
        sdk.rpc.mockResolvedValue({ data: [], error: null });
        await expect(recipeService.listFavoriteEntries()).rejects.toThrow('network');
    });
    it.each([
        ['a non-array result', null],
        ['a missing marker', [ghostRow('g', '2026-12-03T10:00:00+00:00', { is_unavailable: undefined })]],
        ['a false marker', [ghostRow('g', '2026-12-03T10:00:00+00:00', { is_unavailable: false })]],
        ['an empty id', [ghostRow('', '2026-12-03T10:00:00+00:00')]],
        ['a numeric title', [ghostRow('g', '2026-12-03T10:00:00+00:00', { title: 1 })]],
        ['a missing like date', [ghostRow('g', '2026-12-03T10:00:00+00:00', { favorited_at: null })]],
        ['malformed categories', [ghostRow('g', '2026-12-03T10:00:00+00:00', { categories: [{ id: 'salad' }] })]],
        ['a numeric creator', [ghostRow('g', '2026-12-03T10:00:00+00:00', { creator_name: 7 })]],
        ['an empty photo path', [ghostRow('g', '2026-12-03T10:00:00+00:00', { image_thumb_path: '' })]],
        ['an unknown difficulty', [ghostRow('g', '2026-12-03T10:00:00+00:00', { difficulty: 'extreme' })]],
        ['a negative ingredient count', [ghostRow('g', '2026-12-03T10:00:00+00:00', { ingredient_count: -1 })]]
    ])('rejects a ghost read with %s', async (_label, data) => {
        backend([], { data, error: null });
        await expect(recipeService.listFavoriteEntries()).rejects.toThrow(/malformed/);
    });

    it('removes a ghost and the photo of its deleted snapshot, best effort', async () => {
        sdk.rpc.mockResolvedValue({ data: ghostPath, error: null });
        await expect(recipeService.removeUnavailableFavorite('ghost-1')).resolves.toBeUndefined();
        expect(sdk.rpc.mock.calls).toEqual([['remove_unavailable_favourite', { p_recipe_id: 'ghost-1' }]]);
        expect(bucket.remove).toHaveBeenCalledWith([ghostPath]);
        bucket.remove.mockRejectedValue(new Error('offline'));
        await expect(recipeService.removeUnavailableFavorite('ghost-1')).resolves.toBeUndefined();
    });
    it('removes a ghost without touching storage when the snapshot stays or had no photo', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        await expect(recipeService.removeUnavailableFavorite('ghost-1')).resolves.toBeUndefined();
        expect(bucket.remove).not.toHaveBeenCalled();
    });
    it('rejects a ghost removal on an empty id, a backend error or a malformed result', async () => {
        await expect(recipeService.removeUnavailableFavorite('')).rejects.toThrow('Recipe is required');
        expect(sdk.rpc).not.toHaveBeenCalled();
        const error = { code: '42501', message: 'Recipe favorite denied' };
        sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.removeUnavailableFavorite('ghost-1')).rejects.toBe(error);
        sdk.rpc.mockResolvedValue({ data: 1, error: null });
        await expect(recipeService.removeUnavailableFavorite('ghost-1')).rejects.toThrow('Unavailable favorite removal was not confirmed');
    });
});
