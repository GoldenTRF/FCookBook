import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { authErrorMessage } from '@/lib/auth-errors';
import { Button } from '@/components/ui/button';
import { AppVersion } from './AppVersion';

export function SignOutButton() {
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
    return <div className="space-y-2">
        <Button variant="outline" className="w-full" disabled={pending} onClick={() => void logout()}>
            <LogOut aria-hidden="true" />{pending ? 'Выходим…' : 'Выйти'}
        </Button>
        <AppVersion />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>;
}
