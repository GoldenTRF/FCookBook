import { CookingPot } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link } from 'react-router';

/**
 * The FCookBook logo link to `/`. `full` is the desktop panel and auth header logo (sidebar-desktop UI-005..UI-007);
 * `compact` is the phone and tablet bar and sheet logo (mobile-top-bar-sheet UI-007): a 32px mark and no subtitle.
 */
export function AppLogo({ onNavigate, size = 'full' }: { onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void; size?: 'full' | 'compact' }) {
    if (size === 'compact') {
        return <Link to="/" onClick={onNavigate} className="inline-flex min-w-0 items-center gap-2 rounded-lg">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[13px] bg-primary text-primary-foreground">
                <CookingPot className="size-5" />
            </span>
            <span className="truncate text-[17px]/6 font-semibold text-foreground">FCookBook</span>
        </Link>;
    }
    return <Link to="/" onClick={onNavigate} className="inline-flex min-w-0 items-center gap-3 rounded-lg">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <CookingPot aria-hidden="true" className="size-6" />
        </span>
        <span className="min-w-0"><span className="block text-lg font-semibold">FCookBook</span>
            {/* The link's accessible name is exactly «FCookBook» (sidebar-desktop UI-005). */}
            <span aria-hidden="true" className="block text-xs tracking-wide text-muted-foreground">Семейные рецепты</span>
        </span>
    </Link>;
}
