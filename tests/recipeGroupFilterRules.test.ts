import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filterRecipesByGroups, keepKnownGroupIds } from '../src/lib/recipe-group-filter-rules';
import { myRecipesGroupFilterKey, readSelectedGroupIds, writeSelectedGroupIds } from '../src/lib/recipe-group-filter-storage';

const week = 'group-week';
const favourite = 'group-favourite';
const guests = 'group-guests';
const pie = { id: 'pie', group_ids: [week, favourite] };
const soup = { id: 'soup', group_ids: [] };
const rice = { id: 'rice', group_ids: [guests] };
const tea = { id: 'tea', group_ids: [favourite] };
const recipes = [pie, soup, rice, tea];

describe('filterRecipesByGroups', () => {
    it('returns every recipe in original order when nothing is selected', () => {
        expect(filterRecipesByGroups(recipes, [])).toEqual([pie, soup, rice, tea]);
    });
    it('keeps recipes in at least one selected group, in original order, each once', () => {
        expect(filterRecipesByGroups(recipes, [favourite, week])).toEqual([pie, tea]);
        expect(filterRecipesByGroups(recipes, [guests, favourite])).toEqual([pie, rice, tea]);
    });
    it('returns nothing when no recipe is in the selected groups', () => {
        expect(filterRecipesByGroups(recipes, ['group-unknown'])).toEqual([]);
        expect(filterRecipesByGroups([], [week])).toEqual([]);
    });
    it('ignores repeated selected IDs', () => {
        expect(filterRecipesByGroups(recipes, [week, week])).toEqual([pie]);
    });
    it('does not mutate its inputs', () => {
        const list = [...recipes]; const selected = [favourite];
        filterRecipesByGroups(list, selected);
        expect(list).toEqual(recipes);
        expect(selected).toEqual([favourite]);
    });
});

describe('keepKnownGroupIds', () => {
    const groups = [{ id: week, name: 'На неделю' }, { id: favourite, name: 'Любимые' }];
    it('keeps only IDs of the current groups, in the given order, once', () => {
        expect(keepKnownGroupIds([favourite, 'deleted', week, favourite], groups)).toEqual([favourite, week]);
    });
    it('returns an empty list when nothing is known', () => {
        expect(keepKnownGroupIds(['deleted'], groups)).toEqual([]);
        expect(keepKnownGroupIds([week], [])).toEqual([]);
        expect(keepKnownGroupIds([], groups)).toEqual([]);
    });
});

describe('persisted group selection', () => {
    const profileId = 'profile-1';
    const key = 'fcookbook:my-recipes-groups:profile-1';
    beforeEach(() => localStorage.clear());
    afterEach(() => vi.restoreAllMocks());

    it('uses a key per user', () => {
        expect(myRecipesGroupFilterKey(profileId)).toBe(key);
        expect(myRecipesGroupFilterKey('profile-2')).not.toBe(key);
    });
    it('reads back what was written for the same user only', () => {
        writeSelectedGroupIds(profileId, [favourite, week]);
        expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual([favourite, week]);
        expect(readSelectedGroupIds(profileId)).toEqual([favourite, week]);
        expect(readSelectedGroupIds('profile-2')).toEqual([]);
    });
    it('stores an empty selection as an empty list', () => {
        writeSelectedGroupIds(profileId, [week]);
        writeSelectedGroupIds(profileId, []);
        expect(readSelectedGroupIds(profileId)).toEqual([]);
    });
    it('returns an empty selection when nothing is stored', () => {
        expect(readSelectedGroupIds(profileId)).toEqual([]);
    });
    it.each([
        ['corrupt JSON', '["group-week"'], ['an object', '{"ids":["group-week"]}'], ['a string', '"group-week"'], ['null', 'null']
    ])('returns an empty selection for %s', (_label, raw) => {
        localStorage.setItem(key, raw);
        expect(readSelectedGroupIds(profileId)).toEqual([]);
    });
    it('drops non-string, empty and repeated entries', () => {
        localStorage.setItem(key, JSON.stringify([week, 1, null, '', { id: guests }, week, favourite]));
        expect(readSelectedGroupIds(profileId)).toEqual([week, favourite]);
    });
    it('behaves as an empty selection when storage cannot be read', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
        expect(readSelectedGroupIds(profileId)).toEqual([]);
    });
    it('ignores a failed write', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
        expect(() => writeSelectedGroupIds(profileId, [week])).not.toThrow();
    });
    it('neither reads nor writes without a user', () => {
        localStorage.setItem(myRecipesGroupFilterKey(''), JSON.stringify([week]));
        expect(readSelectedGroupIds('')).toEqual([]);
        const setItem = vi.spyOn(Storage.prototype, 'setItem');
        writeSelectedGroupIds('', [week]);
        expect(setItem).not.toHaveBeenCalled();
    });
});
