import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import type { AuthCredentials } from '@/types/auth';
import { loginSchema } from '@/lib/auth-schemas';
import { authErrorMessage } from '@/lib/auth-errors';
import { AuthCard } from '@/components/common/AuthCard';
import { AppVersion } from '@/components/common/AppVersion';
import { AuthField } from '@/components/common/AuthField';
import { PasswordInput } from '@/components/common/PasswordInput';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function LoginPage() {
    const { signIn, isLoading } = useAuth();
    const location = useLocation();
    const pending = useRef(false);
    const [submitting, setSubmitting] = useState(false);
    const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AuthCredentials>({
        resolver: zodResolver(loginSchema), defaultValues: { username: '', password: '' }
    });
    const busy = isLoading || isSubmitting || submitting;
    const state: unknown = location.state;
    const registered = Boolean(state && typeof state === 'object' && 'registrationComplete' in state && state.registrationComplete === true);
    async function submit(values: AuthCredentials) {
        if (pending.current || isLoading) return;
        pending.current = true;
        setSubmitting(true);
        try { await signIn(values); }
        catch (cause) { setError('root', { message: authErrorMessage(cause) }); }
        finally { pending.current = false; setSubmitting(false); }
    }
    return <AuthCard title="Вход" description="Ваша семейная книга рецептов — всегда под рукой.">
        <form aria-label="Форма входа" noValidate aria-busy={busy} onSubmit={event => void handleSubmit(submit)(event)} className="space-y-5">
            {registered && <Alert><AlertDescription>Аккаунт создан. Войдите, чтобы проверить статус заявки.</AlertDescription></Alert>}
            {isLoading && <p role="status" className="text-sm text-muted-foreground">Проверяем сессию…</p>}
            {errors.root?.message && <Alert variant="destructive"><AlertDescription>{errors.root.message}</AlertDescription></Alert>}
            <AuthField id="login-username" label="Имя пользователя" error={errors.username?.message}>
                <Input id="login-username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required disabled={busy}
                    aria-invalid={!!errors.username} aria-describedby={errors.username ? 'login-username-error' : undefined} {...register('username')} />
            </AuthField>
            <AuthField id="login-password" label="Пароль" error={errors.password?.message}>
                <PasswordInput id="login-password" autoComplete="current-password" required disabled={busy}
                    aria-invalid={!!errors.password} aria-describedby={errors.password ? 'login-password-error' : undefined} {...register('password')} />
            </AuthField>
            <div className="space-y-2">
                <Button type="submit" disabled={busy} className="h-12 w-full text-base">{submitting ? 'Входим…' : 'Войти'}</Button>
                <AppVersion />
            </div>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">Нет аккаунта?{' '}
            <Link to="/register" state={location.state} className="rounded-sm font-medium text-primary underline-offset-4 hover:underline">Зарегистрироваться</Link>
        </p>
    </AuthCard>;
}
