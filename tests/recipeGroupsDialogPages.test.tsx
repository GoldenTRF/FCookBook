import { screen, waitFor, within } from '@testing-library/react';
import { closeFilters, filterChips, filterOptionName, openFilterSection } from './listFiltersTestUtils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroupSummary } from '../src/types/recipes';
import { listFilterKey } from '../src/lib/recipe-list-filter-storage';
import { makeProfile } from './authFixtures';
import { availableGroupEntries, categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// Spec: docs/ui-specs/recipe-groups-dialog.md (frozen) UI-034 … UI-036: what the page that opened the «Группы рецепта»
// dialog shows after a successful save, without reload. Flows run through the real application routes; the recipe
// service is the mocked boundary.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn().mockResolvedValue(null) }));
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeSavedReadError: fixtures.MockRecipeSavedReadError, RecipePhotoSaveError: fixtures.MockRecipePhotoSaveError,
        RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError, RecipeGroupUnavailableError: fixtures.MockRecipeGroupUnavailableError,
        RecipeGroupFullError: fixtures.MockRecipeGroupFullError, RecipeUnavailableError: fixtures.MockRecipeUnavailableError,
        RecipeGroupLimitError: fixtures.MockRecipeGroupLimitError,
        recipeService: {
            listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
            updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), setRecipeReaction: vi.fn(),
            getGroup: vi.fn(), listGroupEntries: vi.fn(), removeUnavailableGroupRecipe: vi.fn(), renameGroup: vi.fn(), deleteGroup: vi.fn(),
            listGroupSummaries: vi.fn(), listRecipeGroupIds: vi.fn(), setRecipeGroups: vi.fn(), createGroup: vi.fn()
        }
    };
});
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const dacha: RecipeGroupSummary = { id: 'group-dacha', name: 'Дачное', recipe_count: 3, color: 2 };
const holiday: RecipeGroupSummary = { id: 'group-holiday', name: 'На праздник', recipe_count: 1, color: 4 };
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const main = () => within(screen.getByRole('main', { hidden: true }));

/** Opens «Группы…» from the given ⋯, toggles the named groups and saves; resolves once the dialog is gone. */
async function saveGroups(user: User, trigger: HTMLElement, toggle: string[]) {
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Группы…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
    for (const name of toggle) await user.click(await within(dialog).findByRole('checkbox', { name }));
    await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Группы рецепта' })).toBeNull());
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([dacha, holiday].map(({ id, name }) => ({ id, name })));
    service.listGroupSummaries.mockResolvedValue([dacha, holiday]);
    service.listRecipeGroupIds.mockResolvedValue([]);
    service.setRecipeGroups.mockResolvedValue(undefined);
    service.getGroup.mockResolvedValue(dacha);
    service.listGroupEntries.mockResolvedValue([]);
});

describe('recipe page (UI-035)', () => {
    const groupChips = () => {
        const label = screen.queryByText('Группы · видны только вам');
        return label ? within(label.nextElementSibling as HTMLElement).getAllByRole('listitem').map(item => item.textContent) : [];
    };
    it('UI-035 the own recipe shows the saved groups as chips without reload, and the edit form starts from them', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('heading', { level: 1, name: 'Пирог' });
        expect(groupChips()).toEqual([]);
        await saveGroups(user, screen.getByRole('button', { name: 'Действия с рецептом' }), ['Дачное 3/50']);
        expect(groupChips()).toEqual(['Дачное']);
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
        await user.click(screen.getByRole('button', { name: 'Действия с рецептом' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Изменить' }));
        // create-recipe-wizard-edit UI-001: the edit wizard's groups field «Положить в группу» starts from the saved group.
        await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' });
        expect(await screen.findByRole('button', { name: /^Положить в группу: .*Дачное.*, выбрано: 1$/ })).toBeTruthy();
    });
    it('UI-035 removing the last group removes the chips', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ groups: [{ id: dacha.id, name: dacha.name }] }));
        service.listRecipeGroupIds.mockResolvedValue([dacha.id]);
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('heading', { level: 1, name: 'Пирог' });
        expect(groupChips()).toEqual(['Дачное']);
        await saveGroups(user, screen.getByRole('button', { name: 'Действия с рецептом' }), ['Дачное 3/50']);
        expect(groupChips()).toEqual([]);
    });
    it('UI-035 another user\'s recipe shows no group chips after a save', async () => {
        open(`/recipes/${recipeId}`, memberAuth({ profile: makeProfile({ id: 'member-2' }) })); const user = userEvent.setup();
        await screen.findByRole('heading', { level: 1, name: 'Пирог' });
        await saveGroups(user, screen.getByRole('button', { name: 'Действия с рецептом' }), ['Дачное 3/50']);
        expect(service.setRecipeGroups).toHaveBeenCalledExactlyOnceWith(recipeId, [dacha.id]);
        expect(groupChips()).toEqual([]);
        expect(main().getByRole('heading', { level: 1, name: 'Пирог' })).toBeTruthy();
    });
});

