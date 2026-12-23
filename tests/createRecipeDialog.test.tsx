import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, MockRecipePhotoSaveError, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';
import { deferred } from './authFixtures';

// Owner decisions 2026-12-10 (AC-1..AC-5, no Figma spec): «Добавить рецепт» opens one shared create dialog over the
// current page without changing the URL; a successful create lands on /my-recipes with the success toast once; the old
// /recipes/new and /my-recipes/new URLs redirect to /my-recipes with the dialog open. Flows run through the real routes.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/content/news', () => ({ newsReleases: [{ version: '7.2.0', groups: [{ title: 'Тестовая группа', items: ['Тестовый пункт'] }] }] }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const created = makeMyRecipe({ id: 'created-1', title: 'Паста с томатами', created_by: 'member-1' });
const location = () => screen.getByTestId('location').textContent;
const createDialog = () => screen.findByRole('dialog', { name: 'Создать блюдо' });
const desktopNav = () => within(screen.getByRole('navigation', { name: 'Основная навигация', hidden: true }));
// sidebar-desktop UI-003, UI-008: the primary action sits in the desktop panel above the navigation.
const sidebarAdd = () => within(screen.getByRole('complementary', { hidden: true })).getByRole('button', { name: 'Добавить рецепт', hidden: true });
const successTexts = /^(Успешно|Рецепт сохранён)/;
const toasts = () => screen.queryAllByRole('status').filter(region => successTexts.test(region.textContent ?? ''));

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
async function fillRequired(user: User) {
    await createDialog();
    await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), 'Паста с томатами');
    await user.click(screen.getByRole('button', { name: /^Тип блюда, выбрано: \d+$/ }));
    await user.click(await screen.findByRole('option', { name: 'Суп' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Типы блюд' })).toBeNull());
    await user.type(screen.getByRole('textbox', { name: 'Название ингредиента 1' }), 'Томаты');
    await user.type(screen.getByRole('textbox', { name: 'Количество 1' }), '2');
}
async function expectOneToast(message: string) {
    await waitFor(() => expect(toasts().map(region => region.textContent)).toEqual([message]));
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ created_by: 'member-1' })]);
    service.getRecipe.mockResolvedValue(makeMyRecipe({ created_by: 'member-1' }));
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([]);
    service.createRecipe.mockResolvedValue(created);
});

