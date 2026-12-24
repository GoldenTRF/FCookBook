import { describe, expect, it } from 'vitest';
import { recipeIngredientAmount } from '../src/components/recipes/recipe-ingredient-amount';
import { makeIngredient } from './recipeFixtures';

// docs/ui-specs/recipe-page-0-5-0.md UI-026 (with the owner amendment of 2026-12-24: scaled amounts are rounded to at
// most two decimals, trailing zeros dropped) and UI-029 (what the amount column shows).
describe('recipeIngredientAmount', () => {
    it('UI-029 shows an unscaled quantity with its unit as today, emphasised', () => {
        expect(recipeIngredientAmount(makeIngredient({ quantity: 0.125, unit: 'л' }), 6, 6)).toEqual({ text: '0,125 л', emphasis: true });
    });
    it.each([
        [300, 'г', 6, 9, '450 г'],
        [1, 'шт.', 6, 9, '1,5 шт.'],
        [1, 'шт.', 6, 7, '1,17 шт.'],
        [300, 'г', 1, 2, '600 г'],
        [1, 'кг', 3, 1, '0,33 кг'],
        [0.5, 'л', 4, 6, '0,75 л']
    ])('UI-026 scales %s %s from %s to %s servings as «%s»', (quantity, unit, servings, chosen, expected) => {
        expect(recipeIngredientAmount(makeIngredient({ quantity, unit }), chosen, servings)).toEqual({ text: expected, emphasis: true });
    });
    it('UI-026 shows a positive scaled amount that would round to zero as «0,01» with its unit (owner amendment 2026-12-24)', () => {
        expect(recipeIngredientAmount(makeIngredient({ quantity: 0.4, unit: 'г' }), 1, 100)).toEqual({ text: '0,01 г', emphasis: true });
        expect(recipeIngredientAmount(makeIngredient({ quantity: 0.4, unit: null }), 1, 100)).toEqual({ text: '0,01', emphasis: true });
    });
    it('UI-026 UI-029 keeps «по вкусу» unchanged and muted, also over a quantity', () => {
        expect(recipeIngredientAmount(makeIngredient({ quantity: null, unit: null, is_to_taste: true }), 9, 6)).toEqual({ text: 'по вкусу', emphasis: false });
        expect(recipeIngredientAmount(makeIngredient({ quantity: 5, unit: 'г', is_to_taste: true }), 9, 6)).toEqual({ text: 'по вкусу', emphasis: false });
    });
    it('UI-029 shows a unit without quantity alone and muted', () => {
        expect(recipeIngredientAmount(makeIngredient({ quantity: null, unit: 'щепотка' }), 9, 6)).toEqual({ text: 'щепотка', emphasis: false });
    });
    it('UI-026 UI-029 shows nothing without quantity and unit', () => {
        expect(recipeIngredientAmount(makeIngredient({ quantity: null, unit: null }), 9, 6)).toBeNull();
    });
    it('UI-029 shows a quantity without unit as the number alone', () => {
        expect(recipeIngredientAmount(makeIngredient({ quantity: 2, unit: null }), 2, 1)).toEqual({ text: '4', emphasis: true });
    });
});
