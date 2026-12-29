// ADR 0014, amendments "group management" and "group colours" (#173): group summaries, one group, the recipes of a group,
// create, rename, colour change and delete in the recipe service contract.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeGroupColor } from '../src/types/recipes';
import { makeFullDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import {
    recipeService, RecipeGroupColorInvalidError, RecipeGroupLimitError, RecipeGroupNameInvalidError, RecipeGroupNameTakenError, RecipeGroupNotFoundError,
    RecipeGroupFullError, RecipeGroupUnavailableError, RecipeUnavailableError
} from '../src/services/recipes';
import { clearRecipeImageUrlCache } from '../src/services/recipe-images';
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
        const error: unknown = await recipeService.createFullRecipe({ ...makeFullDraft(), group_ids: [groupA] }).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(RecipeGroupUnavailableError);
        expect((error as Error).cause).toBe(cause);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        await expect(recipeService.updateFullRecipe(recipeId, { ...makeFullDraft(), group_ids: [groupA] }))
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
        const created: unknown = await recipeService.createFullRecipe({ ...makeFullDraft(), group_ids: [groupA] }).catch((caught: unknown) => caught);
        expect(created).toBeInstanceOf(RecipeGroupUnavailableError);
        expect((created as Error).cause).toBe(cause);
        const updated: unknown = await recipeService.updateFullRecipe(recipeId, { ...makeFullDraft(), group_ids: [groupA] })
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
        await expect(recipeService.createFullRecipe(makeFullDraft())).rejects.toBe(cause);
    });
    it.each([dbError('22023', 'Invalid recipe text'), dbError('42501', 'Recipe group access denied'), dbError('P0002', 'Invalid group selection')])(
        'keeps other save errors unchanged: %j', async cause => {
            sdk.rpc.mockResolvedValue({ data: null, error: cause });
            await expect(recipeService.createFullRecipe(makeFullDraft())).rejects.toBe(cause);
        });
    it('a successful save is unaffected', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
        expect((await recipeService.createFullRecipe(makeFullDraft())).id).toBe(recipeId);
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

describe('recipe save into a full group (issue #165)', () => {
    it('maps the database refusal FC001 to RecipeGroupFullError with the cause (create and update)', async () => {
        const cause = dbError('FC001', 'Recipe group is full');
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const created: unknown = await recipeService.createFullRecipe({ ...makeFullDraft(), group_ids: [groupA] }).catch((caught: unknown) => caught);
        expect(created).toBeInstanceOf(RecipeGroupFullError);
        expect((created as Error).cause).toBe(cause);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
        await expect(recipeService.updateFullRecipe(recipeId, { ...makeFullDraft(), group_ids: [groupA] }))
            .rejects.toBeInstanceOf(RecipeGroupFullError);
    });
});

describe('groups of one recipe (issue #155)', () => {
    it('reads the caller group ids holding the recipe in one counted, ordered read under row-level security', async () => {
        const query = queryPages([page([{ group_id: groupB }, { group_id: groupA }])]);
        expect(await recipeService.listRecipeGroupIds(recipeId)).toEqual([groupB, groupA]);
        expect(sdk.from).toHaveBeenCalledWith('recipe_group_memberships');
        expect(query.select).toHaveBeenCalledWith('group_id', { count: 'exact' });
        expect(query.eq.mock.calls).toEqual([['recipe_id', recipeId]]);
        expect(query.order.mock.calls).toEqual([['group_id', { ascending: true }]]);
        expect(query.range.mock.calls).toEqual([[0, 99]]);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('collects every page and returns an empty list for a recipe in no group', async () => {
        const query = queryPages([page([{ group_id: groupA }], 2), page([{ group_id: groupB }], 2)]);
        expect(await recipeService.listRecipeGroupIds(recipeId)).toEqual([groupA, groupB]);
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
        queryPages([page([], 0)]);
        expect(await recipeService.listRecipeGroupIds(recipeId)).toEqual([]);
    });
    it('rejects an empty recipe id without a request, a failed or uncounted read and a malformed row', async () => {
        await expect(recipeService.listRecipeGroupIds('')).rejects.toThrow('Recipe is required');
        expect(sdk.from).not.toHaveBeenCalled();
        const cause = dbError('42501');
        queryPages([{ data: null, count: null, error: cause }]);
        await expect(recipeService.listRecipeGroupIds(recipeId)).rejects.toBe(cause);
        queryPages([page([{ group_id: groupA }], null)]);
        await expect(recipeService.listRecipeGroupIds(recipeId)).rejects.toThrow('Listing could not be completed');
        queryPages([page([{ group_id: 1 }])]);
        await expect(recipeService.listRecipeGroupIds(recipeId)).rejects.toThrow('Recipe group memberships are malformed');
    });
});

describe('set the groups of one recipe (issue #155)', () => {
    it('sends the full selection in one RPC call and resolves', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        await expect(recipeService.setRecipeGroups(recipeId, [groupA, groupB])).resolves.toBeUndefined();
        expect(sdk.rpc.mock.calls).toEqual([['set_recipe_group_memberships', { p_recipe_id: recipeId, p_group_ids: [groupA, groupB] }]]);
        expect(sdk.from).not.toHaveBeenCalled();
    });
    it('sends an empty list to remove the recipe from every group of the caller, and a repeated id once', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        await recipeService.setRecipeGroups(recipeId, []);
        await recipeService.setRecipeGroups(recipeId, [groupA, groupA]);
        expect(sdk.rpc.mock.calls).toEqual([
            ['set_recipe_group_memberships', { p_recipe_id: recipeId, p_group_ids: [] }],
            ['set_recipe_group_memberships', { p_recipe_id: recipeId, p_group_ids: [groupA] }]
        ]);
    });
    it('rejects an empty recipe id, and a malformed group id as an unavailable group, without a request', async () => {
        await expect(recipeService.setRecipeGroups('', [groupA])).rejects.toThrow('Recipe is required');
        await expect(recipeService.setRecipeGroups(recipeId, [groupA, 'not-a-uuid'])).rejects.toBeInstanceOf(RecipeGroupUnavailableError);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    const groupFkError = {
        code: '23503', details: null, hint: null,
        message: 'insert or update on table "recipe_group_memberships" violates foreign key constraint "recipe_group_memberships_group_id_fkey"'
    };
    it.each([
        ['FC001', dbError('FC001', 'Recipe group is full'), RecipeGroupFullError],
        ['P0002', dbError('P0002', 'Recipe not found'), RecipeUnavailableError],
        ['22023', dbError('22023', 'Invalid group selection'), RecipeGroupUnavailableError],
        ['the group FK', groupFkError, RecipeGroupUnavailableError]
    ] as const)('maps %s to its typed error with the cause', async (_label, cause, ErrorClass) => {
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const error: unknown = await recipeService.setRecipeGroups(recipeId, [groupA]).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(ErrorClass);
        expect((error as Error).cause).toBe(cause);
    });
    it.each([dbError('42501', 'Recipe group access denied'), dbError('PGRST202'), new TypeError('Failed to fetch')])(
        'rethrows any other error unchanged: %j', async cause => {
            sdk.rpc.mockResolvedValue({ data: null, error: cause });
            await expect(recipeService.setRecipeGroups(recipeId, [groupA])).rejects.toBe(cause);
        });
    it('rethrows a transport rejection unchanged', async () => {
        const cause = new TypeError('Failed to fetch');
        sdk.rpc.mockRejectedValue(cause);
        await expect(recipeService.setRecipeGroups(recipeId, [groupA])).rejects.toBe(cause);
    });
});

describe('group page entries with ghosts (issue #155)', () => {
    const bucket = { remove: vi.fn(), createSignedUrls: vi.fn() };
    const ghostPath = 'snapshots/ghost-1/thumb.webp';
    const readableRow = (id: string, created_at: string) => ({
        id, title: 'Пирог', description: '', created_by: 'member-1', created_at, updated_at: '', is_published: true,
        image_thumb_path: null, image_full_path: null, cooking_time_minutes: null, servings: 1, difficulty: 'medium', ingredient_count: 0,
        reactions: { counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0 }, own: null }, favorited_at: null,
        recipe_category_memberships: [], recipe_group_memberships: [{ group_id: groupA }]
    });
    const readableEntry = (id: string, created_at: string) => {
        const { favorited_at, recipe_category_memberships, recipe_group_memberships, ...rest } = readableRow(id, created_at);
        void favorited_at; void recipe_category_memberships; void recipe_group_memberships;
        return { ...rest, categories: [], thumb_url: null, is_favorite: false, is_unavailable: false };
    };
    const ghostRow = (id: string, created_at: string | null, overrides: Record<string, unknown> = {}) => ({
        id, title: 'Суп', cooking_time_minutes: 30, servings: 2, difficulty: 'easy', ingredient_count: 3,
        categories: [{ id: 'soup', name: 'Супы' }], creator_name: 'anna', image_thumb_path: null, created_at,
        added_at: '2026-12-20T10:00:00+00:00', is_unavailable: true, ...overrides
    });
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

    it('merges readable recipes and ghosts by recipe creation time, newest first, unknown last, ties by id', async () => {
        const query = backend([readableRow('r-12', '2026-12-12T08:00:00+00:00'), readableRow('r-10', '2026-12-10T08:00:00+00:00')], {
            data: [ghostRow('g-11', '2026-12-11T08:00:00.5+00:00', { image_thumb_path: ghostPath }),
                ghostRow('a-10', '2026-12-10T08:00:00+00:00'), ghostRow('g-none', null)], error: null
        });
        expect(await recipeService.listGroupEntries(groupA)).toEqual([
            readableEntry('r-12', '2026-12-12T08:00:00+00:00'),
            { ...ghostRow('g-11', '2026-12-11T08:00:00.5+00:00', { image_thumb_path: ghostPath }), thumb_url: `https://storage.test/${ghostPath}` },
            { ...ghostRow('a-10', '2026-12-10T08:00:00+00:00'), thumb_url: null },
            readableEntry('r-10', '2026-12-10T08:00:00+00:00'),
            { ...ghostRow('g-none', null), thumb_url: null }
        ]);
        expect(query.eq.mock.calls).toEqual([['recipe_group_memberships.group_id', groupA]]);
        expect(sdk.rpc.mock.calls).toEqual([['list_unavailable_group_recipes', { p_group_id: groupA }]]);
        expect(bucket.createSignedUrls).toHaveBeenCalledWith([ghostPath], 3600);
    });
    it('keeps a recipe present in both reads once, as the readable entry', async () => {
        backend([readableRow('r-1', '2026-12-05T12:00:00+00:00')], { data: [ghostRow('r-1', '2026-12-05T12:00:00+00:00')], error: null });
        expect(await recipeService.listGroupEntries(groupA)).toEqual([readableEntry('r-1', '2026-12-05T12:00:00+00:00')]);
    });
    it('returns only ghosts for a group without readable recipes, and an empty list when both reads are empty', async () => {
        backend([], { data: [ghostRow('g-1', null)], error: null });
        expect((await recipeService.listGroupEntries(groupA)).map(({ id }) => id)).toEqual(['g-1']);
        backend([], { data: [], error: null });
        expect(await recipeService.listGroupEntries(groupA)).toEqual([]);
    });
    it('gives an empty list for an unknown or foreign group (P0002) and for a malformed id without a request', async () => {
        backend([], { data: null, error: dbError('P0002', 'Recipe group not found') });
        expect(await recipeService.listGroupEntries(groupB)).toEqual([]);
        vi.resetAllMocks();
        expect(await recipeService.listGroupEntries('not-a-uuid')).toEqual([]);
        expect(sdk.from).not.toHaveBeenCalled();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('keeps a ghost without a URL when signing fails', async () => {
        bucket.createSignedUrls.mockRejectedValue(new Error('offline'));
        backend([], { data: [ghostRow('g-1', null, { image_thumb_path: ghostPath })], error: null });
        expect((await recipeService.listGroupEntries(groupA))[0]).toMatchObject({ id: 'g-1', image_thumb_path: ghostPath, thumb_url: null });
    });
    it('rejects with another ghost read error or a failed readable read', async () => {
        const error = dbError('42501', 'Recipe group access denied');
        backend([], { data: null, error });
        await expect(recipeService.listGroupEntries(groupA)).rejects.toBe(error);
        queryPages([{ data: null, count: 1, error: new Error('network') }]);
        sdk.rpc.mockResolvedValue({ data: [], error: null });
        await expect(recipeService.listGroupEntries(groupA)).rejects.toThrow('network');
    });
    it.each([
        ['a non-array result', null],
        ['a missing marker', [ghostRow('g', null, { is_unavailable: undefined })]],
        ['an empty id', [ghostRow('', null)]],
        ['a numeric title', [ghostRow('g', null, { title: 1 })]],
        ['an empty creation time', [ghostRow('g', '')]],
        ['a missing added time', [ghostRow('g', null, { added_at: null })]],
        ['malformed categories', [ghostRow('g', null, { categories: [{ id: 'soup' }] })]],
        ['a numeric creator', [ghostRow('g', null, { creator_name: 7 })]],
        ['an empty photo path', [ghostRow('g', null, { image_thumb_path: '' })]],
        ['an unknown difficulty', [ghostRow('g', null, { difficulty: 'extreme' })]]
    ])('rejects a ghost read with %s', async (_label, data) => {
        backend([], { data, error: null });
        await expect(recipeService.listGroupEntries(groupA)).rejects.toThrow(/malformed/);
    });
});

describe('remove a recipe from a group page (issue #155)', () => {
    const bucket = { remove: vi.fn() };
    const ghostPath = 'snapshots/ghost-1/thumb.webp';
    beforeEach(() => {
        sdk.storage.from.mockReturnValue(bucket);
        bucket.remove.mockResolvedValue({ data: [], error: null });
    });
    it('removes the entry and the photo of its deleted snapshot, best effort', async () => {
        sdk.rpc.mockResolvedValue({ data: ghostPath, error: null });
        await expect(recipeService.removeUnavailableGroupRecipe(groupA, recipeId)).resolves.toBeUndefined();
        expect(sdk.rpc.mock.calls).toEqual([['remove_unavailable_group_recipe', { p_group_id: groupA, p_recipe_id: recipeId }]]);
        expect(bucket.remove).toHaveBeenCalledWith([ghostPath]);
        bucket.remove.mockRejectedValue(new Error('offline'));
        await expect(recipeService.removeUnavailableGroupRecipe(groupA, recipeId)).resolves.toBeUndefined();
    });
    it('does not touch storage when the snapshot stays or had no photo', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: null });
        await expect(recipeService.removeUnavailableGroupRecipe(groupA, recipeId)).resolves.toBeUndefined();
        expect(bucket.remove).not.toHaveBeenCalled();
    });
    it('rejects an empty recipe id, and a malformed group id as not found, without a request', async () => {
        await expect(recipeService.removeUnavailableGroupRecipe(groupA, '')).rejects.toThrow('Recipe is required');
        await expect(recipeService.removeUnavailableGroupRecipe('not-a-uuid', recipeId)).rejects.toBeInstanceOf(RecipeGroupNotFoundError);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it('maps an unknown or foreign group (P0002) to RecipeGroupNotFoundError and rethrows other errors', async () => {
        const cause = dbError('P0002', 'Recipe group not found');
        sdk.rpc.mockResolvedValue({ data: null, error: cause });
        const error: unknown = await recipeService.removeUnavailableGroupRecipe(groupA, recipeId).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(RecipeGroupNotFoundError);
        expect((error as Error).cause).toBe(cause);
        const denied = dbError('42501', 'Recipe group access denied');
        sdk.rpc.mockResolvedValue({ data: null, error: denied });
        await expect(recipeService.removeUnavailableGroupRecipe(groupA, recipeId)).rejects.toBe(denied);
    });
    it('rejects a malformed result', async () => {
        sdk.rpc.mockResolvedValue({ data: 1, error: null });
        await expect(recipeService.removeUnavailableGroupRecipe(groupA, recipeId)).rejects.toThrow('Unavailable group recipe removal was not confirmed');
    });
});
