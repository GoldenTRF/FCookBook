import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { BrowserRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { getThumbUrl } from '../src/services/recipe-images';
import { categories, makeMyRecipe, makeRecipe, MockRecipeSavedReadError, recipeId } from './recipeFixtures';
import { deferred } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { AuthContext } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeProvider';
import { chooseRecipeAction, recipeActionsLabel, recipeActionsTrigger } from './recipeActions';
import { setViewport } from './viewport';

// Spec: docs/ui-specs/recipe-page.md (frozen, issue #70): the recipe detail is a page block, not a dialog.
// Flows run through the real application routes and shell. jsdom has no layout, so UI-002, UI-003 and UI-007
// are asserted as structure and class contracts; pixels, stickiness and dark theme need a browser check.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
} }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
const service = vi.mocked(recipeService);
const signUrl = vi.mocked(getThumbUrl);
type User = ReturnType<typeof userEvent.setup>;

const scopes = [['/recipes', 'Все рецепты'], ['/my-recipes', 'Мои рецепты']] as const;
const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const tokens = (element: Element) => element.className.split(/\s+/);
const sidebar = () => within(screen.getByRole('navigation', { name: 'Основная навигация', hidden: true }));
const page = (name: string) => screen.findByRole('article', { name });
// Behind a modal the page is aria-hidden, and hidden labels give no accessible name; find it by its h1 text.
const pageBehindDialog = async (name: string) => (await screen.findByText(name, { selector: 'article h1' })).closest('article');
const toast = (message: string) => waitFor(() => expect(screen.getAllByRole('status').some(region => region.textContent === message)).toBe(true));
const open = (path: string) => renderWithAuth(<AppRoutes />, memberAuth(), path);
// Gives the test the router's navigate, to go back in history like the browser Back button or the mobile back gesture.
function HistoryProbe({ onReady }: { onReady: (navigate: ReturnType<typeof useNavigate>) => void }) {
    const navigate = useNavigate();
    useEffect(() => { onReady(navigate); }, [navigate, onReady]);
    return null;
}
async function openEditFromPage(user: User) {
    let navigate: ReturnType<typeof useNavigate> | undefined;
    renderWithAuth(<><AppRoutes /><HistoryProbe onReady={value => { navigate = value; }} /></>, memberAuth(), `/recipes/${recipeId}`);
    await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
    return { back: () => act(async () => { await navigate?.(-1); }) };
}
async function openFromCard(user: User, list: string) {
    open(list);
    const card = await main().findByRole('link', { name: /Пирог/ });
    await user.click(card);
    return page('Пирог');
}