describe('create dialog from the sidebar (AC-1, AC-2)', () => {
    it('AC-1 is a dialog button, never the current page', async () => {
        open('/news');
        const add = sidebarAdd();
        expect(add.getAttribute('aria-haspopup')).toBe('dialog');
        expect(add.hasAttribute('aria-current')).toBe(false);
        expect(desktopNav().queryByRole('link', { name: 'Добавить рецепт' })).toBeNull();
    });
    it('AC-1 opens over News without changing the URL', async () => {
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        expect(await createDialog()).toBeTruthy();
        expect(location()).toBe('/news');
        expect(screen.getByRole('heading', { name: 'Новости', hidden: true })).toBeTruthy();
    });
    it('AC-1 opens over a recipe page without changing the URL', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(sidebarAdd());
        expect(await createDialog()).toBeTruthy();
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(screen.getByRole('article', { name: 'Пирог', hidden: true })).toBeTruthy();
    });
    it.each(['cancel', 'escape'])('AC-2 closes via %s on the same page and returns focus to «Добавить рецепт»', async method => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(sidebarAdd());
        await createDialog();
        if (method === 'cancel') await user.click(screen.getByRole('button', { name: 'Отмена' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(screen.getByRole('article', { name: 'Пирог' })).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(sidebarAdd()));
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    // mobile-top-bar-sheet UI-040: the create action is in the tablet sheet.
    it('AC-1 AC-2 opens from the tablet menu and returns focus to the menu button on cancel', async () => {
        setViewport(834);
        open('/news'); const user = userEvent.setup();
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await user.click(trigger);
        const sheet = screen.getByRole('dialog', { name: 'Навигация' });
        const add = within(sheet).getByRole('button', { name: 'Добавить рецепт' });
        expect(add.getAttribute('aria-haspopup')).toBe('dialog');
        await user.click(add);
        expect(await createDialog()).toBeTruthy();
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Навигация' })).toBeNull());
        expect(location()).toBe('/news');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(location()).toBe('/news');
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
});

describe('create success (AC-3)', () => {
    it('AC-3 lands on /my-recipes from News with one toast and one list read', async () => {
        service.listRecipesByCreator.mockResolvedValue([created]);
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        await expectOneToast('Успешно создано');
        expect(await screen.findByRole('link', { name: /Паста с томатами/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    it('AC-3 re-reads an already shown My Recipes list exactly once', async () => {
        open('/my-recipes'); const user = userEvent.setup();
        await screen.findByRole('link', { name: /Пирог/ });
        service.listRecipesByCreator.mockResolvedValue([created]);
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await expectOneToast('Успешно создано');
        expect(location()).toBe('/my-recipes');
        expect(await screen.findByRole('link', { name: /Паста с томатами/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('AC-3 lands on the list from a My Recipes recipe page with one re-read', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        await screen.findByRole('article', { name: 'Пирог' });
        service.listRecipesByCreator.mockResolvedValue([created]);
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await expectOneToast('Успешно создано');
        expect(screen.queryByRole('article')).toBeNull();
        expect(await screen.findByRole('link', { name: /Паста с томатами/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('AC-3 does not re-read All Recipes when the create starts there', async () => {
        open('/recipes'); const user = userEvent.setup();
        await screen.findByText('Пока нет рецептов');
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await expectOneToast('Успешно создано');
        await screen.findByRole('link', { name: /Пирог/ });
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
    it('AC-3 re-reads the shown list when a create completes after history Back closed the dialog, without a toast', async () => {
        const pending = deferred<typeof created>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open('/my-recipes'); const user = userEvent.setup();
        await user.click(await screen.findByRole('link', { name: /Пирог/ }));
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await screen.findByRole('button', { name: 'Сохранение…' });
        fireEvent.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        service.listRecipesByCreator.mockResolvedValue([created]);
        await act(async () => pending.resolve(created));
        expect(await screen.findByRole('link', { name: /Паста с томатами/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
        expect(location()).toBe('/my-recipes');
        expect(toasts()).toEqual([]);
    });
    it('AC-3 shows the photo-not-saved notice when the photo failed', async () => {
        service.createRecipe.mockRejectedValue(new MockRecipePhotoSaveError('created-1', new Error('upload')));
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await expectOneToast('Рецепт сохранён, но фото не загружено');
    });
    it('AC-3 does not replay the toast after Back and Forward', async () => {
        open('/news'); const user = userEvent.setup();
        await user.click(sidebarAdd());
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await expectOneToast('Успешно создано');
        await user.click(screen.getByRole('button', { name: 'История назад' }));
        await waitFor(() => expect(location()).toBe('/news'));
        await user.click(screen.getByRole('button', { name: 'История вперёд' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await screen.findByRole('link', { name: /Пирог/ });
        expect(toasts()).toEqual([]);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
});

describe('old create URLs and the empty state (AC-4)', () => {
    it.each(['/recipes/new', '/my-recipes/new'])('AC-4 replaces %s with /my-recipes and opens the dialog', async path => {
        open(path); const user = userEvent.setup();
        expect(await createDialog()).toBeTruthy();
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.getByTestId('navigation-type').textContent).toBe('REPLACE');
        expect(screen.getByText('Мои рецепты', { selector: 'h1' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(location()).toBe('/my-recipes');
        // No opener before the redirect: focus lands on the list h1, not on the body.
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Мои рецепты' })));
    });
    it.each(['/recipes/new', '/my-recipes/new'])('AC-4 consumes the %s request once: the dialog stays open, Back and Forward never reopen it', async path => {
        open(path);
        expect(await createDialog()).toBeTruthy();
        // The request is cleared from the entry while the dialog it opened stays open.
        await waitFor(() => expect(screen.getByTestId('location-state').textContent).toBe('null'));
        expect(location()).toBe('/my-recipes');
        expect(screen.getByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
        // Like a sidebar-opened dialog it belongs to its entry: leaving takes it away and history never brings it back.
        fireEvent.click(screen.getByText('История к новостям'));
        await waitFor(() => expect(location()).toBe('/news'));
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await screen.findByRole('link', { name: /Пирог/ });
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByText('История вперёд'));
        await waitFor(() => expect(location()).toBe('/news'));
        fireEvent.click(screen.getByText('История назад'));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await screen.findByRole('link', { name: /Пирог/ });
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    it('AC-4 opens the shared dialog from the empty My Recipes list and returns focus to it', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open('/my-recipes'); const user = userEvent.setup();
        const main = within(screen.getByRole('main'));
        expect(await main.findByText('У вас пока нет рецептов')).toBeTruthy();
        const add = main.getByRole('button', { name: 'Добавить рецепт' });
        expect(add.getAttribute('aria-haspopup')).toBe('dialog');
        await user.click(add);
        expect(await createDialog()).toBeTruthy();
        expect(location()).toBe('/my-recipes');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(add));
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
});
