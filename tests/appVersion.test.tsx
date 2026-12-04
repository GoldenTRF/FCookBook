import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/common/AppShell';
import { AccountStatusPage } from '@/pages/auth/AccountStatusPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// A different build version catches hardcoded UI values without fetching server metadata.
vi.mock('../package.json', () => ({ version: '7.8.9' }));

function expectVersionBelow(button: HTMLElement) {
    const version = within(button.parentElement!).getByText('Версия 7.8.9');
    expect(button.nextElementSibling).toBe(version);
    expect(version.classList.contains('text-muted-foreground')).toBe(true);
    expect(version.classList.contains('text-left')).toBe(true);
}

describe('application build version (#9)', () => {
    it('shows the bundled version below login, muted and left aligned', () => {
        renderWithAuth(<LoginPage />);
        expectVersionBelow(screen.getByRole('button', { name: 'Войти' }));
    });
    it.each([false, true])('shows the bundled version below desktop logout (admin: %s)', admin => {
        renderWithAuth(<AppShell admin={admin} />, memberAuth({ isAdmin: admin }));
        expectVersionBelow(screen.getByRole('button', { name: 'Выйти' }));
    });
    it.each([false, true])('shows the bundled version below mobile logout (admin: %s)', async admin => {
        renderWithAuth(<AppShell admin={admin} />, memberAuth({ isAdmin: admin }));
        await userEvent.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const drawer = screen.getByRole('dialog', { name: 'Навигация' });
        expectVersionBelow(within(drawer).getByRole('button', { name: 'Выйти' }));
    });
    it('shows the bundled version below logout for an unapproved account', () => {
        renderWithAuth(<AccountStatusPage />, memberAuth({
            isApproved: false, profile: makeProfile({ status: 'pending' })
        }));
        expectVersionBelow(screen.getByRole('button', { name: 'Выйти' }));
    });
});
