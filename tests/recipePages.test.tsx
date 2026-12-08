import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { Route, Routes, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipesPage } from '../src/pages/recipes/RecipesPage';
import { RecipeEditorPage } from '../src/pages/recipes/RecipeEditorPage';
import { recipeService } from '../src/services/recipes';
import { categories, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError, recipeService: {
    listRecipes: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
} }));
const service = vi.mocked(recipeService);
function NavigationProbe({ onReady }: { onReady: (navigate: ReturnType<typeof useNavigate>) => void }) {
    const navigate = useNavigate();
    useEffect(() => { onReady(navigate); }, [navigate, onReady]);
    return null;
}
function open(path = '/recipes', auth = memberAuth()) {
    let navigate: ReturnType<typeof useNavigate> | undefined;
    const rendered = renderWithAuth(<><Routes>
        <Route path="/recipes" element={<RecipesPage />} />
        <Route path="/recipes/:id" element={<RecipesPage />} />
        <Route path="/recipes/:id/edit" element={<RecipeEditorPage />} />
    </Routes><NavigationProbe onReady={value => { navigate = value; }} /></>, auth, path);
    return { ...rendered, navigate: (destination: string) => {
        if (!navigate) throw new Error('Router navigation is not ready');
        return navigate(destination);
    } };
}
beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.deleteRecipe.mockResolvedValue(undefined);
});

