import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';
import { makeProfile, makeSession } from './authFixtures';

vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));

describe('complete application route structure', () => {
    it('loads the route graph without Supabase environment configuration', async () => {
        vi.stubEnv('VITE_SUPABASE_URL', '');
        vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
        vi.resetModules();
        try {
            const routes = await import('@/app/router');
            expect(routes.AppRoutes).toBeTypeOf('function');
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it.each([
        ['/', 'Главная'], ['/recipes', 'Все рецепты'], ['/recipes/new', 'Добавление рецепта'],
        ['/recipes/pie', 'Просмотр рецепта'], ['/recipes/pie/edit', 'Редактирование рецепта'], ['/random', 'Случайное блюдо']
    ])('renders the approved member placeholder %s', (path, title) => {
        renderWithAuth(<AppRoutes />, memberAuth(), path);
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.getByText('Этот раздел пока в разработке.')).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(path);
    });
    it.each([['/admin', 'Администрирование'], ['/admin/users', 'Пользователи']])('renders admin page %s in one shell', async (path, title) => {
        renderWithAuth(<AppRoutes />, memberAuth({ isAdmin: true, profile: makeProfile({ role: 'admin' }) }), path);
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.getAllByRole('navigation')).toHaveLength(1);
        if (path === '/admin/users') {
            expect(await screen.findByRole('table', { name: 'Пользователи' })).toBeTruthy();
            expect(screen.queryByText('Этот раздел пока в разработке.')).toBeNull();
        }
    });
    it.each([['/login', 'Вход'], ['/register', 'Создание аккаунта']])('provides the public page %s', (path, title) => {
        renderWithAuth(<AppRoutes />, makeAuth(), path);
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.queryByRole('navigation')).toBeNull();
    });
    it('restores the requested nested route after authentication finishes', () => {
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, makeAuth(), '/recipes/pie/edit?source=saved#ingredients');
        expect(screen.getByTestId('location').textContent).toBe('/login');
        rerenderAuth(memberAuth());
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie/edit?source=saved#ingredients');
        expect(screen.getByRole('heading', { name: 'Редактирование рецепта' })).toBeTruthy();
    });
    it('keeps pending users on status until they are approved without a redirect loop', () => {
        const pending = makeAuth({ session: makeSession(), profile: makeProfile({ status: 'pending' }), isAuthenticated: true });
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, pending, '/recipes/pie');
        expect(screen.getByTestId('location').textContent).toBe('/account/status');
        expect(screen.getByRole('heading', { name: 'Заявка на рассмотрении' })).toBeTruthy();
        rerenderAuth(memberAuth());
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie');
    });
    it('does not follow an external post-login URL', () => {
        renderWithAuth(<AppRoutes />, memberAuth(), { pathname: '/login', state: { from: '//evil.example' } });
        expect(screen.getByTestId('location').textContent).toBe('/');
    });
    it('shows recovery when the authenticated profile cannot be verified', () => {
        renderWithAuth(<AppRoutes />, makeAuth({ session: makeSession(), isAuthenticated: true, error: 'private-details' }), '/admin/users');
        expect(screen.getByRole('heading', { name: 'Не удалось загрузить профиль' })).toBeTruthy();
        expect(screen.queryByRole('navigation')).toBeNull();
        expect(document.body.textContent).not.toContain('private-details');
    });
    it.each([
        [makeAuth(), '/login'],
        [memberAuth(), '/'],
        [makeAuth({ session: makeSession(), isAuthenticated: true, profile: makeProfile({ status: 'pending' }) }), '/account/status']
    ])('provides a not-found action appropriate to the current account', (auth, destination) => {
        renderWithAuth(<AppRoutes />, auth, '/not-a-real-page');
        expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeTruthy();
        expect(screen.getByRole('link', { name: /На главную|Перейти ко входу|Проверить статус/ }).getAttribute('href')).toBe(destination);
    });
});
