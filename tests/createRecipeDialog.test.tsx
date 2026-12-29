import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardState } from '@/types/recipe-wizard';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';
import { deferred } from './authFixtures';

// Owner decisions 2026-12-10 (AC-1..AC-5, no Figma spec), with the create view replaced by the RecipeWizard in #195
// (create-recipe-wizard UI-001, UI-054, UI-064): «Добавить рецепт» opens one shared create view over the current page
// without changing the URL; a successful create lands on the new recipe's page in My Recipes with the success toast once;
// the old /recipes/new and /my-recipes/new URLs redirect to /my-recipes with the view open. Flows run through the real routes.
// The save outcomes themselves are covered in recipeWizardSave.test.tsx.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/content/news', () => ({ newsReleases: [{ version: '7.2.0', groups: [{ title: 'Тестовая группа', items: ['Тестовый пункт'] }] }] }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError,
    RecipeGroupFullError: (await import('./recipeFixtures')).MockRecipeGroupFullError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createFullRecipe: vi.fn(), createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const created = makeMyRecipe({ id: 'created-1', title: 'Паста с томатами', created_by: 'member-1' });
const createdPath = '/my-recipes/created-1';
const location = () => screen.getByTestId('location').textContent;
const createView = () => screen.findByRole('heading', { level: 1, name: 'Новый рецепт' });
const queryCreateView = () => screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' });
const desktopNav = () => within(screen.getByRole('navigation', { name: 'Основная навигация', hidden: true }));
// sidebar-desktop UI-003, UI-008: the primary action sits in the desktop panel above the navigation.
const sidebarAdd = () => within(screen.getByRole('complementary', { hidden: true })).getByRole('button', { name: 'Добавить рецепт', hidden: true });
// UI-009: the desktop way out of the wizard; without changes it leaves at once (UI-064).
const backToMyRecipes = () => screen.getByRole('button', { name: 'Мои рецепты' });
const successTexts = /^(Рецепт создан|Рецепт сохранён)/;
const toasts = () => screen.queryAllByRole('status').filter(region => successTexts.test(region.textContent ?? ''));
const validState: WizardState = {
    ...createInitialWizardState(), title: 'Паста с томатами', categoryIds: ['first-course'],
    ingredients: { kind: 'ungrouped', rows: [{ id: 'r1', name: 'Томаты', quantity: '2', unit: null, isToTaste: false, isOptional: false, note: null }] }
};

// Test-only history controls and probes of how the current entry was reached (push, replace or pop) and of its state.
function History() {
    const navigate = useNavigate();
    const type = useNavigationType();
    const { state } = useLocation();
    return <>
        <button type="button" onClick={() => { void navigate(-1); }}>История назад</button>
        <button type="button" onClick={() => { void navigate(1); }}>История вперёд</button>
        <button type="button" onClick={() => { void navigate('/news'); }}>История к новостям</button>
        <output data-testid="navigation-type">{type}</output>
        <output data-testid="location-state">{JSON.stringify(state)}</output>
    </>;
}
function open(path: string) {
    return renderWithAuth(<><AppRoutes /><History /></>, memberAuth(), path);
}
// Resumes a valid seeded draft in the opened wizard (UI-063) and saves it with the header «Сохранить» (UI-010).
async function saveValidRecipe(user: User) {
    await user.click(await screen.findByRole('button', { name: 'Продолжить' }));
    await waitFor(() => expect(screen.getByDisplayValue('Паста с томатами')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
}
async function expectOneToast(message: string) {
    await waitFor(() => expect(toasts().map(region => region.textContent)).toEqual([message]));
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ created_by: 'member-1' })]);
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([]);
    service.createFullRecipe.mockResolvedValue(created);
    service.getRecipe.mockImplementation(async id => id === created.id ? created : makeMyRecipe({ created_by: 'member-1' }));
});

