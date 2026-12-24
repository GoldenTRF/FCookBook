import { useEffect, useRef, useState } from 'react';
import { Tabs } from 'radix-ui';
import { authService } from '@/services/auth';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { adminUsersService } from '@/services/admin-users';
import { DeleteUserButton } from '@/components/admin/DeleteUserButton';
import type { UserProfile, UserStatus } from '@/types/auth';

const statuses: { value: UserStatus; label: string }[] = [
    { value: 'approved', label: 'Approved' },
    { value: 'pending', label: 'Pending' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'blocked', label: 'Blocked' }
];
const fields: (keyof UserProfile)[] = ['id', 'username', 'role', 'status', 'created_at', 'reviewed_at', 'reviewed_by'];
const reviewActions: Record<UserStatus, { label: string; status: UserStatus }[]> = {
    approved: [{ label: 'Revoke', status: 'pending' }, { label: 'Block', status: 'blocked' }],
    pending: [{ label: 'Approve', status: 'approved' }, { label: 'Reject', status: 'rejected' }, { label: 'Block', status: 'blocked' }],
    rejected: [{ label: 'Revoke', status: 'pending' }, { label: 'Block', status: 'blocked' }],
    blocked: [{ label: 'Revoke', status: 'pending' }]
};

export function UsersPage() {
    const { session } = useAuth();
    return <UserDirectory key={session?.user.id} />;
}

function UserDirectory() {
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const active = useRef(false);
    useEffect(() => {
        active.current = true;
        return () => { active.current = false; };
    }, []);
    useEffect(() => {
        let requestActive = true;
        void authService.getUsers().then(loaded => {
            if (requestActive) setUsers(loaded);
        }).catch(() => {
            if (requestActive) { setUsers([]); setError(true); }
        }).finally(() => { if (requestActive) setLoading(false); });
        return () => { requestActive = false; };
    }, [revision]);

    async function refresh() {
        if (!active.current) return;
        setLoading(true);
        setError(false);
        try {
            const loaded = await authService.getUsers();
            if (active.current) setUsers(loaded);
        } catch {
            if (active.current) { setUsers([]); setError(true); }
        } finally {
            if (active.current) setLoading(false);
        }
    }

    async function review(userId: string, status: UserStatus) {
        setBusy(true);
        setActionError(null);
        try {
            await authService.reviewUser(userId, status);
            await refresh();
        } catch {
            setActionError('Не удалось изменить статус пользователя. Попробуйте ещё раз.');
        } finally {
            if (active.current) setBusy(false);
        }
    }

    async function remove(userId: string) {
        setBusy(true);
        try {
            await adminUsersService.deleteUser(userId);
            await refresh();
        } finally {
            if (active.current) setBusy(false);
        }
    }

    return <div className="space-y-8">
        <header className="space-y-3">
            <h1 tabIndex={-1} className="font-serif outline-none text-3xl tracking-tight sm:text-4xl">Пользователи</h1>
            <p className="text-muted-foreground">Управление заявками и доступом к книге рецептов.</p>
        </header>
        {error && <div className="space-y-3">
            <p role="alert">Не удалось загрузить пользователей. Попробуйте ещё раз.</p>
            <Button variant="outline" onClick={() => { setError(false); setLoading(true); setRevision(value => value + 1); }}>Повторить</Button>
        </div>}
        {actionError && <p role="alert">{actionError}</p>}
        <Tabs.Root defaultValue="approved">
            <Tabs.List aria-label="Статус пользователей" className="flex flex-wrap gap-2">
                {statuses.map(status => <Tabs.Trigger key={status.value} value={status.value}
                    className="min-h-11 rounded-lg px-4 text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-secondary data-[state=active]:text-foreground">
                    {status.label}
                </Tabs.Trigger>)}
            </Tabs.List>
            {statuses.map(status => <Tabs.Content key={status.value} value={status.value} className="mt-5 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {loading && <p role="status" className="py-8 text-muted-foreground">Загрузка пользователей…</p>}
                {!loading && !error && !users.some(user => user.status === status.value) && <p role="status" className="py-8 text-muted-foreground">В этом статусе нет пользователей.</p>}
                <div className="overflow-x-auto">
                    <table aria-label="Пользователи" className="w-full border-collapse text-left text-sm">
                        <thead><tr>{fields.map(field => <th key={field} scope="col" className="px-4 py-3 font-medium text-muted-foreground">{field}</th>)}<th scope="col" className="sticky right-0 z-10 bg-background px-4 py-3 text-right font-medium text-muted-foreground">Действия</th></tr></thead>
                        <tbody>{users.filter(user => user.status === status.value).map(user => <tr key={user.id} className="group odd:bg-[color-mix(in_oklch,var(--muted)_20%,var(--background))] even:bg-[color-mix(in_oklch,var(--muted)_50%,var(--background))]">
                            {fields.map(field => <td key={field} className="px-4 py-4 align-top whitespace-nowrap">{user[field] ?? '—'}</td>)}
                            <td className="sticky right-0 z-10 bg-inherit px-4 py-3 text-right">{user.role === 'admin' ? <span className="text-muted-foreground">Защищённый аккаунт</span> : <div className="flex justify-end gap-2 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
                                {reviewActions[user.status].map(action => <Button key={action.label} variant="ghost" disabled={busy || loading} onClick={() => void review(user.id, action.status)}>{action.label}</Button>)}
                                {user.status !== 'pending' && <DeleteUserButton username={user.username} disabled={busy || loading} onDelete={() => remove(user.id)} />}
                            </div>}</td>
                        </tr>)}</tbody>
                    </table>
                </div>
            </Tabs.Content>)}
        </Tabs.Root>
    </div>;
}
