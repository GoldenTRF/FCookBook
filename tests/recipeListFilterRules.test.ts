import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filterBySelectedIds, keepKnownIds } from '../src/lib/recipe-list-filter-rules';
import { listFilterKey, readSelectedIds, writeSelectedIds } from '../src/lib/recipe-list-filter-storage';

// List filters of My Recipes and All Recipes: groups (issue #91, my-recipes-groups-filter UI-010, UI-013) and
// categories (issue #93 AC-2, AC-6).
const week = 'group-week';
const favourite = 'group-favourite';
const guests = 'group-guests';
const pie = { id: 'pie', group_ids: [week, favourite], categories: [{ id: 'dessert' }] };
const soup = { id: 'soup', group_ids: [], categories: [{ id: 'first-course' }, { id: 'side-dish' }] };
const rice = { id: 'rice', group_ids: [guests], categories: [{ id: 'main-course' }, { id: 'baking' }] };
const tea = { id: 'tea', group_ids: [favourite], categories: [{ id: 'drink' }, { id: 'dessert' }] };
const recipes = [pie, soup, rice, tea];
const groupsOf = (recipe: typeof pie) => recipe.group_ids;
const categoriesOf = (recipe: typeof pie) => recipe.categories.map(({ id }) => id);

describe('filterBySelectedIds', () => {
    it('returns every item in original order when nothing is selected', () => {
        expect(filterBySelectedIds(recipes, [], groupsOf)).toEqual([pie, soup, rice, tea]);
        expect(filterBySelectedIds(recipes, [], categoriesOf)).toEqual([pie, soup, rice, tea]);
    });
    it('keeps items with at least one selected ID, in original order, each once', () => {
        expect(filterBySelectedIds(recipes, [favourite, week], groupsOf)).toEqual([pie, tea]);
        expect(filterBySelectedIds(recipes, [guests, favourite], groupsOf)).toEqual([pie, rice, tea]);
        expect(filterBySelectedIds(recipes, ['drink', 'dessert'], categoriesOf)).toEqual([pie, tea]);
        expect(filterBySelectedIds(recipes, ['baking', 'side-dish'], categoriesOf)).toEqual([soup, rice]);
    });
    it('combines two filters with AND when applied one after the other', () => {
        const byCategory = filterBySelectedIds(recipes, ['dessert', 'main-course'], categoriesOf);
        expect(filterBySelectedIds(byCategory, [favourite], groupsOf)).toEqual([pie, tea]);
        expect(filterBySelectedIds(byCategory, [guests], groupsOf)).toEqual([rice]);
        expect(filterBySelectedIds(filterBySelectedIds(recipes, ['side-dish'], categoriesOf), [favourite], groupsOf)).toEqual([]);
    });
    it('returns nothing when no item has a selected ID', () => {
        expect(filterBySelectedIds(recipes, ['group-unknown'], groupsOf)).toEqual([]);
        expect(filterBySelectedIds([], [week], groupsOf)).toEqual([]);
    });
    it('ignores repeated selected IDs', () => {
        expect(filterBySelectedIds(recipes, [week, week], groupsOf)).toEqual([pie]);
    });
    it('does not mutate its inputs', () => {
        const list = [...recipes]; const selected = [favourite];
        filterBySelectedIds(list, selected, groupsOf);
        expect(list).toEqual(recipes);
        expect(selected).toEqual([favourite]);
    });
});

describe('keepKnownIds', () => {
    const groups = [{ id: week, name: 'На неделю' }, { id: favourite, name: 'Любимые' }];
    it('keeps only IDs of the current options, in the given order, once', () => {
        expect(keepKnownIds([favourite, 'deleted', week, favourite], groups)).toEqual([favourite, week]);
    });
    it('returns an empty list when nothing is known', () => {
        expect(keepKnownIds(['deleted'], groups)).toEqual([]);
        expect(keepKnownIds([week], [])).toEqual([]);
        expect(keepKnownIds([], groups)).toEqual([]);
    });
});

describe('persisted list filter selection', () => {
    const profileId = 'profile-1';
    const key = 'fcookbook:my-recipes-groups:profile-1';
    beforeEach(() => localStorage.clear());
    afterEach(() => vi.restoreAllMocks());

    it('uses one key per filter and user and keeps the existing groups key', () => {
        expect(listFilterKey('my-recipes-groups', profileId)).toBe(key);
        expect(listFilterKey('my-recipes-categories', profileId)).toBe('fcookbook:my-recipes-categories:profile-1');
        expect(listFilterKey('all-recipes-categories', profileId)).toBe('fcookbook:all-recipes-categories:profile-1');
        expect(listFilterKey('my-recipes-groups', 'profile-2')).not.toBe(key);
    });
    it('reads back what was written for the same filter and user only', () => {
        writeSelectedIds('my-recipes-groups', profileId, [favourite, week]);
        expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual([favourite, week]);
        expect(readSelectedIds('my-recipes-groups', profileId)).toEqual([favourite, week]);
        expect(readSelectedIds('my-recipes-groups', 'profile-2')).toEqual([]);
        expect(readSelectedIds('my-recipes-categories', profileId)).toEqual([]);
    });
    it('keeps the My Recipes and All Recipes category selections apart', () => {
        writeSelectedIds('my-recipes-categories', profileId, ['dessert']);
        writeSelectedIds('all-recipes-categories', profileId, ['drink', 'side-dish']);
        expect(readSelectedIds('my-recipes-categories', profileId)).toEqual(['dessert']);
        expect(readSelectedIds('all-recipes-categories', profileId)).toEqual(['drink', 'side-dish']);
        expect(readSelectedIds('all-recipes-categories', 'profile-2')).toEqual([]);
    });
    it('stores an empty selection as an empty list', () => {
        writeSelectedIds('my-recipes-groups', profileId, [week]);
        writeSelectedIds('my-recipes-groups', profileId, []);
        expect(readSelectedIds('my-recipes-groups', profileId)).toEqual([]);
    });
    it('returns an empty selection when nothing is stored', () => {
        expect(readSelectedIds('my-recipes-groups', profileId)).toEqual([]);
    });
    it.each([
        ['corrupt JSON', '["group-week"'], ['an object', '{"ids":["group-week"]}'], ['a string', '"group-week"'], ['null', 'null']
    ])('returns an empty selection for %s', (_label, raw) => {
        localStorage.setItem(key, raw);
        expect(readSelectedIds('my-recipes-groups', profileId)).toEqual([]);
    });
    it('drops non-string, empty and repeated entries', () => {
        localStorage.setItem(key, JSON.stringify([week, 1, null, '', { id: guests }, week, favourite]));
        expect(readSelectedIds('my-recipes-groups', profileId)).toEqual([week, favourite]);
    });
    it('behaves as an empty selection when storage cannot be read', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
        expect(readSelectedIds('all-recipes-categories', profileId)).toEqual([]);
    });
    it('ignores a failed write', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
        expect(() => writeSelectedIds('my-recipes-categories', profileId, [week])).not.toThrow();
    });
    it('neither reads nor writes without a user', () => {
        localStorage.setItem(listFilterKey('my-recipes-groups', ''), JSON.stringify([week]));
        expect(readSelectedIds('my-recipes-groups', '')).toEqual([]);
        const setItem = vi.spyOn(Storage.prototype, 'setItem');
        writeSelectedIds('my-recipes-groups', '', [week]);
        expect(setItem).not.toHaveBeenCalled();
    });
});
