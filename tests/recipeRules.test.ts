import { describe, expect, it } from 'vitest';
import {
    DEFAULT_RECIPE_UNIT, INGREDIENT_NAME_MAX_LENGTH, INGREDIENT_QUANTITY_MAX_LENGTH,
    ingredientNameSchema, isRecipeLinkUrl, LINK_LABEL_MAX_LENGTH, parseIngredientAmount, parseIngredientQuantity, RECIPE_DESCRIPTION_MAX_LENGTH,
    RECIPE_CATEGORY_IDS, RECIPE_TITLE_MAX_LENGTH, recipeDraftSchema, RECIPE_UNITS, toIngredientSelection
} from '../src/lib/recipe-rules';
import type { RecipeDraft } from '../src/types/recipes';
import { categories, ingredientId, makeDraft } from './recipeFixtures';

const otherIngredientId = '20000000-0000-4000-8000-000000000002';
const amount = { quantity: 2, unit: 'шт' };
function draft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
    return { ...makeDraft(), ingredients: [{ id: ingredientId, ...amount }], ...overrides };
}
function parsesIngredients(ingredients: unknown[]) {
    return recipeDraftSchema.safeParse({ ...draft(), ingredients });
}

describe('recipe domain contracts', () => {
    it('normalizes surrounding whitespace while preserving internal whitespace and link order', () => {
        expect(recipeDraftSchema.parse(draft({ title: '  Пирог  яблочный \n', description: ' \n', links: [
            { url: ' https://example.test/2 ', label: '  Второй  рецепт ' },
            { url: 'http://example.test/1', label: '  ' }
        ] }))).toEqual(draft({ title: 'Пирог  яблочный', description: '', links: [
            { url: 'https://example.test/2', label: 'Второй  рецепт' }, { url: 'http://example.test/1', label: '' }
        ] }));
    });
    it('exports the character limits approved on 2026-12-09', () => {
        expect({
            title: RECIPE_TITLE_MAX_LENGTH, description: RECIPE_DESCRIPTION_MAX_LENGTH,
            ingredient: INGREDIENT_NAME_MAX_LENGTH, label: LINK_LABEL_MAX_LENGTH, quantity: INGREDIENT_QUANTITY_MAX_LENGTH
        }).toEqual({ title: 50, description: 1000, ingredient: 30, label: 30, quantity: 5 });
    });
    // Limits count JavaScript string length (UTF-16 code units): an emoji counts as 2, so the client is never
    // looser than the database `char_length` (code points).
    it.each(['a'.repeat(50), 'Я'.repeat(50), '🍰'.repeat(25), ` ${'Я'.repeat(50)} `])('accepts a title at the 50-character boundary %j', title => {
        expect(recipeDraftSchema.parse(draft({ title })).title).toBe(title.trim());
    });
    it.each(['a'.repeat(51), 'Я'.repeat(51), '🍰'.repeat(25) + 'a', '', ' \n '])('rejects an overlong or blank title %j', title => {
        expect(recipeDraftSchema.safeParse(draft({ title })).success).toBe(false);
    });
    it.each(['', 'a'.repeat(1000), 'Я'.repeat(1000), '🍰'.repeat(500)])('accepts optional description at the 1000-character boundary %j', description => {
        expect(recipeDraftSchema.parse(draft({ description })).description).toBe(description);
    });
    it.each(['a'.repeat(1001), 'Я'.repeat(1001), '🍰'.repeat(500) + 'a'])('rejects description overflow %j', description => {
        expect(recipeDraftSchema.safeParse(draft({ description })).success).toBe(false);
    });
    it('reports length issues in characters, never in bytes', () => {
        const result = recipeDraftSchema.safeParse(draft({
            title: 'Я'.repeat(51), description: 'Я'.repeat(1001),
            ingredients: [{ name: 'Я'.repeat(31), ...amount }],
            links: [{ url: 'https://example.test', label: 'Я'.repeat(31) }]
        }));
        expect(result.success).toBe(false);
        const messages = result.success ? [] : result.error.issues.map(issue => issue.message);
        expect(messages).toHaveLength(4);
        for (const message of messages) expect(message).not.toMatch(/byte/i);
    });
    it('accepts all fixed categories and multiple unique selected ingredients without an arbitrary cap', () => {
        const value = draft({ category_ids: categories.map(c => c.id), ingredients: Array.from({ length: 120 }, (_, i) => ({ id: `20000000-0000-4000-8000-${String(i).padStart(12, '0')}`, ...amount })), links: Array.from({ length: 120 }, (_, i) => ({ url: `https://example.test/${i}`, label: '' })) });
        expect(recipeDraftSchema.parse(value)).toEqual(value);
    });
    it('lists the eight dish types of issue #78 in the approved display order', () => {
        expect(RECIPE_CATEGORY_IDS).toEqual(['main-course', 'first-course', 'salad', 'side-dish', 'appetizer', 'dessert', 'baking', 'drink']);
    });
    it.each(['breakfast', 'lunch', 'dinner', 'snack'])('rejects the deleted category %s, alone or next to a dish type', id => {
        expect(recipeDraftSchema.safeParse(draft({ category_ids: [id] })).success).toBe(false);
        expect(recipeDraftSchema.safeParse(draft({ category_ids: ['salad', id] })).success).toBe(false);
    });
    it.each([
        { category_ids: [] }, { ingredients: [] }, { category_ids: ['dessert', 'dessert'] },
        { ingredients: [{ id: ingredientId, ...amount }, { id: ingredientId, quantity: 1, unit: 'гр' }] },
        { category_ids: ['unknown'] }, { ingredients: [{ id: 'not-a-uuid', ...amount }] }
    ])('rejects invalid memberships %j', overrides => {
        expect(recipeDraftSchema.safeParse(draft(overrides)).success).toBe(false);
    });
    it.each([
        [{ name: 'Мука', ...amount }, { name: 'Мука', quantity: 1, unit: 'гр' }],
        [{ name: 'Мука', ...amount }, { name: 'мука', ...amount }],
        [{ name: '  МУКА ', ...amount }, { name: 'мука', ...amount }],
        [{ name: 'Ёж', ...amount }, { name: ' ёж', ...amount }]
    ])('rejects the same new ingredient name ignoring case and surrounding whitespace %#', (...ingredients) => {
        expect(parsesIngredients(ingredients).success).toBe(false);
    });
    it('keeps the order of IDs and names, trims new names and units and keeps quantities', () => {
        const input = draft({ ingredients: [{ name: '  Корица  ', quantity: 0.5, unit: ' ч/л ' }, { id: ingredientId, quantity: 250, unit: 'гр' }] });
        expect(recipeDraftSchema.parse(input).ingredients).toEqual([
            { name: 'Корица', quantity: 0.5, unit: 'ч/л' }, { id: ingredientId, quantity: 250, unit: 'гр' }
        ]);
    });
    it.each(['ч\\л', 'ст.л', 'стакан', 'шт'])('saves any non-empty unit unchanged, including stored units outside the offered list %j', unit => {
        expect(recipeDraftSchema.parse(draft({ ingredients: [{ id: ingredientId, quantity: 1, unit }] })).ingredients).toEqual([
            { id: ingredientId, quantity: 1, unit }
        ]);
    });
    it.each([0.001, 1, 1.5, 1e6])('accepts a positive finite quantity %j', quantity => {
        expect(parsesIngredients([{ name: 'Мука', quantity, unit: 'гр' }]).success).toBe(true);
    });
    it.each([
        ['zero quantity', { name: 'Мука', quantity: 0, unit: 'гр' }],
        ['negative quantity', { name: 'Мука', quantity: -1, unit: 'гр' }],
        ['infinite quantity', { name: 'Мука', quantity: Infinity, unit: 'гр' }],
        ['NaN quantity', { name: 'Мука', quantity: NaN, unit: 'гр' }],
        ['string quantity', { name: 'Мука', quantity: '2', unit: 'гр' }],
        ['missing quantity', { name: 'Мука', unit: 'гр' }],
        ['empty unit', { name: 'Мука', quantity: 1, unit: '' }],
        ['blank unit', { name: 'Мука', quantity: 1, unit: ' \n ' }],
        ['numeric unit', { name: 'Мука', quantity: 1, unit: 1 }],
        ['missing unit', { id: ingredientId, quantity: 1 }],
        ['identity without amount', { id: ingredientId }],
        ['name without amount', { name: 'Мука' }]
    ])('rejects an ingredient row with %s', (_label, ingredient) => {
        expect(parsesIngredients([ingredient]).success).toBe(false);
    });
    it.each([
        [{ id: ingredientId, name: 'Мука', ...amount }],
        [{ name: 'Корица', unexpected: true, ...amount }],
        [{ name: ' ', ...amount }],
        [{ name: 'Я'.repeat(31), ...amount }],
        [{ ...amount }, { id: otherIngredientId, ...amount }]
    ])('rejects malformed mixed ingredient rows %#', (...ingredients) => {
        expect(parsesIngredients(ingredients).success).toBe(false);
    });
    it.each(['a'.repeat(30), 'Я'.repeat(30), '🍰'.repeat(15)])('accepts ingredient name at the 30-character boundary %j', name => {
        expect(ingredientNameSchema.parse(` ${name} `)).toBe(name);
    });
    it.each(['', ' \n ', 'a'.repeat(31), 'Я'.repeat(31), '🍰'.repeat(15) + 'a'])('rejects invalid ingredient %j', name => {
        expect(ingredientNameSchema.safeParse(name).success).toBe(false);
    });
    it.each(['https://example.test', 'http://example.test/🍰', 'https://example.test/' + '🍰'.repeat(2027)])('accepts absolute web URLs including 2048 Unicode characters %j', url => {
        expect(recipeDraftSchema.parse(draft({ links: [{ url, label: '' }] })).links).toEqual([{ url, label: '' }]);
    });
    it.each(['javascript:alert(1)', 'data:text/html,<script>', '//example.test', '/relative', 'https://', '', 'https://example.test/' + 'a'.repeat(2028)])('rejects unsafe, malformed or overlong URL %j', url => {
        expect(recipeDraftSchema.safeParse(draft({ links: [{ url, label: '' }] })).success).toBe(false);
    });
    it.each(['', 'a'.repeat(30), 'Я'.repeat(30), '🍰'.repeat(15)])('accepts optional link label at the 30-character boundary %j', label => {
        expect(recipeDraftSchema.parse(draft({ links: [{ url: 'https://example.test', label }] })).links[0].label).toBe(label);
    });
    it.each(['a'.repeat(31), 'Я'.repeat(31), '🍰'.repeat(15) + 'a'])('rejects oversized link label %j', label => {
        expect(recipeDraftSchema.safeParse(draft({ links: [{ url: 'https://example.test', label }] })).success).toBe(false);
    });
});

