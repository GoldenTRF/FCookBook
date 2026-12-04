import { describe, expect, it } from 'vitest';
import { ingredientNameSchema, recipeDraftSchema, utf8ByteLength } from '../src/lib/recipe-rules';
import { categories, ingredientId, makeDraft } from './recipeFixtures';

describe('recipe domain contracts', () => {
    it.each([['', 0], ['a', 1], ['Я', 2], ['🍰', 4], ['a Я🍰', 8]])('counts UTF-8 bytes of %j', (value, bytes) => {
        expect(utf8ByteLength(value)).toBe(bytes);
    });
    it('normalizes surrounding whitespace while preserving internal whitespace and link order', () => {
        expect(recipeDraftSchema.parse(makeDraft({ title: '  Пирог  яблочный \n', description: ' \n', links: [
            { url: ' https://example.test/2 ', label: '  Второй  рецепт ' },
            { url: 'http://example.test/1', label: '  ' }
        ] }))).toEqual(makeDraft({ title: 'Пирог  яблочный', description: '', links: [
            { url: 'https://example.test/2', label: 'Второй  рецепт' }, { url: 'http://example.test/1', label: '' }
        ] }));
    });
    it.each(['a'.repeat(100), 'Я'.repeat(50), '🍰'.repeat(25)])('accepts a title at the byte boundary %j', title => {
        expect(recipeDraftSchema.parse(makeDraft({ title })).title).toBe(title);
    });
    it.each(['a'.repeat(101), 'Я'.repeat(50) + 'a', '🍰'.repeat(25) + 'a', '', ' \n '])('rejects an oversized or blank title %j', title => {
        expect(recipeDraftSchema.safeParse(makeDraft({ title })).success).toBe(false);
    });
    it.each(['', 'a'.repeat(300), 'Я'.repeat(150), '🍰'.repeat(75)])('accepts optional description at byte boundary %j', description => {
        expect(recipeDraftSchema.parse(makeDraft({ description })).description).toBe(description);
    });
    it.each(['a'.repeat(301), 'Я'.repeat(150) + 'a', '🍰'.repeat(75) + 'a'])('rejects description overflow %j', description => {
        expect(recipeDraftSchema.safeParse(makeDraft({ description })).success).toBe(false);
    });
    it('accepts all fixed categories and multiple unique selected ingredients without an arbitrary cap', () => {
        const draft = makeDraft({ category_ids: categories.map(c => c.id), ingredient_ids: Array.from({ length: 120 }, (_, i) => `20000000-0000-4000-8000-${String(i).padStart(12, '0')}`), links: Array.from({ length: 120 }, (_, i) => ({ url: `https://example.test/${i}`, label: '' })) });
        expect(recipeDraftSchema.parse(draft)).toEqual(draft);
    });
    it.each([
        { category_ids: [] }, { ingredient_ids: [] }, { category_ids: ['dessert', 'dessert'] },
        { ingredient_ids: [ingredientId, ingredientId] }, { category_ids: ['unknown'] }, { ingredient_ids: ['not-a-uuid'] }
    ])('rejects invalid memberships %j', overrides => {
        expect(recipeDraftSchema.safeParse(makeDraft(overrides)).success).toBe(false);
    });
    it.each(['a'.repeat(30), 'Я'.repeat(15), '🍰'.repeat(7) + 'ab'])('accepts ingredient byte boundary %j', name => {
        expect(ingredientNameSchema.parse(` ${name} `)).toBe(name);
    });
    it.each(['', ' \n ', 'a'.repeat(31), 'Я'.repeat(15) + 'a', '🍰'.repeat(8)])('rejects invalid ingredient %j', name => {
        expect(ingredientNameSchema.safeParse(name).success).toBe(false);
    });
    it.each(['https://example.test', 'http://example.test/🍰', 'https://example.test/' + '🍰'.repeat(2027)])('accepts absolute web URLs including 2048 Unicode characters %j', url => {
        expect(recipeDraftSchema.parse(makeDraft({ links: [{ url, label: '' }] })).links).toEqual([{ url, label: '' }]);
    });
    it.each(['javascript:alert(1)', 'data:text/html,<script>', '//example.test', '/relative', 'https://', '', 'https://example.test/' + 'a'.repeat(2028)])('rejects unsafe, malformed or overlong URL %j', url => {
        expect(recipeDraftSchema.safeParse(makeDraft({ links: [{ url, label: '' }] })).success).toBe(false);
    });
    it.each(['', 'Я'.repeat(50), '🍰'.repeat(25)])('accepts optional link label at byte boundary %j', label => {
        expect(recipeDraftSchema.parse(makeDraft({ links: [{ url: 'https://example.test', label }] })).links[0].label).toBe(label);
    });
    it.each(['a'.repeat(101), 'Я'.repeat(50) + 'a', '🍰'.repeat(26)])('rejects oversized link label %j', label => {
        expect(recipeDraftSchema.safeParse(makeDraft({ links: [{ url: 'https://example.test', label }] })).success).toBe(false);
    });
});