describe('create view from the sidebar (AC-1, AC-2)', () => {
    it('AC-1 UI-001 is a plain button for a full-screen view (no dialog popup), never the current page', async () => {
        open('/news');
        const add = sidebarAdd();
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        expect(add.hasAttribute('aria-current')).toBe(false);
        expect(desktopNav().queryByRole('link', { name: 'Добавить рецепт' })).toBeNull();
    });
    it('AC-1 UI-001 opens over News without changing the URL', async () => {
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        expect(await createView()).toBeTruthy();
        expect(location()).toBe('/news');
        expect(screen.getByRole('heading', { name: 'Новости', hidden: true })).toBeTruthy();
    });
    it('AC-1 UI-001 opens over a recipe page without changing the URL', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(sidebarAdd());
        expect(await createView()).toBeTruthy();
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(screen.getByRole('article', { name: 'Пирог', hidden: true })).toBeTruthy();
    });
    // #195 replaces «Отмена» and Escape of the old dialog: on desktop the way out is «← Мои рецепты» (UI-009, UI-064).
    it('AC-2 UI-064 «← Мои рецепты» without changes closes the view and opens My Recipes without saving', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(sidebarAdd());
        await createView();
        await user.click(backToMyRecipes());
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(queryCreateView()).toBeNull();
        expect(await screen.findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(service.createFullRecipe).not.toHaveBeenCalled();
    });
    // mobile-top-bar-sheet UI-040: the create action is in the tablet sheet.
    it('AC-1 AC-2 opens from the tablet menu and returns focus to the menu button on ×', async () => {
        setViewport(834);
        open('/news'); const user = userEvent.setup();
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await user.click(trigger);
        const sheet = screen.getByRole('dialog', { name: 'Навигация' });
        const add = within(sheet).getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        await user.click(add);
        expect(await createView()).toBeTruthy();
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Навигация' })).toBeNull());
        expect(location()).toBe('/news');
        await user.click(screen.getByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
});

describe('create success (AC-3, UI-054)', () => {
    beforeEach(() => saveWizardDraft('member-1', validState, 'main', new Date()));
    it('AC-3 lands on the new recipe page from News with one toast and one list read', async () => {
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await waitFor(() => expect(location()).toBe(createdPath));
        expect(queryCreateView()).toBeNull();
        await expectOneToast('Рецепт создан');
        expect(await screen.findByRole('article', { name: 'Паста с томатами' })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    it('AC-3 re-reads an already shown My Recipes list exactly once', async () => {
        open('/my-recipes'); const user = userEvent.setup();
        await screen.findByRole('link', { name: /Пирог/ });
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await expectOneToast('Рецепт создан');
        expect(location()).toBe(createdPath);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('AC-3 lands on the new recipe page from a My Recipes recipe page with one re-read', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await waitFor(() => expect(location()).toBe(createdPath));
        await expectOneToast('Рецепт создан');
        expect(await screen.findByRole('article', { name: 'Паста с томатами' })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('AC-3 does not re-read All Recipes when the create starts there', async () => {
        open('/recipes'); const user = userEvent.setup();
        await screen.findByText('Пока нет рецептов');
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await waitFor(() => expect(location()).toBe(createdPath));
        await expectOneToast('Рецепт создан');
        await screen.findByRole('article', { name: 'Паста с томатами' });
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
    // UI-052 (#195 B2): history Back while saving does not leave; the wizard stays until the save completes.
    it('AC-3 UI-052 history Back while saving keeps the wizard open, then the create lands on the recipe page once', async () => {
        const pending = deferred<typeof created>();
        service.createFullRecipe.mockReturnValueOnce(pending.promise);
        open('/my-recipes'); const user = userEvent.setup();
        await user.click(await screen.findByRole('link', { name: /Пирог/ }));
        await screen.findByRole('article', { name: 'Пирог', hidden: true });
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await screen.findByRole('button', { name: 'Сохранение…' });
        fireEvent.click(screen.getByText('История назад'));
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
        expect(location()).toBe(`/my-recipes/${recipeId}`);
        expect(await createView()).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Сохранение…' })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve(created));
        await waitFor(() => expect(location()).toBe(createdPath));
        expect(queryCreateView()).toBeNull();
        await expectOneToast('Рецепт создан');
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('AC-3 UI-054 leaves no extra history entry: Back from the new recipe returns to the opening page, then further', async () => {
        open('/recipes'); const user = userEvent.setup();
        await user.click(screen.getByText('История к новостям'));
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await waitFor(() => expect(location()).toBe(createdPath));
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/news'));
        expect(queryCreateView()).toBeNull();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    });
    it('AC-3 does not replay the toast after Back and Forward', async () => {
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        await saveValidRecipe(user);
        await expectOneToast('Рецепт создан');
        await user.click(screen.getByRole('button', { name: 'История назад' }));
        await waitFor(() => expect(location()).toBe('/news'));
        await user.click(screen.getByRole('button', { name: 'История вперёд' }));
        await waitFor(() => expect(location()).toBe(createdPath));
        await screen.findByRole('article', { name: 'Паста с томатами' });
        expect(toasts()).toEqual([]);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
});

// UI-064, UI-020, UI-052 (#195 B2): the browser Back gesture never leaves the page under the wizard; × and the success
// leave no extra entry behind; sidebar items and the logo leave through the leave rule (owner 2026-12-29).
describe('browser Back and the sidebar inside the wizard (UI-064, UI-020)', () => {
    const titleField = () => screen.getByRole('textbox', { name: /Название/ });
    const leaveDialog = () => screen.queryByRole('alertdialog', { name: 'Закрыть создание рецепта?' });
    async function openOnNews(user: User) {
        open('/recipes');
        await user.click(screen.getByText('История к новостям'));
        await user.click(sidebarAdd());
        await createView();
    }
    it('UI-064 Back without changes closes the wizard on the same page and the next Back leaves it', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
        expect(screen.getByRole('heading', { name: 'Новости' })).toBeTruthy();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    });
    it('UI-064 UI-065 Back with changes asks; «Остаться» keeps the wizard, «Закрыть» closes it on the same page', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.type(titleField(), 'Суп');
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(leaveDialog()).not.toBeNull());
        await user.click(screen.getByRole('button', { name: 'Остаться' }));
        await waitFor(() => expect(leaveDialog()).toBeNull());
        expect(await createView()).toBeTruthy();
        expect(titleField()).toHaveProperty('value', 'Суп');
        expect(location()).toBe('/news');
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(leaveDialog()).not.toBeNull());
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    });
    it('UI-064 UI-065 Back with changes and «Удалить черновик» closes the wizard on the same page', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.type(titleField(), 'Суп');
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(leaveDialog()).not.toBeNull());
        await user.click(screen.getByRole('button', { name: 'Удалить черновик' }));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
    });
    it('UI-009 «← Мои рецепты» leaves no extra history entry: Back returns to the opening page, then further', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.click(backToMyRecipes());
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/news'));
        expect(queryCreateView()).toBeNull();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    });
    it('UI-064 × leaves no extra history entry: the next Back leaves the opening page', async () => {
        setViewport(834);
        const user = userEvent.setup();
        open('/recipes');
        await user.click(screen.getByText('История к новостям'));
        await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        await user.click(within(screen.getByRole('dialog', { name: 'Навигация' })).getByRole('button', { name: 'Добавить рецепт' }));
        await createView();
        await user.click(screen.getByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    });
    // Review #195: the second open on the same entry must push a fresh wizard entry, not take the old one as popped.
    async function expectReopenedThenBackLeaves(user: User) {
        await createView();
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
        expect(queryCreateView()).not.toBeNull();
        expect(leaveDialog()).toBeNull();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    }
    it('UI-064 reopens after Back-close on the same page, and one Back closes it again', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        await user.click(sidebarAdd());
        await expectReopenedThenBackLeaves(user);
    });
    it('UI-064 reopens after × on the same page, and one Back closes it again', async () => {
        setViewport(834);
        const user = userEvent.setup();
        open('/recipes');
        await user.click(screen.getByText('История к новостям'));
        const menuAdd = async () => {
            await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
            await user.click(within(screen.getByRole('dialog', { name: 'Навигация' })).getByRole('button', { name: 'Добавить рецепт' }));
        };
        await menuAdd();
        await createView();
        await user.click(screen.getByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/news');
        await menuAdd();
        await expectReopenedThenBackLeaves(user);
    });
    it('owner 2026-12-29: a sidebar item with changes asks first, then shows its page without the wizard and Back returns to the opening page', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.type(titleField(), 'Суп');
        await user.click(screen.getByRole('link', { name: 'Все рецепты' }));
        await waitFor(() => expect(leaveDialog()).not.toBeNull());
        expect(location()).toBe('/news');
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        await waitFor(() => expect(location()).toBe('/recipes'));
        expect(queryCreateView()).toBeNull();
        expect(await screen.findByText('Пока нет рецептов')).toBeTruthy();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/news'));
        expect(queryCreateView()).toBeNull();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/recipes'));
    });
    it('owner 2026-12-29: a sidebar item without changes shows its page without the wizard', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.click(screen.getByRole('link', { name: 'Мои рецепты' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(queryCreateView()).toBeNull();
        expect(await screen.findByRole('link', { name: /Пирог/ })).toBeTruthy();
        await user.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/news'));
        expect(queryCreateView()).toBeNull();
    });
    it('owner 2026-12-29: «Добавить рецепт» in the wizard sidebar does nothing', async () => {
        const user = userEvent.setup();
        await openOnNews(user);
        await user.type(titleField(), 'Суп');
        const visibleSidebar = within(screen.getByRole('complementary'));
        await user.click(visibleSidebar.getByRole('button', { name: 'Добавить рецепт' }));
        expect(leaveDialog()).toBeNull();
        expect(await createView()).toBeTruthy();
        expect(titleField()).toHaveProperty('value', 'Суп');
        expect(location()).toBe('/news');
    });
});

describe('old create URLs and the empty state (AC-4)', () => {
    it.each(['/recipes/new', '/my-recipes/new'])('AC-4 replaces %s with /my-recipes and opens the view', async path => {
        open(path); const user = userEvent.setup();
        expect(await createView()).toBeTruthy();
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.getByRole('heading', { level: 1, name: 'Мои рецепты', hidden: true })).toBeTruthy();
        await user.click(backToMyRecipes());
        await waitFor(() => expect(queryCreateView()).toBeNull());
        expect(location()).toBe('/my-recipes');
        // #195 UI-064: leaving pops the wizard's own entry back to the redirect target, whose request was cleared by a replace.
        expect(screen.getByTestId('navigation-type').textContent).toBe('POP');
        expect(screen.getByTestId('location-state').textContent).toBe('null');
        // No opener before the redirect: focus lands on the list h1, not on the body.
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Мои рецепты' })));
    });
    it.each(['/recipes/new', '/my-recipes/new'])('AC-4 consumes the %s request once: the view stays open, Back and Forward never reopen it', async path => {
        open(path);
        expect(await createView()).toBeTruthy();
        // The request is cleared from its entry while the view it opened stays open on its own entry (#195 UI-064).
        await waitFor(() => expect(screen.getByTestId('location-state').textContent).toMatch(/^\{"createRecipeWizardOver":/));
        expect(location()).toBe('/my-recipes');
        expect(queryCreateView()).toBeTruthy();
        // Like a sidebar-opened view it belongs to its entry: leaving takes it away and history never brings it back.
        fireEvent.click(screen.getByText('История к новостям'));
        await waitFor(() => expect(location()).toBe('/news'));
        expect(queryCreateView()).toBeNull();
        fireEvent.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await screen.findByRole('link', { name: /Пирог/ });
        expect(queryCreateView()).toBeNull();
        fireEvent.click(screen.getByText('История вперёд'));
        await waitFor(() => expect(location()).toBe('/news'));
        fireEvent.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await screen.findByRole('link', { name: /Пирог/ });
        expect(queryCreateView()).toBeNull();
    });
    it('AC-4 opens the shared view from the empty My Recipes list and returns focus to it', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open('/my-recipes'); const user = userEvent.setup();
        const main = within(screen.getByRole('main'));
        expect(await main.findByText('У вас пока нет рецептов')).toBeTruthy();
        const add = main.getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        await user.click(add);
        expect(await createView()).toBeTruthy();
        expect(location()).toBe('/my-recipes');
        await user.click(backToMyRecipes());
        await waitFor(() => expect(queryCreateView()).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(add));
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
});