describe('recipe group selection in the draft', () => {
    const groupA = '40000000-0000-4000-8000-00000000000a';
    const groupB = '40000000-0000-4000-8000-00000000000b';
    it.each([
        ['absent', undefined], ['null', null], ['empty', []], ['two groups in the given order', [groupB, groupA]]
    ])('accepts a %s group selection unchanged', (_label, group_ids) => {
        expect(recipeDraftSchema.parse(draft({ group_ids })).group_ids).toEqual(group_ids);
    });
    it.each([
        ['a non-UUID', ['week']],
        ['a duplicate', [groupA, groupA]],
        ['a duplicate differing in letter case', [groupA, groupA.toUpperCase()]],
        ['a non-array', groupA]
    ])('rejects %s in the group selection', (_label, group_ids) => {
        expect(recipeDraftSchema.safeParse({ ...draft(), group_ids }).success).toBe(false);
    });
});

describe('recipe link URL predicate', () => {
    it.each([
        'https://example.test', 'HTTP://example.test/path?q=1#x', 'http://example.test/🍰', ' https://example.test ',
        'https://[::1]:8080/', 'https://example.test/' + '🍰'.repeat(2027)
    ])('accepts %j', url => {
        expect(isRecipeLinkUrl(url)).toBe(true);
    });
    it.each([
        '', '   ', 'javascript:alert(1)', 'data:text/html,<script>', 'ftp://example.test', '//example.test',
        '/relative', 'https://', 'example.test', 'https://example.test/' + 'a'.repeat(2028)
    ])('rejects %j', url => {
        expect(isRecipeLinkUrl(url)).toBe(false);
    });
    it.each(['https://example.test', 'javascript:alert(1)', 'https://example.test/' + 'a'.repeat(2028)])(
        'agrees with the draft schema for %j', url => {
            const saved = recipeDraftSchema.safeParse(draft({ links: [{ url, label: '' }] })).success;
            expect(isRecipeLinkUrl(url)).toBe(saved);
        });
});

