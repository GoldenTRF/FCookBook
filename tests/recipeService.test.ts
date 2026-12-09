import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeDraft } from '../src/types/recipes';
import { categories, ingredientId, makeDraft, makeRecipe, recipeId } from './recipeFixtures';

function draft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
    return { ...makeDraft(), ingredients: [{ id: ingredientId, quantity: 250, unit: 'гр' }], ...overrides };
}

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import { recipeService, RecipeSavedReadError } from '../src/services/recipes';

function queryPages(pages: { data: unknown; count?: number | null; error: unknown }[]) {
    const next = () => Promise.resolve(pages.shift() ?? { data: [], count: 0, error: null });
    const query = {
        select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), overrideTypes: vi.fn(),
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => next().then(resolve, reject)
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.range.mockReturnValue(query);
    query.overrideTypes.mockReturnValue(query);
    sdk.from.mockReturnValue(query);
    return query;
}
const page = (data: unknown[], count: number | null = data.length) => ({ data, count, error: null });
beforeEach(() => vi.resetAllMocks());

describe('recipe browser service', () => {
    it('collects each recipe with its categories across shorter pages in stable order', async () => {
        const metadata = { description: '', created_by: 'member-1', created_at: '', updated_at: '' };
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
            { ...a, categories: [categories[0], categories[7]] },
            { ...b, categories: [] },
            { ...c, categories: [categories[3]] }
        ]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith(
            'id,title,description,created_by,created_at,updated_at,recipe_category_memberships(category:recipe_categories(id,name))',
            { count: 'exact' }
        );
        expect(query.order.mock.calls).toContainEqual(['created_at', { ascending: false }]);
        expect(query.order.mock.calls).toContainEqual(['id', { ascending: true }]);
        expect(query.range.mock.calls).toEqual([[0, 99], [2, 101]]);
        expect(query.eq).not.toHaveBeenCalled();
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
        const canonical = makeRecipe(); sdk.rpc.mockResolvedValue({ data: canonical, error: null });
        expect(await recipeService.getRecipe(recipeId)).toEqual(canonical);
        expect(sdk.rpc).toHaveBeenCalledWith('get_recipe', { p_recipe_id: recipeId });
    });
    it('returns quantity and unit of each ingredient from the detail read', async () => {
        const canonical = makeRecipe({ ingredients: [
            { id: ingredientId, name: 'Мука', quantity: 0.5, unit: 'кг' },
            { id: recipeId, name: 'Соль', quantity: 1.25, unit: 'ч\\л' }
        ] });
        sdk.rpc.mockResolvedValue({ data: canonical, error: null });
        const recipe = await recipeService.getRecipe(recipeId);
        expect(recipe?.ingredients.map(({ quantity, unit }) => [quantity, unit])).toEqual([[0.5, 'кг'], [1.25, 'ч\\л']]);
    });
    it.each([
        ['missing quantity', { id: ingredientId, name: 'Мука', unit: 'кг' }],
        ['string quantity', { id: ingredientId, name: 'Мука', quantity: '2', unit: 'кг' }],
        ['non-positive quantity', { id: ingredientId, name: 'Мука', quantity: 0, unit: 'кг' }],
        ['null quantity', { id: ingredientId, name: 'Мука', quantity: null, unit: 'кг' }],
        ['missing unit', { id: ingredientId, name: 'Мука', quantity: 1 }],
        ['empty unit', { id: ingredientId, name: 'Мука', quantity: 1, unit: '' }],
        ['numeric unit', { id: ingredientId, name: 'Мука', quantity: 1, unit: 3 }],
        ['null ingredient', null]
    ])('rejects a detail with an ingredient with %s', async (_label, ingredient) => {
        sdk.rpc.mockResolvedValue({ data: { ...makeRecipe(), ingredients: [ingredient] }, error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe ingredients are malformed');
    });
    it('rejects a detail whose ingredients are not an array', async () => {
        sdk.rpc.mockResolvedValue({ data: { ...makeRecipe(), ingredients: null }, error: null });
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
    it('returns all nine categories in the approved display order', async () => {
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
            { id: recipeId, name: 'Корица', quantity: 1, unit: 'ч\\л' }, { id: ingredientId, name: 'Мука', quantity: 2, unit: 'гр' }
        ] });
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: canonical, error: null });
        const result = mode === 'create' ? await recipeService.createRecipe(value) : await recipeService.updateRecipe(recipeId, value);
        expect(result).toEqual(canonical);
        expect(sdk.rpc.mock.calls).toEqual([
            ['save_recipe', { p_recipe_id: mode === 'create' ? null : recipeId, p_title: value.title, p_description: value.description,
                p_category_ids: value.category_ids,
                p_ingredients: [
                    { name: 'Корица', quantity: 0.5, unit: 'ч/л' },
                    mode === 'create' ? { name: 'Мука', quantity: 2, unit: 'гр' } : { id: ingredientId, quantity: 2, unit: 'ч\\л' }
                ],
                p_links: value.links }],
            ['get_recipe', { p_recipe_id: recipeId }]
        ]);
        expect(sdk.from).not.toHaveBeenCalled();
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

describe('recipes by creator', () => {
    const creatorId = 'member-1';
    const metadata = { description: '', created_by: creatorId, created_at: '', updated_at: '' };

    it('filters by the given creator and returns items with sorted categories', async () => {
        const a = { ...metadata, id: recipeId, title: 'Пирог' };
        const query = queryPages([
            page([{ ...a, recipe_category_memberships: [{ category: categories[5] }, { category: null }, { category: categories[1] }] }])
        ]);

        expect(await recipeService.listRecipesByCreator(creatorId)).toEqual([{ ...a, categories: [categories[1], categories[5]] }]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith(
            'id,title,description,created_by,created_at,updated_at,recipe_category_memberships(category:recipe_categories(id,name))',
            { count: 'exact' }
        );
        expect(query.eq.mock.calls).toEqual([['created_by', creatorId]]);
        expect(query.order.mock.calls).toEqual([['created_at', { ascending: false }], ['id', { ascending: true }]]);
        expect(query.range.mock.calls).toEqual([[0, 99]]);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('applies the creator filter on every page of a multi-page listing', async () => {
        const a = { ...metadata, id: recipeId, title: 'Пирог', recipe_category_memberships: [] };
        const b = { ...metadata, id: 'second', title: 'Рис', recipe_category_memberships: [] };
        const query = queryPages([page([a], 2), page([b], 2)]);

        expect((await recipeService.listRecipesByCreator(creatorId)).map(({ id }) => id)).toEqual([recipeId, 'second']);
        expect(sdk.from).toHaveBeenCalledTimes(2);
        expect(query.eq.mock.calls).toEqual([['created_by', creatorId], ['created_by', creatorId]]);
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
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
