import { describe, expect, it } from 'vitest';
import { formatIngredientAmount } from '../src/components/recipes/formatIngredientAmount';

// UI-009: "<quantity> <unit>" in Russian number format without trailing zeros.
describe('formatIngredientAmount', () => {
    it.each([
        [250, 'гр', '250 гр'],
        [1, 'шт', '1 шт'],
        [1.0, 'с/л', '1 с/л'],
        [1.5, 'кг', '1,5 кг'],
        [0.5, 'шт', '0,5 шт'],
        [0.125, 'л', '0,125 л'],
        [1234.5, 'гр', '1234,5 гр'],
        [0.0004, 'г', '0,0004 г'],
        [0.3333, 'л', '0,3333 л'],
        [1.9996, 'кг', '1,9996 кг']
    ])('formats %s %s as "%s"', (quantity, unit, expected) => {
        expect(formatIngredientAmount(quantity, unit)).toBe(expected);
    });
    it('shows only the quantity when the unit is empty', () => {
        expect(formatIngredientAmount(2, '')).toBe('2');
    });
    it('keeps the unit exactly as stored', () => {
        expect(formatIngredientAmount(3, 'Ст. Л.')).toBe('3 Ст. Л.');
    });
});
