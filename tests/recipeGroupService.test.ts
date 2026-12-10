// ADR 0014, amendment "group management": group summaries, create, rename and delete in the recipe service contract.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import {
    recipeService, RecipeGroupLimitError, RecipeGroupNameInvalidError, RecipeGroupNameTakenError, RecipeGroupNotFoundError,
    RecipeGroupUnavailableError
} from '../src/services/recipes';

const groupA = '40000000-0000-4000-8000-00000000000a';
const groupB = '40000000-0000-4000-8000-00000000000b';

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
const page = (data: unknown[], count: number | null = data.length) => ({ data, count, error: null });
const row = (id: string, name: string, count: unknown) => ({ id, name, recipe_group_memberships: [{ count }] });
const dbError = (code: string, message = 'database error') => ({ code, message, details: null, hint: null });

beforeEach(() => vi.resetAllMocks());

describe('group summaries', () => {
    it('reads the caller groups by position with their visible recipe counts in one counted read', async () => {
        const query = queryPages([page([row(groupA, 'Любимые', 3), row(groupB, 'Попробую', 0)])]);
        expect(await recipeService.listGroupSummaries()).toEqual([
            { id: groupA, name: 'Любимые', recipe_count: 3 }, { id: groupB, name: 'Попробую', recipe_count: 0 }
        ]);
        expect(sdk.from).toHaveBeenCalledWith('recipe_groups');
        expect(query.select).toHaveBeenCalledWith('id,name,recipe_group_memberships(count)', { count: 'exact' });
        expect(query.order.mock.calls).toEqual([['position', { ascending: true }]]);
        expect(query.range.mock.calls).toEqual([[0, 99]]);
        expect(query.eq).not.toHaveBeenCalled();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('collects every page', async () => {
        queryPages([page([row(groupA, 'Любимые', 1)], 2), page([row(groupB, 'Попробую', 2)], 2)]);
        expect((await recipeService.listGroupSummaries()).map(({ id }) => id)).toEqual([groupA, groupB]);
    });
    it('returns an empty list when the backend confirms zero groups', async () => {
        queryPages([page([], 0)]);
        expect(await recipeService.listGroupSummaries()).toEqual([]);
    });
    it('propagates a backend error and rejects an uncounted read', async () => {
        const error = dbError('42501');
        queryPages([{ data: null, count: null, error }]);
        await expect(recipeService.listGroupSummaries()).rejects.toBe(error);
        queryPages([page([row(groupA, 'Любимые', 1)], null)]);
        await expect(recipeService.listGroupSummaries()).rejects.toThrow('Listing could not be completed');
    });
    it.each([
        ['a missing count embed', { id: groupA, name: 'Любимые' }],
        ['an empty count embed', { id: groupA, name: 'Любимые', recipe_group_memberships: [] }],
        ['a string count', row(groupA, 'Любимые', '3')],
        ['a negative count', row(groupA, 'Любимые', -1)],
        ['a fractional count', row(groupA, 'Любимые', 1.5)],
        ['a missing name', { id: groupA, recipe_group_memberships: [{ count: 1 }] }],
        ['a numeric id', { id: 1, name: 'Любимые', recipe_group_memberships: [{ count: 1 }] }],
        ['a null row', null]
    ])('rejects a row with %s', async (_label, value) => {
        queryPages([page([value])]);
        await expect(recipeService.listGroupSummaries()).rejects.toThrow('Recipe group summaries are malformed');
    });
});

describe('group changes', () => {
    it('creates a group through the RPC and returns the stored id and name', async () => {
        sdk.rpc.mockResolvedValue({ data: { id: groupA, name: 'Супы' }, error: null });
        expect(await recipeService.createGroup('  Супы ')).toEqual({ id: groupA, name: 'Супы' });
        expect(sdk.rpc.mock.calls).toEqual([['create_recipe_group', { p_name: '  Супы ' }]]);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it.each([null, {}, { id: groupA }, { id: 1, name: 'Супы' }, 'Супы'])('rejects an unconfirmed create: %j', async data => {
        sdk.rpc.mockResolvedValue({ data, error: null });
        await expect(recipeService.createGroup('Супы')).rejects.toThrow('Recipe group creation was not confirmed');
    });
    it('renames and deletes through the RPCs', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        await expect(recipeService.renameGroup(groupA, 'Новое')).resolves.toBeUndefined();
        await expect(recipeService.deleteGroup(groupB)).resolves.toBeUndefined();
        expect(sdk.rpc.mock.calls).toEqual([
            ['rename_recipe_group', { p_group_id: groupA, p_name: 'Новое' }],
            ['delete_recipe_group', { p_group_id: groupB }]
        ]);
    });

    const calls = [
        ['createGroup', () => recipeService.createGroup('Супы')],
        ['renameGroup', () => recipeService.renameGroup(groupA, 'Супы')],
        ['deleteGroup', () => recipeService.deleteGroup(groupA)]
    ] as const;
    const typed = [
        ['23505', RecipeGroupNameTakenError], ['54000', RecipeGroupLimitError],
        ['P0002', RecipeGroupNotFoundError], ['22023', RecipeGroupNameInvalidError]
    ] as const;
    describe.each(calls)('%s', (_name, call) => {
        it.each(typed)('maps database error %s to its typed error with the cause', async (code, ErrorClass) => {
            const cause = dbError(code);
            sdk.rpc.mockResolvedValue({ data: null, error: cause });
            const error: unknown = await call().catch((caught: unknown) => caught);
            expect(error).toBeInstanceOf(ErrorClass);
            expect((error as Error).cause).toBe(cause);
        });
        it.each([dbError('42501'), dbError('PGRST202'), new TypeError('Failed to fetch')])(
            'rethrows any other error unchanged: %j', async cause => {
                sdk.rpc.mockResolvedValue({ data: null, error: cause });
                await expect(call()).rejects.toBe(cause);
            });
        it('rethrows a transport rejection unchanged', async () => {
            const cause = new TypeError('Failed to fetch');
            sdk.rpc.mockRejectedValue(cause);
            await expect(call()).rejects.toBe(cause);
        });
    });
});

describe('recipe save with a group deleted meanwhile (GM-11)', () => {
    it('throws RecipeGroupUnavailableError for the invalid group selection rejection', async () => {
        const cause = dbError('22023', 'Invalid group selection');
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const error: unknown = await recipeService.createRecipe({ ...makeDraft(), group_ids: [groupA] }).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(RecipeGroupUnavailableError);
        expect((error as Error).cause).toBe(cause);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        await expect(recipeService.updateRecipe(recipeId, { ...makeDraft(), group_ids: [groupA] }))
            .rejects.toBeInstanceOf(RecipeGroupUnavailableError);
    });
    const groupFkError = () => ({
        code: '23503',
        message: 'insert or update on table "recipe_group_memberships" violates foreign key constraint "recipe_group_memberships_group_id_fkey"',
        details: `Key (group_id)=(${groupA}) is not present in table "recipe_groups".`,
        hint: null
    });
    it('throws RecipeGroupUnavailableError when the group FK rejects the membership insert (create and update)', async () => {
        const cause = groupFkError();
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const created: unknown = await recipeService.createRecipe({ ...makeDraft(), group_ids: [groupA] }).catch((caught: unknown) => caught);
        expect(created).toBeInstanceOf(RecipeGroupUnavailableError);
        expect((created as Error).cause).toBe(cause);
        const updated: unknown = await recipeService.updateRecipe(recipeId, { ...makeDraft(), group_ids: [groupA] })
            .catch((caught: unknown) => caught);
        expect(updated).toBeInstanceOf(RecipeGroupUnavailableError);
        expect((updated as Error).cause).toBe(cause);
    });
    it.each([
        dbError('23503', 'Selected ingredient is unavailable'),
        { ...dbError('23503', 'violates foreign key constraint "recipe_ingredients_ingredient_id_fkey"'), details: 'Key (ingredient_id) is not present in table "ingredients".' },
        { ...dbError('23503', 'recipe_groups'), details: 'recipe_groups' },
        { ...groupFkError(), code: '23505' }
    ])('keeps a 23503 that is not the group FK, and the group FK text under another code, unchanged: %j', async cause => {
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        await expect(recipeService.createRecipe(makeDraft())).rejects.toBe(cause);
    });
    it.each([dbError('22023', 'Invalid recipe text'), dbError('42501', 'Recipe group access denied'), dbError('P0002', 'Invalid group selection')])(
        'keeps other save errors unchanged: %j', async cause => {
            sdk.rpc.mockResolvedValue({ data: null, error: cause });
            await expect(recipeService.createRecipe(makeDraft())).rejects.toBe(cause);
        });
    it('a successful save is unaffected', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: makeRecipe(), error: null });
        expect((await recipeService.createRecipe(makeDraft())).id).toBe(recipeId);
    });
});
