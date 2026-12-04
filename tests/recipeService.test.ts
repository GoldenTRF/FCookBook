import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categories, ingredientId, makeDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import { recipeService, RecipeSavedReadError } from '../src/services/recipes';

function queryPages(pages: { data: unknown; count?: number | null; error: unknown }[]) {
    const next = () => Promise.resolve(pages.shift() ?? { data: [], count: 0, error: null });
    const query = { select: vi.fn(), order: vi.fn(), ilike: vi.fn(), range: vi.fn(next), then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => next().then(resolve, reject) };
    query.select.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.ilike.mockReturnValue(query);
    sdk.from.mockReturnValue(query);
    return query;
}
const page = (data: unknown[], count: number | null = data.length) => ({ data, count, error: null });
beforeEach(() => vi.resetAllMocks());

describe('recipe browser service', () => {
    it('collects complete recipes under a smaller server cap using actual page length and stable ordering', async () => {
        const a = makeRecipe(); const b = makeRecipe({ id: ingredientId }); const c = makeRecipe({ id: 'third' });
        const query = queryPages([page([a, b], 3), page([c], 3)]);
        expect(await recipeService.listRecipes()).toEqual([a, b, c]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith('id,title,description,created_by,created_at,updated_at', { count: 'exact' });
        expect(query.order.mock.calls).toContainEqual(['created_at', { ascending: false }]);
        expect(query.order.mock.calls).toContainEqual(['id', { ascending: true }]);
        expect(query.range.mock.calls).toEqual([[0, 99], [2, 101]]);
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
    it('looks up literal trimmed case-insensitive ingredient substrings across all pages', async () => {
        const a = { id: ingredientId, name: 'Мука 50%_\\' }; const b = { id: recipeId, name: 'мука 50%_\\ ржаная' };
        const query = queryPages([page([a], 2), page([b], 2)]);
        expect(await recipeService.searchIngredients('  50%_\\  ')).toEqual([a, b]);
        expect(sdk.from).toHaveBeenCalledWith('ingredients');
        expect(query.select).toHaveBeenCalledWith('id,name', { count: 'exact' });
        expect(query.ilike).toHaveBeenCalledWith('name', '%50\\%\\_\\\\%');
        expect(query.order.mock.calls).toContainEqual(['name', { ascending: true }]);
        expect(query.order.mock.calls).toContainEqual(['id', { ascending: true }]);
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
    });
    it('returns the entire dictionary for an empty search', async () => {
        const item = { id: ingredientId, name: 'Мука' }; queryPages([page([item])]);
        expect(await recipeService.searchIngredients('   ')).toEqual([item]);
    });
    it.each([
        [page([{ id: ingredientId, name: 'Мука' }], null)],
        [page([{ id: ingredientId, name: 'Мука' }], 2), page([], 2)],
        [{ data: null, count: 0, error: new Error('lookup failed') }]
    ])('rejects incomplete ingredient lookup %#', async (...pages) => {
        queryPages(pages);
        await expect(recipeService.searchIngredients('му')).rejects.toThrow();
        expect(sdk.from).toHaveBeenCalledWith('ingredients');
    });
    it('creates an ingredient separately and selects the server identity', async () => {
        const item = { id: ingredientId, name: 'Мука' }; sdk.rpc.mockResolvedValue({ data: item, error: null });
        expect(await recipeService.createIngredient(' Мука ')).toEqual(item);
        expect(sdk.rpc).toHaveBeenCalledWith('create_ingredient', { p_name: 'Мука' });
    });
    it('propagates ingredient creation failure', async () => {
        const error = new Error('denied'); sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.createIngredient('Мука')).rejects.toBe(error);
    });
    it.each(['create', 'update'] as const)('saves %s through atomic RPC and reloads canonical detail', async mode => {
        const draft = makeDraft(); const canonical = makeRecipe({ title: 'Канонический пирог' });
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: canonical, error: null });
        const result = mode === 'create' ? await recipeService.createRecipe(draft) : await recipeService.updateRecipe(recipeId, draft);
        expect(result).toEqual(canonical);
        expect(sdk.rpc.mock.calls).toEqual([
            ['save_recipe', { p_recipe_id: mode === 'create' ? null : recipeId, p_title: draft.title, p_description: draft.description,
                p_category_ids: draft.category_ids, p_ingredient_ids: draft.ingredient_ids, p_links: draft.links }],
            ['get_recipe', { p_recipe_id: recipeId }]
        ]);
    });
    it.each(['create', 'update'] as const)('does not reload or fabricate state after denied %s', async mode => {
        const error = new Error('denied'); sdk.rpc.mockResolvedValue({ data: null, error });
        const result = mode === 'create' ? recipeService.createRecipe(makeDraft()) : recipeService.updateRecipe(recipeId, makeDraft());
        await expect(result).rejects.toBe(error);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
    });
    it.each(['create', 'update'] as const)('distinguishes confirmed %s from a failed detail reload', async mode => {
        const cause = new Error('detail unavailable');
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: cause });
        const result = mode === 'create' ? recipeService.createRecipe(makeDraft()) : recipeService.updateRecipe(recipeId, makeDraft());
        await expect(result).rejects.toMatchObject({ recipeId, cause });
        expect(sdk.rpc).toHaveBeenCalledTimes(2);
    });
    it('identifies a confirmed save with a missing canonical detail as a read error', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: null });
        const error = await recipeService.createRecipe(makeDraft()).catch((cause: unknown) => cause);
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
