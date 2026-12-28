// ADR 0014, amendments "group management" and "group colours" (#173): group summaries, one group, the recipes of a group,
// create, rename, colour change and delete in the recipe service contract.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeGroupColor } from '../src/types/recipes';
import { makeDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import {
    recipeService, RecipeGroupColorInvalidError, RecipeGroupLimitError, RecipeGroupNameInvalidError, RecipeGroupNameTakenError, RecipeGroupNotFoundError,
    RecipeGroupUnavailableError
} from '../src/services/recipes';
// get_recipe always returns favorited_at (issue #158); a recipe fixture reads as not liked unless it sets the key.
const asDetail = (recipe: object) => ({ favorited_at: null, ...recipe });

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
            { id: groupA, name: 'Любимые', recipe_count: 3, color: 7 }, { id: groupB, name: 'Попробую', recipe_count: 0, color: 7 }
        ]);
        expect(sdk.from).toHaveBeenCalledWith('recipe_groups');
        expect(query.select).toHaveBeenCalledWith('id,name,color,recipe_group_memberships(count)', { count: 'exact' });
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
    it('creates a group through the RPC and returns it as an empty summary in the default colour', async () => {
        sdk.rpc.mockResolvedValue({ data: { id: groupA, name: 'Супы' }, error: null });
        expect(await recipeService.createGroup('  Супы ')).toEqual({ id: groupA, name: 'Супы', recipe_count: 0, color: 7 });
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
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
        expect((await recipeService.createRecipe(makeDraft())).id).toBe(recipeId);
    });
});

const colorRow = (id: string, name: string, count: unknown, color: unknown) => ({ ...row(id, name, count), color });
const notAColor = (value: unknown) => value as RecipeGroupColor; // a value a caller outside TypeScript could send

describe('group colours in summaries (#173)', () => {
    it('reads the stored colour with the summaries in the same counted read', async () => {
        const query = queryPages([page([colorRow(groupA, 'Любимые', 3, 1), colorRow(groupB, 'Попробую', 0, 8)])]);
        expect(await recipeService.listGroupSummaries()).toEqual([
            { id: groupA, name: 'Любимые', recipe_count: 3, color: 1 }, { id: groupB, name: 'Попробую', recipe_count: 0, color: 8 }
        ]);
        expect(query.select).toHaveBeenCalledWith('id,name,color,recipe_group_memberships(count)', { count: 'exact' });
    });
    it.each([0, 9, 2.5, '3', null])('shows the default yellow for a colour outside 1-8: %j', async color => {
        queryPages([page([colorRow(groupA, 'Любимые', 1, color)])]);
        expect((await recipeService.listGroupSummaries())[0].color).toBe(7);
    });
});