describe('group page (UI-034, UI-035)', () => {
    const [a, b, c] = ['A', 'B', 'C'].map((title, index) => makeRecipe({ id: `recipe-${title.toLowerCase()}`, title, created_at: `2026-12-0${3 - index}T10:00:00Z` }));
    const cardTitles = () => main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    const cardActions = (title: string) => screen.getByRole('button', { name: `Действия: ${title}` });
    async function openGroup(recipes = [a, b, c]) {
        service.listGroupEntries.mockResolvedValue(availableGroupEntries(recipes));
        service.listRecipeGroupIds.mockResolvedValue([dacha.id]);
        open(`/groups/${dacha.id}`); const user = userEvent.setup();
        await main().findByRole('link', { name: recipes[0].title });
        return user;
    }
    it('UI-034 a card removed from the current group leaves the page, the count drops and the next card ⋯ takes focus', async () => {
        const user = await openGroup();
        expect(main().getByText('3 рецепта')).toBeTruthy();
        await saveGroups(user, cardActions('B'), ['Дачное 3/50']);
        expect(service.setRecipeGroups).toHaveBeenCalledExactlyOnceWith(b.id, []);
        expect(cardTitles()).toEqual(['A', 'C']);
        expect(main().getByText('2 рецепта')).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(cardActions('C')));
        expect(service.listGroupEntries).toHaveBeenCalledTimes(1);
    });
    it('UI-034 the last card hands focus to the previous card ⋯', async () => {
        const user = await openGroup();
        await saveGroups(user, cardActions('C'), ['Дачное 3/50']);
        expect(cardTitles()).toEqual(['A', 'B']);
        await waitFor(() => expect(document.activeElement).toBe(cardActions('B')));
    });
    it('UI-034 the only card leaves the empty group state with focus on the group h1', async () => {
        const user = await openGroup([a]);
        await saveGroups(user, cardActions('A'), ['Дачное 3/50']);
        expect(await main().findByRole('heading', { level: 2, name: 'В группе пока нет рецептов' })).toBeTruthy();
        expect(main().getByText('0 рецептов')).toBeTruthy();
        await waitFor(() => expect(document.activeElement?.tagName).toBe('H1'));
        expect(document.activeElement?.textContent).toContain('Дачное');
    });
    it('UI-034 UI-003 a save that keeps the recipe in the group changes nothing on the page and returns focus to its ⋯', async () => {
        const user = await openGroup();
        await saveGroups(user, cardActions('B'), ['На праздник 1/50']);
        expect(service.setRecipeGroups).toHaveBeenCalledExactlyOnceWith(b.id, [dacha.id, holiday.id]);
        expect(cardTitles()).toEqual(['A', 'B', 'C']);
        expect(main().getByText('3 рецепта')).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(cardActions('B')));
    });
    it('UI-035 the recipe page under the group stays open after leaving the group; the group page no longer lists it', async () => {
        service.listGroupEntries.mockResolvedValue(availableGroupEntries([a, b, c]));
        service.listRecipeGroupIds.mockResolvedValue([dacha.id]);
        service.getRecipe.mockResolvedValue(b);
        open(`/groups/${dacha.id}/${b.id}`); const user = userEvent.setup();
        await screen.findByRole('heading', { level: 1, name: 'B' });
        await saveGroups(user, screen.getByRole('button', { name: 'Действия с рецептом' }), ['Дачное 3/50']);
        expect(screen.getByRole('heading', { level: 1, name: 'B' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(`/groups/${dacha.id}/${b.id}`);
        await user.click(main().getByRole('link', { name: 'Дачное' }));
        await main().findByRole('link', { name: 'A' });
        expect(cardTitles()).toEqual(['A', 'C']);
        expect(main().getByText('2 рецепта')).toBeTruthy();
    });
});

describe('«Мои рецепты» (UI-036)', () => {
    const filterOptions = async (user: User) => {
        const dialog = await openFilterSection(user, 'Группы');
        const options = within(dialog).getAllByRole('checkbox').map(option => ({
            name: filterOptionName(option), count: document.getElementById(option.getAttribute('aria-describedby') ?? '')?.textContent
        }));
        await closeFilters(user);
        return options;
    };
    it('UI-036 a recipe removed from the selected filter group leaves the filtered list; the counts follow, without a re-read', async () => {
        localStorage.setItem(listFilterKey('my-recipes-groups', 'member-1'), JSON.stringify([dacha.id]));
        const pie = makeMyRecipe({ group_ids: [dacha.id] });
        const soup = makeMyRecipe({ id: 'recipe-soup', title: 'Суп', group_ids: [dacha.id] });
        service.listRecipesByCreator.mockResolvedValue([pie, soup]);
        service.listRecipeGroupIds.mockResolvedValue([dacha.id]);
        open('/my-recipes'); const user = userEvent.setup();
        await main().findByRole('link', { name: 'Пирог' });
        expect(filterChips('Группы')).toHaveLength(1);
        await saveGroups(user, screen.getByRole('button', { name: 'Действия: Пирог' }), ['Дачное 3/50', 'На праздник 1/50']);
        expect(main().queryByRole('link', { name: 'Пирог' })).toBeNull();
        expect(main().getByRole('link', { name: 'Суп' })).toBeTruthy();
        expect(await filterOptions(user)).toEqual([{ name: 'Дачное', count: '1 рецепт' }, { name: 'На праздник', count: '1 рецепт' }]);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
    it('UI-036 a group created and checked in the dialog appears in the filter with its count', async () => {
        service.createGroup.mockResolvedValue({ id: 'group-soups', name: 'Супы', recipe_count: 0, color: 7 });
        open('/my-recipes'); const user = userEvent.setup();
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(screen.getByRole('button', { name: 'Действия: Пирог' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Группы…' }));
        const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
        await user.click(await within(dialog).findByRole('button', { name: 'Новая группа' }));
        await user.type(await screen.findByRole('textbox', { name: 'Название группы' }), 'Супы{Enter}');
        await within(dialog).findByRole('checkbox', { name: 'Супы 0/50' });
        service.listGroups.mockResolvedValue([dacha, holiday, { id: 'group-soups', name: 'Супы' }].map(({ id, name }) => ({ id, name })));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Группы рецепта' })).toBeNull());
        await waitFor(() => expect(service.listGroups).toHaveBeenCalledTimes(2));
        await waitFor(async () => expect(await filterOptions(user)).toContainEqual({ name: 'Супы', count: '1 рецепт' }));
    });
    it('recipe-filters-panel UI-008 the selected group chip stays while the groups re-read after a new group is pending', async () => {
        localStorage.setItem(listFilterKey('my-recipes-groups', 'member-1'), JSON.stringify([dacha.id]));
        service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ group_ids: [dacha.id] })]);
        service.listRecipeGroupIds.mockResolvedValue([dacha.id]);
        service.createGroup.mockResolvedValue({ id: 'group-soups', name: 'Супы', recipe_count: 0, color: 7 });
        open('/my-recipes'); const user = userEvent.setup();
        await main().findByRole('link', { name: 'Пирог' });
        expect(filterChips('Группы').map(chip => chip.getAttribute('aria-label') ?? chip.textContent)).toHaveLength(1);
        let settle: (groups: { id: string; name: string }[]) => void = () => undefined;
        service.listGroups.mockReturnValue(new Promise(resolve => { settle = resolve; }));
        await user.click(screen.getByRole('button', { name: 'Действия: Пирог' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Группы…' }));
        const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
        await user.click(await within(dialog).findByRole('button', { name: 'Новая группа' }));
        await user.type(await screen.findByRole('textbox', { name: 'Название группы' }), 'Супы{Enter}');
        await within(dialog).findByRole('checkbox', { name: 'Супы 0/50' });
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Группы рецепта' })).toBeNull());
        await waitFor(() => expect(service.listGroups).toHaveBeenCalledTimes(2));
        expect(main().getByRole('button', { name: 'Убрать фильтр «Дачное»', hidden: true })).toBeTruthy();
        expect(main().getByRole('link', { name: 'Пирог' })).toBeTruthy();
        settle([dacha, holiday, { id: 'group-soups', name: 'Супы' }].map(({ id, name }) => ({ id, name })));
        expect(await main().findByRole('button', { name: 'Убрать фильтр «Дачное»', hidden: true })).toBeTruthy();
    });
});