// recipe-page-v2: the app opens at /news, then `push` adds entries like a link would and `back` is the browser Back.
// /news is the entry before the list, so a Back that leaves the list must land there.
function openWithHistory(path = '/news') {
    let navigate: ReturnType<typeof useNavigate> | undefined;
    renderWithAuth(<><AppRoutes /><HistoryProbe onReady={value => { navigate = value; }} /></>, memberAuth(), path);
    const go = (to: string | number) => act(async () => {
        if (!navigate) throw new Error('Router navigation is not ready');
        await (typeof to === 'number' ? navigate(to) : navigate(to));
    });
    return { back: () => go(-1), push: (to: string) => go(to) };
}
async function cardFromList(user: User, list: string) {
    const history = openWithHistory();
    await history.push(list);
    await user.click(await main().findByRole('link', { name: /Пирог/ }));
    return { ...history, block: await page('Пирог') };
}
async function directFromNews(path: string) {
    const history = openWithHistory();
    await history.push(path);
    return history;
}
type CloseMethod = 'cancel' | 'escape' | 'save';
async function closeEditor(user: User, method: CloseMethod) {
    const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название блюда' });
    await waitFor(() => expect(title.value).toBe('Пирог'));
    if (method === 'cancel') await user.click(screen.getByRole('button', { name: 'Отмена' }));
    else if (method === 'escape') await user.keyboard('{Escape}');
    else {
        await user.type(title, '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}
const listRead = (list: string) => list === '/recipes' ? service.listRecipes : service.listRecipesByCreator;

beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.updateRecipe.mockResolvedValue(makeRecipe());
    service.deleteRecipe.mockResolvedValue(undefined);
    signUrl.mockResolvedValue(null);
});

describe('recipe page block (recipe-page UI-001, UI-004, UI-012)', () => {
    it.each(scopes)('UI-001 UI-004 renders %s/:id as a page block without a dialog or the list', async (list, listTitle) => {
        open(`${list}/${recipeId}`);
        const block = await page('Пирог');
        expect(main().getByRole('article', { name: 'Пирог' })).toBe(block);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.querySelector('[aria-modal]')).toBeNull();
        expect(main().queryByRole('heading', { level: 1, name: listTitle })).toBeNull();
        expect(main().queryAllByRole('link').filter(link => link.getAttribute('href') === `${list}/${recipeId}`)).toHaveLength(0);
        expect(sidebar().getByRole('link', { name: 'Новости' })).toBeTruthy();
        expect(within(block).getByText('Мука')).toBeTruthy();
    });
    it.each(scopes)('UI-012 focuses the title h1 of %s/:id and uses h2 section headings', async list => {
        open(`${list}/${recipeId}`);
        const block = await page('Пирог');
        const title = within(block).getByRole('heading', { level: 1, name: 'Пирог' });
        await waitFor(() => expect(document.activeElement).toBe(title));
        expect(title.getAttribute('tabindex')).toBe('-1');
        // ADR 0017: a non-interactive focus target never draws the focus ring.
        expect(tokens(title)).toContain('outline-none');
        expect(within(block).getAllByRole('heading', { level: 2 }).map(heading => heading.textContent))
            .toEqual(['Описание', 'Группы', 'Тип блюда', 'Ингредиенты', 'Ссылки']);
    });
    it('#98 colours every section heading like the "Описание" heading', async () => {
        open(`/my-recipes/${recipeId}`);
        const block = await page('Пирог');
        const headings = within(block).getAllByRole('heading', { level: 2 });
        const reference = within(block).getByRole('heading', { level: 2, name: 'Описание' }).className;
        expect(reference).toContain('text-muted-foreground');
        expect(headings.map(heading => [heading.textContent, heading.className]))
            .toEqual(headings.map(heading => [heading.textContent, reference]));
    });
    it('UI-012 moves focus to the title after opening a card', async () => {
        const user = userEvent.setup();
        const block = await openFromCard(user, '/recipes');
        await waitFor(() => expect(document.activeElement).toBe(within(block).getByRole('heading', { level: 1, name: 'Пирог' })));
    });
    it('UI-001 UI-012 has no focus trap and Escape keeps the recipe URL', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await user.keyboard('{Escape}');
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(block.isConnected).toBe(true);
        const reached = new Set<Element | null>();
        for (let i = 0; i < 25; i++) { await user.tab(); reached.add(document.activeElement); }
        expect([...reached].some(element => element !== null && !block.contains(element))).toBe(true);
    });
    // recipe-context-menu UI-016 supersedes the Tab order: Назад, the menu trigger, content links.
    it('UI-012 recipe-context-menu UI-016 orders the Tab stops Назад, actions trigger, content links', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await waitFor(() => expect(document.activeElement).toBe(within(block).getByRole('heading', { level: 1 })));
        await user.tab();
        expect(document.activeElement?.textContent).toBe('Рецепт бабушки');
        const stops: (string | null)[] = [];
        for (let i = 0; i < 2; i++) { await user.tab({ shift: true }); stops.push(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? null); }
        expect(stops).toEqual([recipeActionsLabel, 'Назад']);
        expect(document.activeElement).toBe(within(block).getByRole('button', { name: 'Назад' }));
    });
});

describe('Назад returns to the same-scope list (recipe-page UI-005, UI-012; recipe-page-v2 UI-017)', () => {
    it.each(scopes)('UI-017 UI-012 returns from a card-opened %s recipe and focuses that card', async (list, listTitle) => {
        const user = userEvent.setup();
        const block = await openFromCard(user, list);
        within(block).getByRole('button', { name: 'Назад' }).focus();
        await user.keyboard('{Enter}');
        await waitFor(() => expect(location()).toBe(list));
        expect(main().getByRole('heading', { level: 1, name: listTitle })).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: /Пирог/ })));
    });
    it.each(scopes)('UI-017 UI-012 focuses the %s list h1 when the recipe was opened by URL', async (list, listTitle) => {
        open(`${list}/${recipeId}`); const user = userEvent.setup();
        await user.click(within(await page('Пирог')).getByRole('button', { name: 'Назад' }));
        await waitFor(() => expect(location()).toBe(list));
        const heading = main().getByRole('heading', { level: 1, name: listTitle });
        await waitFor(() => expect(document.activeElement).toBe(heading));
        // ADR 0017: the list h1 and the main landmark are focus targets without a ring.
        expect(tokens(heading)).toContain('outline-none');
        expect(tokens(screen.getByRole('main', { hidden: true }))).toContain('outline-none');
    });
    it('UI-005 shows Назад with a hidden chevron and no close control', async () => {
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        const back = within(block).getByRole('button', { name: 'Назад' });
        expect(back.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(within(block).queryByRole('button', { name: /Закрыть|Close/ })).toBeNull();
    });
});

