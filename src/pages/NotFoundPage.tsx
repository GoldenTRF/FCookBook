import { Link } from 'react-router';
import { BookOpen } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { AuthCard } from '@/components/common/AuthCard';
import { LoadingScreen } from '@/components/common/LoadingScreen';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
    const { isAuthenticated, isApproved, isLoading } = useAuth();
    if (isLoading) return <LoadingScreen />;
    const destination = !isAuthenticated ? '/login' : isApproved ? '/' : '/account/status';
    const label = !isAuthenticated ? 'Перейти ко входу' : isApproved ? 'К новостям' : 'Проверить статус';
    return <AuthCard title="Страница не найдена" description="Возможно, ссылка устарела или в адресе есть опечатка.">
        <BookOpen aria-hidden="true" className="mb-6 size-10 text-primary" />
        <Button asChild className="w-full"><Link to={destination} replace>{label}</Link></Button>
    </AuthCard>;
}
