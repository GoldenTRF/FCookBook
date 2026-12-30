import { Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { cn } from '@/lib/utils';
import { bottomBarLinks, isCurrentNavPath, type NavLinkItem } from './navigation';

// UI-007..UI-012: an icon-only 48px tab with an inner focus ring; no hover or pressed look. #237: current on nested paths too.
function BottomTab({ item: { to, label, icon: Icon } }: { item: NavLinkItem }) {
    const active = isCurrentNavPath(useLocation().pathname, to);
    return <Link to={to} aria-label={label} aria-current={active ? 'page' : undefined}
        className={cn('flex h-12 min-w-0 flex-1 items-center justify-center rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            active ? 'bg-sidebar-active-item text-primary' : 'text-sidebar-foreground')}>
        <Icon aria-hidden="true" className="size-7" />
    </Link>;
}

/**
 * Phone bottom bar (docs/ui-specs/mobile-bottom-bar.md). The centre «Добавить рецепт» is a 60px tap area raised so that
 * its 52px square starts 10px above the bar (row padding 4 − 18 = −14 for the tap area); pages reserve the clearance
 * (UI-017) in AppShell.
 */
export function MobileBottomBar() {
    const { openCreateRecipe } = useCreateRecipe();
    return <nav data-slot="app-bottom-bar" aria-label="Нижняя навигация" className="fixed inset-x-0 bottom-0 z-30 bg-popover pb-[env(safe-area-inset-bottom)] shadow-(--shadow-bar-up)">
        <div className="flex h-14 items-center gap-3 p-1">
            {bottomBarLinks.start.map(item => <BottomTab key={item.to} item={item} />)}
            <button type="button" aria-label="Добавить рецепт" onClick={event => openCreateRecipe(event.currentTarget)}
                className="group/bottom-add -mt-[18px] flex size-15 shrink-0 items-center justify-center self-start rounded-[9px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <span className="flex size-13 items-center justify-center rounded-(--radius-control) bg-primary text-primary-foreground transition-colors group-hover/bottom-add:bg-primary-hover group-active/bottom-add:bg-primary-hover">
                    <Plus aria-hidden="true" className="size-6" />
                </span>
            </button>
            {bottomBarLinks.end.map(item => <BottomTab key={item.to} item={item} />)}
        </div>
    </nav>;
}
