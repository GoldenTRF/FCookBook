import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction } from './recipeActions';

// Issue #48: My Recipes page (owner requirements AC-1..AC-8, no Figma spec). Flows run through the real
// application routes so the registered /my-recipes URLs, the shell and the success toast are covered together.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const creatorId = 'creator-7';
const creatorAuth = (isAdmin = false) => memberAuth({
    session: makeSession(creatorId), isAdmin,
    profile: makeProfile({ id: creatorId, role: isAdmin ? 'admin' : 'member' })
});
const mine = makeRecipe({ created_by: creatorId });
const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const toast = (message: string) => waitFor(() => expect(screen.getAllByRole('status').some(region => region.textContent === message)).toBe(true));
function open(path = '/my-recipes', auth = creatorAuth()) {
    return renderWithAuth(<AppRoutes />, auth, path);
}
async function fillRequired(user: User) {
    await screen.findByRole('dialog', { name: 'Создать блюдо' });
    await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), 'Паста с томатами');
    await user.click(screen.getByRole('button', { name: /^Категория, выбрано: \d+$/ }));
    await user.click(await screen.findByRole('option', { name: 'Первое' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Категории' })).toBeNull());
    await user.type(screen.getByRole('textbox', { name: 'Название ингредиента 1' }), 'Томаты');
    await user.type(screen.getByRole('textbox', { name: 'Количество 1' }), '2');
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe({ id: 'foreign', title: 'Чужой суп', created_by: 'other' })]);
    service.listRecipesByCreator.mockResolvedValue([mine]);
    service.getRecipe.mockResolvedValue(mine);
    service.listCategories.mockResolvedValue(categories);
    service.createRecipe.mockResolvedValue(mine);
    service.updateRecipe.mockResolvedValue(mine);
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
        const pending = deferred<ReturnType<typeof makeRecipe>[]>();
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
        const old = deferred<ReturnType<typeof makeRecipe>[]>();
        service.listRecipesByCreator.mockReturnValueOnce(old.promise).mockResolvedValue([]);
        const { rerenderAuth } = open();
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId));
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        expect(await screen.findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenLastCalledWith('next-user');
        await act(async () => old.resolve([mine]));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
    it('AC-4 offers members an add link to /my-recipes/new in the empty state', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(main().getByRole('link', { name: 'Добавить рецепт' }).getAttribute('href')).toBe('/my-recipes/new');
        expect(screen.queryByText('Пока нет рецептов')).toBeNull();
    });
    it('AC-4 offers approved admins an add link to /my-recipes/new in the empty state', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open('/my-recipes', creatorAuth(true)); const user = userEvent.setup();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        const add = main().getByRole('link', { name: 'Добавить рецепт' });
        expect(add.getAttribute('href')).toBe('/my-recipes/new');
        add.focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
        expect(location()).toBe('/my-recipes/new');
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
    // recipe-page UI-006, UI-012: only Назад leaves the recipe page; Escape does nothing.
    it('AC-5 AC-8 returns via Назад to /my-recipes and restores card focus', async () => {
        open(); const user = userEvent.setup();
        await user.click(await main().findByRole('link', { name: /Пирог/ }));
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await user.click(within(dialog).getByRole('button', { name: 'Назад' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('article')).toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: /Пирог/ })));
    });
    it('AC-5 opens the editor at /my-recipes/:id/edit', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, dialog, 'Изменить');
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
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
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId);
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
});

describe('My Recipes editor (issue #48)', () => {
    it('AC-6 creates from /my-recipes/new, refreshes the list, shows "Успешно создано" and returns to /my-recipes', async () => {
        open('/my-recipes/new'); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await toast('Успешно создано');
        expect(location()).toBe('/my-recipes');
        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    // recipe-page UI-009, UI-010: a saved edit returns to the recipe page, not the list.
    it('AC-6 saves an edit, shows "Успешно сохранено" and returns to /my-recipes/:id', async () => {
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        expect(location()).toBe(`/my-recipes/${recipeId}`);
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
    });
    it('AC-6 cancels creation back to /my-recipes', async () => {
        open('/my-recipes/new'); const user = userEvent.setup();
        await screen.findByRole('dialog', { name: 'Создать блюдо' });
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it.each(['cancel', 'escape'])('AC-6 closes the edit form via %s back to /my-recipes/:id', async method => {
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await screen.findByRole('textbox', { name: 'Название блюда' });
        if (method === 'cancel') await user.click(screen.getByRole('button', { name: 'Отмена' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(location()).toBe(`/my-recipes/${recipeId}`));
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    // The edit dialog opens only for a loaded recipe (owner, 2026-12-10); a missing one is the page's not-found state.
    it('AC-6 shows a missing recipe at /my-recipes/:id/edit as the page not-found state with Назад to My Recipes', async () => {
        service.getRecipe.mockResolvedValue(null);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        const missing = await screen.findByRole('article', { name: 'Просмотр рецепта' });
        expect(within(missing).getByText('Рецепт не найден')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('button', { name: 'Назад' }));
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
        const missing = await screen.findByRole('article', { name: 'Просмотр рецепта' });
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('button', { name: 'Назад' }));
        await waitFor(() => expect(location()).toBe('/recipes'));
        expect(service.listRecipesByCreator).not.toHaveBeenCalled();
    });
});
