import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AccountStatusPage } from '@/pages/auth/AccountStatusPage';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';
import { makeProfile, makeSession } from './authFixtures';

function StatusRoutes() {
    return <Routes><Route path="/account/status" element={<AccountStatusPage />} />
        <Route path="/" element={<h1>Главная</h1>} />
        <Route path="/recipes/pie/edit" element={<h1>Редактирование рецепта</h1>} /></Routes>;
}

describe('account status page', () => {
    it.each([
        ['pending', 'Заявка на рассмотрении'],
        ['rejected', 'Заявка отклонена'],
        ['blocked', 'Аккаунт заблокирован']
    ] as const)('presents %s with refresh and logout actions', (status, title) => {
        renderWithAuth(<StatusRoutes />, memberAuth({ isApproved: false, profile: makeProfile({ status }) }), '/account/status');
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Обновить статус' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Выйти' })).toBeTruthy();
    });
    it('refreshes and returns an approved user to the original internal route', async () => {
        const auth = memberAuth({ isApproved: false, profile: makeProfile({ status: 'pending' }) });
        const { rerenderAuth } = renderWithAuth(<StatusRoutes />, auth, { pathname: '/account/status', state: { from: '/recipes/pie/edit' } });
        await userEvent.click(screen.getByRole('button', { name: 'Обновить статус' }));
        expect(auth.refreshProfile).toHaveBeenCalledTimes(1);
        rerenderAuth(memberAuth());
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie/edit');
    });
    it('safely presents a failed refresh without granting access', async () => {
        const auth = memberAuth({ isApproved: false, profile: makeProfile({ status: 'pending' }),
            refreshProfile: vi.fn().mockRejectedValue(new Error('private-backend-details')) });
        renderWithAuth(<StatusRoutes />, auth, '/account/status');
        await userEvent.click(screen.getByRole('button', { name: 'Обновить статус' }));
        expect(screen.getByRole('alert').textContent).toBe('Не удалось выполнить действие. Попробуйте позже.');
        expect(screen.getByTestId('location').textContent).toBe('/account/status');
        expect(document.body.textContent).not.toContain('private-backend-details');
    });
    it('provides recovery for a missing or failed profile', async () => {
        const auth = makeAuth({ session: makeSession(), isAuthenticated: true, error: 'private-error' });
        renderWithAuth(<StatusRoutes />, auth, '/account/status');
        expect(screen.getByRole('heading', { name: 'Не удалось загрузить профиль' })).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'Повторить попытку' }));
        expect(auth.refreshProfile).toHaveBeenCalledTimes(1);
        expect(document.body.textContent).not.toContain('private-error');
    });
    it('allows sign-out while profile verification is loading', async () => {
        const auth = makeAuth({ session: makeSession(), isAuthenticated: true, isLoading: true });
        renderWithAuth(<StatusRoutes />, auth, '/account/status');
        expect(screen.getByRole('status').textContent).toContain('Загружаем');
        await userEvent.click(screen.getByRole('button', { name: 'Выйти' }));
        await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
    });
    it('redirects an already approved account away from status', () => {
        renderWithAuth(<StatusRoutes />, memberAuth(), '/account/status');
        expect(screen.getByTestId('location').textContent).toBe('/');
    });
});
