import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '@/services/recipes';
import { deferred, makeProfile, makeSession } from './authFixtures';
import type { UserProfile, UserStatus } from '@/types/auth';
import { memberAuth, renderWithAuth } from './renderWithAuth';

vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
const service = vi.hoisted(() => ({ getUsers: vi.fn(), reviewUser: vi.fn() }));
const deletion = vi.hoisted(() => ({ deleteUser: vi.fn() }));
vi.mock('../src/services/auth', () => ({ authService: service }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: deletion }));
vi.mock('../src/services/recipes', async () => {
    const { MockRecipeSavedReadError } = await import('./recipeFixtures');
    return { RecipeSavedReadError: MockRecipeSavedReadError, recipeService: {
        listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(),
        createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
    } };
});

const administrator = memberAuth({
    isAdmin: true,
    profile: makeProfile({ id: 'admin-1', username: 'owner', role: 'admin' }),
    session: makeSession('admin-1')
});
const approved = makeProfile({
    id: '00000000-0000-4000-8000-000000000001', username: 'approved_member',
    reviewed_at: '2026-12-04T12:00:00Z', reviewed_by: '00000000-0000-4000-8000-000000000002'
});

beforeEach(() => {
    vi.resetAllMocks();
    service.getUsers.mockResolvedValue([approved]);
    // The root redirects to All recipes (UN-09), where an account that loses admin access lands.
    vi.mocked(recipeService.listRecipes).mockResolvedValue([]);
    vi.mocked(recipeService.listCategories).mockResolvedValue([]);
});

