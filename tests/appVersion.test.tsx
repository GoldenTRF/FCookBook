import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/common/AppShell';
import { AccountStatusPage } from '@/pages/auth/AccountStatusPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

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
    // sidebar-desktop UI-043: on desktop the version is the last row of the account menu, not a row in the panel.
    it.each([false, true])('shows the bundled version as the last row of the desktop account menu (admin: %s)', async admin => {
        renderWithAuth(<AppShell admin={admin} />, memberAuth({ isAdmin: admin }));
        expect(within(screen.getByRole('complementary')).queryByText(/7\.8\.9/)).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Меню аккаунта, member_1' }));
        const menu = await screen.findByRole('menu');
        const version = within(menu).getByText('Версия 7.8.9');
        expect(menu.lastElementChild).toBe(version);
        expect(version.classList.contains('text-muted-foreground')).toBe(true);
    });
    // mobile-top-bar-sheet UI-037, UI-043: the version moved from the ☰ sheet to /account (account-page UI-023).
    it.each([[390, false], [834, false], [834, true]])('shows no version in the %s px ☰ sheet (admin: %s)', async (width, admin) => {
        setViewport(width);
        renderWithAuth(<AppShell admin={admin} />, memberAuth({ isAdmin: admin }));
        await userEvent.click(screen.getByRole('button', { name: 'Открыть меню' }));
        expect(within(screen.getByRole('dialog', { name: 'Навигация' })).queryByText(/7\.8\.9/)).toBeNull();
    });
    it('shows the bundled version below logout for an unapproved account', () => {
        renderWithAuth(<AccountStatusPage />, memberAuth({
            isApproved: false, profile: makeProfile({ status: 'pending' })
        }));
        expectVersionBelow(screen.getByRole('button', { name: 'Выйти' }));
    });
});
