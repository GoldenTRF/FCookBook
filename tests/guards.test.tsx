import { Route, Routes } from 'react-router';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GuestRoute, AuthenticatedRoute, ApprovedRoute, AdminRoute } from '@/routes/auth-guards';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';
import { makeProfile, makeSession } from './authFixtures';

function GuardedRoutes() {
    return <Routes>
        <Route element={<GuestRoute />}>
            <Route path="/login" element={<h1>Вход</h1>} />
            <Route path="/register" element={<h1>Регистрация</h1>} />
        </Route>
        <Route element={<AuthenticatedRoute />}>
            <Route path="/account/status" element={<h1>Статус</h1>} />
            <Route element={<ApprovedRoute />}>
                <Route path="/" element={<h1>Главная</h1>} />
                <Route path="/recipes/:id/edit" element={<h1>Защищённый рецепт</h1>} />
                <Route element={<AdminRoute />}><Route path="/admin" element={<h1>Администрирование</h1>} /></Route>
            </Route>
        </Route>
    </Routes>;
}

describe('route authorization', () => {
    it.each(['/login', '/register'])('keeps guests on %s', path => {
        renderWithAuth(<GuardedRoutes />, makeAuth(), path);
        expect(screen.getByTestId('location').textContent).toBe(path);
    });
    it('redirects a guest requesting a nested recipe route to login', () => {
        renderWithAuth(<GuardedRoutes />, makeAuth(), '/recipes/pie/edit');
        expect(screen.getByTestId('location').textContent).toBe('/login');
        expect(screen.queryByText('Защищённый рецепт')).toBeNull();
    });
    it.each(['pending', 'rejected', 'blocked'] as const)('redirects %s users to account status', status => {
        renderWithAuth(<GuardedRoutes />, makeAuth({ session: makeSession(), profile: makeProfile({ status }), isAuthenticated: true }), '/admin');
        expect(screen.getByTestId('location').textContent).toBe('/account/status');
        expect(screen.queryByText('Администрирование')).toBeNull();
    });
    it('renders nested routes for approved members', () => {
        renderWithAuth(<GuardedRoutes />, memberAuth(), '/recipes/pie/edit');
        expect(screen.getByText('Защищённый рецепт')).toBeTruthy();
    });
    it('rejects members from administration', () => {
        renderWithAuth(<GuardedRoutes />, memberAuth(), '/admin');
        expect(screen.getByTestId('location').textContent).toBe('/');
        expect(screen.queryByText('Администрирование')).toBeNull();
    });
    it('allows approved administrators', () => {
        renderWithAuth(<GuardedRoutes />, memberAuth({ isAdmin: true, profile: makeProfile({ role: 'admin' }) }), '/admin');
        expect(screen.getByText('Администрирование')).toBeTruthy();
    });
    it.each(['/login', '/register'])('redirects approved guests away from %s to a safe requested route', path => {
        renderWithAuth(<GuardedRoutes />, memberAuth(), { pathname: path, state: { from: '/recipes/pie/edit' } });
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie/edit');
    });
    it('waits for initialization without redirecting or exposing protected content', () => {
        const { rerenderAuth } = renderWithAuth(<GuardedRoutes />, makeAuth({ isLoading: true }), '/recipes/pie/edit');
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie/edit');
        expect(screen.getByRole('status').textContent).toContain('Проверяем');
        expect(screen.queryByText('Защищённый рецепт')).toBeNull();
        rerenderAuth(memberAuth());
        expect(screen.getByText('Защищённый рецепт')).toBeTruthy();
    });
    it('keeps a guest form mounted while an authentication request is loading', () => {
        const { rerenderAuth } = renderWithAuth(<GuardedRoutes />, makeAuth(), '/login');
        const heading = screen.getByRole('heading');
        rerenderAuth(makeAuth({ isLoading: true }));
        expect(screen.getByRole('heading')).toBe(heading);
        expect(screen.getByTestId('location').textContent).toBe('/login');
    });
    it.each([null, 'Profile loading failed'])('routes an unverifiable profile to recovery: %s', error => {
        renderWithAuth(<GuardedRoutes />, makeAuth({ session: makeSession(), isAuthenticated: true, error }), '/recipes/pie/edit');
        expect(screen.getByTestId('location').textContent).toBe('/account/status');
    });
});