describe('recipe page navigation flows (recipe-page UI-010, UI-011; recipe-page-v2 UI-018, UI-019)', () => {
    it('UI-018 deletes from /my-recipes/:id back to the refreshed list with "Успешно удалено"', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        service.listRecipesByCreator.mockResolvedValue([]);
        await chooseRecipeAction(user, block, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await toast('Успешно удалено');
        expect(location()).toBe('/my-recipes');
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(main().queryByRole('link', { name: /Пирог/ })).toBeNull();
        expect(screen.queryByRole('article')).toBeNull();
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
    });
    it.each(scopes)('UI-019 shows the edit dialog over the %s recipe page when /edit is opened directly', async (list, listTitle) => {
        open(`${list}/${recipeId}/edit`);
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
        expect(await pageBehindDialog('Пирог')).not.toBeNull();
        expect(screen.queryByText(listTitle, { selector: 'h1' })).toBeNull();
    });
    it.each(['cancel', 'escape'])('UI-019 closes a directly opened edit dialog via %s to the recipe page, focusing the actions trigger (recipe-context-menu UI-014)', async method => {
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await screen.findByRole('textbox', { name: 'Название блюда' });
        if (method === 'cancel') await user.click(screen.getByRole('button', { name: 'Отмена' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(location()).toBe(`/my-recipes/${recipeId}`));
        const block = await page('Пирог');
        await waitFor(() => expect(document.activeElement).toBe(recipeActionsTrigger(block)));
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    it('UI-019 returns focus to the actions trigger after cancelling an edit opened from the page (recipe-context-menu UI-014)', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
        await screen.findByRole('textbox', { name: 'Название блюда' });
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: recipeActionsLabel })));
    });
    it.each(scopes)('UI-019 UI-010 saves at %s/:id/edit back to the updated recipe page with "Успешно сохранено"', async list => {
        open(`${list}/${recipeId}/edit`); const user = userEvent.setup();
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        // updateRecipe returns the stored recipe; the page shows it without reading the recipe again (owner, 2026-12-10).
        service.updateRecipe.mockResolvedValue(makeRecipe({ title: 'Новый пирог' }));
        await user.clear(screen.getByRole('textbox', { name: 'Название блюда' }));
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), 'Новый пирог');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        expect(location()).toBe(`${list}/${recipeId}`);
        expect(await page('Новый пирог')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: recipeActionsLabel })));
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
    });
    it('reads the recipe once for a directly opened edit dialog and prefills it from the page data', async () => {
        open(`/recipes/${recipeId}/edit`);
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Описание' }).value).toBe('Семейный рецепт');
        expect(service.getRecipe).toHaveBeenCalledExactlyOnceWith(recipeId);
    });
    it('reads the recipe once for page → Изменить → save and shows the saved data', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        service.updateRecipe.mockResolvedValue(makeRecipe({ title: 'Новый пирог', ingredients: [{ id: 'i2', name: 'Сахар', quantity: 1, unit: 'кг' }] }));
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        const block = await page('Новый пирог');
        expect(within(block).getByText('Сахар')).toBeTruthy();
        expect(within(block).queryByText('Мука')).toBeNull();
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
        expect(service.updateRecipe).toHaveBeenCalledTimes(1);
    });
    it('shows no edit dialog while the page is loading a directly opened /edit, then opens it', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe> | null>(); service.getRecipe.mockReturnValue(pending.promise);
        open(`/recipes/${recipeId}/edit`);
        expect(await page('Загрузка рецепта')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await act(async () => pending.resolve(makeRecipe()));
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
    });
    it('shows only the page error with Назад and retry for a directly opened /edit whose read fails', async () => {
        service.getRecipe.mockRejectedValueOnce(new Error('private failure'));
        open(`/recipes/${recipeId}/edit`); const user = userEvent.setup();
        const failed = await page('Ошибка загрузки рецепта');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(within(failed).getByRole('button', { name: 'Назад' })).toBeTruthy();
        await user.click(within(failed).getByRole('button', { name: 'Повторить' }));
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
    });
    it('shows only the page not-found state for a directly opened /edit of a missing recipe', async () => {
        service.getRecipe.mockResolvedValue(null);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        const missing = await page('Просмотр рецепта');
        expect(within(missing).getByText('Рецепт не найден')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('button', { name: 'Назад' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
    });
    // A stored edit whose re-read inside updateRecipe failed (RecipeSavedReadError) gives no saved recipe, so the page
    // reads it once more; if that read fails too, focus stays on the page h1 instead of falling to the body.
    it('UI-019 shows the saved data when a pending save completes after leaving the dialog by history Back', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>(); service.updateRecipe.mockReturnValue(pending.promise);
        const user = userEvent.setup();
        const { back } = await openEditFromPage(user);
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await screen.findByRole('button', { name: 'Сохранение…' });
        await back();
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        expect(screen.queryByRole('dialog')).toBeNull();
        await act(async () => pending.resolve(makeRecipe({ title: 'Новый пирог' })));
        expect(await page('Новый пирог')).toBeTruthy();
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
        await chooseRecipeAction(user, await page('Новый пирог'), 'Изменить');
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Новый пирог'));
    });
    it('UI-019 re-reads once when a saved-but-unread edit completes after leaving the dialog', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>(); service.updateRecipe.mockReturnValue(pending.promise);
        service.getRecipe.mockResolvedValueOnce(makeRecipe()).mockResolvedValue(makeRecipe({ title: 'Новый пирог' }));
        const user = userEvent.setup();
        const { back } = await openEditFromPage(user);
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await screen.findByRole('button', { name: 'Сохранение…' });
        await back();
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        await act(async () => pending.reject(new MockRecipeSavedReadError(recipeId, new Error('private read'))));
        expect(await page('Новый пирог')).toBeTruthy();
        expect(service.getRecipe).toHaveBeenCalledTimes(2);
    });
    it('UI-019 UI-010 re-reads once after a saved-but-unread edit and returns focus to the actions trigger', async () => {
        service.getRecipe.mockResolvedValueOnce(makeRecipe()).mockResolvedValue(makeRecipe({ title: 'Новый пирог' }));
        service.updateRecipe.mockRejectedValue(new MockRecipeSavedReadError(recipeId, new Error('private read')));
        const user = userEvent.setup();
        await openEditFromPage(user);
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(await page('Новый пирог')).toBeTruthy();
        expect(service.getRecipe).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: recipeActionsLabel })));
        expect(document.body.textContent).not.toContain('private');
    });
    it('UI-019 UI-012 re-reads after a saved-but-unread edit and focuses the h1 when that read fails', async () => {
        service.getRecipe.mockResolvedValueOnce(makeRecipe()).mockRejectedValue(new Error('private reload'));
        service.updateRecipe.mockRejectedValue(new MockRecipeSavedReadError(recipeId, new Error('private read')));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        expect(location()).toBe(`/recipes/${recipeId}`);
        const failed = await page('Ошибка загрузки рецепта');
        await waitFor(() => expect(document.activeElement).toBe(within(failed).getByRole('heading', { level: 1, name: 'Ошибка загрузки рецепта' })));
        expect(service.getRecipe).toHaveBeenCalledTimes(2);
        expect(document.body.textContent).not.toContain('private');
    });
    it('UI-011 keeps /my-recipes/new over the My Recipes list', async () => {
        open('/my-recipes/new');
        expect(await screen.findByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
        expect(screen.getByText('Мои рецепты', { selector: 'h1' })).toBeTruthy();
        expect(screen.queryByRole('article', { hidden: true })).toBeNull();
    });
});