describe('recipe list and detail', () => {
    it('shows the photo placeholder, categories and title and opens detail by keyboard', async () => {
        service.listRecipes.mockResolvedValue([makeRecipe({ categories: [categories[0], categories[7]] })]);
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('heading', { name: 'Все рецепты' })).toBeTruthy();
        const card = await screen.findByRole('link', { name: /Пирог/ });
        const content = within(card);
        expect(content.getByText('Placeholder')).toBeTruthy();
        expect(content.getByAltText('').getAttribute('src')).toBeTruthy();
        expect(content.getByRole('heading', { name: 'Пирог', level: 2 })).toBeTruthy();
        expect(content.getByText('Завтрак')).toBeTruthy();
        expect(content.getByText('Десерт')).toBeTruthy();
        expect(content.queryByText('Семейный рецепт')).toBeNull();
        expect(content.queryByText('Мука')).toBeNull();
        expect(screen.getByRole('link', { name: 'Пирог' })).toBe(card);
        card.focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
    });
    it('loads a direct detail URL as a blocking modal over the list', async () => {
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(within(dialog).getByText('Семейный рецепт')).toBeTruthy();
        expect(within(dialog).getByText('Десерт')).toBeTruthy();
        expect(within(dialog).getByText('Мука')).toBeTruthy();
        expect(within(dialog).getByRole('link', { name: 'Рецепт бабушки' }).getAttribute('href')).toBe('https://example.test/pie');
        expect(service.listRecipes).toHaveBeenCalled();
    });
    it('still renders recipe detail when the last ingredient has been removed', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ingredients: [] }));
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        expect(within(dialog).getByText('Семейный рецепт')).toBeTruthy();
        expect(within(dialog).queryByText('Мука')).toBeNull();
        expect(within(dialog).getByRole('link', { name: 'Рецепт бабушки' })).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('uses a URL fallback and treats hostile labels as plain text with safe opener behavior', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ links: [
            { url: 'https://example.test/1', label: '<img src=x onerror=alert(1)>' },
            { url: 'http://example.test/2', label: '' }
        ] })); open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        expect(within(dialog).getByRole('link', { name: '<img src=x onerror=alert(1)>' })).toBeTruthy();
        expect(within(dialog).getByRole('link', { name: 'http://example.test/2' })).toBeTruthy();
        expect(dialog.querySelector('img')).toBeNull();
        for (const link of within(dialog).getAllByRole('link')) {
            if (link.getAttribute('target') === '_blank') expect(link.getAttribute('rel')).toMatch(/noopener|noreferrer/);
        }
    });
    it('never exposes script or data protocol links from stale backend data', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ links: [{ url: 'javascript:alert(1)', label: 'Bad' }, { url: 'data:text/html,hi', label: 'Data' }] }));
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        expect(within(dialog).queryByRole('link', { name: 'Bad' })).toBeNull();
        expect(within(dialog).queryByRole('link', { name: 'Data' })).toBeNull();
    });
    it.each(['back', 'escape'])('closes detail via %s to the list', async method => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        if (method === 'back') await user.click(within(dialog).getByRole('button', { name: 'Назад' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    it('traps focus in detail and restores card focus on closing', async () => {
        open(); const user = userEvent.setup();
        const card = await screen.findByRole('link', { name: /Пирог/ });
        await user.click(card); const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        for (let i = 0; i < 8; i++) { await user.tab(); expect(dialog.contains(document.activeElement)).toBe(true); }
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: /Пирог/ })));
    });
    it.each([
        ['creator', 'member-1', 'member', 'approved', 'member-1', true],
        ['other member', 'other', 'member', 'approved', 'member-1', false],
        ['approved admin', 'other', 'admin', 'approved', 'member-1', true],
        ['orphan member', 'member-1', 'member', 'approved', null, false],
        ['orphan admin', 'other', 'admin', 'approved', null, true],
        ['blocked admin', 'other', 'admin', 'blocked', 'member-1', false]
    ] as const)('shows mutation controls only for an authorized %s', async (_label, id, role, status, creator, allowed) => {
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: creator }));
        open(`/recipes/${recipeId}`, memberAuth({ profile: makeProfile({ id, role, status }), isAdmin: role === 'admin', isApproved: status === 'approved' }));
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        expect(Boolean(within(dialog).queryByRole('button', { name: 'Удалить' }))).toBe(allowed);
        expect(Boolean(within(dialog).queryByRole('button', { name: 'Редактировать' }) ?? within(dialog).queryByRole('link', { name: 'Редактировать' }))).toBe(allowed);
    });
    it('rechecks visible controls when profile approval is revoked', async () => {
        const { rerenderAuth } = open(`/recipes/${recipeId}`);
        expect(await screen.findByRole('button', { name: 'Удалить' })).toBeTruthy();
        rerenderAuth(memberAuth({ profile: makeProfile({ status: 'blocked' }), isApproved: false }));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull());
    });
    it('opens a prefilled editor from the detail action', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('dialog', { name: 'Пирог' });
        await user.click(within(dialog).queryByRole('button', { name: 'Редактировать' }) ?? within(dialog).getByRole('link', { name: 'Редактировать' }));
        expect(await screen.findByRole('textbox', { name: 'Название блюда' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}/edit`);
    });
    it('names deletion confirmation and cancelling preserves the dish', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('dialog', { name: 'Пирог' });
        await user.click(within(detail).getByRole('button', { name: 'Удалить' }));
        const confirmation = await screen.findByRole('alertdialog');
        expect(confirmation.textContent).toContain('Пирог');
        await user.click(within(confirmation).getByRole('button', { name: 'Отмена' }));
        expect(detail.isConnected).toBe(true);
        expect(service.deleteRecipe).not.toHaveBeenCalled();
    });
    it('waits for confirmed deletion, blocks duplicates and refreshes the list', async () => {
        const pending = deferred<void>(); service.deleteRecipe.mockReturnValue(pending.promise);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('dialog', { name: 'Пирог' });
        await user.click(within(detail).getByRole('button', { name: 'Удалить' }));
        const confirmation = await screen.findByRole('alertdialog');
        await user.dblClick(within(confirmation).getByRole('button', { name: /Удалить/ }));
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId);
        expect(detail.isConnected).toBe(true);
        service.listRecipes.mockResolvedValue([]);
        await act(async () => pending.resolve());
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/recipes'));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
    it('keeps the dish and allows retry after backend deletion denial', async () => {
        service.deleteRecipe.mockRejectedValueOnce(new Error('private database denial'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('dialog', { name: 'Пирог' });
        await user.click(within(detail).getByRole('button', { name: 'Удалить' }));
        const confirmation = await screen.findByRole('alertdialog');
        await user.click(within(confirmation).getByRole('button', { name: /Удалить/ }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(detail.isConnected).toBe(true);
        expect(document.body.textContent).not.toContain('private database denial');
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
    });
    it('shows loading while list data is pending and a real empty state afterwards', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>[]>(); service.listRecipes.mockReturnValue(pending.promise);
        open(); expect(await screen.findByRole('status')).toBeTruthy();
        await act(async () => pending.resolve([]));
        expect(await screen.findByText(/Пока нет рецептов|Рецептов пока нет/)).toBeTruthy();
    });
    it('shows safe list error and retries the failed request', async () => {
        service.listRecipes.mockRejectedValueOnce(new Error('private backend'));
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private backend');
        await user.click(screen.getByRole('button', { name: /Повторить/ }));
        expect(await screen.findByRole('link', { name: /Пирог/ })).toBeTruthy();
    });
    it('shows missing detail and allows returning to the list', async () => {
        service.getRecipe.mockResolvedValue(null); open(`/recipes/${recipeId}`);
        expect(await screen.findByText(/Рецепт не найден/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull();
    });
    it('shows safe detail failure and retries without claiming the dish is missing', async () => {
        service.getRecipe.mockRejectedValueOnce(new Error('private SQL'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private SQL');
        await user.click(screen.getByRole('button', { name: /Повторить/ }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
    });
    it('ignores an obsolete detail response after navigation to another recipe', async () => {
        const old = deferred<ReturnType<typeof makeRecipe> | null>();
        service.getRecipe.mockImplementation(id => id === recipeId ? old.promise : Promise.resolve(makeRecipe({ id: 'other', title: 'Суп' })));
        const { navigate } = open(`/recipes/${recipeId}`);
        await waitFor(() => expect(service.getRecipe).toHaveBeenCalledWith(recipeId));
        await act(async () => { await navigate('/recipes/other'); });
        expect(await screen.findByRole('dialog', { name: 'Суп' })).toBeTruthy();
        await act(async () => old.resolve(makeRecipe()));
        expect(screen.queryByRole('dialog', { name: 'Пирог' })).toBeNull();
    });
    it('ignores an obsolete list response after account changes', async () => {
        const old = deferred<ReturnType<typeof makeRecipe>[]>();
        service.listRecipes.mockReturnValueOnce(old.promise).mockResolvedValue([]);
        const { rerenderAuth } = open();
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(1));
        rerenderAuth(memberAuth({ profile: makeProfile({ id: 'other' }) }));
        expect(await screen.findByText(/Пока нет рецептов|Рецептов пока нет/)).toBeTruthy();
        await act(async () => old.resolve([makeRecipe()]));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
});
