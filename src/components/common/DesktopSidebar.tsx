import { useId, type ReactNode } from 'react';
import { ArrowLeft, BookOpen, Compass, LayoutDashboard, Newspaper, Plus, ShieldCheck, Shuffle, Users, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useNewsIndicator } from '@/hooks/useNewsIndicator';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AccountMenu } from './AccountMenu';
import { AppLogo } from './AppLogo';
import { NewsIndicator } from './NewsIndicator';
import { isCurrentNavPath, withNewsIndicator } from './navigation';

interface NavLinkItem { to: string; label: string; icon: LucideIcon }

const recipeLinks: NavLinkItem[] = [
    { to: '/recipes', label: 'Все рецепты', icon: Compass },
    { to: '/my-recipes', label: 'Мои рецепты', icon: BookOpen }
];
const newsLink: NavLinkItem = { to: '/news', label: 'Новости', icon: Newspaper };
const adminLink: NavLinkItem = { to: '/admin', label: 'Администрирование', icon: ShieldCheck };
const adminAreaLinks: NavLinkItem[] = [
    { to: '/admin', label: 'Обзор', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Пользователи', icon: Users }
];
const backLink: NavLinkItem = { to: '/recipes', label: 'Вернуться к рецептам', icon: ArrowLeft };

// UI-016, UI-020: 36px item, 16px icon 12px from the edge, gap 10; the focus ring stays inside the item.
const itemClass = 'relative flex h-9 w-full min-w-0 items-center gap-2.5 rounded-(--radius-control) px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

function DesktopNavLink({ item: { to, label, icon: Icon }, unread = false }: { item: NavLinkItem; unread?: boolean }) {
    const { pathname } = useLocation();
    const active = isCurrentNavPath(pathname, to);
    return <Link to={to} aria-current={active ? 'page' : undefined} aria-label={unread ? withNewsIndicator(label) : undefined}
        className={cn(itemClass, active ? 'bg-sidebar-active-item font-medium text-foreground' : 'text-sidebar-foreground hover:bg-sidebar-hover active:bg-accent-pressed')}>
        {active && <span data-slot="nav-indicator" aria-hidden="true" className="absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-[1px] bg-primary" />}
        <Icon aria-hidden="true" className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-icon')} />
        <span className="min-w-0 truncate">{label}</span>
        {unread && <NewsIndicator className="ml-auto size-2" />}
    </Link>;
}

// UI-022, UI-023: not focusable and inert; only the icon and label are dimmed, the tag stays at full opacity.
function DisabledRandomItem() {
    return <span role="link" aria-disabled="true" aria-label="Случайный рецепт, скоро" className={cn(itemClass, 'cursor-not-allowed text-sidebar-foreground')}>
        <span className="flex min-w-0 items-center gap-2.5 opacity-50">
            <Shuffle aria-hidden="true" className="size-4 shrink-0 text-icon" />
            <span className="min-w-0 truncate">Случайный рецепт</span>
        </span>
        <span className="ml-auto inline-flex h-6 shrink-0 items-center rounded-[4px] bg-secondary px-1.5 py-1 text-xs text-muted-foreground">Скоро</span>
    </span>;
}

function PrimaryGroup({ label, children }: { label: string; children: ReactNode }) {
    const labelId = useId();
    return <div role="group" aria-labelledby={labelId}>
        <p id={labelId} className="px-3 pt-3 pb-1 text-xs text-muted-foreground">{label}</p>
        <div className="flex flex-col gap-1">{children}</div>
    </div>;
}

/** Desktop side panel at `lg` and wider (docs/ui-specs/sidebar-desktop.md); the ☰ sheet below `lg` is separate. */
export function DesktopSidebar({ admin, onAddRecipe }: { admin: boolean; onAddRecipe: (button: HTMLElement) => void }) {
    const { isAdmin } = useAuth();
    const hasNews = useNewsIndicator() && !admin;
    return <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
        {/* The panel's text colour is --sidebar-foreground; the logo title uses --foreground (UI-007). */}
        <div className="px-4 pt-5 pb-4 text-foreground"><AppLogo /></div>
        {!admin && <div className="px-3 pb-2">
            {/* UI-009, UI-010: local size and an outer 2px ring (5 + 2 + 2 = 9 outer radius); the shared Button keeps its sizes. */}
            <Button type="button" aria-haspopup="dialog" onClick={event => onAddRecipe(event.currentTarget)}
                className="h-9 w-full gap-2 rounded-(--radius-control) px-4 active:bg-primary-hover focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Plus aria-hidden="true" className="size-5" />Добавить рецепт
            </Button>
        </div>}
        <nav aria-label="Основная навигация" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-2">
            {admin ? <PrimaryGroup label="Администрирование">
                {adminAreaLinks.map(item => <DesktopNavLink key={item.to} item={item} />)}
            </PrimaryGroup> : <PrimaryGroup label="Рецепты">
                {recipeLinks.map(item => <DesktopNavLink key={item.to} item={item} />)}
                <DisabledRandomItem />
            </PrimaryGroup>}
            <div className="mt-auto flex flex-col gap-1 pt-1">
                {admin ? <DesktopNavLink item={backLink} /> : <>
                    <DesktopNavLink item={newsLink} unread={hasNews} />
                    {isAdmin && <DesktopNavLink item={adminLink} />}
                </>}
            </div>
        </nav>
        <div className="px-3 pt-2 pb-3"><AccountMenu /></div>
    </div>;
}
