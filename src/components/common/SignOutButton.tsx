import { useState, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { authErrorMessage } from '@/lib/auth-errors';
import { Button } from '@/components/ui/button';
import { AppVersion } from './AppVersion';

export function SignOutButton({ renderInline, showVersion = true }: {
    renderInline?: (button: ReactNode) => ReactNode;
    showVersion?: boolean;
}) {
    const { signOut } = useAuth();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    async function logout() {
        setPending(true);
        setError(null);
        try { await signOut(); }
        catch (cause) { setError(authErrorMessage(cause)); }
        finally { setPending(false); }
    }
    const label = pending ? 'Выходим…' : 'Выйти';
    const button = <Button
        variant={renderInline ? 'ghost' : 'outline'}
        size={renderInline ? 'icon' : 'default'}
        className={renderInline ? undefined : 'w-full'}
        aria-label={renderInline ? label : undefined}
        disabled={pending}
        onClick={() => void logout()}>
        <LogOut aria-hidden="true" />{!renderInline && label}
    </Button>;
    const details = <>
        {showVersion && <AppVersion />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </>;
    return renderInline ? <>{renderInline(button)}{details}</> : <div className="space-y-2">{button}{details}</div>;
}
