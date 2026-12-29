import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/contexts/AuthProvider';
import { ThemeProvider } from '@/contexts/ThemeProvider';
import App from '@/App';
import { recipeService } from '@/services/recipes';
import { makeProfile, makeSession } from './authFixtures';
import { categories, makeRecipe } from './recipeFixtures';

const mocks = vi.hoisted(() => ({
    service: { getSession: vi.fn(), getProfile: vi.fn(), signIn: vi.fn(), signUp: vi.fn(), signOut: vi.fn() },
    unsubscribe: vi.fn()
}));
vi.mock('../src/services/auth', () => ({ authService: mocks.service }));
vi.mock('../src/services/recipes', async () => {
    const { MockRecipeSavedReadError } = await import('./recipeFixtures');
    return { RecipeSavedReadError: MockRecipeSavedReadError, recipeService: {
        listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(),
        updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
    } };
});
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: {
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: mocks.unsubscribe } } })
} } }));

beforeEach(() => {
    vi.resetAllMocks();
    window.history.replaceState({}, '', '/');
    localStorage.clear();
    mocks.service.getSession.mockResolvedValue(null);
    vi.mocked(recipeService.listRecipes).mockResolvedValue([makeRecipe()]);
    vi.mocked(recipeService.getRecipe).mockResolvedValue(makeRecipe());
    vi.mocked(recipeService.listCategories).mockResolvedValue(categories);
    vi.mocked(recipeService.listGroupSummaries).mockResolvedValue([]);
});
function start(path = '/') {
    window.history.replaceState({}, '', path);
    return render(<ThemeProvider><AuthProvider><App /></AuthProvider></ThemeProvider>);
}
async function login(username = 'member_1') {
    await waitFor(() => expect((screen.getByRole('button', { name: 'Войти' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: username } });
    fireEvent.change(screen.getByLabelText('Пароль', { exact: true }), { target: { value: 'password123' } });
    await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
}
async function registration() {
    await waitFor(() => expect((screen.getByRole('button', { name: 'Создать аккаунт' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: 'new_member' } });
    fireEvent.change(screen.getByLabelText('Пароль', { exact: true }), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Повторите пароль'), { target: { value: 'password123' } });
    await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
}

describe('production authentication integration', () => {
    it('redirects a guest at the application root to the login page', async () => {
        start();
        expect(await screen.findByRole('heading', { name: 'Вход' })).toBeTruthy();
        expect(window.location.pathname).toBe('/login');
        expect(screen.queryByText(/Auth Debug/)).toBeNull();
    });
    it.each([
        ['pending', 'member', 'Заявка на рассмотрении', '/account/status'],
        ['rejected', 'member', 'Заявка отклонена', '/account/status'],
        ['blocked', 'member', 'Аккаунт заблокирован', '/account/status'],
        // UN-09: the approved root redirects to All recipes.
        ['approved', 'member', 'Все рецепты', '/recipes'],
        ['approved', 'admin', 'Все рецепты', '/recipes']
    ] as const)('routes a signed-in %s %s using its actual profile', async (status, role, title, path) => {
        mocks.service.signIn.mockResolvedValue({ session: makeSession() });
        mocks.service.getProfile.mockResolvedValue(makeProfile({ status, role }));
        start('/login');
        await login();
        expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
        expect(window.location.pathname).toBe(path);
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(1);
        expect(document.body.textContent).not.toContain(makeSession().access_token);
        expect(document.body.textContent).not.toContain(makeSession().refresh_token);
        expect(!!screen.queryByRole('link', { name: 'Администрирование' })).toBe(status === 'approved' && role === 'admin');
    });
    it('preserves username after a failed login across provider loading updates', async () => {
        mocks.service.signIn.mockRejectedValue({ code: 'invalid_credentials', message: 'private-error' });
        start('/login');
        await login('Member_1');
        expect(await screen.findByText('Неверное имя пользователя или пароль.')).toBeTruthy();
        expect((screen.getByLabelText('Имя пользователя') as HTMLInputElement).value).toBe('Member_1');
        expect(document.body.textContent).not.toContain('private-error');
    });
    it('returns to the original nested route after successful login', async () => {
        mocks.service.signIn.mockResolvedValue({ session: makeSession() });
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        start('/recipes/pie/edit?origin=saved#notes');
        await screen.findByRole('heading', { name: 'Вход' });
        await login();
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        expect(window.location.pathname + window.location.search + window.location.hash).toBe('/recipes/pie/edit?origin=saved#notes');
    });
    it('restores an approved session directly on a nested route', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        start('/recipes/pie/edit');
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        expect(window.location.pathname).toBe('/recipes/pie/edit');
    });
    it('registers a pending account and displays the approval page', async () => {
        mocks.service.signUp.mockResolvedValue({ session: makeSession() });
        mocks.service.getProfile.mockResolvedValue(makeProfile({ status: 'pending' }));
        start('/register');
        await registration();
        expect(await screen.findByRole('heading', { name: 'Заявка на рассмотрении' })).toBeTruthy();
        expect(mocks.service.signUp).toHaveBeenCalledWith({ username: 'new_member', password: 'password123' });
    });
    it('handles registration without a session without fetching a nonexistent profile', async () => {
        mocks.service.signUp.mockResolvedValue({ session: null });
        start('/register');
        await registration();
        expect(await screen.findByRole('heading', { name: 'Вход' })).toBeTruthy();
        expect(screen.getByText('Аккаунт создан. Войдите, чтобы проверить статус заявки.')).toBeTruthy();
        expect(mocks.service.getProfile).not.toHaveBeenCalled();
    });
    it('refreshes a pending profile and enters the application after approval', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValueOnce(makeProfile({ status: 'pending' })).mockResolvedValue(makeProfile());
        start('/account/status');
        await screen.findByRole('heading', { name: 'Заявка на рассмотрении' });
        await userEvent.click(screen.getByRole('button', { name: 'Обновить статус' }));
        expect(await screen.findByRole('heading', { level: 1, name: 'Все рецепты' })).toBeTruthy();
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(2);
    });
    it('revokes access and provides recovery when a profile refresh fails', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValueOnce(makeProfile({ status: 'pending' })).mockRejectedValue(new Error('private-profile-error'));
        start('/account/status');
        await screen.findByRole('heading', { name: 'Заявка на рассмотрении' });
        await userEvent.click(screen.getByRole('button', { name: 'Обновить статус' }));
        expect(await screen.findByRole('heading', { name: 'Не удалось загрузить профиль' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Повторить попытку' })).toBeTruthy();
        expect(screen.queryByRole('navigation')).toBeNull();
        expect(document.body.textContent).not.toContain('private-profile-error');
    });
    it('signs out through the existing service and returns to login', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        mocks.service.signOut.mockResolvedValue(undefined);
        start('/recipes');
        await screen.findByRole('heading', { name: 'Все рецепты' });
        // sidebar-desktop UI-045: on desktop, sign out is the «Выйти» item of the account menu.
        await userEvent.click(screen.getByRole('button', { name: 'Меню аккаунта, member_1' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Выйти' }));
        expect(await screen.findByRole('heading', { name: 'Вход' })).toBeTruthy();
        expect(mocks.service.signOut).toHaveBeenCalledTimes(1);
    });
});
