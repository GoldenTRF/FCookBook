// ADR 0016 / issue #75: the publication status in the recipe service contract.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFullDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import { recipeService } from '../src/services/recipes';
// get_recipe always returns favorited_at (issue #158); a recipe fixture reads as not liked unless it sets the key.
const asDetail = (recipe: object) => ({ favorited_at: null, ...recipe });

function queryPages(pages: { data: unknown; count: number | null; error: unknown }[]) {
    const next = () => Promise.resolve(pages.shift() ?? { data: [], count: 0, error: null });
    const query = {
        select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), overrideTypes: vi.fn(),
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => next().then(resolve, reject)
    };
    for (const method of ['select', 'eq', 'order', 'range', 'overrideTypes'] as const) query[method].mockReturnValue(query);
    sdk.from.mockReturnValue(query);
    return query;
}
const page = (data: unknown[], count = data.length) => ({ data, count, error: null });
const row = (id: string, is_published: unknown) => ({
    id, title: 'Пирог', description: '', created_by: 'member-1', created_at: '', updated_at: '', is_published,
    image_thumb_path: null, image_full_path: null, recipe_category_memberships: [], recipe_group_memberships: [],
    cooking_time_minutes: null, servings: 1, difficulty: 'medium', ingredient_count: 0,
    reactions: { counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0 }, own: null }, favorited_at: null
});
const malformed = [['a missing status', undefined], ['a null status', null], ['a string status', 'true'], ['a numeric status', 1]] as const;

beforeEach(() => vi.resetAllMocks());

describe('recipe listings', () => {
    it('"All recipes" reads only published recipes, on every page, and returns the status', async () => {
        const query = queryPages([page([row(recipeId, true)], 2), page([row('second', true)], 2)]);
        const items = await recipeService.listRecipes();
        expect(items.map(({ id, is_published }) => [id, is_published])).toEqual([[recipeId, true], ['second', true]]);
        expect(query.eq.mock.calls).toEqual([['is_published', true], ['is_published', true]]);
        expect(query.select).toHaveBeenCalledWith(expect.stringMatching(/(^|,)is_published(,|$)/), { count: 'exact' });
    });
    it('"My recipes" keeps only the creator filter and returns both statuses', async () => {
        const query = queryPages([page([row(recipeId, false), row('second', true)])]);
        const items = await recipeService.listRecipesByCreator('member-1');
        expect(items.map(({ id, is_published }) => [id, is_published])).toEqual([[recipeId, false], ['second', true]]);
        expect(query.eq.mock.calls).toEqual([['created_by', 'member-1']]);
        expect(query.select).toHaveBeenCalledWith(expect.stringMatching(/(^|,)is_published(,|$)/), { count: 'exact' });
    });
    it.each(malformed)('rejects a listing row with %s', async (_label, status) => {
        queryPages([page([row(recipeId, status)])]);
        await expect(recipeService.listRecipes()).rejects.toThrow('Recipe publication status is malformed');
        queryPages([page([row(recipeId, status)])]);
        await expect(recipeService.listRecipesByCreator('member-1')).rejects.toThrow('Recipe publication status is malformed');
    });
});

describe('recipe detail', () => {
    it.each([true, false])('returns the stored status %j', async status => {
        sdk.rpc.mockResolvedValue({ data: asDetail(makeRecipe({ is_published: status })), error: null });
        expect((await recipeService.getRecipe(recipeId))?.is_published).toBe(status);
    });
    it.each(malformed)('rejects a detail with %s', async (_label, status) => {
        sdk.rpc.mockResolvedValue({ data: asDetail({ ...makeRecipe(), is_published: status }), error: null });
        await expect(recipeService.getRecipe(recipeId)).rejects.toThrow('Recipe publication status is malformed');
    });
});

describe('saving with a publication status', () => {
    beforeEach(() => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
    });
    const sentStatus = () => (sdk.rpc.mock.calls[0] as [string, Record<string, unknown>])[1].p_is_published;

    it('"Создать и опубликовать" publishes in the same save call', async () => {
        await recipeService.createFullRecipe(makeFullDraft(), undefined, { publish: true });
        expect(sdk.rpc.mock.calls[0][0]).toBe('save_recipe_v2');
        expect(sentStatus()).toBe(true);
    });
    it.each([
        ['no options', undefined], ['no publish flag', {}], ['publish false', { publish: false }]
    ])('"Создать" with %s sends an explicit false, so the recipe is hidden despite the column default', async (_label, options) => {
        await recipeService.createFullRecipe(makeFullDraft(), undefined, options);
        expect(sdk.rpc.mock.calls[0][0]).toBe('save_recipe_v2');
        expect(sentStatus()).toBe(false);
    });
    it('an update never sends a status', async () => {
        await recipeService.updateFullRecipe(recipeId, makeFullDraft());
        expect(sdk.rpc.mock.calls[0][1]).toHaveProperty('p_is_published', null);
    });
});

describe('setRecipePublished', () => {
    it.each([true, false])('sends %j and returns the stored value', async published => {
        sdk.rpc.mockResolvedValue({ data: published, error: null });
        await expect(recipeService.setRecipePublished(recipeId, published)).resolves.toBe(published);
        // A hidden result then asks for the ghost snapshot photo (ADR 0024, tests/recipePhotoService.test.ts).
        expect(sdk.rpc.mock.calls[0]).toEqual(['set_recipe_published', { p_recipe_id: recipeId, p_is_published: published }]);
        expect(sdk.rpc.mock.calls.slice(1).map(([name]) => name)).toEqual(published ? [] : ['recipe_snapshot_pending_image']);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it('returns the stored value even when it differs from the request', async () => {
        sdk.rpc.mockResolvedValue({ data: false, error: null });
        await expect(recipeService.setRecipePublished(recipeId, true)).resolves.toBe(false);
    });
    it('propagates a rejection', async () => {
        const error = { code: '42501', message: 'Recipe access denied' };
        sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.setRecipePublished(recipeId, true)).rejects.toBe(error);
    });
    it.each([['null', null], ['a string', 'true'], ['undefined', undefined]])('rejects %s as an unconfirmed result', async (_label, data) => {
        sdk.rpc.mockResolvedValue({ data, error: null });
        await expect(recipeService.setRecipePublished(recipeId, true)).rejects.toThrow('Recipe publication was not confirmed');
    });
});
