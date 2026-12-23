import { cn } from '@/lib/utils';
import { usernameInitial } from './account-identity';

/**
 * Avatar and identity column of the account button (sidebar-desktop UI-031, UI-032). `current` is the ☰ sheet's
 * account button on `/account` (mobile-top-bar-sheet UI-045).
 */
export function AccountIdentity({ username, isAdmin, current = false }: { username: string; isAdmin: boolean; current?: boolean }) {
    return <>
        <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-medium text-foreground',
            current ? 'bg-card' : 'bg-sidebar-active-item')}>
            {usernameInitial(username)}
        </span>
        <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{username}</span>
            {isAdmin && <span className={cn('block truncate text-xs', current ? 'text-foreground' : 'text-muted-foreground')}>Администратор</span>}
        </span>
    </>;
}
