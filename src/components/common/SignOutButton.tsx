import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppVersion } from './AppVersion';
import { useSignOut } from './useSignOut';

export function SignOutButton({ showVersion = true }: { showVersion?: boolean }) {
    const { pending, signOut } = useSignOut();
    const [error, setError] = useState<string | null>(null);
    async function logout() {
        setError(null);
        setError(await signOut());
    }
    return <div className="space-y-2">
        <Button variant="outline" className="w-full" disabled={pending} onClick={() => void logout()}>
            <LogOut aria-hidden="true" />{pending ? 'Выходим…' : 'Выйти'}
        </Button>
        {showVersion && <AppVersion />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>;
}
