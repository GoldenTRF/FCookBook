import { act, screen, waitFor, within } from '@testing-library/react';
import { closeFilters, filterChipLabels, filterChips, filterSectionHeaders, filterOption, filtersButton, filtersDialog, findFiltersButton, filterOptionCount, filterOptionDescription, filterOptionName, openFilterSection, queryFiltersButton, tickFilters, toggleFilters } from './listFiltersTestUtils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import type { RecipeGroup } from '../src/types/recipes';
import { listFilterKey } from '../src/lib/recipe-list-filter-storage';
import type { ListFilterName } from '../src/lib/recipe-list-filter-storage';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction } from './recipeActions';
import { saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';

// Issue #48: My Recipes page (owner requirements AC-1..AC-8, no Figma spec). Flows run through the real
// application routes so the registered /my-recipes URLs, the shell and the success toast are covered together.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupNameTakenError: (await import('./recipeFixtures')).MockRecipeGroupNameTakenError,
    RecipeGroupLimitError: (await import('./recipeFixtures')).MockRecipeGroupLimitError,
    RecipeGroupNotFoundError: (await import('./recipeFixtures')).MockRecipeGroupNotFoundError,
    RecipeGroupNameInvalidError: (await import('./recipeFixtures')).MockRecipeGroupNameInvalidError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    deleteRecipe: vi.fn(),
    createFullRecipe: vi.fn(), updateFullRecipe: vi.fn(), listGroupSummaries: vi.fn(), createGroup: vi.fn(), renameGroup: vi.fn(), deleteGroup: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const creatorId = 'creator-7';
const creatorAuth = (isAdmin = false) => memberAuth({
    session: makeSession(creatorId), isAdmin,
    profile: makeProfile({ id: creatorId, role: isAdmin ? 'admin' : 'member' })
});
const mine = makeMyRecipe({ created_by: creatorId });
const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const toast = (message: string) => waitFor(() => expect(screen.getAllByRole('status').some(region => region.textContent === message)).toBe(true));
function open(path = '/my-recipes', auth = creatorAuth()) {
    return renderWithAuth(<AppRoutes />, auth, path);
}
// #195: the create view is the wizard; a valid draft seeded before opening is resumed (UI-063) and saved (UI-010).
function seedValidDraft() {
    saveWizardDraft(creatorId, { ...createInitialWizardState(), title: 'Паста с томатами', categoryIds: ['first-course'],
        ingredients: { kind: 'ungrouped', rows: [{ id: 'r1', name: 'Томаты', quantity: '2', unit: null, isToTaste: false, isOptional: false, note: null }] } },
    'main', new Date());
}
async function resumeAndSave(user: User) {
    await user.click(await screen.findByRole('button', { name: 'Продолжить' }));
    await waitFor(() => expect(screen.getByDisplayValue('Паста с томатами')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
}
const wizardHeading = () => screen.findByRole('heading', { level: 1, name: 'Новый рецепт' });

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([makeRecipe({ id: 'foreign', title: 'Чужой суп', created_by: 'other' })]);
    service.listRecipesByCreator.mockResolvedValue([mine]);
    service.getRecipe.mockResolvedValue(mine);
    service.listCategories.mockResolvedValue(categories);
    service.listGroupSummaries.mockResolvedValue([]);
    service.listGroups.mockResolvedValue([]);
    service.createFullRecipe.mockResolvedValue(mine);
    service.updateFullRecipe.mockResolvedValue(mine);
    service.deleteRecipe.mockResolvedValue(undefined);
});

describe('My Recipes list (issue #48)', () => {
    it('AC-3 lists only the current profile recipes through listRecipesByCreator', async () => {
        open();
        expect(main().getByRole('heading', { level: 1, name: 'Мои рецепты' })).toBeTruthy();
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId);
        expect(service.listRecipes).not.toHaveBeenCalled();
        expect(screen.queryByText('Чужой суп')).toBeNull();
    });
    it('AC-3 shows loading while the list is pending', async () => {
        const pending = deferred<ReturnType<typeof makeMyRecipe>[]>();
        service.listRecipesByCreator.mockReturnValue(pending.promise);
        open();
        expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        await act(async () => pending.resolve([mine]));
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(screen.queryByText('Загрузка рецептов…')).toBeNull();
    });
    it('AC-3 shows a safe error and retries the filtered request', async () => {
        service.listRecipesByCreator.mockRejectedValueOnce(new Error('private backend'));
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private backend');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
        expect(service.listRecipesByCreator).toHaveBeenLastCalledWith(creatorId);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    it('AC-3 reloads for the new profile after an account change and ignores the old response', async () => {
        const old = deferred<ReturnType<typeof makeMyRecipe>[]>();
        service.listRecipesByCreator.mockReturnValueOnce(old.promise).mockResolvedValue([]);
        const { rerenderAuth } = open();
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId));
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        expect(await screen.findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenLastCalledWith('next-user');
        await act(async () => old.resolve([mine]));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
    // Owner decisions 2026-12-10 AC-4: the empty state opens the shell's shared create dialog instead of linking to /new.
    it('AC-4 offers members an add button for the create dialog in the empty state', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(main().getByRole('button', { name: 'Добавить рецепт' }).hasAttribute('aria-haspopup')).toBe(false);
        expect(screen.queryByText('Пока нет рецептов')).toBeNull();
    });
    it('AC-4 offers approved admins an add button that opens the create wizard over the empty state', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open('/my-recipes', creatorAuth(true)); const user = userEvent.setup();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        const add = main().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        add.focus(); await user.keyboard('{Enter}');
        expect(await wizardHeading()).toBeTruthy();
        expect(location()).toBe('/my-recipes');
    });
});

describe('My Recipes detail (issue #48)', () => {
    it('AC-5 links cards to /my-recipes/:id and opens the recipe page', async () => {
        open(); const user = userEvent.setup();
        const card = await main().findByRole('link', { name: /Пирог/ });
        expect(card.getAttribute('href')).toBe(`/my-recipes/${recipeId}`);
        card.focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(location()).toBe(`/my-recipes/${recipeId}`);
    });
    // recipe-page-v2 UI-017, recipe-page UI-012: only Назад leaves the recipe page; Escape does nothing.
    it('AC-5 AC-8 returns via Назад to /my-recipes and restores card focus', async () => {
        open(); const user = userEvent.setup();
        await user.click(await main().findByRole('link', { name: /Пирог/ }));
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await user.click(within(dialog).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('article')).toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: /Пирог/ })));
    });
    // Issue #197: «Изменить» opens the edit wizard prefilled (create-recipe-wizard-edit UI-001, UI-005).
    it('AC-5 opens the edit wizard at /my-recipes/:id/edit', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, dialog, 'Изменить');
        expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' })).value).toBe('Пирог');
        expect(location()).toBe(`/my-recipes/${recipeId}/edit`);
    });
    it('AC-5 refreshes the list, shows "Успешно удалено" and returns to /my-recipes after deletion', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('article', { name: 'Пирог' });
        service.listRecipesByCreator.mockResolvedValue([]);
        await chooseRecipeAction(user, detail, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await toast('Успешно удалено');
        expect(location()).toBe('/my-recipes');
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({ id: recipeId }));
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
});

