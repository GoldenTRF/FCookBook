import { useRef, type TouchEvent } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useNewsIndicator } from '@/hooks/useNewsIndicator';
import { cn } from '@/lib/utils';
import { SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AccountIdentity } from './AccountIdentity';
import { accountButtonClass } from './account-identity';
import { AddRecipeButton } from './AddRecipeButton';
import { AppLogo } from './AppLogo';
import { BarIconButton } from './BarIconButton';
import { DisabledRandomItem, NavGroup, NavItemLink } from './nav-items';
import { adminAreaLinks, adminLink, backLink, favouritesLink, groupsLink, newsLink, recipeLinks } from './navigation';

const accountPath = '/account';
// UI-027: a rightward swipe of at least this many pixels that is more horizontal than vertical closes the phone sheet.
const swipeDistance = 50;

// UI-044..UI-046: the account button opens /account; it is current there.
function AccountLink({ onNavigate }: { onNavigate: () => void }) {
    const { profile, isAdmin } = useAuth();
    const { pathname } = useLocation();
    const username = profile?.username ?? '';
    const current = pathname === accountPath;
    return <Link to={accountPath} onClick={onNavigate} aria-label={`Аккаунт, ${username}`} aria-current={current ? 'page' : undefined}
        className={cn(accountButtonClass, current ? 'bg-sidebar-active-item' : 'hover:bg-sidebar-hover active:bg-sidebar-hover')}>
        <AccountIdentity username={username} isAdmin={isAdmin} current={current} />
        <ChevronRight aria-hidden="true" className={cn('size-5 shrink-0', current ? 'text-primary' : 'text-icon')} />
    </Link>;
}

/**
 * Content of the ☰ sheet (docs/ui-specs/mobile-top-bar-sheet.md UI-021..UI-047): reduced from the right on phones,
 * the full navigation from the left on tablets. `skipCloseFocus` tells whether the closing sheet must leave focus alone.
 */
export function MobileMenu({ device, admin, onClose, onAddRecipe, skipCloseFocus }: {
    device: 'phone' | 'tablet'; admin: boolean; onClose: () => void; onAddRecipe: () => void; skipCloseFocus: () => boolean;
}) {
    const { isAdmin } = useAuth();
    const hasNews = useNewsIndicator() && !admin;
    const swipeStart = useRef<{ x: number; y: number } | null>(null);
    const phone = device === 'phone';
    const withAction = !phone && !admin;
    const item = (link: typeof newsLink, unread = false) => <NavItemLink key={link.to} item={link} unread={unread} size="mobile" onNavigate={onClose} />;

    const startSwipe = (event: TouchEvent) => {
        const touch = event.touches[0];
        swipeStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const endSwipe = (event: TouchEvent) => {
        const start = swipeStart.current;
        const touch = event.changedTouches[0];
        swipeStart.current = null;
        if (!start || !touch) return;
        const dx = touch.clientX - start.x;
        if (dx >= swipeDistance && dx > Math.abs(touch.clientY - start.y)) onClose();
    };

    let links;
    if (admin) {
        links = <>
            <NavGroup label="Администрирование">{adminAreaLinks.map(link => item(link))}</NavGroup>
            <div className="mt-auto flex flex-col gap-1 pt-1">{item(backLink)}</div>
        </>;
    } else if (phone) {
        // favourites-page UI-004: «Избранное», then «Группы» at the top of the phone sheet.
        links = <>{item(favouritesLink)}{item(groupsLink)}{item(newsLink, hasNews)}{isAdmin && item(adminLink)}</>;
    } else {
        links = <>
            <NavGroup label="Рецепты">{recipeLinks.map(link => item(link))}<DisabledRandomItem size="mobile" /></NavGroup>
            <div className="mt-auto flex flex-col gap-1 pt-1">{item(newsLink, hasNews)}{isAdmin && item(adminLink)}</div>
        </>;
    }

    // UI-021: 320px wide at most, borderless, on --sidebar with the menu shadow. The width overrides the primitive's
    // per-side width, so it carries the same `data-[side=…]` variants.
    return <SheetContent side={phone ? 'right' : 'left'} showCloseButton={false}
        className="gap-0 bg-sidebar p-0 text-sidebar-foreground shadow-(--shadow-menu) data-[side=left]:w-[min(320px,calc(100vw-16px))] data-[side=right]:w-[min(320px,calc(100vw-16px))] data-[side=left]:sm:max-w-none data-[side=right]:sm:max-w-none"
        onCloseAutoFocus={event => { if (skipCloseFocus()) event.preventDefault(); }}
        onTouchStart={phone ? startSwipe : undefined} onTouchEnd={phone ? endSwipe : undefined}>
        <SheetHeader className="sr-only"><SheetTitle>Навигация</SheetTitle><SheetDescription>Разделы семейной книги рецептов</SheetDescription></SheetHeader>
        <div data-slot="sheet-brand" className="flex h-14 shrink-0 items-center justify-between gap-2 py-1.5 pr-2 pl-4">
            <AppLogo size="compact" onNavigate={onClose} />
            <SheetClose asChild><BarIconButton icon={X} aria-label="Закрыть меню" /></SheetClose>
        </div>
        {withAction && <div className="shrink-0 px-3 py-2"><AddRecipeButton size="mobile" onClick={onAddRecipe} /></div>}
        <nav aria-label="Мобильная навигация" className={cn('flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3', withAction ? 'pt-0 pb-2' : 'py-2')}>
            {links}
        </nav>
        {/* UI-030: the account button stays 12px above the bottom edge plus the home-indicator inset. */}
        <div className="shrink-0 px-3 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]"><AccountLink onNavigate={onClose} /></div>
    </SheetContent>;
}