describe('create with a colour (#173)', () => {
    it('sends the colour and returns the stored one with recipe_count 0', async () => {
        sdk.rpc.mockResolvedValue({ data: { id: groupA, name: 'Супы', color: 3 }, error: null });
        expect(await recipeService.createGroup(' Супы ', 3)).toEqual({ id: groupA, name: 'Супы', recipe_count: 0, color: 3 });
        expect(sdk.rpc.mock.calls).toEqual([['create_recipe_group', { p_name: ' Супы ', p_color: 3 }]]);
    });
    it('without a colour sends only the name and returns the colour the database stored', async () => {
        sdk.rpc.mockResolvedValue({ data: { id: groupA, name: 'Супы', color: 7 }, error: null });
        expect(await recipeService.createGroup('Супы')).toEqual({ id: groupA, name: 'Супы', recipe_count: 0, color: 7 });
        expect(sdk.rpc.mock.calls).toEqual([['create_recipe_group', { p_name: 'Супы' }]]);
    });
    it.each([0, 9, 1.5, '3', null])('rejects an invalid colour %j without a request', async color => {
        await expect(recipeService.createGroup('Супы', notAColor(color))).rejects.toBeInstanceOf(RecipeGroupColorInvalidError);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('maps the database colour rejection 22003 to RecipeGroupColorInvalidError, not to the name error', async () => {
        const cause = dbError('22003', 'Invalid group color');
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const error: unknown = await recipeService.createGroup('Супы', 3).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(RecipeGroupColorInvalidError);
        expect((error as Error).cause).toBe(cause);
    });
    it.each([
        ['23505', RecipeGroupNameTakenError], ['54000', RecipeGroupLimitError], ['22023', RecipeGroupNameInvalidError]
    ] as const)('keeps the typed error %s with a colour', async (code, ErrorClass) => {
        sdk.rpc.mockResolvedValue({ data: null, error: dbError(code) });
        await expect(recipeService.createGroup('Супы', 2)).rejects.toBeInstanceOf(ErrorClass);
    });
});

describe('colour change (#173)', () => {
    it('changes the colour through the RPC', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        await expect(recipeService.setGroupColor(groupA, 5)).resolves.toBeUndefined();
        expect(sdk.rpc.mock.calls).toEqual([['set_recipe_group_color', { p_group_id: groupA, p_color: 5 }]]);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it('maps an unknown or foreign group (P0002) to RecipeGroupNotFoundError', async () => {
        const cause = dbError('P0002', 'Recipe group not found');
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const error: unknown = await recipeService.setGroupColor(groupA, 5).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(RecipeGroupNotFoundError);
        expect((error as Error).cause).toBe(cause);
    });
    it('treats a malformed group id as not found without a request', async () => {
        await expect(recipeService.setGroupColor('not-a-uuid', 5)).rejects.toBeInstanceOf(RecipeGroupNotFoundError);
        await expect(recipeService.setGroupColor('', 5)).rejects.toBeInstanceOf(RecipeGroupNotFoundError);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it.each([0, 9, 4.5, '4', undefined])('rejects an invalid colour %j without a request', async color => {
        await expect(recipeService.setGroupColor(groupA, notAColor(color))).rejects.toBeInstanceOf(RecipeGroupColorInvalidError);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('maps the database colour rejection 22003 to RecipeGroupColorInvalidError', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: dbError('22003', 'Invalid group color') });
        await expect(recipeService.setGroupColor(groupA, 5)).rejects.toBeInstanceOf(RecipeGroupColorInvalidError);
    });
    it.each([dbError('42501'), dbError('22023'), new TypeError('Failed to fetch')])('rethrows any other error unchanged: %j', async cause => {
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        await expect(recipeService.setGroupColor(groupA, 5)).rejects.toBe(cause);
    });
});

function singleQuery(result: { data: unknown; error: unknown }) {
    const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.maybeSingle.mockResolvedValue(result);
    sdk.from.mockReturnValue(query);
    return query;
}

describe('one group (#173)', () => {
    it('reads the caller group with its visible recipe count and colour', async () => {
        const query = singleQuery({ data: colorRow(groupA, 'Любимые', 4, 2), error: null });
        expect(await recipeService.getGroup(groupA)).toEqual({ id: groupA, name: 'Любимые', recipe_count: 4, color: 2 });
        expect(sdk.from).toHaveBeenCalledWith('recipe_groups');
        expect(query.select).toHaveBeenCalledWith('id,name,color,recipe_group_memberships(count)');
        expect(query.eq.mock.calls).toEqual([['id', groupA]]);
        expect(query.maybeSingle).toHaveBeenCalledOnce();
    });
    it('returns null for an unknown or foreign group (no row under row-level security)', async () => {
        singleQuery({ data: null, error: null });
        expect(await recipeService.getGroup(groupB)).toBeNull();
    });
    it.each(['', 'not-a-uuid', `${groupA}x`, '../recipes'])('returns null for a malformed id %j without a request', async id => {
        expect(await recipeService.getGroup(id)).toBeNull();
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it('rethrows a backend error and rejects a malformed row', async () => {
        const cause = dbError('42501');
        singleQuery({ data: null, error: cause });
        await expect(recipeService.getGroup(groupA)).rejects.toBe(cause);
        singleQuery({ data: { id: groupA, name: 'Любимые', color: 2 }, error: null });
        await expect(recipeService.getGroup(groupA)).rejects.toThrow('Recipe group summaries are malformed');
    });
    it('shows the default yellow for a colour outside 1-8', async () => {
        singleQuery({ data: colorRow(groupA, 'Любимые', 0, 0), error: null });
        expect((await recipeService.getGroup(groupA))?.color).toBe(7);
    });
});

describe('recipes of one group (#173)', () => {
    const LIST_COLUMNS = 'id,title,description,created_by,created_at,updated_at,is_published,image_thumb_path,image_full_path,' +
        'cooking_time_minutes,servings,difficulty,ingredient_count,reactions,favorited_at,recipe_category_memberships(category:recipe_categories(id,name))';
    const listed = (id: string, createdBy: string) => ({
        id, title: 'Пирог', description: '', created_by: createdBy, created_at: '', updated_at: '', is_published: true,
        cooking_time_minutes: 30, servings: 2, difficulty: 'easy', ingredient_count: 3,
        reactions: { counts: { like: 1, dislike: 0, love: 0, skull: 0, star: 2 }, own: 'star' }
    });
    const rowOf = (id: string, createdBy: string) => ({
        ...listed(id, createdBy), favorited_at: null, recipe_category_memberships: [], recipe_group_memberships: [{ group_id: groupA }]
    });
    const asItem = (id: string, createdBy: string) => ({
        ...listed(id, createdBy), categories: [], image_thumb_path: null, image_full_path: null, thumb_url: null,
        is_favorite: false
    });

    it('reads the readable members of the group by membership, newest first, as list items of any creator', async () => {
        const query = queryPages([page([rowOf(recipeId, 'member-1'), rowOf('second', 'member-2')])]);
        expect(await recipeService.listGroupRecipes(groupA)).toEqual([asItem(recipeId, 'member-1'), asItem('second', 'member-2')]);
        expect(sdk.from).toHaveBeenCalledWith('recipes');
        expect(query.select).toHaveBeenCalledWith(`${LIST_COLUMNS},recipe_group_memberships!inner(group_id)`, { count: 'exact' });
        expect(query.eq.mock.calls).toEqual([['recipe_group_memberships.group_id', groupA]]);
        expect(query.order.mock.calls).toEqual([['created_at', { ascending: false }], ['id', { ascending: true }]]);
        expect(query.range.mock.calls).toEqual([[0, 99]]);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('collects every page with the group filter on each', async () => {
        const query = queryPages([page([rowOf(recipeId, 'member-1')], 2), page([rowOf('second', 'member-1')], 2)]);
        expect((await recipeService.listGroupRecipes(groupA)).map(({ id }) => id)).toEqual([recipeId, 'second']);
        expect(query.eq.mock.calls).toEqual([['recipe_group_memberships.group_id', groupA], ['recipe_group_memberships.group_id', groupA]]);
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
    });
    it('returns an empty list when the backend confirms zero rows (empty, unknown or foreign group)', async () => {
        queryPages([page([], 0)]);
        expect(await recipeService.listGroupRecipes(groupB)).toEqual([]);
    });
    it.each(['', 'not-a-uuid'])('returns an empty list for a malformed id %j without a request', async id => {
        expect(await recipeService.listGroupRecipes(id)).toEqual([]);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it('rejects a failed, uncounted or malformed read', async () => {
        const cause = dbError('42501');
        queryPages([{ data: null, count: null, error: cause }]);
        await expect(recipeService.listGroupRecipes(groupA)).rejects.toBe(cause);
        queryPages([page([rowOf(recipeId, 'member-1')], null)]);
        await expect(recipeService.listGroupRecipes(groupA)).rejects.toThrow('Listing could not be completed');
        queryPages([page([{ ...rowOf(recipeId, 'member-1'), servings: null }])]);
        await expect(recipeService.listGroupRecipes(groupA)).rejects.toThrow('Recipe card facts are malformed');
    });
});
