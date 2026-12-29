import { useId, type MouseEvent, type ReactNode } from 'react';
import { Shuffle } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { NewsIndicator } from './NewsIndicator';
import { isCurrentNavPath, withNewsIndicator, type NavLinkItem } from './navigation';

// Nav item components shared by the desktop panel (sidebar-desktop.md) and the ☰ sheet (mobile-top-bar-sheet.md UI-031).

/** `desktop`: 36px items (sidebar-desktop UI-016); `mobile`: 44px items in the ☰ sheet (mobile-top-bar-sheet UI-031). */
export type NavItemSize = 'desktop' | 'mobile';

// UI-016, UI-020: 16px icon 12px from the edge, gap 10; the focus ring stays inside the item.
const itemClass = 'relative flex w-full min-w-0 items-center gap-2.5 rounded-(--radius-control) px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
const heightClass = { desktop: 'h-9', mobile: 'h-11' } as const;

/** `showActive={false}` never marks the item as current (create-recipe-wizard UI-008). */
export function NavItemLink({ item: { to, label, icon: Icon }, unread = false, size = 'desktop', onNavigate, showActive = true }: {
    item: NavLinkItem; unread?: boolean; size?: NavItemSize; onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void; showActive?: boolean;
}) {
    const { pathname } = useLocation();
    const active = showActive && isCurrentNavPath(pathname, to);
    return <Link to={to} onClick={onNavigate} aria-current={active ? 'page' : undefined} aria-label={unread ? withNewsIndicator(label) : undefined}
        className={cn(itemClass, heightClass[size], active ? 'bg-sidebar-active-item font-medium text-foreground' : 'text-sidebar-foreground hover:bg-sidebar-hover active:bg-accent-pressed')}>
        {active && <span data-slot="nav-indicator" aria-hidden="true" className="absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-[1px] bg-primary" />}
        <Icon aria-hidden="true" className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-icon')} />
        <span className="min-w-0 truncate">{label}</span>
        {unread && <NewsIndicator className="ml-auto size-2" />}
    </Link>;
}

// UI-022, UI-023: not focusable and inert; only the icon and label are dimmed, the tag stays at full opacity.
export function DisabledRandomItem({ size = 'desktop' }: { size?: NavItemSize }) {
    return <span role="link" aria-disabled="true" aria-label="Случайный рецепт, скоро" className={cn(itemClass, heightClass[size], 'cursor-not-allowed text-sidebar-foreground')}>
        <span className="flex min-w-0 items-center gap-2.5 opacity-50">
            <Shuffle aria-hidden="true" className="size-4 shrink-0 text-icon" />
            <span className="min-w-0 truncate">Случайный рецепт</span>
        </span>
        <span className="ml-auto inline-flex h-6 shrink-0 items-center rounded-[4px] bg-secondary px-1.5 py-1 text-xs text-muted-foreground">Скоро</span>
    </span>;
}

// UI-013: the group label above the primary items.
export function NavGroup({ label, children }: { label: string; children: ReactNode }) {
    const labelId = useId();
    return <div role="group" aria-labelledby={labelId}>
        <p id={labelId} className="px-3 pt-3 pb-1 text-xs text-muted-foreground">{label}</p>
        <div className="flex flex-col gap-1">{children}</div>
    </div>;
}
