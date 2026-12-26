import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthCard } from '@/components/common/AuthCard';
import { SignOutButton } from '@/components/common/SignOutButton';
import { AuthLayout } from '@/layouts/AuthLayout';
import { AccountStatusPage } from '@/pages/auth/AccountStatusPage';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';
import { deferred, makeProfile, makeSession } from './authFixtures';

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

// docs/ui-specs/account-status.md (#181). jsdom has no stylesheet and no media queries, so the look is asserted as the
// rendered token-class contract (as in authPages), and structure through roles and names.
const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];

describe('account-status AuthCard status tile', () => {
    it('UI-002 renders the tile as the first block section, above the heading group', () => {
        render(<AuthCard title="Заявка" description="Описание" tile={<div data-testid="tile" />}><p>Действия</p></AuthCard>);
        const block = screen.getByRole('region', { name: 'Заявка' });
        const sections = [...block.children];
        expect(sections).toHaveLength(3);
        expect(sections[0]).toBe(screen.getByTestId('tile'));
        expect(within(sections[1] as HTMLElement).getByRole('heading', { level: 1, name: 'Заявка' })).toBeTruthy();
        expect(sections[2].textContent).toBe('Действия');
    });
});

const actionButtonClasses = ['h-11', 'sm:h-10', 'w-full', 'rounded-(--radius-control)', 'px-4', 'gap-2', 'text-sm', 'font-medium',
    'focus-visible:ring-3', 'focus-visible:ring-ring/50', 'disabled:opacity-50', 'disabled:pointer-events-none'];

function expectActionButton(button: HTMLElement) {
    expect(classes(button)).toEqual(expect.arrayContaining(actionButtonClasses));
    expect(classes(button)).not.toContain('h-12');
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
}