describe('recipe page states (recipe-page UI-014)', () => {
    it('UI-014 shows loading and not-found inside the page block with the state title as h1 and Назад', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe> | null>(); service.getRecipe.mockReturnValue(pending.promise);
        open(`/my-recipes/${recipeId}`);
        const loading = await page('Загрузка рецепта');
        expect(within(loading).getByRole('heading', { level: 1 }).textContent).toBe('Загрузка рецепта');
        expect(within(loading).getByRole('status').textContent).toBe('Загрузка рецепта…');
        expect(within(loading).getByRole('button', { name: 'Назад' })).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await act(async () => pending.resolve(null));
        const missing = await page('Просмотр рецепта');
        expect(within(missing).getByRole('heading', { level: 1 }).textContent).toBe('Просмотр рецепта');
        expect(within(missing).getByText('Рецепт не найден')).toBeTruthy();
        expect(within(missing).queryByRole('button', { name: recipeActionsLabel })).toBeNull();
        await userEvent.setup().click(within(missing).getByRole('button', { name: 'Назад' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
    });
    it('UI-014 shows the load error with retry inside the page block', async () => {
        service.getRecipe.mockRejectedValueOnce(new Error('private failure'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const failed = await page('Ошибка загрузки рецепта');
        expect(within(failed).getByRole('heading', { level: 1 }).textContent).toBe('Ошибка загрузки рецепта');
        expect(within(failed).getByRole('alert').textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(within(failed).getByRole('button', { name: 'Назад' })).toBeTruthy();
        expect(within(failed).queryByRole('button', { name: recipeActionsLabel })).toBeNull();
        expect(document.body.textContent).not.toContain('private failure');
        await user.click(within(failed).getByRole('button', { name: 'Повторить' }));
        expect(await page('Пирог')).toBeTruthy();
    });
});

describe('recipe page shell (recipe-page UI-015)', () => {
    it.each([
        [`/recipes/${recipeId}`, 'Все рецепты'], [`/recipes/${recipeId}/edit`, 'Все рецепты'],
        [`/my-recipes/${recipeId}`, 'Мои рецепты'], [`/my-recipes/${recipeId}/edit`, 'Мои рецепты']
    ])('UI-015 marks the scope item active on %s', async (path, label) => {
        open(path);
        await pageBehindDialog('Пирог');
        const links = sidebar().getAllByRole('link', { hidden: true });
        expect(links.filter(link => link.getAttribute('aria-current') === 'page').map(link => link.textContent)).toEqual([label]);
    });
});

// jsdom has no layout: these assert the documented class contract of the page container.
describe('recipe page layout contract (recipe-page UI-002, UI-003, UI-007, UI-016)', () => {
    const classes = (element: Element) => element.getAttribute('class')?.split(/\s+/) ?? [];
    it('UI-002 UI-003 UI-016 uses a token-coloured block, edge to edge below sm and bordered, rounded, shadowless from sm', async () => {
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        const list = classes(block);
        expect(list).toEqual(expect.arrayContaining(['bg-card', 'text-card-foreground', '-m-5', 'sm:m-0', 'sm:rounded-3xl', 'sm:border']));
        expect(list.some(name => /^(sm:)?(shadow|fixed|max-w-|max-h-)/.test(name))).toBe(false);
        expect(list.some(name => /^(sm:)?(rounded|border)$/.test(name) && !name.startsWith('sm:'))).toBe(false);
        expect(block.outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:bg|text|border)-(?:red|blue|green|gray|slate|zinc|neutral|stone|amber|orange|yellow|white|black)(?:-\d|\b)/i);
    });
    it('UI-003 fills the remaining viewport height below sm and hugs content from sm', async () => {
        open(`/recipes/${recipeId}`);
        const list = classes(await page('Пирог'));
        expect(list.some(name => name.startsWith('min-h-[calc(100svh'))).toBe(true);
        expect(list).toContain('sm:min-h-0');
    });
    // mobile-top-bar-sheet UI-020: the block fills the viewport under the 56px phone top bar.
    it('UI-003 UI-020 fills the viewport under the 56px top bar at 390 px', async () => {
        setViewport(390);
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        expect(screen.getByRole('banner').nextElementSibling?.contains(block)).toBe(true);
        expect(classes(screen.getByRole('banner'))).toContain('h-14');
        expect(classes(block)).toEqual(expect.arrayContaining(['-m-5', 'min-h-[calc(100svh-56px)]', 'sm:m-0', 'sm:min-h-0']));
        expect(classes(block).some(name => name.includes('69px'))).toBe(false);
    });
    // mobile-top-bar-sheet UI-012: after the recipe loads and its h1 passes under the bar, the bar shows the recipe name.
    it('UI-012 shows the recipe name in the phone top bar once it has loaded and scrolled under the bar', async () => {
        const request = deferred<ReturnType<typeof makeRecipe>>();
        service.getRecipe.mockReturnValueOnce(request.promise);
        setViewport(390);
        open(`/recipes/${recipeId}`);
        await act(async () => { request.resolve(makeRecipe()); await request.promise; });
        const heading = await screen.findByRole('heading', { level: 1, name: 'Пирог' });
        vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue({ bottom: 20, top: -20, height: 40 } as DOMRect);
        Object.defineProperty(window, 'scrollY', { value: 300, configurable: true });
        try {
            act(() => { fireEvent.scroll(window); });
            expect(within(screen.getByRole('banner')).getByText('Пирог')).toBeTruthy();
        } finally {
            Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
        }
    });
    // recipe-context-menu UI-015 removes the sticky action bar of UI-007; the block ends with the content body.
    it('UI-007 has no inner scroll area and no action bar (recipe-context-menu UI-015)', async () => {
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        for (const element of [block, ...block.querySelectorAll('*')]) {
            expect(classes(element).some(name => /^overflow-(y-)?(auto|scroll|hidden)$/.test(name))).toBe(false);
            expect(classes(element)).not.toContain('sticky');
        }
        expect(block.lastElementChild?.contains(within(block).getByRole('region', { name: 'Ссылки' }))).toBe(true);
    });
});

// Owner, 2026-12-10 (ADR 0015, no UI specification): the page shows the recipe's full photo inside the page block,
// the same on every width; pixels need a browser check.
describe('recipe page photo', () => {
    const paths = { image_thumb_path: `${recipeId}/u/thumb.webp`, image_full_path: `${recipeId}/u/full.webp` };
    const signed = 'https://storage.test/signed/full.webp?token=1';
    const fresh = 'https://storage.test/signed/full.webp?token=2';
    const photos = () => screen.queryAllByRole('img', { name: 'Фото: Пирог' });
    const fail = (url: string) => { for (const photo of photos().filter(image => image.getAttribute('src') === url)) fireEvent.error(photo); };

    it('shows the signed full photo with the recipe title as its text alternative', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe(paths));
        signUrl.mockResolvedValue(signed);
        open(`/recipes/${recipeId}`);
        await page('Пирог');
        await waitFor(() => expect(photos().length).toBeGreaterThan(0));
        for (const photo of photos()) {
            expect(photo.getAttribute('src')).toBe(signed);
            expect(photo.getAttribute('decoding')).toBe('async');
            expect(photo.getAttribute('loading')).toBeNull();
        }
        expect(signUrl).toHaveBeenCalledTimes(1);
        expect(signUrl).toHaveBeenCalledWith(paths.image_full_path);
    });
    // Owner, 2026-12-10 (review): one placement for every width, inside the page block between the top row and the
    // title, with standard spacing. The whole image is shown (no crop) at its own proportions, framed within 3:4..2:1
    // and a height limit for phone and desktop. jsdom has no layout: the frame is asserted as a class and style contract.
    const frameOf = (photo: Element) => photo.parentElement as HTMLElement;
    const ratioOf = (photo: Element) => frameOf(photo).style.getPropertyValue('--recipe-photo-ratio');
    const load = (photo: Element, width: number, height: number) => {
        Object.defineProperty(photo, 'naturalWidth', { configurable: true, value: width });
        Object.defineProperty(photo, 'naturalHeight', { configurable: true, value: height });
        fireEvent.load(photo);
    };
    async function shownPhoto() {
        service.getRecipe.mockResolvedValue(makeRecipe(paths));
        signUrl.mockResolvedValue(signed);
        open(`/recipes/${recipeId}`);
        const article = await page('Пирог');
        await waitFor(() => expect(photos()).toHaveLength(1));
        return { article, photo: photos()[0] };
    }
    it('places one uncropped photo in a frame inside the page block after the top row and before the title', async () => {
        const { article, photo } = await shownPhoto();
        const follows = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
        expect(article.contains(photo)).toBe(true);
        expect(follows(within(article).getByRole('button', { name: 'Назад' }), photo)).toBe(true);
        expect(follows(photo, within(article).getByRole('heading', { level: 1, name: 'Пирог' }))).toBe(true);
        expect(photo.className.split(/\s+/)).toEqual(expect.arrayContaining(['object-contain', 'size-full']));
        expect(photo.className).not.toMatch(/object-cover/);
        // 18 px under the frame plus the title's 8 px top margin: a 26 px gap (owner, 2026-12-10); the title is centred.
        const title = within(article).getByRole('heading', { level: 1, name: 'Пирог' });
        expect(title.className.split(/\s+/)).toEqual(expect.arrayContaining(['mt-2', 'text-center']));
        expect(frameOf(photo).className.split(/\s+/)).toEqual(expect.arrayContaining(['mb-[18px]', 'rounded-[5px]', 'overflow-hidden', 'mx-auto',
            '[--recipe-photo-max-h:min(60svh,480px)]', 'sm:[--recipe-photo-max-h:min(70svh,560px)]']));
    });
    it('frames the photo at its own proportions once loaded', async () => {
        const { photo } = await shownPhoto();
        load(photo, 1200, 800);
        expect(Number(ratioOf(photo))).toBeCloseTo(1.5);
        load(photo, 900, 1200);
        expect(Number(ratioOf(photo))).toBeCloseTo(0.75);
    });
    it('limits the frame to 3:4 for very tall photos and 2:1 for very wide ones without cropping', async () => {
        const { photo } = await shownPhoto();
        load(photo, 600, 1800);
        expect(Number(ratioOf(photo))).toBeCloseTo(0.75);
        load(photo, 4000, 1000);
        expect(Number(ratioOf(photo))).toBeCloseTo(2);
        expect(photo.className).toMatch(/object-contain/);
    });
    it('shows no photo without a stored photo and does not sign', async () => {
        open(`/recipes/${recipeId}`);
        expect(within(await page('Пирог')).getByText('Мука')).toBeTruthy();
        expect(screen.queryAllByRole('img')).toHaveLength(0);
        expect(signUrl).not.toHaveBeenCalled();
    });
    it('shows no photo when the stored photo cannot be signed', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe(paths));
        open(`/recipes/${recipeId}`);
        await page('Пирог');
        await waitFor(() => expect(signUrl).toHaveBeenCalledTimes(1));
        await act(async () => { await Promise.resolve(); });
        expect(photos()).toHaveLength(0);
    });
    it('re-signs the full path once on a load error and removes the photo when the fresh URL fails too', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe(paths));
        signUrl.mockResolvedValueOnce(signed).mockResolvedValueOnce(fresh);
        open(`/recipes/${recipeId}`);
        await page('Пирог');
        await waitFor(() => expect(photos().length).toBeGreaterThan(0));
        fail(signed);
        await waitFor(() => expect(photos().every(photo => photo.getAttribute('src') === fresh)).toBe(true));
        expect(photos().length).toBeGreaterThan(0);
        expect(signUrl).toHaveBeenCalledTimes(2);
        expect(signUrl).toHaveBeenLastCalledWith(paths.image_full_path, { refresh: true });
        fail(fresh);
        await waitFor(() => expect(photos()).toHaveLength(0));
        expect(signUrl).toHaveBeenCalledTimes(2);
    });
});

