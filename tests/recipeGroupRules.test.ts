// ADR 0014, amendment "group management": the browser copy of the database group name rules (GM-05).
import { describe, expect, it } from 'vitest';
import { RECIPE_GROUP_LIMIT, RECIPE_GROUP_NAME_MAX, recipeGroupNameError } from '../src/lib/recipe-group-rules';

const groups = [{ id: 'g1', name: 'Любимые' }, { id: 'g2', name: 'Попробую' }];

describe('recipe group name rules', () => {
    it('matches the database limits', () => {
        expect(RECIPE_GROUP_LIMIT).toBe(20);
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
