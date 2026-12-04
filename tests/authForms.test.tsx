import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { makeAuth, renderWithAuth } from './renderWithAuth';
import { deferred } from './authFixtures';

function fillLogin(username = 'member_1', password = 'password123') {
    fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: username } });
    fireEvent.change(screen.getByLabelText('Пароль', { exact: true }), { target: { value: password } });
}

describe('login page', () => {
    it('submits normalized credentials with Enter and appropriate autocomplete', async () => {
        const auth = makeAuth();
        renderWithAuth(<LoginPage />, auth);
        fillLogin('  Member_1 ');
        const password = screen.getByLabelText('Пароль', { exact: true });
        expect(password.getAttribute('autocomplete')).toBe('current-password');
        expect(screen.getByLabelText('Имя пользователя').getAttribute('autocomplete')).toBe('username');
        password.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith({ username: 'member_1', password: 'password123' }));
    });
    it('preserves username and shows a safe Russian credential error', async () => {
        const auth = makeAuth({ signIn: vi.fn().mockRejectedValue({ code: 'invalid_credentials', message: 'raw-secret-token' }) });
        renderWithAuth(<LoginPage />, auth);
        fillLogin('Member_1');
        await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
        expect(await screen.findByText('Неверное имя пользователя или пароль.')).toBeTruthy();
        expect((screen.getByLabelText('Имя пользователя') as HTMLInputElement).value).toBe('Member_1');
        expect(document.body.textContent).not.toContain('raw-secret-token');
    });
    it('prevents duplicate submissions while a login is pending', async () => {
        const pending = deferred<void>();
        const auth = makeAuth({ signIn: vi.fn().mockReturnValue(pending.promise) });
        renderWithAuth(<LoginPage />, auth);
        fillLogin();
        fireEvent.submit(screen.getByRole('form', { name: 'Форма входа' }));
        fireEvent.submit(screen.getByRole('form', { name: 'Форма входа' }));
        await waitFor(() => expect(auth.signIn).toHaveBeenCalledTimes(1));
        expect((screen.getByRole('button', { name: 'Входим…' }) as HTMLButtonElement).disabled).toBe(true);
        await act(async () => pending.resolve());
    });
    it('associates username validation errors and blocks invalid submission', async () => {
        const auth = makeAuth();
        renderWithAuth(<LoginPage />, auth);
        fillLogin('имя');
        await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
        const error = await screen.findByText(/Имя должно содержать от 3 до 24/);
        expect(screen.getByLabelText('Имя пользователя').getAttribute('aria-describedby')).toBe(error.id);
        expect(screen.getByLabelText('Имя пользователя').getAttribute('aria-invalid')).toBe('true');
        expect(auth.signIn).not.toHaveBeenCalled();
    });
    it('toggles password visibility without submitting', async () => {
        const auth = makeAuth();
        renderWithAuth(<LoginPage />, auth);
        await userEvent.click(screen.getByRole('button', { name: 'Показать пароль' }));
        expect(screen.getByLabelText('Пароль', { exact: true }).getAttribute('type')).toBe('text');
        await userEvent.click(screen.getByRole('button', { name: 'Скрыть пароль' }));
        expect(screen.getByLabelText('Пароль', { exact: true }).getAttribute('type')).toBe('password');
        expect(auth.signIn).not.toHaveBeenCalled();
    });
});

describe('registration page', () => {
    function show(auth = makeAuth()) {
        return renderWithAuth(<Routes><Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<h1>Вход после регистрации</h1>} /></Routes>, auth, '/register');
    }
    it('provides independent visibility controls for both registration passwords', async () => {
        const auth = makeAuth();
        show(auth);
        await userEvent.click(screen.getByRole('button', { name: 'Показать подтверждение пароля' }));
        expect(screen.getByLabelText('Повторите пароль').getAttribute('type')).toBe('text');
        expect(screen.getByLabelText('Пароль', { exact: true }).getAttribute('type')).toBe('password');
        await userEvent.click(screen.getByRole('button', { name: 'Показать пароль' }));
        expect(screen.getByLabelText('Пароль', { exact: true }).getAttribute('type')).toBe('text');
        expect(auth.signUp).not.toHaveBeenCalled();
    });
    it('keeps registration busy when duplicate submit events arrive', async () => {
        const pending = deferred<void>();
        const auth = makeAuth({ signUp: vi.fn().mockReturnValue(pending.promise) });
        show(auth);
        fillLogin();
        fireEvent.change(screen.getByLabelText('Повторите пароль'), { target: { value: 'password123' } });
        fireEvent.submit(screen.getByRole('form', { name: 'Форма регистрации' }));
        fireEvent.submit(screen.getByRole('form', { name: 'Форма регистрации' }));
        await waitFor(() => expect(auth.signUp).toHaveBeenCalledTimes(1));
        expect((screen.getByRole('button', { name: 'Создаём аккаунт…' }) as HTMLButtonElement).disabled).toBe(true);
        await act(async () => pending.resolve());
    });
    it('explains approval, submits normalized credentials and handles registration without a session', async () => {
        const auth = makeAuth();
        show(auth);
        expect(screen.getByText(/после её одобрения/)).toBeTruthy();
        fillLogin(' NEW_member ');
        fireEvent.change(screen.getByLabelText('Повторите пароль'), { target: { value: 'password123' } });
        expect(screen.getByLabelText('Пароль', { exact: true }).getAttribute('autocomplete')).toBe('new-password');
        await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
        await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith({ username: 'new_member', password: 'password123' }));
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/login'));
    });
    it('rejects short passwords and mismatched confirmation', async () => {
        const auth = makeAuth();
        show(auth);
        fillLogin('member_1', 'short');
        fireEvent.change(screen.getByLabelText('Повторите пароль'), { target: { value: 'different' } });
        await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
        expect(await screen.findByText('Пароль должен содержать не менее 8 символов.')).toBeTruthy();
        const error = screen.getByText('Пароли не совпадают.');
        expect(screen.getByLabelText('Повторите пароль').getAttribute('aria-describedby')).toBe(error.id);
        expect(auth.signUp).not.toHaveBeenCalled();
    });
    it('shows a safe duplicate username message', async () => {
        const auth = makeAuth({ signUp: vi.fn().mockRejectedValue({ code: 'user_already_exists', message: 'backend-identifier' }) });
        show(auth);
        fillLogin();
        fireEvent.change(screen.getByLabelText('Повторите пароль'), { target: { value: 'password123' } });
        await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
        expect(await screen.findByText('Не удалось создать аккаунт с этим именем. Попробуйте другое.')).toBeTruthy();
        expect(document.body.textContent).not.toContain('backend-identifier');
    });
});