describe('history-aware navigation (recipe-page-v2 UI-017..UI-020)', () => {
    const closeCases = scopes.flatMap(([list]) => (['cancel', 'escape', 'save'] as const).map(method => [list, method] as const));
    it.each(closeCases)('UI-019 %s card → (Изменить → close by %s) twice → Back lands on the list', async (list, method) => {
        const user = userEvent.setup();
        const { back, block } = await cardFromList(user, list);
        for (let round = 0; round < 2; round++) {
            await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
            expect(location()).toBe(`${list}/${recipeId}/edit`);
            await closeEditor(user, method);
            expect(location()).toBe(`${list}/${recipeId}`);
            expect(await page('Пирог')).toBeTruthy();
        }
        if (method === 'save') await toast('Успешно сохранено');
        await waitFor(() => expect(document.activeElement).toBe(recipeActionsTrigger(block)));
        await back();
        expect(location()).toBe(list);
        expect(screen.queryByRole('dialog')).toBeNull();
        await back();
        expect(location()).toBe('/news');
    });
    it.each(scopes)('UI-019 browser Back with the dialog open on %s shows the recipe page without the dialog', async list => {
        const user = userEvent.setup();
        const { back } = await cardFromList(user, list);
        await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
        await screen.findByRole('dialog', { name: 'Редактировать блюдо' });
        await back();
        expect(location()).toBe(`${list}/${recipeId}`);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(await page('Пирог')).toBeTruthy();
        await back();
        expect(location()).toBe(list);
    });
    it.each(['cancel', 'save'] as const)('UI-019 closes a directly opened edit URL by %s to the recipe page, and Back does not reopen the dialog', async method => {
        const user = userEvent.setup();
        const { back } = await directFromNews(`/recipes/${recipeId}/edit`);
        await closeEditor(user, method);
        expect(location()).toBe(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        await waitFor(() => expect(document.activeElement).toBe(recipeActionsTrigger(block)));
        if (method === 'save') await toast('Успешно сохранено');
        await back();
        expect(location()).toBe('/news');
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    it.each(scopes)('UI-017 %s card → Назад lands on the list focusing the card, and Back does not show the recipe', async (list, listTitle) => {
        const user = userEvent.setup();
        const { back, block } = await cardFromList(user, list);
        await user.click(within(block).getByRole('button', { name: 'Назад' }));
        expect(location()).toBe(list);
        expect(main().getByRole('heading', { level: 1, name: listTitle })).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: /Пирог/ })));
        await back();
        expect(location()).toBe('/news');
        expect(screen.queryByRole('article')).toBeNull();
    });
    it.each(scopes)('UI-017 direct %s/:id → Назад lands on the list, and Back does not return to the recipe', async (list, listTitle) => {
        const user = userEvent.setup();
        const { back } = await directFromNews(`${list}/${recipeId}`);
        await user.click(within(await page('Пирог')).getByRole('button', { name: 'Назад' }));
        expect(location()).toBe(list);
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('heading', { level: 1, name: listTitle })));
        await back();
        expect(location()).toBe('/news');
        expect(screen.queryByRole('article')).toBeNull();
    });
    const deleteCases = scopes.flatMap(([list]) => (['card', 'direct'] as const).map(origin => [list, origin] as const));
    it.each(deleteCases)('UI-018 deletes a %s recipe opened from %s back to the refreshed list, and Back never shows it', async (list, origin) => {
        const user = userEvent.setup();
        const { back } = origin === 'card' ? await cardFromList(user, list) : await directFromNews(`${list}/${recipeId}`);
        listRead(list).mockResolvedValue([]);
        await chooseRecipeAction(user, await page('Пирог'), 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await toast('Успешно удалено');
        expect(location()).toBe(list);
        await waitFor(() => expect(main().queryByRole('link', { name: /Пирог/ })).toBeNull());
        expect(listRead(list)).toHaveBeenCalledTimes(2);
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
        await back();
        expect(location()).toBe('/news');
        expect(screen.queryByRole('article')).toBeNull();
    });
});