describe('My Recipes editor (issue #48)', () => {
    // #195 UI-054: a create lands on the new recipe's page with «Рецепт создан» instead of returning to the list.
    it('AC-6 UI-054 creates from /my-recipes/new, refreshes the list once, shows «Рецепт создан» on the new recipe page', async () => {
        const created = makeMyRecipe({ id: 'created', title: 'Паста с томатами', created_by: creatorId });
        service.createFullRecipe.mockResolvedValue(created);
        service.getRecipe.mockResolvedValue(created);
        seedValidDraft();
        open('/my-recipes/new'); const user = userEvent.setup();
        await resumeAndSave(user);
        await toast('Рецепт создан');
        expect(location()).toBe('/my-recipes/created');
        expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull();
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    // recipe-page-v2 UI-019, create-recipe-wizard-edit UI-022: a saved edit returns to the recipe page, not the list.
    it('AC-6 UI-022 saves an edit in the wizard, shows «Изменения сохранены» and returns to /my-recipes/:id', async () => {
        service.updateFullRecipe.mockResolvedValue(mine);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' });
        await waitFor(() => expect(title.value).toBe('Пирог'));
        await user.type(title, '!');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Изменения сохранены');
        expect(service.updateFullRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ title: 'Пирог!' }), expect.anything(), expect.anything());
        expect(location()).toBe(`/my-recipes/${recipeId}`);
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
    });
    // #195: «← Мои рецепты» (UI-009, UI-064) replaces «Отмена» of the old dialog.
    it('AC-6 UI-009 leaves creation back to /my-recipes without saving', async () => {
        open('/my-recipes/new'); const user = userEvent.setup();
        await wizardHeading();
        await user.click(screen.getByRole('button', { name: 'Мои рецепты' }));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull());
        expect(location()).toBe('/my-recipes');
        expect(service.createFullRecipe).not.toHaveBeenCalled();
    });
    // The edit dialog opens only for a loaded recipe (owner, 2026-12-10); a missing one is the page's not-found state.
    it('AC-6 shows a missing recipe at /my-recipes/:id/edit as the page not-found state with Назад to My Recipes', async () => {
        service.getRecipe.mockResolvedValue(null);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        const missing = await screen.findByRole('article', { name: 'Рецепт не найден' });
        expect(within(missing).getByText('Рецепт не найден')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
    });
});

