import { beforeEach, describe, expect, it, vi } from 'vitest';
import { atSaveBoundary, categories, ingredientId, makeDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import { recipeService, RecipeSavedReadError } from '../src/services/recipes';

function queryPages(pages: { data: unknown; count?: number | null; error: unknown }[]) {
    const next = () => Promise.resolve(pages.shift() ?? { data: [], count: 0, error: null });
    const query = {
        select: vi.fn(), order: vi.fn(), range: vi.fn(), overrideTypes: vi.fn(),
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => next().then(resolve, reject)
    };
    query.select.mockReturnValue(query);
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
        const draft = atSaveBoundary(makeDraft({
            ingredients: [{ name: '  Корица  ' }, mode === 'create' ? { name: 'Мука' } : { id: ingredientId }]
        }));
        const canonical = makeRecipe({ title: 'Канонический пирог', ingredients: [
            { id: recipeId, name: 'Корица', quantity: 1, unit: 'ч\\л' }, { id: ingredientId, name: 'Мука', quantity: 2, unit: 'гр' }
        ] });
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: canonical, error: null });
        const result = mode === 'create' ? await recipeService.createRecipe(draft) : await recipeService.updateRecipe(recipeId, draft);
        expect(result).toEqual(canonical);
        expect(sdk.rpc.mock.calls).toEqual([
            ['save_recipe', { p_recipe_id: mode === 'create' ? null : recipeId, p_title: draft.title, p_description: draft.description,
                p_category_ids: draft.category_ids,
                p_ingredients: [{ name: 'Корица' }, mode === 'create' ? { name: 'Мука' } : { id: ingredientId }],
                p_links: draft.links }],
            ['get_recipe', { p_recipe_id: recipeId }]
        ]);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it.each(['create', 'update'] as const)('does not reload or fabricate state after denied %s', async mode => {
        const error = new Error('denied'); sdk.rpc.mockResolvedValue({ data: null, error });
        const draft = atSaveBoundary(makeDraft({ ingredients: [{ name: 'Корица' }] }));
        const result = mode === 'create' ? recipeService.createRecipe(draft) : recipeService.updateRecipe(recipeId, draft);
        await expect(result).rejects.toBe(error);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
    });
    it.each(['create', 'update'] as const)('distinguishes confirmed %s from a failed detail reload', async mode => {
        const cause = new Error('detail unavailable');
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: cause });
        const result = mode === 'create' ? recipeService.createRecipe(atSaveBoundary()) : recipeService.updateRecipe(recipeId, atSaveBoundary());
        await expect(result).rejects.toMatchObject({ recipeId, cause });
        expect(sdk.rpc).toHaveBeenCalledTimes(2);
    });
    it('identifies a confirmed save with a missing canonical detail as a read error', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: null });
        const error = await recipeService.createRecipe(atSaveBoundary()).catch((cause: unknown) => cause);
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