const renderInBrowser = () => render(<ThemeProvider><AuthContext.Provider value={memberAuth()}><BrowserRouter><AppRoutes /></BrowserRouter></AuthContext.Provider></ThemeProvider>);
// A real browser reports Back as an asynchronous popstate, unlike MemoryRouter. jsdom's history traverses asynchronously
// too, so this runs the app under BrowserRouter on the jsdom window history.
describe('save notice with asynchronous history traversal (recipe-page-v2 UI-019, recipe-page UI-010)', () => {
    it('shows "Успешно сохранено" only once the dialog closed by going back is gone', async () => {
        window.history.replaceState(null, '', '/recipes');
        const user = userEvent.setup();
        renderInBrowser();
        await user.click(await main().findByRole('link', { name: /Пирог/ }));
        await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
        const overlaps: string[] = [];
        const observer = new MutationObserver(() => {
            const shown = screen.getAllByRole('status').some(region => region.textContent === 'Успешно сохранено');
            if (shown && document.querySelector('[role="dialog"]')) overlaps.push(window.location.pathname);
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        try {
            await closeEditor(user, 'save');
            await toast('Успешно сохранено');
        } finally { observer.disconnect(); }
        expect(window.location.pathname).toBe(`/recipes/${recipeId}`);
        expect(overlaps).toEqual([]);
    });
});

// A second activation before the first step back lands must not queue another one (issue #82 review): each leave of an
// entry goes exactly one step back or replaces once. fireEvent fires both activations before jsdom traverses history.
// A browser applies every queued go(-1) in turn, while jsdom computes queued traversals from the same index and so may
// merge them; the calls to history.go are therefore asserted at that boundary, besides the landing page.
describe('repeated leave before the asynchronous history traversal lands (recipe-page-v2 UI-017, UI-019)', () => {
    let go: MockInstance<History['go']>;
    beforeEach(() => { go = vi.spyOn(window.history, 'go'); });
    afterEach(() => { go.mockRestore(); });
    function openInBrowser() {
        window.history.replaceState(null, '', '/news');
        window.history.pushState(null, '', '/recipes');
        renderInBrowser();
    }
    async function editFromCard(user: User) {
        openInBrowser();
        await user.click(await main().findByRole('link', { name: /Пирог/ }));
        await chooseRecipeAction(user, await page('Пирог'), 'Изменить');
        const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название блюда' });
        await waitFor(() => expect(title.value).toBe('Пирог'));
        return title;
    }
    // Lets every queued traversal land, then the path must still be the expected one.
    const settled = () => act(() => new Promise(resolve => setTimeout(resolve, 50)));
    it('UI-017 a double Назад on a card-opened recipe lands on the list once', async () => {
        const user = userEvent.setup();
        openInBrowser();
        await user.click(await main().findByRole('link', { name: /Пирог/ }));
        const back = within(await page('Пирог')).getByRole('button', { name: 'Назад' });
        fireEvent.click(back);
        fireEvent.click(back);
        await settled();
        expect(go.mock.calls).toEqual([[-1]]);
        expect(window.location.pathname).toBe('/recipes');
        expect(main().getByRole('heading', { level: 1, name: 'Все рецепты' })).toBeTruthy();
    });
    it('UI-019 a double Отмена on an edit dialog opened from the page lands on the recipe page once', async () => {
        const user = userEvent.setup();
        await editFromCard(user);
        const cancel = screen.getByRole('button', { name: 'Отмена' });
        fireEvent.click(cancel);
        fireEvent.click(cancel);
        await settled();
        expect(go.mock.calls).toEqual([[-1]]);
        expect(window.location.pathname).toBe(`/recipes/${recipeId}`);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(await page('Пирог')).toBeTruthy();
    });
    it('UI-019 Escape twice on an edit dialog opened from the page lands on the recipe page once', async () => {
        const user = userEvent.setup();
        const title = await editFromCard(user);
        fireEvent.keyDown(title, { key: 'Escape' });
        fireEvent.keyDown(title, { key: 'Escape' });
        await settled();
        expect(go.mock.calls).toEqual([[-1]]);
        expect(window.location.pathname).toBe(`/recipes/${recipeId}`);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(await page('Пирог')).toBeTruthy();
    });
    it('UI-019 Отмена after a save, before its step back lands, stays on the recipe page with one notice', async () => {
        const user = userEvent.setup();
        const save = deferred<ReturnType<typeof makeRecipe>>();
        service.updateRecipe.mockReturnValue(save.promise);
        const title = await editFromCard(user);
        await user.type(title, '!');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await act(async () => { save.resolve(makeRecipe({ title: 'Пирог!' })); await save.promise; });
        // The save went back, but the traversal has not landed yet and «Отмена» is active again.
        expect(window.location.pathname).toBe(`/recipes/${recipeId}/edit`);
        const cancel = screen.getByRole<HTMLButtonElement>('button', { name: 'Отмена' });
        expect(cancel.disabled).toBe(false);
        fireEvent.click(cancel);
        await settled();
        expect(go.mock.calls).toEqual([[-1]]);
        expect(window.location.pathname).toBe(`/recipes/${recipeId}`);
        expect(await page('Пирог!')).toBeTruthy();
        expect(screen.getAllByRole('status').filter(region => region.textContent === 'Успешно сохранено')).toHaveLength(1);
    });
});
