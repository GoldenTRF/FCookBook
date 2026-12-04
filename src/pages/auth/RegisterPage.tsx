import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { registrationSchema } from '@/lib/auth-schemas';
import { authErrorMessage } from '@/lib/auth-errors';
import { AuthCard } from '@/components/common/AuthCard';
import { AuthField } from '@/components/common/AuthField';
import { PasswordInput } from '@/components/common/PasswordInput';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

type RegistrationValues = z.infer<typeof registrationSchema>;

export function RegisterPage() {
    const { signUp, isLoading, isAuthenticated } = useAuth();
    const location = useLocation();
    const pending = useRef(false);
    const [submitting, setSubmitting] = useState(false);
    const [registered, setRegistered] = useState(false);
    const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<RegistrationValues>({
        resolver: zodResolver(registrationSchema), defaultValues: { username: '', password: '', confirmPassword: '' }
    });
    const busy = isLoading || isSubmitting || submitting;
    async function submit({ username, password }: RegistrationValues) {
        if (pending.current || isLoading) return;
        pending.current = true;
        setSubmitting(true);
        try { await signUp({ username, password }); setRegistered(true); }
        catch (cause) { setError('root', { message: authErrorMessage(cause) }); }
        finally { pending.current = false; setSubmitting(false); }
    }
    if (registered && !isLoading && !isAuthenticated) {
        const state: unknown = location.state;
        const from = state && typeof state === 'object' && 'from' in state ? state.from : undefined;
        return <Navigate to="/login" state={{ from, registrationComplete: true }} replace />;
    }
    return <AuthCard title="Создание аккаунта" description="После регистрации ваша заявка будет отправлена администратору. Вы сможете пользоваться приложением после её одобрения.">
        <form aria-label="Форма регистрации" noValidate aria-busy={busy} onSubmit={event => void handleSubmit(submit)(event)} className="space-y-5">
            {isLoading && <p role="status" className="text-sm text-muted-foreground">Проверяем сессию…</p>}
            {errors.root?.message && <Alert variant="destructive"><AlertDescription>{errors.root.message}</AlertDescription></Alert>}
            <AuthField id="register-username" label="Имя пользователя" error={errors.username?.message}>
                <Input id="register-username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required disabled={busy}
                    aria-invalid={!!errors.username} aria-describedby={errors.username ? 'register-username-error' : undefined} {...register('username')} />
            </AuthField>
            <AuthField id="register-password" label="Пароль" error={errors.password?.message}>
                <PasswordInput id="register-password" autoComplete="new-password" required disabled={busy}
                    aria-invalid={!!errors.password} aria-describedby={errors.password ? 'register-password-error' : undefined} {...register('password')} />
            </AuthField>
            <AuthField id="register-confirm" label="Повторите пароль" error={errors.confirmPassword?.message}>
                <PasswordInput id="register-confirm" visibilityLabel="подтверждение пароля" autoComplete="new-password" required disabled={busy}
                    aria-invalid={!!errors.confirmPassword} aria-describedby={errors.confirmPassword ? 'register-confirm-error' : undefined} {...register('confirmPassword')} />
            </AuthField>
            <Button type="submit" disabled={busy} className="h-12 w-full text-base">{submitting ? 'Создаём аккаунт…' : 'Создать аккаунт'}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">Уже есть аккаунт?{' '}
            <Link to="/login" state={location.state} className="rounded-sm font-medium text-primary underline-offset-4 hover:underline">Войти</Link>
        </p>
    </AuthCard>;
}
