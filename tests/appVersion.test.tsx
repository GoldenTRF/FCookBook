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
// AppShell hosts the create-recipe dialog, whose form imports the data layer; CI has no Supabase env.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

function expectVersionBelow(button: HTMLElement) {
    const version = within(button.parentElement!).getByText('v7.8.9');
    expect(button.nextElementSibling).toBe(version);
    expectVersionStyle(version);
}

function expectVersionStyle(version: HTMLElement) {
    expect(version.classList.contains('text-muted-foreground')).toBe(true);
    expect(version.classList.contains('text-left')).toBe(true);
}

describe('application build version (#9)', () => {
    it('shows the bundled version below login, muted and left aligned', () => {
        renderWithAuth(<LoginPage />);
        expectVersionBelow(screen.getByRole('button', { name: 'Войти' }));
    });
    it.each([false, true])('shows the bundled version below the desktop account row (admin: %s)', admin => {
        renderWithAuth(<AppShell admin={admin} />, memberAuth({ isAdmin: admin }));
        const logout = screen.getByRole('button', { name: 'Выйти' });
        const accountRow = logout.parentElement!.parentElement!;
        expect(within(accountRow).getByText('member_1')).toBeTruthy();
        const version = screen.getByText('v7.8.9');
        expect(accountRow.nextElementSibling).toBe(version);
        expectVersionStyle(version);
    });
    it.each([false, true])('shows the bundled version at the bottom below the mobile account row (admin: %s)', async admin => {
        renderWithAuth(<AppShell admin={admin} />, memberAuth({ isAdmin: admin }));
        await userEvent.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const drawer = within(screen.getByRole('dialog', { name: 'Навигация' }));
        const accountRow = drawer.getByText('member_1').parentElement!;
        const version = drawer.getByText('v7.8.9');
        expect(accountRow.nextElementSibling).toBe(version);
        expect(version.nextElementSibling).toBeNull();
        expectVersionStyle(version);
    });
    it('shows the bundled version below logout for an unapproved account', () => {
        renderWithAuth(<AccountStatusPage />, memberAuth({
            isApproved: false, profile: makeProfile({ status: 'pending' })
        }));
        expectVersionBelow(screen.getByRole('button', { name: 'Выйти' }));
    });
});
