import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/common/AppShell';
import type { AuthContextValue } from '@/contexts/AuthContext';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// docs/ui-specs/sidebar-desktop.md UI-029..UI-047: the desktop account button and its menu. jsdom has no layout, so
// geometry and colours are asserted as class contracts.
// A different build version catches a hardcoded version in the menu.
vi.mock('../package.json', () => ({ version: '7.8.9' }));
// AppShell hosts the create-recipe dialog, whose form imports the data layer; CI has no Supabase env.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

beforeEach(() => localStorage.clear());

const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const precedes = (first: Node, second: Node) => (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
// While the menu is open, Radix marks the rest of the page aria-hidden, so the button is found with `hidden: true`.
const accountButton = () => within(screen.getByRole('complementary', { hidden: true })).getByRole('button', { name: /^Меню аккаунта, /, hidden: true });
// The open Radix menu makes the rest of the page inert (`pointer-events: none`), as a click outside does in a browser.
const setup = () => userEvent.setup({ pointerEventsCheck: 0 });

function renderShell(overrides: Partial<AuthContextValue> = {}) {
    const auth = memberAuth({ profile: makeProfile({ username: 'marina' }), ...overrides });
    renderWithAuth(<AppShell />, auth);
    return auth;
}
async function openMenu(user: ReturnType<typeof setup>) {
    await user.click(accountButton());
    return screen.findByRole('menu');
}

describe('desktop account button (sidebar-desktop)', () => {
    it('UI-030 UI-031 UI-032 UI-033 UI-034 shows avatar, name and chevrons without a role line for a member', () => {
        renderShell();
        const button = screen.getByRole('button', { name: 'Меню аккаунта, marina' });
        expect(button).toBe(accountButton());
        expect(button.getAttribute('aria-haspopup')).toBe('menu');
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(classes(button)).toEqual(expect.arrayContaining(['h-13', 'w-full', 'p-2', 'gap-2.5', 'rounded-(--radius-control)',
            'hover:bg-sidebar-hover', 'active:bg-sidebar-hover', 'data-[state=open]:bg-sidebar-hover', 'focus-visible:ring-2',
            'focus-visible:ring-inset', 'focus-visible:ring-ring']));
        const avatar = within(button).getByText('M');
        expect(avatar.getAttribute('aria-hidden')).toBe('true');
        expect(classes(avatar)).toEqual(expect.arrayContaining(['size-8', 'rounded-full', 'bg-sidebar-active-item', 'text-sm', 'font-medium', 'text-foreground']));
        const name = within(button).getByText('marina');
        expect(classes(name)).toEqual(expect.arrayContaining(['truncate', 'text-sm', 'font-medium', 'text-foreground']));
        expect(within(button).queryByText('Администратор')).toBeNull();
        const chevrons = button.querySelector('svg.lucide-chevrons-up-down');
        expect(button.lastElementChild).toBe(chevrons);
        expect(chevrons?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(chevrons)).toEqual(expect.arrayContaining(['size-5', 'text-icon']));
    });
    it('UI-032 adds the «Администратор» line for an approved administrator', () => {
        renderShell({ isAdmin: true });
        const role = within(screen.getByRole('button', { name: 'Меню аккаунта, marina' })).getByText('Администратор');
        expect(classes(role)).toEqual(expect.arrayContaining(['truncate', 'text-xs', 'text-muted-foreground']));
    });
});

describe('desktop account menu (sidebar-desktop)', () => {
    it('UI-034 UI-035 UI-036 UI-037 UI-038 UI-042 UI-043 UI-044 opens above the button with theme, sign out and version', async () => {
        const user = setup();
        renderShell();
        const menu = await openMenu(user);
        expect(accountButton().getAttribute('aria-expanded')).toBe('true');
        expect(accountButton().getAttribute('data-state')).toBe('open');
        expect(menu.getAttribute('data-side')).toBe('top');
        expect(menu.getAttribute('data-align')).toBe('start');
        expect(classes(menu)).toEqual(expect.arrayContaining(['rounded-(--radius-control)', 'shadow-(--shadow-menu)', 'ring-0', 'p-1', 'bg-popover']));
        expect(classes(menu)).not.toContain('shadow-md');
        expect(classes(menu)).not.toContain('ring-1');

        const scope = within(menu);
        const label = scope.getByText('Тема');
        expect(classes(label)).toEqual(expect.arrayContaining(['px-2', 'pt-2', 'pb-1', 'text-xs', 'font-normal', 'text-muted-foreground']));
        const group = scope.getByRole('group', { name: 'Тема' });
        const radios = within(group).getAllByRole('menuitemradio');
        expect(radios.map(item => item.textContent)).toEqual(['Светлая', 'Тёмная', 'Системная']);
        radios.forEach((item, index) => {
            const icon = item.querySelector(`svg.lucide-${['sun', 'moon', 'monitor'][index]}`);
            expect(icon?.getAttribute('aria-hidden')).toBe('true');
            expect(classes(icon)).toEqual(expect.arrayContaining(['size-4']));
            expect(classes(item)).toEqual(expect.arrayContaining(['h-8', 'px-2', 'gap-2', 'rounded-(--radius-control)', 'text-sm',
                'text-popover-foreground', 'focus:bg-accent']));
        });
        const [first, second] = scope.getAllByRole('separator');
        const logout = scope.getByRole('menuitem', { name: 'Выйти' });
        expect(logout.getAttribute('data-variant')).toBe('destructive');
        expect(classes(logout)).toEqual(expect.arrayContaining(['h-8', 'px-2', 'gap-2', 'rounded-(--radius-control)',
            'data-[variant=destructive]:focus:bg-accent', 'dark:data-[variant=destructive]:focus:bg-accent']));
        expect(classes(logout.querySelector('svg.lucide-log-out'))).toContain('size-4');
        const version = scope.getByText('Версия 7.8.9');
        expect(version.closest('[role="menuitem"], [role="menuitemradio"]')).toBeNull();
        expect(version.hasAttribute('tabindex')).toBe(false);
        expect(classes(version)).toEqual(expect.arrayContaining(['px-2', 'pt-1', 'pb-1.5', 'text-xs', 'text-muted-foreground']));
        expect([label, group, first, logout, second, version].every((node, index, nodes) => index === 0 || precedes(nodes[index - 1], node))).toBe(true);
        expect(scope.getAllByRole('menuitem')).toEqual([logout]);
    });
    it('UI-040 checks the current theme with weight and a primary check', async () => {
        const user = setup();
        renderShell();
        const menu = within(await openMenu(user));
        for (const [name, checked] of [['Светлая', false], ['Тёмная', false], ['Системная', true]] as const) {
            const item = menu.getByRole('menuitemradio', { name });
            expect(item.getAttribute('aria-checked'), name).toBe(String(checked));
            expect(classes(item), name).toContain('data-[state=checked]:font-medium');
            expect(item.querySelector('svg.lucide-check') !== null, name).toBe(checked);
        }
        expect(classes(menu.getByRole('menuitemradio', { name: 'Системная' }))).toContain('[&_[data-slot=dropdown-menu-radio-item-indicator]_svg]:text-primary!');
    });
    it('UI-041 applies a chosen theme at once and keeps the menu open, by click and by keyboard', async () => {
        const user = setup();
        renderShell();
        const menu = await openMenu(user);
        await user.click(within(menu).getByRole('menuitemradio', { name: 'Тёмная' }));
        expect(localStorage.getItem('fcookbook-theme')).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(menu.isConnected).toBe(true);
        expect(within(menu).getByRole('menuitemradio', { name: 'Тёмная' }).getAttribute('aria-checked')).toBe('true');

        within(menu).getByRole('menuitemradio', { name: 'Светлая' }).focus();
        await user.keyboard('{Enter}');
        expect(localStorage.getItem('fcookbook-theme')).toBe('light');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(screen.getByRole('menu')).toBe(menu);
        expect(within(menu).getByRole('menuitemradio', { name: 'Светлая' }).getAttribute('aria-checked')).toBe('true');
    });
    it.each(['{Enter}', ' '])('UI-047 opens with %s, moves with arrows past non-items and closes with Escape', async key => {
        const user = setup();
        renderShell();
        accountButton().focus();
        await user.keyboard(key);
        const menu = within(await screen.findByRole('menu'));
        await waitFor(() => expect(document.activeElement).toBe(menu.getByRole('menuitemradio', { name: 'Светлая' })));
        for (const name of ['Тёмная', 'Системная']) {
            await user.keyboard('{ArrowDown}');
            expect(document.activeElement).toBe(menu.getByRole('menuitemradio', { name }));
        }
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(menu.getByRole('menuitem', { name: 'Выйти' }));
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(menu.getByRole('menuitem', { name: 'Выйти' }));
        await user.keyboard('{ArrowUp}');
        expect(document.activeElement).toBe(menu.getByRole('menuitemradio', { name: 'Системная' }));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(accountButton());
        expect(accountButton().getAttribute('aria-expanded')).toBe('false');
    });
    it('UI-047 closes on an outside click and on the account button, returning focus to it', async () => {
        const user = setup();
        renderShell();
        await openMenu(user);
        await user.click(document.body);
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(accountButton());
        await openMenu(user);
        await user.click(accountButton());
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(accountButton());
    });
});

describe('signing out from the account menu (sidebar-desktop)', () => {
    it('UI-045 UI-046 holds the menu open while pending, ignores repeats, then reports a failure in the error toast', async () => {
        const user = setup();
        const request = deferred<void>();
        const auth = renderShell({ signOut: vi.fn().mockReturnValueOnce(request.promise).mockResolvedValue(undefined) });
        const menu = await openMenu(user);
        await user.click(within(menu).getByRole('menuitem', { name: 'Выйти' }));
        const pending = within(menu).getByRole('menuitem', { name: 'Выходим…' });
        expect(pending.getAttribute('aria-disabled')).toBe('true');
        expect(pending.hasAttribute('data-disabled')).toBe(true);
        expect(auth.signOut).toHaveBeenCalledTimes(1);

        await user.keyboard('{Escape}');
        await user.click(document.body);
        await user.click(accountButton());
        await user.click(pending);
        expect(screen.getByRole('menu')).toBe(menu);
        expect(accountButton().getAttribute('aria-expanded')).toBe('true');
        expect(auth.signOut).toHaveBeenCalledTimes(1);

        request.reject(new Error('raw-secret-detail'));
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toBe('Не удалось выполнить действие. Попробуйте позже.');
        // toasts.md UI-005, UI-026: the sign-out failure is an Error toast of the shared template.
        expect(within(alert).getByRole('button', { name: 'Закрыть уведомление' })).toBeTruthy();
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(accountButton()));
        expect(document.body.textContent).not.toContain('raw-secret-detail');

        const reopened = within(await openMenu(user));
        expect(reopened.getByRole('menuitem', { name: 'Выйти' }).hasAttribute('aria-disabled')).toBe(false);
    });
    it('UI-046 starts the existing sign-out once and shows no error on success', async () => {
        const user = setup();
        const auth = renderShell();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Выйти' }));
        await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