describe('switching between recipe scopes through the sidebar (issue #48 review)', () => {
    const sidebar = () => within(screen.getByRole('navigation', { name: 'Основная навигация' }));
    it('AC-3 replaces the All Recipes list with the own list after clicking «Мои рецепты»', async () => {
        open('/recipes'); const user = userEvent.setup();
        expect(await main().findByRole('link', { name: /Чужой суп/ })).toBeTruthy();
        await user.click(sidebar().getByRole('link', { name: 'Мои рецепты' }));
        expect(location()).toBe('/my-recipes');
        const own = await main().findByRole('link', { name: /Пирог/ });
        expect(own.getAttribute('href')).toBe(`/my-recipes/${recipeId}`);
        expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId);
        expect(main().queryByRole('link', { name: /Чужой суп/ })).toBeNull();
    });
    it('AC-7 replaces the own list with All Recipes after clicking «Все рецепты»', async () => {
        open('/my-recipes'); const user = userEvent.setup();
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        await user.click(sidebar().getByRole('link', { name: 'Все рецепты' }));
        expect(location()).toBe('/recipes');
        const foreign = await main().findByRole('link', { name: /Чужой суп/ });
        expect(foreign.getAttribute('href')).toBe('/recipes/foreign');
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
        expect(main().queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
});

describe('All Recipes stays unscoped (issue #48 AC-7)', () => {
    it('AC-7 loads /recipes through listRecipes with /recipes card links', async () => {
        open('/recipes');
        const card = await main().findByRole('link', { name: /Чужой суп/ });
        expect(card.getAttribute('href')).toBe('/recipes/foreign');
        expect(main().getByRole('heading', { level: 1, name: 'Все рецепты' })).toBeTruthy();
        expect(service.listRecipesByCreator).not.toHaveBeenCalled();
    });
    it('AC-7 shows a missing recipe at /recipes/:id/edit as the page not-found state with Назад to All Recipes', async () => {
        service.getRecipe.mockResolvedValue(null);
        open(`/recipes/${recipeId}/edit`); const user = userEvent.setup();
        const missing = await screen.findByRole('article', { name: 'Рецепт не найден' });
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/recipes'));
        expect(service.listRecipesByCreator).not.toHaveBeenCalled();
    });
});

// Spec: docs/ui-specs/my-recipes-groups-filter.md (frozen, issue #91). jsdom has no layout, so spacing and widths
// (UI-001, UI-002), states and colours (UI-004, UI-015) are asserted as class contracts; pixels need a browser check.
describe('My Recipes groups filter (issue #91)', () => {
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const later: RecipeGroup = { id: 'group-later', name: 'Попробую' };
    const alpha = makeMyRecipe({ id: 'alpha', title: 'Альфа', created_by: creatorId, group_ids: [favourite.id] });
    const beta = makeMyRecipe({ id: 'beta', title: 'Бета', created_by: creatorId, group_ids: [later.id, favourite.id] });
    const gamma = makeMyRecipe({ id: 'gamma', title: 'Гамма', created_by: creatorId, group_ids: [] });
    const store = (ids: string[], profileId = creatorId) => localStorage.setItem(listFilterKey('my-recipes-groups', profileId), JSON.stringify(ids));
    const stored = (profileId = creatorId): unknown => JSON.parse(localStorage.getItem(listFilterKey('my-recipes-groups', profileId)) ?? 'null');
    const trigger = filtersButton;
    const queryTrigger = queryFiltersButton;
    const findTrigger = findFiltersButton;
    // The panel makes the page inert, so the list is read including hidden headings.
    const titles = () => main().queryAllByRole('heading', { level: 2, hidden: true }).map(heading => heading.textContent);
    const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const option = (name: string) => screen.findByRole('option', { name });
    const toggle = (user: User, ...names: string[]) => tickFilters(user, 'Группы', ...names);
    beforeEach(() => {
        service.listRecipesByCreator.mockResolvedValue([alpha, beta, gamma]);
        service.listGroups.mockResolvedValue([favourite, later]);
    });

    it('recipe-filters-panel UI-001 UI-002 UI-003 shows all recipes with no selection, the «Фильтры» button between h1 and grid, no badge', async () => {
        open();
        const button = await findTrigger();
        expect(button.textContent).toBe('Фильтры');
        expect(filterChips('Группы')).toHaveLength(0);
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        const heading = main().getByRole('heading', { level: 1, name: 'Мои рецепты' });
        const firstCard = main().getByRole('link', { name: 'Альфа' });
        expect(precedes(heading, button) && precedes(button, firstCard)).toBe(true);
        expect(classes(heading.closest('section'))).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-4', 'lg:gap-6']));
        // One read each on mount, in parallel (architect data flow).
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
    });
    it('recipe-filters-panel UI-016 UI-025 UI-027 the panel shows «Группы» expanded with counts, then «Тип блюда» collapsed', async () => {
        open(); const user = userEvent.setup();
        await user.click(await findTrigger());
        const dialog = filtersDialog();
        const headers = within(dialog).getAllByRole('button', { expanded: true }).concat(within(dialog).getAllByRole('button', { expanded: false }));
        // recipe-filters-difficulty-time UI-001 supersedes the UI-016 section list.
        expect(headers.map(header => header.textContent)).toEqual(['Группы', 'Тип блюда', 'Сложность', 'Время приготовления']);
        // Issue #89 GC-04: the counts cover the whole listing.
        expect((await filterOption('Любимые')).getAttribute('aria-describedby')).toBeTruthy();
        expect(document.getElementById((await filterOption('Любимые')).getAttribute('aria-describedby') ?? '')?.textContent).toBe('2 рецепта');
    });

    it('UI-008 UI-010 filters by one or more groups (OR, each once, list order), keeping the panel open', async () => {
        open(); const user = userEvent.setup();
        const dialog = await openFilterSection(user, 'Группы');
        // Issue #89 GC-02: the accessible names stay the group names; the counts are descriptions.
        expect(within(dialog).getAllByRole('checkbox')).toEqual(['Любимые', 'Попробую'].map(name => within(dialog).getByRole('checkbox', { name })));
        await toggle(user, 'Любимые');
        expect(titles()).toEqual(['Альфа', 'Бета']);
        await toggle(user, 'Попробую');
        expect(titles()).toEqual(['Альфа', 'Бета']);
        expect(dialog.isConnected).toBe(true);
        expect(filterChips('Группы')).toHaveLength(2);
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect((await filterOption('Любимые')).checked).toBe(true);
        await toggle(user, 'Любимые');
        expect(titles()).toEqual(['Бета']);
        expect(filterChips('Группы')).toHaveLength(1);
        expect((await filterOption('Любимые')).checked).toBe(false);
        await toggle(user, 'Попробую');
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
    });
    // UI-011 as superseded by recipe-list-states UI-001, UI-003, UI-005 (issue #206).
    it('UI-011 shows «Ничего не найдено» without "Добавить рецепт" under the visible dropdown when nothing matches', async () => {
        service.listRecipesByCreator.mockResolvedValue([gamma]);
        open(); const user = userEvent.setup();
        await toggleFilters(user, 'Группы', 'Любимые');
        const noResults = main().getByRole('heading', { level: 2, name: 'Ничего не найдено' });
        expect(main().queryByText('У вас пока нет рецептов')).toBeNull();
        expect(main().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect(precedes(trigger(), noResults)).toBe(true);
        await toggleFilters(user, 'Группы', 'Любимые');
        expect(titles()).toEqual(['Гамма']);
        expect(main().queryByText('Ничего не найдено')).toBeNull();
    });
    // UI-012 as superseded by recipe-list-states UI-009 (issue #206).
    it('UI-012 renders no dropdown with the empty block for an empty list', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(main().getByRole('button', { name: 'Добавить рецепт' })).toBeTruthy();
        expect(queryTrigger()).toBeNull();
    });
    it('UI-012 renders no dropdown while the list loads and shows loading until the groups read settles too', async () => {
        const recipes = deferred<ReturnType<typeof makeMyRecipe>[]>();
        const groups = deferred<RecipeGroup[]>();
        service.listRecipesByCreator.mockReturnValue(recipes.promise);
        service.listGroups.mockReturnValue(groups.promise);
        store([favourite.id]);
        open();
        expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(queryTrigger()).toBeNull();
        await act(async () => recipes.resolve([alpha, beta, gamma]));
        expect(screen.getByText('Загрузка рецептов…')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        expect(titles()).toEqual([]);
        await act(async () => groups.resolve([favourite, later]));
        expect(filterChips('Группы')).toHaveLength(1);
        expect(titles()).toEqual(['Альфа', 'Бета']);
    });
    it('UI-012 renders no dropdown on the list read error and shows it after a successful retry', async () => {
        service.listRecipesByCreator.mockRejectedValueOnce(new Error('private backend'));
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await findTrigger()).toBeTruthy();
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
    });
    it('UI-013 stores each toggle per user and restores the selection on return', async () => {
        const first = open(); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Попробую');
        expect(stored()).toEqual([later.id]);
        await toggle(user, 'Любимые');
        expect(new Set(stored() as string[])).toEqual(new Set([later.id, favourite.id]));
        await toggle(user, 'Попробую');
        expect(stored()).toEqual([favourite.id]);
        first.unmount();
        open(); const again = userEvent.setup();
        await findTrigger();
        expect(filterChips('Группы')).toHaveLength(1);
        expect(titles()).toEqual(['Альфа', 'Бета']);
        await openFilterSection(again, 'Группы');
        expect((await filterOption('Любимые')).checked).toBe(true);
        expect((await filterOption('Попробую')).checked).toBe(false);
    });
    it('UI-013 keeps another user\'s selection independent', async () => {
        store([favourite.id]);
        const { rerenderAuth } = open();
        await findTrigger();
        expect(filterChips('Группы')).toHaveLength(1);
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenLastCalledWith('next-user'));
        await findTrigger();
        expect(filterChips('Группы')).toHaveLength(0);
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(stored()).toEqual([favourite.id]);
        expect(stored('next-user')).toBeNull();
    });
    it('UI-013 drops stored IDs of deleted groups from the count, the filter and the storage', async () => {
        store(['group-deleted', later.id]);
        open();
        await findTrigger();
        expect(filterChips('Группы')).toHaveLength(1);
        expect(titles()).toEqual(['Бета']);
        expect(stored()).toEqual([later.id]);
    });
    it('UI-013 treats a selection of only deleted groups as no selection', async () => {
        store(['group-deleted']);
        open();
        await findTrigger();
        expect(filterChips('Группы')).toHaveLength(0);
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(stored()).toEqual([]);
    });
    it('UI-009 shows the list unfiltered on a groups read error, keeps the stored selection and applies it after retry', async () => {
        service.listGroups.mockRejectedValueOnce(new Error('private groups'));
        store([favourite.id]);
        open(); const user = userEvent.setup();
        await findTrigger();
        expect(filterChips('Группы')).toHaveLength(0);
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(stored()).toEqual([favourite.id]);
        await openFilterSection(user, 'Группы');
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private groups');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect((await filterOption('Любимые')).checked).toBe(true);
        expect(filterChips('Группы')).toHaveLength(1);
        expect(titles()).toEqual(['Альфа', 'Бета']);
        expect(service.listGroups).toHaveBeenCalledTimes(2);
    });
    it('UI-009 shows "Загрузка групп…" in the menu while a groups retry is pending', async () => {
        const retry = deferred<RecipeGroup[]>();
        service.listGroups.mockRejectedValueOnce(new Error('x')).mockReturnValueOnce(retry.promise);
        open(); const user = userEvent.setup();
        await openFilterSection(user, 'Группы');
        await user.click(await screen.findByRole('button', { name: 'Повторить' }));
        expect(await screen.findByText('Загрузка групп…', { selector: '[role="status"]' })).toBeTruthy();
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        await act(async () => retry.resolve([favourite, later]));
        expect(await filterOption('Любимые')).toBeTruthy();
    });
    it('UI-009 shows "Групп пока нет" when the user has no groups', async () => {
        service.listGroups.mockResolvedValue([]);
        open(); const user = userEvent.setup();
        await openFilterSection(user, 'Группы');
        expect(await screen.findByText('Групп пока нет')).toBeTruthy();
        expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    });
    it('UI-008 UI-014 opens the panel from the page read without reading groups again; Escape returns focus', async () => {
        open(); const user = userEvent.setup();
        await openFilterSection(user, 'Группы');
        await filterOption('Любимые');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Фильтры' })).toBeNull());
        expect(document.activeElement).toBe(trigger());
        await user.click(trigger());
        expect(await filterOption('Любимые')).toBeTruthy();
        expect(service.listGroups).toHaveBeenCalledTimes(1);
    });
    it('UI-014 recipe-filters-panel UI-010 UI-024 tabs from the h1 to «Фильтры», ticks by keyboard, and the chip follows the button', async () => {
        open(); const user = userEvent.setup();
        await findTrigger();
        main().getByRole('heading', { level: 1, name: 'Мои рецепты' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(trigger());
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        await user.keyboard('{Enter}');
        const dialog = filtersDialog();
        // Close button, «Группы» header, then its options.
        await user.tab(); await user.tab(); await user.tab();
        expect(document.activeElement).toBe(within(dialog).getByRole('checkbox', { name: 'Попробую' }));
        await user.keyboard(' ');
        expect(titles()).toEqual(['Бета']);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(trigger()));
        await user.tab();
        expect(document.activeElement).toBe(main().getByRole('button', { name: 'Убрать фильтр «Попробую»' }));
    });
    // #197: the edit is the wizard (create-recipe-wizard-edit UI-001); the creator's groups field «Положить в группу»
    // starts from the saved group, and updateFullRecipe returns the stored recipe without it (edit UI-022 notice).
    it('UI-010 drops a recipe from the filtered My Recipes list after an edit removes it from the selected group', async () => {
        const edited = makeMyRecipe({ created_by: creatorId, group_ids: [favourite.id], groups: [favourite] });
        service.listRecipesByCreator.mockResolvedValue([edited]);
        service.listGroupSummaries.mockResolvedValue([{ ...favourite, recipe_count: 1, color: 7 }, { ...later, recipe_count: 0, color: 7 }]);
        service.getRecipe.mockResolvedValue(edited);
        store([favourite.id]);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название' }).value).toBe('Пирог'));
        const groupsField = await screen.findByRole('button', { name: /^Положить в группу: .*Любимые.*, выбрано: 1$/ });
        const ungrouped = makeMyRecipe({ created_by: creatorId, group_ids: [], groups: [] });
        service.listRecipesByCreator.mockResolvedValue([ungrouped]);
        service.getRecipe.mockResolvedValue(ungrouped);
        service.updateFullRecipe.mockResolvedValue(ungrouped);
        await user.click(groupsField);
        // recipe-groups-dialog UI-041: the option carries the «N/50» counter in its name.
        await user.click(await option('Любимые 1/50'));
        await waitFor(() => expect(screen.getByRole('button', { name: 'Положить в группу: Без группы' })).toBeTruthy());
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Изменения сохранены');
        expect(service.updateFullRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ group_ids: [] }), expect.anything(), expect.anything());
        await user.click(within(await screen.findByRole('article', { name: 'Пирог' })).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        // recipe-list-states UI-001: the list still has a recipe, so the filter leaves No results (issue #206).
        expect(await main().findByRole('heading', { level: 2, name: 'Ничего не найдено' })).toBeTruthy();
        expect(filterChips('Группы')).toHaveLength(1);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('UI-016 renders no groups dropdown and reads no groups on All Recipes', async () => {
        store([favourite.id]);
        open('/recipes');
        expect(await main().findByRole('link', { name: /Чужой суп/ })).toBeTruthy();
        // recipe-filters-panel UI-016: no «Группы» section on All Recipes.
        await userEvent.setup().click(await findTrigger());
        expect(within(filtersDialog()).queryByRole('button', { name: /^Группы/ })).toBeNull();
        expect(service.listGroups).not.toHaveBeenCalled();
    });
});

// Issue #93 (owner decisions 2026-12-10, AC-1..AC-6): the "Тип блюда" filter (issue #78 UI-3, formerly "Категории") on All Recipes and My Recipes reuses the
// groups filter (my-recipes-groups-filter UI-003..UI-015). Layout is asserted as class contracts (jsdom has no layout).
describe('Category filter on All Recipes and My Recipes (issue #93)', () => {
    const [salad, sideDish, baking] = [categories[2], categories[3], categories[6]];
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const porridge = makeRecipe({ id: 'porridge', title: 'Каша', categories: [salad] });
    const borscht = makeRecipe({ id: 'borscht', title: 'Борщ', categories: [sideDish, baking] });
    const omelette = makeRecipe({ id: 'omelette', title: 'Омлет', categories: [salad, baking] });
    const minePorridge = makeMyRecipe({ ...porridge, created_by: creatorId, group_ids: [favourite.id] });
    const mineBorscht = makeMyRecipe({ ...borscht, created_by: creatorId, group_ids: [] });
    const mineOmelette = makeMyRecipe({ ...omelette, created_by: creatorId, group_ids: [favourite.id] });
    const triggerName = /^Тип блюда, выбрано: \d+$/;
    const groupsName = /^Группы, выбрано: \d+$/;
    const store = (filter: ListFilterName, ids: string[], profileId = creatorId) => localStorage.setItem(listFilterKey(filter, profileId), JSON.stringify(ids));
    const stored = (filter: ListFilterName, profileId = creatorId): unknown => JSON.parse(localStorage.getItem(listFilterKey(filter, profileId)) ?? 'null');
    const trigger = filtersButton;
    const queryTrigger = queryFiltersButton;
    const findTrigger = findFiltersButton;
    // The panel makes the page inert, so the list is read including hidden headings.
    const titles = () => main().queryAllByRole('heading', { level: 2, hidden: true }).map(heading => heading.textContent);
    const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const toggle = (user: User, list: 'Тип блюда' | 'Группы', ...names: string[]) => tickFilters(user, list, ...names);
    beforeEach(() => {
        service.listRecipes.mockResolvedValue([porridge, borscht, omelette]);
        service.listRecipesByCreator.mockResolvedValue([minePorridge, mineBorscht, mineOmelette]);
        service.listGroups.mockResolvedValue([favourite]);
    });

    it('AC-1 recipe-filters-panel UI-001 UI-016 shows «Фильтры» between h1 and grid on All Recipes, its panel only «Тип блюда»', async () => {
        open('/recipes'); const user = userEvent.setup();
        const button = await findTrigger();
        expect(button.textContent).toBe('Фильтры');
        const heading = main().getByRole('heading', { level: 1, name: 'Все рецепты' });
        expect(precedes(heading, button) && precedes(button, main().getByRole('link', { name: 'Каша' }))).toBe(true);
        expect(classes(heading.closest('section'))).toEqual(expect.arrayContaining(['gap-4', 'lg:gap-6']));
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        await user.click(button);
        expect(within(filtersDialog()).getAllByRole('button', { name: /^(Тип блюда|Группы)/ }).map(header => header.textContent)).toEqual(['Тип блюда']);
        expect(service.listCategories).toHaveBeenCalledTimes(1);
    });
    it('AC-1 AC-2 lists the categories in order and filters All Recipes on each toggle (OR, each once, list order)', async () => {
        open('/recipes'); const user = userEvent.setup();
        const dialog = await openFilterSection(user, 'Тип блюда');
        expect(within(dialog).getAllByRole('checkbox').map(item => item.closest('label')?.textContent)).toEqual(categories.map(({ name }) => name));
        await toggle(user, 'Тип блюда', 'Выпечка');
        expect(titles()).toEqual(['Борщ', 'Омлет']);
        await toggle(user, 'Тип блюда', 'Салат');
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(filterChips('Тип блюда')).toHaveLength(2);
        await toggle(user, 'Тип блюда', 'Выпечка');
        expect(titles()).toEqual(['Каша', 'Омлет']);
        expect(dialog.isConnected).toBe(true);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(trigger()));
        expect(service.listCategories).toHaveBeenCalledTimes(1);
    });
    // AC-5 as superseded by recipe-list-states UI-001, UI-003 (issue #206).
    it('AC-5 shows «Ничего не найдено» without an add button under the visible filter when nothing matches', async () => {
        open('/recipes'); const user = userEvent.setup();
        await findTrigger();
        await toggleFilters(user, 'Тип блюда', 'Десерт');
        const empty = main().getByRole('heading', { level: 2, name: 'Ничего не найдено' });
        expect(main().queryByText('Пока нет рецептов')).toBeNull();
        expect(precedes(trigger(), empty)).toBe(true);
        expect(main().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        await toggleFilters(user, 'Тип блюда', 'Десерт');
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
    });
    // AC-4 as superseded by recipe-list-states UI-009 (issue #206).
    it('AC-4 shows the empty block without the filter for an empty All Recipes list', async () => {
        service.listRecipes.mockResolvedValue([]);
        open('/recipes');
        expect(await main().findByText('Пока нет рецептов')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
    });
    it('AC-4 renders no filter while the list loads and keeps loading until the categories read settles', async () => {
        const recipes = deferred<ReturnType<typeof makeRecipe>[]>();
        const read = deferred<typeof categories>();
        service.listRecipes.mockReturnValue(recipes.promise);
        service.listCategories.mockReturnValue(read.promise);
        store('all-recipes-categories', [salad.id]);
        open('/recipes');
        expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await act(async () => recipes.resolve([porridge, borscht, omelette]));
        expect(screen.getByText('Загрузка рецептов…')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        expect(titles()).toEqual([]);
        await act(async () => read.resolve(categories));
        expect(filterChips('Тип блюда')).toHaveLength(1);
        expect(titles()).toEqual(['Каша', 'Омлет']);
    });
    it('AC-4 renders no filter on the list read error and shows it after a successful retry', async () => {
        service.listRecipes.mockRejectedValueOnce(new Error('private backend'));
        open('/recipes'); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await findTrigger()).toBeTruthy();
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(service.listCategories).toHaveBeenCalledTimes(1);
    });
    it('AC-1 AC-4 keeps the list unfiltered on a categories read error, shows the menu error and applies the stored selection after retry', async () => {
        const retry = deferred<typeof categories>();
        service.listCategories.mockRejectedValueOnce(new Error('private categories')).mockReturnValueOnce(retry.promise);
        store('all-recipes-categories', [sideDish.id]);
        open('/recipes'); const user = userEvent.setup();
        await findTrigger();
        expect(filterChips('Тип блюда')).toHaveLength(0);
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
        await openFilterSection(user, 'Тип блюда');
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private categories');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await screen.findByText('Загрузка типов блюд…', { selector: '[role="status"]' })).toBeTruthy();
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        await act(async () => retry.resolve(categories));
        expect((await filterOption('Гарнир')).checked).toBe(true);
        expect(filterChips('Тип блюда')).toHaveLength(1);
        expect(titles()).toEqual(['Борщ']);
        expect(service.listCategories).toHaveBeenCalledTimes(2);
    });
    it('AC-6 stores the All Recipes selection per user and page, restores it and drops unknown IDs', async () => {
        const first = open('/recipes'); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Тип блюда', 'Гарнир');
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
        expect(stored('my-recipes-categories')).toBeNull();
        first.unmount();
        store('all-recipes-categories', ['deleted-category', sideDish.id]);
        open('/recipes');
        await findTrigger();
        expect(filterChips('Тип блюда')).toHaveLength(1);
        expect(titles()).toEqual(['Борщ']);
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
    });
    it('AC-6 keeps another user\'s and the other page\'s category selection independent', async () => {
        store('all-recipes-categories', [sideDish.id]);
        store('my-recipes-categories', [salad.id, baking.id], 'next-user');
        const { rerenderAuth } = open('/recipes');
        await findTrigger();
        expect(filterChips('Тип блюда')).toHaveLength(1);
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        await waitFor(() => expect(filterChips('Тип блюда')).toHaveLength(0));
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
        expect(stored('all-recipes-categories', 'next-user')).toBeNull();
    });
    // AC-3's one-row look of the two dropdowns is superseded by recipe-filters-panel UI-001 and UI-016.
    it('AC-3 recipe-filters-panel UI-001 UI-016 shows only «Фильтры» after the h1 on My Recipes; its panel lists «Группы», then «Тип блюда»', async () => {
        open(); const user = userEvent.setup();
        const button = await findTrigger();
        expect(main().queryByRole('button', { name: triggerName })).toBeNull();
        expect(main().queryByRole('button', { name: groupsName })).toBeNull();
        expect(precedes(main().getByRole('heading', { level: 1, name: 'Мои рецепты' }), button)).toBe(true);
        expect(precedes(button, main().getByRole('link', { name: 'Каша' }))).toBe(true);
        expect(within(button.parentElement as HTMLElement).getAllByRole('button')).toEqual([button]);
        main().getByRole('heading', { level: 1, name: 'Мои рецепты' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(button);
        await user.click(button);
        const headers = within(filtersDialog()).getAllByRole('button', { name: /^(Тип блюда|Группы)/ });
        expect(headers.map(header => header.textContent)).toEqual(['Группы', 'Тип блюда']);
    });
    it('AC-2 combines categories (OR) and groups with AND on My Recipes', async () => {
        open(); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Тип блюда', 'Выпечка');
        expect(titles()).toEqual(['Борщ', 'Омлет']);
        await toggle(user, 'Группы', 'Любимые');
        expect(titles()).toEqual(['Омлет']);
        await toggle(user, 'Тип блюда', 'Выпечка');
        expect(titles()).toEqual(['Каша', 'Омлет']);
        await toggle(user, 'Тип блюда', 'Гарнир');
        // recipe-list-states UI-001, UI-003 (issue #206): no card is left, the No results block shows.
        expect(titles()).toEqual(['Ничего не найдено']);
        expect(main().queryByText('У вас пока нет рецептов')).toBeNull();
        expect(main().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect(stored('my-recipes-categories')).toEqual([sideDish.id]);
        expect(stored('my-recipes-groups')).toEqual([favourite.id]);
        expect(stored('all-recipes-categories')).toBeNull();
    });
    it('AC-4 keeps My Recipes loading until both the categories and the groups reads settle', async () => {
        const read = deferred<typeof categories>();
        service.listCategories.mockReturnValue(read.promise);
        store('my-recipes-categories', [sideDish.id]);
        open();
        await waitFor(() => expect(service.listGroups).toHaveBeenCalledTimes(1));
        await act(async () => { await Promise.resolve(); });
        expect(screen.getByText('Загрузка рецептов…')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await act(async () => read.resolve(categories));
        expect(filterChips('Тип блюда')).toHaveLength(1);
        expect(titles()).toEqual(['Борщ']);
    });
});

// docs/ui-specs/groups-page.md UI-059..UI-061 (issue #173): group management moved to the «Группы» pages; «Мои рецепты»
// keeps only the «Группы» filter.
describe('«Мои рецепты» without group management (groups-page UI-059..UI-061)', () => {
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const alpha = makeMyRecipe({ id: 'alpha', title: 'Альфа', created_by: creatorId, group_ids: [favourite.id] });
    beforeEach(() => {
        service.listRecipesByCreator.mockResolvedValue([alpha]);
        service.listGroups.mockResolvedValue([favourite]);
    });

    it('UI-059 UI-061 has no «Настроить группы» and no «Мои группы» dialog', async () => {
        open();
        expect(await main().findByRole('link', { name: 'Альфа' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Настроить группы' })).toBeNull();
        expect(screen.queryByRole('dialog', { name: 'Мои группы' })).toBeNull();
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
    });
    // UI-060's equal-width look of the two dropdowns is superseded by recipe-filters-panel UI-001 and UI-008; its tab order stays.
    it('UI-060 recipe-filters-panel UI-008 tabs from «Фильтры» through the chips and «Сбросить» to the cards; the panel lists the group', async () => {
        localStorage.setItem(listFilterKey('my-recipes-groups', creatorId), JSON.stringify([favourite.id]));
        open(); const user = userEvent.setup();
        await main().findByRole('link', { name: 'Альфа' });
        const button = filtersButton();
        const [chip] = filterChips('Группы');
        expect(chip.getAttribute('aria-label')).toBe('Убрать фильтр «Любимые»');
        button.focus();
        await user.tab();
        expect(document.activeElement).toBe(chip);
        await user.tab();
        expect(document.activeElement).toBe(main().getByRole('button', { name: 'Сбросить' }));
        await user.tab();
        expect(document.activeElement).toBe(main().getByRole('link', { name: 'Альфа' }));
        const dialog = await openFilterSection(user, 'Группы');
        expect(within(dialog).getByRole<HTMLInputElement>('checkbox', { name: 'Любимые' }).checked).toBe(true);
    });
});

// docs/requirements.md "Group recipe counts in group selectors (issue #89)" GC-01, GC-02, GC-04 in the My Recipes filter.
describe('group recipe counts in the My Recipes filter (issue #89)', () => {
    const [salad, sideDish] = [categories[2], categories[3]];
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const later: RecipeGroup = { id: 'group-later', name: 'Попробую' };
    const unused: RecipeGroup = { id: 'group-unused', name: 'Пусто' };
    const alpha = makeMyRecipe({ id: 'alpha', title: 'Альфа', created_by: creatorId, categories: [salad], group_ids: [favourite.id] });
    const beta = makeMyRecipe({ id: 'beta', title: 'Бета', created_by: creatorId, categories: [sideDish], group_ids: [later.id, favourite.id] });
    const gamma = makeMyRecipe({ id: 'gamma', title: 'Гамма', created_by: creatorId, categories: [sideDish], group_ids: [] });
    const describedText = filterOptionDescription;
    // UI-027: the visible count follows the name in the «Группы» section of the panel.
    const counts = (dialog: HTMLElement) => within(within(dialog).getByRole('list', { name: 'Группы' })).getAllByRole('checkbox')
        .map(option => filterOptionCount(option)?.textContent);
    async function openGroups(user: User) {
        const dialog = await openFilterSection(user, 'Группы');
        await within(dialog).findAllByRole('checkbox');
        return dialog;
    }
    const closeMenu = closeFilters;
    beforeEach(() => {
        service.listRecipesByCreator.mockResolvedValue([alpha, beta, gamma]);
        service.listGroups.mockResolvedValue([favourite, later, unused]);
    });

    it('GC-01 GC-02 GC-04 counts the listed recipes of each group, 0 for an empty group, without another request', async () => {
        open(); const user = userEvent.setup();
        const dialog = await openGroups(user);
        const options = [favourite, later, unused].map(({ name }) => within(dialog).getByRole('checkbox', { name }));
        expect(within(dialog).getAllByRole('checkbox')).toEqual(options);
        expect(options.map(filterOptionName)).toEqual(['Любимые', 'Попробую', 'Пусто']);
        expect(counts(dialog)).toEqual(['2', '1', '0']);
        expect(options.map(option => describedText(option))).toEqual([['2 рецепта'], ['1 рецепт'], ['0 рецептов']]);
        // recipe-filters-panel UI-027: right after the name, 8 px gap, Inter 12/16 weight 500 muted, aria-hidden.
        for (const option of options) {
            const count = filterOptionCount(option);
            expect(count?.getAttribute('aria-hidden')).toBe('true');
            expect(count?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['ml-2', 'text-xs', 'font-medium', 'text-muted-foreground']));
        }
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
    it('GC-04 ignores the category filter and the group selection', async () => {
        open(); const user = userEvent.setup();
        await toggleFilters(user, 'Тип блюда', salad.name);
        expect(main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(['Альфа']);
        const dialog = await openGroups(user);
        expect(counts(dialog)).toEqual(['2', '1', '0']);
        await user.click(within(dialog).getByRole('checkbox', { name: 'Попробую' }));
        expect(main().queryAllByRole('heading', { level: 2, hidden: true }).map(heading => heading.textContent)).toEqual(['Ничего не найдено']);
        expect(counts(dialog)).toEqual(['2', '1', '0']);
    });
    it('GC-01 shows no count in the category filter options', async () => {
        open(); const user = userEvent.setup();
        const dialog = await openFilterSection(user, 'Тип блюда');
        const list = within(dialog).getByRole('list', { name: 'Тип блюда' });
        const options = within(list).getAllByRole('checkbox');
        expect(options.map(filterOptionName)).toEqual(categories.map(({ name }) => name));
        for (const option of options) {
            expect(option.hasAttribute('aria-describedby')).toBe(false);
            expect(filterOptionCount(option)).toBeNull();
        }
    });
    it('GC-04 follows the re-read of the listing after a created recipe without reading the groups again', async () => {
        // #195: the create lands on the new recipe's page (UI-054); the list re-read under it is checked after «← Мои рецепты».
        const created = makeMyRecipe({ id: 'created', title: 'Паста с томатами', created_by: creatorId, group_ids: [unused.id, favourite.id] });
        service.createFullRecipe.mockResolvedValue(created);
        service.getRecipe.mockResolvedValue(created);
        seedValidDraft();
        open('/my-recipes/new'); const user = userEvent.setup();
        service.listRecipesByCreator.mockResolvedValue([alpha, beta, gamma, created]);
        await resumeAndSave(user);
        await toast('Рецепт создан');
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        await user.click(await screen.findByRole('link', { name: 'Мои рецепты', current: false }));
        expect(await main().findByRole('link', { name: 'Паста с томатами' })).toBeTruthy();
        const dialog = await openGroups(user);
        expect(counts(dialog)).toEqual(['3', '1', '1']);
        expect(describedText(within(dialog).getByRole('checkbox', { name: 'Любимые' }))).toEqual(['3 рецепта']);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        // Only the wizard's own read of its group list (create-recipe-wizard #95 lists), none by the page.
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
    });
    it('GC-04 follows the re-read of the listing after a deleted recipe without reading the groups again', async () => {
        service.getRecipe.mockResolvedValue(beta);
        open(); const user = userEvent.setup();
        expect(counts(await openGroups(user))).toEqual(['2', '1', '0']);
        await closeMenu(user);
        await user.click(main().getByRole('link', { name: 'Бета' }));
        const detail = await screen.findByRole('article', { name: 'Бета' });
        service.listRecipesByCreator.mockResolvedValue([alpha, gamma]);
        await chooseRecipeAction(user, detail, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await toast('Успешно удалено');
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(main().queryByRole('link', { name: 'Бета' })).toBeNull());
        const dialog = await openGroups(user);
        expect(counts(dialog)).toEqual(['1', '0', '0']);
        expect(describedText(within(dialog).getByRole('checkbox', { name: 'Любимые' }))).toEqual(['1 рецепт']);
        expect(describedText(within(dialog).getByRole('checkbox', { name: 'Попробую' }))).toEqual(['0 рецептов']);
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith('beta', expect.objectContaining({ id: 'beta' }));
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
    });
});

// Spec: docs/ui-specs/recipe-list-states.md (frozen, issue #206): one No results block and the Empty blocks on «Все рецепты»
// and «Мои рецепты». Sizes are asserted as class contracts (jsdom has no layout).
describe('No results and Empty states on All Recipes and My Recipes (issue #206)', () => {
    const [salad, dessert] = [categories[2], categories[5]];
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const later: RecipeGroup = { id: 'group-later', name: 'Попробую' };
    const porridge = makeRecipe({ id: 'porridge', title: 'Каша', categories: [salad] });
    const pie = makeRecipe({ id: 'pie', title: 'Пирог', categories: [dessert] });
    const minePorridge = makeMyRecipe({ ...porridge, created_by: creatorId, group_ids: [favourite.id] });
    const minePie = makeMyRecipe({ ...pie, created_by: creatorId, group_ids: [later.id] });
    const store = (filter: ListFilterName, ids: string[]) => localStorage.setItem(listFilterKey(filter, creatorId), JSON.stringify(ids));
    const stored = (filter: ListFilterName): unknown => JSON.parse(localStorage.getItem(listFilterKey(filter, creatorId)) ?? 'null');
    const cards = () => main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const iconOf = (element: Element | null | undefined) => classes(element?.querySelector('svg')).filter(name => name.startsWith('lucide-') && name !== 'lucide-icon').at(-1);
    const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const noResults = () => main().findByRole('heading', { level: 2, name: 'Ничего не найдено' });

    beforeEach(() => {
        service.listRecipes.mockResolvedValue([porridge, pie]);
        service.listRecipesByCreator.mockResolvedValue([minePorridge, minePie]);
        service.listGroups.mockResolvedValue([favourite, later]);
    });

    it('UI-001 UI-002 UI-003 UI-005 shows the No results block under the visible filter on All Recipes, without the empty title or a count', async () => {
        store('all-recipes-categories', ['main-course']);
        open('/recipes');
        const heading = await noResults();
        const block = heading.parentElement;
        expect(iconOf(block)).toBe('lucide-search-x');
        expect(block?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(main().getByText('Нет рецептов по выбранным фильтрам.')).toBeTruthy();
        const reset = main().getByRole('button', { name: 'Сбросить фильтры' });
        expect(classes(reset)).toEqual(expect.arrayContaining(['h-11', 'md:h-10', 'px-4', 'rounded-(--radius-control)']));
        expect(reset.querySelector('svg')).toBeNull();
        expect(main().queryByText('Пока нет рецептов')).toBeNull();
        expect(main().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect(filterChips('Тип блюда')).toHaveLength(1);
        expect(precedes(filtersButton(), heading)).toBe(true);
        expect(main().queryByText(/\d+ рецепт/)).toBeNull();
    });
    it('UI-004 «Сбросить фильтры» empties the «Тип блюда» selection on All Recipes and shows every recipe', async () => {
        store('all-recipes-categories', ['main-course']);
        open('/recipes'); const user = userEvent.setup();
        await noResults();
        await user.click(main().getByRole('button', { name: 'Сбросить фильтры' }));
        expect(cards()).toEqual(['Каша', 'Пирог']);
        expect(filterChips('Тип блюда')).toHaveLength(0);
        expect(main().getByRole('button', { name: 'Фильтры' })).toBe(filtersButton());
        expect(stored('all-recipes-categories')).toEqual([]);
        expect(main().queryByRole('heading', { level: 2, name: 'Ничего не найдено' })).toBeNull();
    });
    it('UI-001 UI-003 UI-004 UI-005 on My Recipes shows No results with both filters and the reset empties both', async () => {
        store('my-recipes-categories', [salad.id]);
        store('my-recipes-groups', [later.id]);
        open(); const user = userEvent.setup();
        await noResults();
        expect(main().getByText('Нет рецептов по выбранным фильтрам.')).toBeTruthy();
        expect(main().queryByText('У вас пока нет рецептов')).toBeNull();
        expect(main().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect(filtersButton().getAttribute('aria-label')).toBe('Фильтры, выбрано: 2');
        expect(filterChips('Тип блюда')).toHaveLength(1);
        expect(filterChips('Группы')).toHaveLength(1);
        expect(main().queryByText(/\d+ рецепт/)).toBeNull();
        await user.click(main().getByRole('button', { name: 'Сбросить фильтры' }));
        expect(cards()).toEqual(['Каша', 'Пирог']);
        expect(filterChips('Тип блюда')).toHaveLength(0);
        expect(filterChips('Группы')).toHaveLength(0);
        expect(main().getByRole('button', { name: 'Фильтры' })).toBe(filtersButton());
        expect(stored('my-recipes-categories')).toEqual([]);
        expect(stored('my-recipes-groups')).toEqual([]);
    });
    it('UI-001 UI-002 UI-007 UI-009 shows the All Recipes Empty block without filters; «Добавить рецепт» opens the create wizard', async () => {
        service.listRecipes.mockResolvedValue([]);
        store('all-recipes-categories', ['main-course']);
        open('/recipes'); const user = userEvent.setup();
        const heading = await main().findByRole('heading', { level: 2, name: 'Пока нет рецептов' });
        const block = heading.parentElement;
        expect(iconOf(block)).toBe('lucide-book-open');
        expect(block?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(main().getByText('Добавьте первый рецепт — его увидят все участники.')).toBeTruthy();
        expect(main().queryByText('Ничего не найдено')).toBeNull();
        expect(queryFiltersButton()).toBeNull();
        expect(main().queryByRole('button', { name: /^Тип блюда/ })).toBeNull();
        const add = main().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        expect(iconOf(add)).toBe('lucide-plus');
        expect(classes(add)).toEqual(expect.arrayContaining(['h-11', 'md:h-10', 'px-4', 'rounded-(--radius-control)']));
        await user.click(add);
        expect(await wizardHeading()).toBeTruthy();
        expect(location()).toBe('/recipes');
    });
    it('UI-001 UI-008 UI-009 shows the My Recipes Empty block without either filter; «Добавить рецепт» opens the create wizard', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        store('my-recipes-groups', [later.id]);
        open(); const user = userEvent.setup();
        const heading = await main().findByRole('heading', { level: 2, name: 'У вас пока нет рецептов' });
        expect(iconOf(heading.parentElement)).toBe('lucide-book-open');
        expect(main().getByText('Рецепты, которые вы добавите, появятся здесь.')).toBeTruthy();
        expect(main().queryByText('Ничего не найдено')).toBeNull();
        expect(queryFiltersButton()).toBeNull();
        const add = main().getByRole('button', { name: 'Добавить рецепт' });
        expect(iconOf(add)).toBe('lucide-plus');
        await user.click(add);
        expect(await wizardHeading()).toBeTruthy();
    });
});

// Spec: docs/ui-specs/recipe-filters-difficulty-time.md (frozen, issue #229) on «Все рецепты» and «Мои рецепты».
describe('Difficulty and cooking time filters on All Recipes and My Recipes (issue #229)', () => {
    const [salad, baking] = [categories[2], categories[6]];
    const quick = makeRecipe({ id: 'quick', title: 'Салат', categories: [salad], difficulty: 'easy', cooking_time_minutes: 15 });
    const omelette = makeRecipe({ id: 'omelette', title: 'Омлет', categories: [baking], difficulty: 'easy', cooking_time_minutes: 16 });
    const borscht = makeRecipe({ id: 'borscht', title: 'Борщ', categories: [salad], difficulty: 'hard', cooking_time_minutes: 120 });
    const aspic = makeRecipe({ id: 'aspic', title: 'Холодец', categories: [salad], difficulty: 'medium', cooking_time_minutes: 121 });
    const porridge = makeRecipe({ id: 'porridge', title: 'Каша', categories: [salad], difficulty: 'medium', cooking_time_minutes: null });
    const all = [quick, omelette, borscht, aspic, porridge];
    const titles = () => main().queryAllByRole('heading', { level: 2, hidden: true }).map(heading => heading.textContent);
    const store = (filter: ListFilterName, ids: string[]) => localStorage.setItem(listFilterKey(filter, creatorId), JSON.stringify(ids));
    const stored = (filter: ListFilterName): unknown => JSON.parse(localStorage.getItem(listFilterKey(filter, creatorId)) ?? 'null');
    const labels = (dialog: HTMLElement) => within(dialog).getAllByRole('checkbox').map(filterOptionName);
    beforeEach(() => {
        service.listRecipes.mockResolvedValue(all);
        service.listRecipesByCreator.mockResolvedValue(all.map(recipe => makeMyRecipe({ ...recipe, created_by: creatorId, group_ids: [] })));
    });

    it('UI-001 UI-002 «Мои рецепты» lists «Группы», «Тип блюда», «Сложность», «Время приготовления», only the first expanded', async () => {
        open('/my-recipes'); const user = userEvent.setup();
        await user.click(await findFiltersButton());
        expect(filterSectionHeaders()).toEqual([
            { title: 'Группы', expanded: 'true', icon: 'lucide-folder' }, { title: 'Тип блюда', expanded: 'false', icon: 'lucide-utensils' },
            { title: 'Сложность', expanded: 'false', icon: 'lucide-flame' }, { title: 'Время приготовления', expanded: 'false', icon: 'lucide-clock' }]);
    });
    it('UI-001 «Все рецепты» lists «Тип блюда», «Сложность», «Время приготовления»', async () => {
        open('/recipes'); const user = userEvent.setup();
        await user.click(await findFiltersButton());
        expect(filterSectionHeaders().map(({ title, expanded }) => `${title}:${expanded}`)).toEqual(['Тип блюда:true', 'Сложность:false', 'Время приготовления:false']);
    });
    it('UI-003 UI-006 filters by difficulty, two levels match either (OR)', async () => {
        open('/recipes'); const user = userEvent.setup();
        await findFiltersButton();
        const dialog = await tickFilters(user, 'Сложность', 'Легко');
        expect(labels(dialog).slice(-3)).toEqual(['Легко', 'Средне', 'Сложно']);
        expect(titles()).toEqual(['Салат', 'Омлет']);
        await tickFilters(user, 'Сложность', 'Сложно');
        expect(titles()).toEqual(['Салат', 'Омлет', 'Борщ']);
    });
    it('UI-004 time ranges include their upper bound and hide recipes without a time', async () => {
        open('/recipes'); const user = userEvent.setup();
        await findFiltersButton();
        const dialog = await tickFilters(user, 'Время приготовления', 'До 15 мин');
        expect(labels(dialog).slice(-5)).toEqual(['До 15 мин', '15–30 мин', '30–60 мин', '1–2 ч', 'Больше 2 ч']);
        expect(titles()).toEqual(['Салат']);
        await tickFilters(user, 'Время приготовления', 'До 15 мин', '15–30 мин');
        expect(titles()).toEqual(['Омлет']);
        await tickFilters(user, 'Время приготовления', '15–30 мин', '1–2 ч');
        expect(titles()).toEqual(['Борщ']);
        await tickFilters(user, 'Время приготовления', '1–2 ч', 'Больше 2 ч');
        expect(titles()).toEqual(['Холодец']);
        await tickFilters(user, 'Время приготовления', '30–60 мин');
        expect(titles()).toEqual(['Холодец']);
    });
    it('UI-005 UI-006 UI-007 combines sections (AND) with chips in section and option order, badge, «Показать N» and both resets', async () => {
        open('/recipes'); const user = userEvent.setup();
        await findFiltersButton();
        await tickFilters(user, 'Тип блюда', 'Салат');
        await tickFilters(user, 'Сложность', 'Сложно', 'Средне');
        expect(titles()).toEqual(['Борщ', 'Холодец', 'Каша']);
        const dialog = await tickFilters(user, 'Время приготовления', 'Больше 2 ч');
        expect(titles()).toEqual(['Холодец']);
        expect(within(dialog).getByRole('button', { name: 'Показать 1 рецепт' })).toBeTruthy();
        await closeFilters(user);
        expect(filtersButton().getAttribute('aria-label')).toBe('Фильтры, выбрано: 4');
        expect(filterChipLabels()).toEqual(['Салат', 'Средне', 'Сложно', 'Больше 2 ч']);
        expect(filterChips('Сложность')).toHaveLength(2);
        expect(filterChips('Время приготовления')).toHaveLength(1);
        await user.click(main().getByRole('button', { name: 'Убрать фильтр «Больше 2 ч»' }));
        expect(titles()).toEqual(['Борщ', 'Холодец', 'Каша']);
        await user.click(main().getByRole('button', { name: 'Сбросить' }));
        expect(titles()).toEqual(['Салат', 'Омлет', 'Борщ', 'Холодец', 'Каша']);
        expect(filterChipLabels()).toEqual([]);
        await toggleFilters(user, 'Сложность', 'Сложно');
        await toggleFilters(user, 'Время приготовления', 'До 15 мин');
        expect(titles()).toEqual(['Ничего не найдено']);
        await user.click(main().getByRole('button', { name: 'Сбросить фильтры' }));
        expect(titles()).toEqual(['Салат', 'Омлет', 'Борщ', 'Холодец', 'Каша']);
        expect(filtersButton().getAttribute('aria-label')).toBeNull();
    });
    it('UI-008 stores each page\'s selection per profile, restores it on return and drops unknown ids', async () => {
        const user = userEvent.setup();
        const first = open('/recipes');
        await findFiltersButton();
        await toggleFilters(user, 'Сложность', 'Легко');
        await toggleFilters(user, 'Время приготовления', 'До 15 мин');
        expect(stored('all-recipes-difficulty')).toEqual(['easy']);
        first.unmount();
        const mineView = open('/my-recipes');
        await findFiltersButton();
        expect(titles()).toEqual(['Салат', 'Омлет', 'Борщ', 'Холодец', 'Каша']);
        mineView.unmount();
        open('/recipes');
        await findFiltersButton();
        expect(titles()).toEqual(['Салат']);
        expect(filterChipLabels()).toEqual(['Легко', 'До 15 мин']);
    });
    it('UI-008 drops a stored id that is not a fixed option', async () => {
        store('my-recipes-difficulty', ['bogus', 'hard']);
        store('my-recipes-time', ['bogus']);
        open('/my-recipes');
        await findFiltersButton();
        expect(titles()).toEqual(['Борщ']);
        expect(filtersButton().getAttribute('aria-label')).toBe('Фильтры, выбрано: 1');
    });
});