describe('ingredient units offered by the form', () => {
    it('offers the eight units in the approved order with "шт" as the default', () => {
        expect(RECIPE_UNITS).toEqual(['шт', 'с/л', 'ч/л', 'гр', 'кг', 'щип', 'мл', 'л']);
        expect(DEFAULT_RECIPE_UNIT).toBe('шт');
    });
});

describe('ingredient quantity input', () => {
    it.each([
        ['2', 2], ['1,5', 1.5], ['1.5', 1.5], ['0.25', 0.25], ['0,5', 0.5], [' 3 ', 3], ['\t10\n', 10],
        ['007', 7], ['250', 250], ['0,001', 0.001], ['99999', 99999], ['12,25', 12.25], [' 123,5 ', 123.5],
        // A separator at either end is accepted: ".5" and ",5" mean 0.5, "5." and "5," mean 5.
        ['.5', 0.5], [',5', 0.5], ['5.', 5], ['5,', 5]
    ])('parses %j as %j', (input, expected) => {
        expect(parseIngredientQuantity(input)).toBe(expected);
    });
    it.each([
        '', '   ', '0', '0,0', '0.', ',0', '-1', '-0,5', '+2', 'abc', '2 шт', '1 000', '1,2,3', '1.2.3', '1,2.3',
        '.', ',', '1e3', '1E3', '0x10', 'Infinity', '-Infinity', 'NaN', '١٢', '１２', '9'.repeat(400),
        // At most five characters after trimming surrounding whitespace.
        '123456', '0,0001', '1234,5', '100000'
    ])('rejects %j', input => {
        expect(parseIngredientQuantity(input)).toBeNull();
    });
});