describe('account-status SignOutButton', () => {
    it('UI-008 UI-011 is a full-width outline button with the input border, card fill, muted hover and secondary press', () => {
        renderWithAuth(<SignOutButton />, memberAuth());
        const button = screen.getByRole('button', { name: 'Выйти' });
        expectActionButton(button);
        expect(classes(button)).toEqual(expect.arrayContaining(['border', 'border-input', 'bg-card', 'text-foreground', 'hover:bg-muted',
            'active:bg-secondary', 'dark:border-input', 'dark:bg-card', 'dark:hover:bg-muted', 'dark:active:bg-secondary']));
        for (const replaced of ['border-border', 'bg-background', 'dark:bg-input/30', 'dark:hover:bg-input/50']) expect(classes(button)).not.toContain(replaced);
    });
    it('UI-007 UI-013 UI-014 stacks the button, the version and the sign-out error 8 px apart', async () => {
        renderWithAuth(<SignOutButton />, memberAuth({ signOut: vi.fn().mockRejectedValue(new Error('private-backend-details')) }));
        await userEvent.click(screen.getByRole('button', { name: 'Выйти' }));
        const error = await screen.findByRole('alert');
        expect(error.textContent).toBe('Не удалось выполнить действие. Попробуйте позже.');
        expect(classes(error)).toEqual(expect.arrayContaining(['text-sm', 'text-destructive']));
        const group = error.parentElement!;
        expect(classes(group)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-2']));
        expect([...group.children].map(child => child.tagName)).toEqual(['BUTTON', 'P', 'P']);
        expect(group.children[1].textContent).toMatch(/^v\d+\.\d+\.\d+/);
        expect(classes(group.children[1])).toEqual(expect.arrayContaining(['text-left', 'text-xs', 'text-muted-foreground']));
    });
    it('UI-012 reads «Выходим…» and is disabled while signing out', async () => {
        const pending = deferred<undefined>();
        renderWithAuth(<SignOutButton />, memberAuth({ signOut: vi.fn().mockReturnValue(pending.promise) }));
        await userEvent.click(screen.getByRole('button', { name: 'Выйти' }));
        expect((screen.getByRole('button', { name: 'Выходим…' }) as HTMLButtonElement).disabled).toBe(true);
        await act(async () => pending.resolve(undefined));
        expect((screen.getByRole('button', { name: 'Выйти' }) as HTMLButtonElement).disabled).toBe(false);
    });
});

const pendingAuth = () => memberAuth({ isApproved: false, profile: makeProfile({ status: 'pending' }) });
const blockOf = (title: string) => screen.getByRole('region', { name: title });

describe('account-status page layout', () => {
    it.each([
        ['pending', 'Заявка на рассмотрении', memberAuth({ isApproved: false, profile: makeProfile({ status: 'pending' }) }), 'lucide-clock-3', ['bg-sidebar-active-item', 'text-primary']],
        ['rejected', 'Заявка отклонена', memberAuth({ isApproved: false, profile: makeProfile({ status: 'rejected' }) }), 'lucide-user-x', ['bg-warning-soft', 'text-warning-strong']],
        ['blocked', 'Аккаунт заблокирован', memberAuth({ isApproved: false, profile: makeProfile({ status: 'blocked' }) }), 'lucide-lock-keyhole', ['bg-secondary', 'text-secondary-foreground']],
        ['loading', 'Проверяем профиль', makeAuth({ session: makeSession(), isAuthenticated: true, isLoading: true }), 'lucide-shield-alert', ['bg-muted', 'text-muted-foreground']],
        ['error', 'Не удалось загрузить профиль', makeAuth({ session: makeSession(), isAuthenticated: true }), 'lucide-shield-alert', ['bg-destructive-soft', 'text-destructive']]
    ] as const)('UI-003 UI-004 UI-016 shows the %s tile', (_state, title, auth, icon, tone) => {
        renderWithAuth(<StatusRoutes />, auth, '/account/status');
        const tile = blockOf(title).firstElementChild!;
        expect(tile.getAttribute('aria-hidden')).toBe('true');
        expect(classes(tile)).toEqual(expect.arrayContaining(['flex', 'size-14', 'items-center', 'justify-center', 'rounded-2xl', ...tone]));
        expect(classes(tile).some(name => name === 'border' || name === 'mb-6')).toBe(false);
        expect(tile.querySelector('svg')?.classList.contains(icon)).toBe(true);
        expect(classes(tile.querySelector('svg'))).toContain('size-7');
    });
    it('UI-002 UI-007 stacks tile, heading and actions 24 px apart with no gap for absent sections', () => {
        renderWithAuth(<StatusRoutes />, pendingAuth(), '/account/status');
        const content = blockOf('Заявка на рассмотрении').children[2].firstElementChild!;
        expect(classes(content)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-6']));
        expect(content.children).toHaveLength(1);
        const actions = content.children[0];
        expect(classes(actions)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-3']));
        expect(actions.children[0]).toBe(screen.getByRole('button', { name: 'Обновить статус' }));
        expect(actions.children[1].firstElementChild).toBe(screen.getByRole('button', { name: 'Выйти' }));
        expect(document.querySelector('[class*="mb-"]')).toBeNull();
    });
    it('UI-002 UI-005 UI-006 UI-015 orders the status line before the refresh error alert, above the actions', async () => {
        const auth = memberAuth({ isApproved: false, profile: makeProfile({ status: 'pending' }),
            refreshProfile: vi.fn().mockRejectedValue(new Error('private-backend-details')) });
        const { rerenderAuth } = renderWithAuth(<StatusRoutes />, auth, '/account/status');
        await userEvent.click(screen.getByRole('button', { name: 'Обновить статус' }));
        rerenderAuth({ ...auth, isLoading: true });
        const content = blockOf('Заявка на рассмотрении').children[2].firstElementChild!;
        const [status, alert, actions] = [...content.children];
        expect(status).toBe(screen.getByRole('status'));
        expect(status.textContent).toBe('Загружаем данные аккаунта…');
        expect(classes(status)).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground']));
        expect(alert).toBe(screen.getByRole('alert'));
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-destructive-soft', 'text-destructive', 'border-0', 'rounded-[8px]', 'px-4', 'py-3']));
        expect(alert.querySelector('svg')).toBeNull();
        expect(actions.contains(screen.getByRole('button', { name: 'Обновить статус' }))).toBe(true);
    });
    it('UI-008 UI-009 renders the refresh action as a 44/40 px primary button', () => {
        renderWithAuth(<StatusRoutes />, pendingAuth(), '/account/status');
        const button = screen.getByRole('button', { name: 'Обновить статус' });
        expectActionButton(button);
        expect(classes(button)).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground', 'hover:bg-primary-hover']));
        expect(button.querySelector('svg')?.classList.contains('lucide-refresh-cw')).toBe(true);
    });
    it('UI-010 disables the refresh action and spins its icon, except with reduced motion, while loading or refreshing', async () => {
        const loading = makeAuth({ session: makeSession(), isAuthenticated: true, isLoading: true });
        const { unmount } = renderWithAuth(<StatusRoutes />, loading, '/account/status');
        const retry = screen.getByRole('button', { name: 'Повторить попытку' }) as HTMLButtonElement;
        expect(retry.disabled).toBe(true);
        expect(classes(retry.querySelector('svg'))).toEqual(expect.arrayContaining(['animate-spin', 'motion-reduce:animate-none']));
        unmount();
        const pending = deferred<undefined>();
        renderWithAuth(<StatusRoutes />, memberAuth({ isApproved: false, profile: makeProfile({ status: 'pending' }), refreshProfile: vi.fn().mockReturnValue(pending.promise) }), '/account/status');
        await userEvent.click(screen.getByRole('button', { name: 'Обновить статус' }));
        const busy = screen.getByRole('button', { name: 'Обновляем…' }) as HTMLButtonElement;
        expect(busy.disabled).toBe(true);
        expect(classes(busy.querySelector('svg'))).toEqual(expect.arrayContaining(['animate-spin', 'motion-reduce:animate-none']));
        expect((screen.getByRole('button', { name: 'Выйти' }) as HTMLButtonElement).disabled).toBe(false);
        await act(async () => pending.resolve(undefined));
        expect(classes(screen.getByRole('button', { name: 'Обновить статус' }).querySelector('svg'))).not.toContain('animate-spin');
    });
    it('UI-017 UI-018 tabs through logo, theme switcher, refresh and sign-out, with one h1', async () => {
        renderWithAuth(<AuthLayout><StatusRoutes /></AuthLayout>, pendingAuth(), '/account/status');
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        const order: (Element | null)[] = [];
        for (let step = 0; step < 4; step++) { await userEvent.tab(); order.push(document.activeElement); }
        const [logo, theme] = screen.getAllByRole('banner')[0].querySelectorAll('a, button');
        expect(order).toEqual([logo, theme, screen.getByRole('button', { name: 'Обновить статус' }), screen.getByRole('button', { name: 'Выйти' })]);
        expect(logo.tagName).toBe('A');
        expect(theme.tagName).toBe('BUTTON');
    });
});
