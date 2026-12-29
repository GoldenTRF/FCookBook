// ADR 0014, amendment "group management": the browser copy of the database group name rules (GM-05).
import { describe, expect, it } from 'vitest';
import {
    DEFAULT_RECIPE_GROUP_COLOR, isRecipeGroupColor, isRecipeGroupFull, RECIPE_GROUP_LIMIT, RECIPE_GROUP_NAME_MAX, RECIPE_GROUP_RECIPE_LIMIT,
    recipeGroupNameError
} from '../src/lib/recipe-group-rules';
import { RECIPE_GROUP_COLORS } from '../src/types/recipes';

const groups = [{ id: 'g1', name: 'Любимые' }, { id: 'g2', name: 'Попробую' }];

describe('recipe group name rules', () => {
    it('matches the database limits', () => {
        expect(RECIPE_GROUP_LIMIT).toBe(100);
        expect(RECIPE_GROUP_NAME_MAX).toBe(30);
    });
    it.each(['', '   ', '　 \t\n'])('rejects an empty name after trimming: %j', name => {
        expect(recipeGroupNameError(name, groups)).toBe('empty');
    });
    it('accepts 1 and 30 characters after trimming, counting characters rather than UTF-16 units', () => {
        expect(recipeGroupNameError('А', groups)).toBeNull();
        expect(recipeGroupNameError(`  ${'Я'.repeat(30)}  `, groups)).toBeNull();
        expect(recipeGroupNameError('🍰'.repeat(30), groups)).toBeNull();
    });
    it('rejects more than 30 characters', () => {
        expect(recipeGroupNameError('Я'.repeat(31), groups)).toBe('too-long');
        expect(recipeGroupNameError('🍰'.repeat(31), groups)).toBe('too-long');
    });
    it('rejects the name of another group ignoring case and surrounding spaces', () => {
        expect(recipeGroupNameError(' любимые ', groups)).toBe('taken');
        expect(recipeGroupNameError('ПОПРОБУЮ', groups)).toBe('taken');
        expect(recipeGroupNameError('Любимые супы', groups)).toBeNull();
    });
    it('excludes the renamed group itself, so a case-only rename is allowed', () => {
        expect(recipeGroupNameError('ЛЮБИМЫЕ', groups, 'g1')).toBeNull();
        expect(recipeGroupNameError('попробую', groups, 'g1')).toBe('taken');
    });
    it('reports length before a duplicate and works without groups', () => {
        expect(recipeGroupNameError('Супы', [])).toBeNull();
        expect(recipeGroupNameError('   ', [{ id: 'g', name: '' }])).toBe('empty');
    });
});

describe('recipe group colours (#173)', () => {
    it('match the database CHECK 1-8 with yellow 7 as the default', () => {
        expect(RECIPE_GROUP_COLORS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
        expect(DEFAULT_RECIPE_GROUP_COLOR).toBe(7);
    });
    it.each([1, 7, 8])('accepts %j', value => {
        expect(isRecipeGroupColor(value)).toBe(true);
    });
    it.each([0, 9, -1, 2.5, Number.NaN, '7', null, undefined, [7]])('rejects %j', value => {
        expect(isRecipeGroupColor(value)).toBe(false);
    });
});

describe('recipes per group (issue #165)', () => {
    it('matches the database limit of 50 readable recipes per group', () => {
        expect(RECIPE_GROUP_RECIPE_LIMIT).toBe(50);
    });
    it.each([[0, false], [49, false], [50, true], [52, true]])('a group with %i recipes without this recipe is full: %s', (count, full) => {
        expect(isRecipeGroupFull(count, false)).toBe(full);
    });
    it.each([49, 50, 52])('a group with %i recipes that holds this recipe stays selectable', count => {
        expect(isRecipeGroupFull(count, true)).toBe(false);
    });
});