describe('administration users', () => {
    it('opens the user table in the existing admin shell with all profile fields and English status tabs', async () => {
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const table = await screen.findByRole('table', { name: 'Пользователи' });
        expect(screen.getAllByRole('navigation')).toHaveLength(1);
        for (const status of ['Approved', 'Pending', 'Rejected', 'Blocked']) {
            expect(screen.getByRole('tab', { name: status })).toBeTruthy();
        }
        expect(screen.getByRole('tab', { name: 'Approved' }).getAttribute('aria-selected')).toBe('true');
        for (const field of ['id', 'username', 'role', 'status', 'created_at', 'reviewed_at', 'reviewed_by']) {
            expect(within(table).getByRole('columnheader', { name: field })).toBeTruthy();
        }
        const row = within(table).getByRole('row', { name: /approved_member/ });
        for (const value of Object.values(approved)) {
            expect(within(row).getByText(value as string)).toBeTruthy();
        }
    });

    it('filters each status and supports keyboard tab navigation without hiding null profile fields', async () => {
        service.getUsers.mockResolvedValue([
            approved,
            makeProfile({ id: 'pending-1', username: 'pending_member', status: 'pending' }),
            makeProfile({ id: 'rejected-1', username: 'rejected_member', status: 'rejected' }),
            makeProfile({ id: 'blocked-1', username: 'blocked_member', status: 'blocked' })
        ]);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await screen.findByRole('row', { name: /approved_member/ });
        expect(screen.queryByRole('row', { name: /pending_member|rejected_member|blocked_member/ })).toBeNull();
        screen.getByRole('tab', { name: 'Approved' }).focus();
        await userEvent.keyboard('{ArrowRight}');
        expect(screen.getByRole('tab', { name: 'Pending' }).getAttribute('aria-selected')).toBe('true');
        const pending = await screen.findByRole('row', { name: /pending_member/ });
        expect(within(pending).getAllByText('—')).toHaveLength(2);
        await userEvent.click(screen.getByRole('tab', { name: 'Rejected' }));
        expect(screen.getByRole('row', { name: /rejected_member/ })).toBeTruthy();
        await userEvent.keyboard('{End}');
        expect(screen.getByRole('tab', { name: 'Blocked' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('row', { name: /blocked_member/ })).toBeTruthy();
        await userEvent.keyboard('{Home}');
        expect(screen.getByRole('tab', { name: 'Approved' }).getAttribute('aria-selected')).toBe('true');
    });

    it('announces loading and an empty result only after the request settles', async () => {
        const request = deferred<UserProfile[]>();
        service.getUsers.mockReturnValue(request.promise);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        expect(screen.getByRole('status').textContent).toBe('Загрузка пользователей…');
        expect(screen.queryByText('В этом статусе нет пользователей.')).toBeNull();
        await act(async () => request.resolve([]));
        expect(screen.queryByText('Загрузка пользователей…')).toBeNull();
        expect(screen.getByRole('status').textContent).toBe('В этом статусе нет пользователей.');
    });

    it('reports a safe list error and retries without displaying private backend details', async () => {
        service.getUsers.mockRejectedValueOnce(new Error('private-backend-detail'));
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить пользователей. Попробуйте ещё раз.');
        expect(screen.queryByText('Загрузка пользователей…')).toBeNull();
        expect(screen.queryByText('В этом статусе нет пользователей.')).toBeNull();
        expect(document.body.textContent).not.toContain('private-backend-detail');
        await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
        await screen.findByRole('row', { name: /approved_member/ });
        expect(screen.queryByRole('alert')).toBeNull();
        expect(service.getUsers).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['approved', 'Approved', 'Revoke', 'pending'],
        ['approved', 'Approved', 'Block', 'blocked'],
        ['pending', 'Pending', 'Approve', 'approved'],
        ['pending', 'Pending', 'Reject', 'rejected'],
        ['pending', 'Pending', 'Block', 'blocked'],
        ['rejected', 'Rejected', 'Revoke', 'pending'],
        ['rejected', 'Rejected', 'Block', 'blocked'],
        ['blocked', 'Blocked', 'Revoke', 'pending']
    ] as const)('reviews %s using %s / %s and reloads authoritative profile values', async (status, tab, action, targetStatus) => {
        const target = makeProfile({ ...approved, status });
        service.getUsers.mockResolvedValueOnce([target]).mockResolvedValueOnce([{ ...target, status: targetStatus }]);
        service.reviewUser.mockResolvedValue(undefined);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await waitFor(() => expect(service.getUsers).toHaveBeenCalledTimes(1));
        await userEvent.click(screen.getByRole('tab', { name: tab }));
        const row = await screen.findByRole('row', { name: /approved_member/ });
        await userEvent.click(within(row).getByRole('button', { name: action }));
        expect(service.reviewUser).toHaveBeenCalledExactlyOnceWith(approved.id, targetStatus);
        await waitFor(() => expect(service.getUsers).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull());
        const destination: Record<UserStatus, string> = { approved: 'Approved', pending: 'Pending', rejected: 'Rejected', blocked: 'Blocked' };
        await userEvent.click(screen.getByRole('tab', { name: destination[targetStatus] }));
        expect(screen.getByRole('row', { name: /approved_member/ })).toBeTruthy();
    });

    it('keeps the user and permits retry after a denied review, without exposing backend errors', async () => {
        service.reviewUser.mockRejectedValueOnce(new Error('private-denial')).mockResolvedValueOnce(undefined);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const row = await screen.findByRole('row', { name: /approved_member/ });
        await userEvent.click(within(row).getByRole('button', { name: 'Block' }));
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось изменить статус пользователя. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private-denial');
        expect(service.getUsers).toHaveBeenCalledTimes(1);
        expect(within(row).getByRole<HTMLButtonElement>('button', { name: 'Block' }).disabled).toBe(false);
        await userEvent.click(within(row).getByRole('button', { name: 'Block' }));
        await waitFor(() => expect(service.getUsers).toHaveBeenCalledTimes(2));
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('prevents duplicate and conflicting review actions while a mutation is in flight', async () => {
        const request = deferred<void>();
        service.reviewUser.mockReturnValue(request.promise);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const row = await screen.findByRole('row', { name: /approved_member/ });
        await userEvent.dblClick(within(row).getByRole('button', { name: 'Block' }));
        await userEvent.click(within(row).getByRole('button', { name: 'Revoke' }));
        expect(service.reviewUser).toHaveBeenCalledTimes(1);
        expect(within(row).getByRole<HTMLButtonElement>('button', { name: 'Revoke' }).disabled).toBe(true);
        await act(async () => request.resolve());
    });

    it('reports refresh failure after a successful review and offers list retry', async () => {
        service.reviewUser.mockResolvedValue(undefined);
        service.getUsers.mockResolvedValueOnce([approved]).mockRejectedValueOnce(new Error('private-refresh')).mockResolvedValueOnce([]);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const row = await screen.findByRole('row', { name: /approved_member/ });
        await userEvent.click(within(row).getByRole('button', { name: 'Block' }));
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить пользователей. Попробуйте ещё раз.');
        expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
        await waitFor(() => expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull());
        expect(service.reviewUser).toHaveBeenCalledTimes(1);
        expect(service.getUsers).toHaveBeenCalledTimes(3);
    });

    it.each([
        ['approved', 'Approved'], ['pending', 'Pending'], ['rejected', 'Rejected'], ['blocked', 'Blocked']
    ] as const)('protects administrator targets in %s', async (status, tab) => {
        service.getUsers.mockResolvedValue([makeProfile({ id: 'another-admin', username: 'protected_admin', role: 'admin', status })]);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await userEvent.click(screen.getByRole('tab', { name: tab }));
        const row = await screen.findByRole('row', { name: /protected_admin/ });
        expect(within(row).queryAllByRole('button')).toHaveLength(0);
        expect(within(row).getByText('Защищённый аккаунт')).toBeTruthy();
        expect(service.reviewUser).not.toHaveBeenCalled();
    });

    it('discards the previous administrator list immediately when the account changes', async () => {
        const request = deferred<UserProfile[]>();
        service.getUsers.mockResolvedValueOnce([approved]).mockReturnValueOnce(request.promise);
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await screen.findByRole('row', { name: /approved_member/ });
        rerenderAuth(memberAuth({ isAdmin: true, profile: makeProfile({ id: 'admin-2', role: 'admin' }), session: makeSession('admin-2') }));
        expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull();
        expect(service.getUsers).toHaveBeenCalledTimes(2);
        await act(async () => request.resolve([makeProfile({ id: 'second', username: 'second_list' })]));
        expect(screen.getByRole('row', { name: /second_list/ })).toBeTruthy();
    });

    it.each([
        ['approved', 'Approved', ['Revoke', 'Block', 'Delete approved_member']],
        ['pending', 'Pending', ['Approve', 'Reject', 'Block']],
        ['rejected', 'Rejected', ['Revoke', 'Block', 'Delete approved_member']],
        ['blocked', 'Blocked', ['Revoke', 'Delete approved_member']]
    ] as const)('provides exactly the approved action matrix for %s', async (status, tab, actions) => {
        service.getUsers.mockResolvedValue([makeProfile({ ...approved, status })]);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await userEvent.click(screen.getByRole('tab', { name: tab }));
        const row = await screen.findByRole('row', { name: /approved_member/ });
        expect(within(row).getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.textContent)).toEqual(actions);
    });

    it('requires confirmation naming the user, and cancellation does not delete the account', async () => {
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const trigger = await screen.findByRole('button', { name: 'Delete approved_member' });
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        const dialog = screen.getByRole('alertdialog', { name: 'Удалить пользователя approved_member?' });
        expect(dialog.textContent).toContain('Аккаунт и профиль будут удалены без возможности восстановления.');
        expect(deletion.deleteUser).not.toHaveBeenCalled();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Отмена' }));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(deletion.deleteUser).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(trigger);
    });

    // Issue #128 (owner decision 2026-12-22): white text on dark --destructive is 2.43:1; the filled states use
    // --primary-foreground, which meets 4.5:1 on --destructive in both themes (tests/designTokens.test.ts). The confirm
    // button hover uses the ADR 0020 --destructive-hover token instead of an opacity modifier.
    it('issue #128 uses primary-foreground text on the destructive fill of the trigger hover and the confirm button', async () => {
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const trigger = await screen.findByRole('button', { name: 'Delete approved_member' });
        const triggerClasses = trigger.className.split(/\s+/);
        expect(triggerClasses).toEqual(expect.arrayContaining(['hover:bg-destructive', 'hover:text-primary-foreground']));
        await userEvent.click(trigger);
        const confirmClasses = within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }).className.split(/\s+/);
        expect(confirmClasses).toEqual(expect.arrayContaining(['bg-destructive', 'text-primary-foreground', 'hover:bg-destructive-hover']));
        expect(confirmClasses).not.toContain('hover:bg-destructive/90');
        expect([...triggerClasses, ...confirmClasses].filter(name => name.includes('text-white'))).toEqual([]);
    });

    it('waits for confirmed deletion, prevents repeated submits and reloads the server list', async () => {
        const request = deferred<void>();
        deletion.deleteUser.mockReturnValue(request.promise);
        service.getUsers.mockResolvedValueOnce([approved]).mockResolvedValueOnce([]);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await userEvent.click(await screen.findByRole('button', { name: 'Delete approved_member' }));
        const dialog = screen.getByRole('alertdialog');
        await userEvent.dblClick(within(dialog).getByRole('button', { name: 'Delete' }));
        expect(deletion.deleteUser).toHaveBeenCalledExactlyOnceWith(approved.id);
        expect(screen.getByRole('alertdialog')).toBeTruthy();
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Delete' }).disabled).toBe(true);
        expect(service.getUsers).toHaveBeenCalledTimes(1);
        await act(async () => request.resolve());
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        await waitFor(() => expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull());
        expect(service.getUsers).toHaveBeenCalledTimes(2);
    });

    it('retains the confirmation and user after deletion fails, reports a safe error and allows retry', async () => {
        deletion.deleteUser.mockRejectedValueOnce(new Error('private-delete-failure')).mockResolvedValueOnce(undefined);
        service.getUsers.mockResolvedValueOnce([approved]).mockResolvedValueOnce([]);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await userEvent.click(await screen.findByRole('button', { name: 'Delete approved_member' }));
        const dialog = screen.getByRole('alertdialog');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Не удалось удалить пользователя. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private-delete-failure');
        expect(service.getUsers).toHaveBeenCalledTimes(1);
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Delete' }).disabled).toBe(false);
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(deletion.deleteUser).toHaveBeenCalledTimes(2);
    });

    it('ignores a late list response after switching administrator accounts', async () => {
        const oldRequest = deferred<UserProfile[]>();
        service.getUsers.mockReturnValueOnce(oldRequest.promise).mockResolvedValueOnce([makeProfile({ username: 'current_account_list' })]);
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        rerenderAuth(memberAuth({ isAdmin: true, profile: makeProfile({ id: 'admin-2', role: 'admin' }), session: makeSession('admin-2') }));
        await screen.findByRole('row', { name: /current_account_list/ });
        await act(async () => oldRequest.resolve([approved]));
        expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull();
        expect(screen.getByRole('row', { name: /current_account_list/ })).toBeTruthy();
    });

    it('does not restore the privileged list after admin access is lost during loading', async () => {
        const request = deferred<UserProfile[]>();
        service.getUsers.mockReturnValue(request.promise);
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        rerenderAuth(memberAuth());
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await act(async () => request.resolve([approved]));
        expect(screen.queryByRole('table', { name: 'Пользователи' })).toBeNull();
        expect(screen.queryByRole('row', { name: /approved_member/ })).toBeNull();
    });

    it('does not reload another account after an old administrator mutation settles', async () => {
        const mutation = deferred<void>();
        service.reviewUser.mockReturnValue(mutation.promise);
        service.getUsers.mockResolvedValueOnce([approved]).mockResolvedValueOnce([makeProfile({ username: 'current_account_list' })]);
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        const row = await screen.findByRole('row', { name: /approved_member/ });
        await userEvent.click(within(row).getByRole('button', { name: 'Block' }));
        rerenderAuth(memberAuth({ isAdmin: true, profile: makeProfile({ id: 'admin-2', role: 'admin' }), session: makeSession('admin-2') }));
        await screen.findByRole('row', { name: /current_account_list/ });
        await act(async () => mutation.resolve());
        expect(service.getUsers).toHaveBeenCalledTimes(2);
        expect(screen.getByRole('row', { name: /current_account_list/ })).toBeTruthy();
    });

    it('keeps a confirmed deletion busy until the authoritative refresh finishes', async () => {
        const refresh = deferred<UserProfile[]>();
        deletion.deleteUser.mockResolvedValue(undefined);
        service.getUsers.mockResolvedValueOnce([approved]).mockReturnValueOnce(refresh.promise);
        renderWithAuth(<AppRoutes />, administrator, '/admin/users');
        await userEvent.click(await screen.findByRole('button', { name: 'Delete approved_member' }));
        await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(service.getUsers).toHaveBeenCalledTimes(2));
        const dialog = screen.getByRole('alertdialog');
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Delete' }).disabled).toBe(true);
        await act(async () => refresh.resolve([]));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    });
});
