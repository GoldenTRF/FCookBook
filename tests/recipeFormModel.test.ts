import { describe, expect, it } from 'vitest';
import { initialRecipeFormValues, isSameRecipeDraft } from '../src/components/recipes/recipe-form-model';
import { ingredientId, makeDraft, makeIngredient, makeRecipe } from './recipeFixtures';

const groupA = '30000000-0000-4000-8000-000000000001';
const groupB = '30000000-0000-4000-8000-000000000002';
const link = (n: number) => ({ url: `https://example.test/${n}`, label: `Ссылка ${n}` });
const flour = { id: ingredientId, quantity: 250, unit: 'гр' };
const salt = { name: 'Соль', quantity: 1, unit: 'щип' };

// Issue #57: saving an unchanged recipe makes no request; drafts are compared after validation.
describe('isSameRecipeDraft', () => {
    it('treats equal drafts as the same', () => {
        expect(isSameRecipeDraft(makeDraft({ links: [link(1)], group_ids: [groupA] }), makeDraft({ links: [link(1)], group_ids: [groupA] }))).toBe(true);
    });
    it('ignores the order of categories and groups', () => {
        expect(isSameRecipeDraft(makeDraft({ category_ids: ['dessert', 'appetizer'], group_ids: [groupA, groupB] }),
            makeDraft({ category_ids: ['appetizer', 'dessert'], group_ids: [groupB, groupA] }))).toBe(true);
    });
    const base = makeDraft({ ingredients: [flour, salt], links: [link(1), link(2)], group_ids: [groupA] });
    it.each([
        ['title', { title: 'Торт' }],
        ['description', { description: 'Другой' }],
        ['added category', { category_ids: ['dessert', 'appetizer'] }],
        ['replaced category', { category_ids: ['appetizer'] }],
        ['added group', { group_ids: [groupA, groupB] }],
        ['removed group', { group_ids: [] }],
        ['ingredient quantity', { ingredients: [{ ...flour, quantity: 300 }, salt] }],
        ['ingredient unit', { ingredients: [{ ...flour, unit: 'кг' }, salt] }],
        ['ingredient by name instead of id', { ingredients: [{ name: 'Мука', quantity: 250, unit: 'гр' }, salt] }],
        ['ingredient name', { ingredients: [flour, { ...salt, name: 'Перец' }] }],
        ['removed ingredient', { ingredients: [flour] }],
        ['ingredient order', { ingredients: [salt, flour] }],
        ['link url', { links: [{ ...link(1), url: 'https://example.test/x' }, link(2)] }],
        ['link label', { links: [{ ...link(1), label: 'Другая' }, link(2)] }],
        ['link order', { links: [link(2), link(1)] }],
        ['removed link', { links: [link(1)] }]
    ])('detects a changed %s', (_name, overrides) => {
        expect(isSameRecipeDraft(base, { ...base, ...overrides })).toBe(false);
        expect(isSameRecipeDraft({ ...base, ...overrides }, base)).toBe(false);
    });
    it('treats absent and null group lists alike, but not an empty list', () => {
        const withoutGroups = makeDraft();
        expect('group_ids' in withoutGroups).toBe(false);
        expect(isSameRecipeDraft(withoutGroups, makeDraft({ group_ids: null }))).toBe(true);
        expect(isSameRecipeDraft(withoutGroups, makeDraft({ group_ids: [] }))).toBe(false);
    });
});

// Issue #147: a stored ingredient may have no quantity and no unit («по вкусу»); the editor (redesign step 07) still edits
// a quantity and one of its units, so such a row opens with an empty quantity and the default unit.
describe('initialRecipeFormValues', () => {
    it('opens a stored ingredient without quantity and unit with an empty quantity and the default unit', () => {
        const values = initialRecipeFormValues(makeRecipe({ ingredients: [makeIngredient({ quantity: null, unit: null, is_to_taste: true })] }));
        expect(values.ingredients[0]).toMatchObject({ name: 'Мука', quantity: '', unit: 'шт' });
    });
    it('keeps the stored quantity and unit of an ingredient that has them', () => {
        const values = initialRecipeFormValues(makeRecipe({ ingredients: [makeIngredient({ quantity: 1.5, unit: 'кг' })] }));
        expect(values.ingredients[0]).toMatchObject({ name: 'Мука', quantity: '1,5', unit: 'кг' });
    });
});
