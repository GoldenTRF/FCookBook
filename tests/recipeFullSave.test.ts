import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import type { FullRecipeDraft, RecipeDraftIngredient } from '../src/types/recipes';
import { makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import {
    recipeService, RecipeGroupFullError, RecipeGroupUnavailableError, RecipeSavedReadError
} from '../src/services/recipes';

const groupA = '40000000-0000-4000-8000-00000000000a';
const asDetail = (recipe: object) => ({ favorited_at: null, ...recipe });
const ingredient = (name: string, extra: Partial<RecipeDraftIngredient> = {}): RecipeDraftIngredient => ({
    name, quantity: 1, unit: 'шт', note: '', is_optional: false, is_to_taste: false, group: null, ...extra
});
const draft = (overrides: Partial<FullRecipeDraft> = {}): FullRecipeDraft => ({
    title: 'Пирог', description: '', category_ids: ['baking'], links: [],
    cooking_time_minutes: null, servings: 1, difficulty: 'medium',
    ingredient_groups: [], ingredients: [ingredient('Мука')], steps: [], ...overrides
});
const at = (n: number) => 'а'.repeat(n);

beforeEach(() => { vi.clearAllMocks(); });

describe('full recipe save (issue #187)', () => {
    it.each(['create', 'update'] as const)('%s sends every wizard field to save_recipe_v2, trimmed, and re-reads', async mode => {
        const value = draft({
            title: ' Пирог с капустой ', description: ' Домашний ', cooking_time_minutes: 90, servings: 6, difficulty: 'hard',
            ingredient_groups: [{ name: ' Для теста ' }, { name: 'Для начинки' }],
            ingredients: [
                ingredient(' Мука ', { quantity: 500, unit: ' гр ', note: ' просеянная ', group: 0 }),
                ingredient('Соль', { quantity: null, unit: null, is_to_taste: true, group: 0 }),
                ingredient('соль', { quantity: 1.5, unit: 'щип', is_optional: true, group: 1 }),
                ingredient('Вода', { quantity: null, unit: 'мл' })
            ],
            steps: [{ title: ' Тесто ', body: ' Замесить ' }, { title: '', body: 'Выпекать' }],
            links: [{ url: ' https://example.com/pie ', label: ' Источник ' }], group_ids: [groupA]
        });
        const canonical = makeRecipe({ title: 'Пирог с капустой' });
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(canonical), error: null });
        const result = mode === 'create' ? await recipeService.createFullRecipe(value) : await recipeService.updateFullRecipe(recipeId, value);
        expect(result).toEqual(canonical);
        expect(sdk.rpc.mock.calls).toEqual([
            ['save_recipe_v2', {
                p_recipe_id: mode === 'create' ? null : recipeId, p_title: 'Пирог с капустой', p_description: 'Домашний',
                p_category_ids: ['baking'], p_cooking_time_minutes: 90, p_servings: 6, p_difficulty: 'hard',
                p_ingredient_groups: [{ name: 'Для теста' }, { name: 'Для начинки' }],
                p_ingredients: [
                    ingredient('Мука', { quantity: 500, unit: 'гр', note: 'просеянная', group: 0 }),
                    ingredient('Соль', { quantity: null, unit: null, is_to_taste: true, group: 0 }),
                    ingredient('соль', { quantity: 1.5, unit: 'щип', is_optional: true, group: 1 }),
                    ingredient('Вода', { quantity: null, unit: 'мл' })
                ],
                p_steps: [{ title: 'Тесто', body: 'Замесить' }, { title: '', body: 'Выпекать' }],
                p_links: [{ url: 'https://example.com/pie', label: 'Источник' }],
                p_group_ids: [groupA], p_is_published: mode === 'create' ? false : null
            }],
            ['get_recipe', { p_recipe_id: recipeId }]
        ]);
    });
    it('sends the publication choice of a create and no group selection when absent', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
        await recipeService.createFullRecipe(draft(), undefined, { publish: true });
        expect(sdk.rpc).toHaveBeenNthCalledWith(1, 'save_recipe_v2', expect.objectContaining({ p_is_published: true, p_group_ids: null }));
    });
    it.each([[false, false], [true, true], [null, null], [undefined, null]] as const)(
        'update sends the publication change %s as p_is_published %s (#197)', async (publish, sent) => {
            sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
            await recipeService.updateFullRecipe(recipeId, draft({ group_ids: null }), undefined, { publish });
            expect(sdk.rpc).toHaveBeenNthCalledWith(1, 'save_recipe_v2', expect.objectContaining({
                p_recipe_id: recipeId, p_is_published: sent, p_group_ids: null
            }));
        });
    it('update keeps a legacy unit and a cooking time outside the wizard list (#197)', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
        await recipeService.updateFullRecipe(recipeId, draft({ cooking_time_minutes: 45, ingredients: [ingredient('Молоко', { unit: 'стакан' })] }));
        expect(sdk.rpc).toHaveBeenNthCalledWith(1, 'save_recipe_v2', expect.objectContaining({
            p_cooking_time_minutes: 45, p_ingredients: [ingredient('Молоко', { unit: 'стакан' })]
        }));
    });
    it.each([
        ['a 50-character name, note and group name', draft({
            ingredient_groups: [{ name: at(50) }], ingredients: [ingredient(at(50), { note: at(50), group: 0 })]
        })],
        ['the same name in different groups and ungrouped', draft({
            ingredient_groups: [{ name: 'А' }, { name: 'Б' }],
            ingredients: [ingredient('Соль'), ingredient('Соль', { group: 0 }), ingredient('Соль', { group: 1 })]
        })],
        ['a unit without a quantity and a quantity without a unit', draft({
            ingredients: [ingredient('Мука', { quantity: null }), ingredient('Вода', { unit: null })]
        })],
        ['a step with only a title, the longest step and the fact limits', draft({
            steps: [{ title: at(50), body: '' }, { title: '', body: at(150) }], cooking_time_minutes: 10080, servings: 100
        })]
    ])('accepts %s', async (_label, value) => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: asDetail(makeRecipe()), error: null });
        await expect(recipeService.createFullRecipe(value)).resolves.toBeDefined();
    });
    it.each([
        ['a 51-character name', draft({ ingredients: [ingredient(at(51))] })],
        ['a 51-character note', draft({ ingredients: [ingredient('Мука', { note: at(51) })] })],
        ['an empty group name', draft({ ingredient_groups: [{ name: ' ' }] })],
        ['a 51-character group name', draft({ ingredient_groups: [{ name: at(51) }] })],
        ['a missing group', draft({ ingredients: [ingredient('Мука', { group: 0 })] }), 'Ingredient group does not exist'],
        ['a fractional group position', draft({ ingredient_groups: [{ name: 'А' }, { name: 'Б' }], ingredients: [ingredient('Мука', { group: 0.5 })] })],
        ['a duplicate name in one group', draft({ ingredients: [ingredient('Соль'), ingredient(' соль ')] }), 'Ingredients must be unique within a group'],
        ['«по вкусу» with an amount', draft({ ingredients: [ingredient('Соль', { is_to_taste: true, quantity: null })] }), 'An ingredient to taste has no amount'],
        ['a zero quantity', draft({ ingredients: [ingredient('Мука', { quantity: 0 })] })],
        ['a blank unit', draft({ ingredients: [ingredient('Мука', { unit: ' ' })] })],
        ['no ingredients', draft({ ingredients: [] })],
        ['an empty step', draft({ steps: [{ title: ' ', body: '' }] }), 'A step needs a title or a body'],
        ['a 151-character step', draft({ steps: [{ title: '', body: at(151) }] })],
        ['a 51-character step title', draft({ steps: [{ title: at(51), body: 'Текст' }] })],
        ['zero servings', draft({ servings: 0 })], ['101 servings', draft({ servings: 101 })],
        ['fractional servings', draft({ servings: 1.5 })],
        ['a zero cooking time', draft({ cooking_time_minutes: 0 })], ['a cooking time over 7 days', draft({ cooking_time_minutes: 10081 })]
    ] as [string, FullRecipeDraft, string?][])('rejects %s before calling the backend', async (_label, value, message) => {
        const error = await recipeService.createFullRecipe(value).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(ZodError);
        if (message) expect((error as ZodError).issues.map(issue => issue.message)).toContain(message);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });
    it.each([
        ['an unavailable group', { code: '22023', message: 'Invalid group selection' }, RecipeGroupUnavailableError],
        ['a group deleted meanwhile', { code: '23503', message: 'violates "recipe_group_memberships_group_id_fkey"' }, RecipeGroupUnavailableError],
        ['a full group', { code: 'FC001', message: 'Recipe group is full' }, RecipeGroupFullError]
    ])('maps %s to its typed error', async (_label, error, type) => {
        sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.createFullRecipe(draft({ group_ids: [groupA] }))).rejects.toBeInstanceOf(type);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
    });
    it('passes other rejections through without re-reading', async () => {
        const error = { code: '42501', message: 'Recipe access denied' };
        sdk.rpc.mockResolvedValue({ data: null, error });
        await expect(recipeService.updateFullRecipe(recipeId, draft())).rejects.toBe(error);
        expect(sdk.rpc).toHaveBeenCalledTimes(1);
    });
    it('reports a confirmed save whose re-read fails as RecipeSavedReadError', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: recipeId, error: null }).mockResolvedValueOnce({ data: null, error: new Error('down') });
        const error = await recipeService.updateFullRecipe(recipeId, draft()).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(RecipeSavedReadError);
        expect(error).toMatchObject({ recipeId });
    });
});
