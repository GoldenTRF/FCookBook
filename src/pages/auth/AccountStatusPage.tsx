import { useState } from 'react';
import { Clock3, LockKeyhole, RefreshCw, ShieldAlert, UserX } from 'lucide-react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { returnToFromState } from '@/lib/redirect';
import { authErrorMessage } from '@/lib/auth-errors';
import { AuthCard } from '@/components/common/AuthCard';
import { SignOutButton } from '@/components/common/SignOutButton';
import { LoadingScreen } from '@/components/common/LoadingScreen';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

const statuses = {
    pending: { title: 'Заявка на рассмотрении', description: 'Администратор рассмотрит вашу заявку. После одобрения вам откроется семейная книга рецептов.', icon: Clock3 },
    rejected: { title: 'Заявка отклонена', description: 'Администратор не одобрил вашу заявку на регистрацию. Если решение изменится, обновите статус.', icon: UserX },
    blocked: { title: 'Аккаунт заблокирован', description: 'Доступ к приложению сейчас ограничен. Уточните причину у администратора.', icon: LockKeyhole }
};

export function AccountStatusPage() {
    const { profile, isApproved, isAdmin, isLoading, refreshProfile } = useAuth();
    const location = useLocation();
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    async function refresh() {
        setRefreshing(true);
        setError(null);
        try { await refreshProfile(); }
        catch (cause) { setError(authErrorMessage(cause)); }
        finally { setRefreshing(false); }
    }
    if (isApproved) {
        if (isLoading) return <LoadingScreen />;
        return <Navigate to={returnToFromState(location.state, isAdmin)} replace />;
    }
    const status = profile?.status;
    const details = status && status !== 'approved' ? statuses[status] : null;
    const title = details?.title ?? (isLoading ? 'Проверяем профиль' : 'Не удалось загрузить профиль');
    const description = details?.description ?? 'Доступ к рецептам закрыт, пока мы не подтвердим статус аккаунта. Повторите попытку или выйдите из аккаунта.';
    const Icon = details?.icon ?? ShieldAlert;
    return <AuthCard title={title} description={description}>
        <div className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary"><Icon aria-hidden="true" className="size-7" /></div>
        {isLoading && <p role="status" className="mb-5 text-sm text-muted-foreground">Загружаем данные аккаунта…</p>}
        {error && <Alert variant="destructive" className="mb-5"><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-3">
            <Button className="w-full" disabled={isLoading || refreshing} onClick={() => void refresh()}>
                <RefreshCw aria-hidden="true" className={isLoading || refreshing ? 'animate-spin motion-reduce:animate-none' : ''} />
                {refreshing ? 'Обновляем…' : details ? 'Обновить статус' : 'Повторить попытку'}
            </Button>
            <SignOutButton />
        </div>
    </AuthCard>;
}