describe('stored ingredient amount', () => {
    it.each([
        ['2', 2], ['1,5', 1.5], [' 0.25 ', 0.25], ['.5', 0.5], ['5,', 5],
        // No length cap: stored quantities longer than the typing limit still parse.
        ['123456', 123456], ['0,0001', 0.0001], ['1234,5', 1234.5], ['100000', 100000]
    ])('parses %j as %j', (input, expected) => {
        expect(parseIngredientAmount(input)).toBe(expected);
    });
    it.each(['', '   ', '0', '0,0', '-1', '+2', 'abc', '1 000', '1,2,3', '.', '1e3', 'Infinity', 'NaN', '１２', '9'.repeat(400)])(
        'rejects %j', input => {
            expect(parseIngredientAmount(input)).toBeNull();
        });
});

describe('ingredient row to draft selection', () => {
    const stored = { id: ingredientId, name: 'Мука' };
    it.each([
        ['an unchanged stored row by id', { name: 'Мука', quantity: 0.5, unit: 'кг' }, stored, { id: ingredientId, quantity: 0.5, unit: 'кг' }],
        ['a stored row with only surrounding whitespace added by id', { name: '  Мука ', quantity: 2, unit: 'ч\\л' }, stored, { id: ingredientId, quantity: 2, unit: 'ч\\л' }],
        ['a renamed stored row by its new name', { name: 'Мука ржаная', quantity: 1, unit: 'гр' }, stored, { name: 'Мука ржаная', quantity: 1, unit: 'гр' }],
        ['a stored row whose letter case changed by its new name', { name: 'мука', quantity: 1, unit: 'гр' }, stored, { name: 'мука', quantity: 1, unit: 'гр' }],
        ['a new row by name', { name: 'Корица', quantity: 1, unit: 'шт' }, undefined, { name: 'Корица', quantity: 1, unit: 'шт' }],
        ['a new row without a stored ingredient by name', { name: 'Корица', quantity: 1, unit: 'шт' }, null, { name: 'Корица', quantity: 1, unit: 'шт' }]
    ])('sends %s', (_label, row, original, expected) => {
        expect(toIngredientSelection(row, original)).toEqual(expected);
    });
    it('produces selections that save the renamed name through the draft schema', () => {
        const ingredients = [toIngredientSelection({ name: ' Мука ржаная ', quantity: 1, unit: 'гр' }, stored)];
        expect(recipeDraftSchema.parse(draft({ ingredients })).ingredients).toEqual([{ name: 'Мука ржаная', quantity: 1, unit: 'гр' }]);
    });
});
