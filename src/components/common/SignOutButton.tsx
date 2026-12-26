import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppVersion } from './AppVersion';
import { useSignOut } from './useSignOut';

// account-status UI-008, UI-011: 44/40 px outline action on the auth block; the theme-independent tokens replace the outline
// variant's background and dark-theme input tints.
const signOutButtonClass = 'h-11 w-full gap-2 rounded-(--radius-control) border-input bg-card px-4 text-sm text-foreground hover:bg-muted active:bg-secondary '
    + 'sm:h-10 dark:border-input dark:bg-card dark:hover:bg-muted dark:active:bg-secondary';

export function SignOutButton() {
    const { pending, signOut } = useSignOut();
    const [error, setError] = useState<string | null>(null);
    async function logout() {
        setError(null);
        setError(await signOut());
    }
    return <div className="flex flex-col gap-2">
        <Button variant="outline" className={signOutButtonClass} disabled={pending} onClick={() => void logout()}>
            <LogOut aria-hidden="true" />{pending ? 'Выходим…' : 'Выйти'}
        </Button>
        <AppVersion />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>;
}
