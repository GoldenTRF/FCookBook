import { describe, expect, it } from 'vitest';
import { formatCookingTime, formatIngredientCount, formatServings } from '../src/components/recipes/recipe-card-format';

// docs/ui-specs/recipe-card-0-5-0.md (issue #138) and recipe-card-0-5-0-v2.md (issue #146): the card meta values.
describe('recipe card value formats', () => {
    it.each([[20, '20 мин'], [59, '59 мин'], [60, '1 ч'], [90, '1 ч 30 мин'], [120, '2 ч'], [125, '2 ч 5 мин']])(
        'UI-037 shows %i minutes as «%s»', (minutes, text) => {
            expect(formatCookingTime(minutes)).toBe(text);
        });
    it.each([[1, '1 порция'], [2, '2 порции'], [4, '4 порции'], [5, '5 порций'], [11, '11 порций'], [12, '12 порций'],
        [14, '14 порций'], [21, '21 порция'], [22, '22 порции'], [25, '25 порций']])('UI-038 shows %i servings as «%s»', (count, text) => {
        expect(formatServings(count)).toBe(text);
    });
    it.each([[1, '1 ингредиент'], [2, '2 ингредиента'], [5, '5 ингредиентов'], [11, '11 ингредиентов'], [12, '12 ингредиентов'],
        [21, '21 ингредиент'], [23, '23 ингредиента']])('UI-012 reads %i ingredients as «%s»', (count, text) => {
        expect(formatIngredientCount(count)).toBe(text);
    });
});
