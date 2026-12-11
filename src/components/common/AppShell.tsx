import { useRef, useState } from 'react';
import { BookOpen, Compass, Menu, Newspaper, Plus, Shuffle, ShieldCheck, Users, UserRound, LayoutDashboard, type LucideIcon } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useNewsIndicator } from '@/hooks/useNewsIndicator';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { CreateRecipeProvider } from '@/components/recipes/CreateRecipeProvider';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AppLogo } from './AppLogo';
import { AppVersion } from './AppVersion';
import { ThemeSwitcher } from './ThemeSwitcher';
import { SignOutButton } from './SignOutButton';

const appLinks = [
    { to: '/news', label: 'Новости', icon: Newspaper },
    { to: '/recipes', label: 'Все рецепты', icon: Compass },
    { to: '/my-recipes', label: 'Мои рецепты', icon: BookOpen },
    // Not a page: opens the shared create dialog over the current one (owner decisions 2026-12-10).
    { label: 'Добавить рецепт', icon: Plus },
    { to: '/random', label: 'Случайный рецепт', icon: Shuffle, disabled: true }
];
const newsLink = '/news';
const newsIndicatorClass = 'size-2.5 shrink-0 rounded-full bg-destructive';
const withNewsIndicator = (name: string) => `${name}, есть новости`;

// Decorative dot for unread News (issue #19); the state reaches assistive technology through its owner's name.
function NewsIndicator({ className }: { className?: string }) {
    return <span data-slot="news-indicator" aria-hidden="true" className={cn(newsIndicatorClass, className)} />;
}

const adminLinks = [
    { to: '/admin', label: 'Обзор', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Пользователи', icon: Users },
    { to: '/recipes', label: 'Вернуться к рецептам', icon: BookOpen }
];

function AccountName({ username }: { username?: string }) {
    return <div className="flex min-w-0 flex-1 items-center gap-3">
        <UserRound aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <span className="truncate text-sm font-medium">{username}</span>
    </div>;
}

// An item without `to` is the create-recipe action.
interface NavItem { to?: string; label: string; icon: LucideIcon; disabled?: boolean }

function Sidebar({ admin, onNavigate, onAddRecipe, mobile = false }: {
    admin: boolean; onNavigate?: () => void; onAddRecipe: (item: HTMLElement) => void; mobile?: boolean;
}) {
    const { profile, isAdmin } = useAuth();
    const { pathname } = useLocation();
    const hasNews = useNewsIndicator() && !admin;
    const links: NavItem[] =
        admin ? adminLinks : [...appLinks, ...(isAdmin ? [{ to: '/admin', label: 'Администрирование', icon: ShieldCheck }] : [])];
    return <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
        <div className="p-6"><AppLogo onNavigate={onNavigate} /></div>
        <p className="px-6 pb-3 text-xs font-medium tracking-widest text-muted-foreground">{admin ? 'АДМИНИСТРИРОВАНИЕ' : 'МОЯ КНИГА РЕЦЕПТОВ'}</p>
        <div className="min-h-0 flex-1 overflow-y-auto px-3">
            <nav aria-label={mobile ? 'Мобильная навигация' : 'Основная навигация'} className="space-y-1">
                {links.map(({ to, label, icon: Icon, disabled }) => {
                    const className = 'flex min-h-11 items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors';
                    const content = <><Icon aria-hidden="true" className="size-5 shrink-0" />{label}</>;
                    if (disabled) {
                        return <span key={label} role="link" aria-disabled="true" className={cn(className, 'cursor-not-allowed text-muted-foreground')}>
                            {content}
                        </span>;
                    }
                    if (!to) {
                        return <button key={label} type="button" aria-haspopup="dialog" onClick={event => onAddRecipe(event.currentTarget)}
                            className={cn(className, 'w-full text-left hover:bg-sidebar-active-item')}>
                            {content}
                        </button>;
                    }
                    const active = to === '/recipes' || to === '/my-recipes' ? (pathname === to || pathname.startsWith(`${to}/`)) : pathname === to;
                    const unread = hasNews && to === newsLink;
                    return <Link key={to} to={to} onClick={onNavigate} aria-current={active ? 'page' : undefined}
                        aria-label={unread ? withNewsIndicator(label) : undefined}
                        className={cn(className, 'hover:bg-sidebar-active-item', active && 'bg-sidebar-active-item text-foreground')}>
                        {content}
                        {/* `mr-1` plus the item's `px-3` puts the dot 16px from the item's right edge (UN-04). */}
                        {unread && <NewsIndicator className="ml-auto mr-1" />}
                    </Link>;
                })}
            </nav>
            {mobile && <div className="mt-1 space-y-2">
                <ThemeSwitcher labelled />
                <SignOutButton showVersion={false} />
            </div>}
        </div>
        <div className="space-y-4 p-5">
            <Separator />
            {mobile ? <div className="space-y-2">
                <AccountName username={profile?.username} />
                <AppVersion />
            </div> : <div className="space-y-2">
                <SignOutButton renderInline={logout => <div className="flex items-center gap-3">
                    <AccountName username={profile?.username} />
                    <div className="flex shrink-0 gap-2"><ThemeSwitcher />{logout}</div>
                </div>} />
            </div>}
        </div>
    </div>;
}

export function AppShell({ admin = false }: { admin?: boolean }) {
    return <CreateRecipeProvider><ShellFrame admin={admin} /></CreateRecipeProvider>;
}

function ShellFrame({ admin }: { admin: boolean }) {
    const [open, setOpen] = useState(false);
    const hasNews = useNewsIndicator() && !admin;
    const { openCreateRecipe } = useCreateRecipe();
    const menuTrigger = useRef<HTMLButtonElement>(null);
    // The menu closes when «Добавить рецепт» is chosen there; the create dialog then returns focus to the menu button,
    // and the closing menu must not move focus out of the dialog that has just opened.
    const addingFromMenu = useRef(false);
    const addFromMenu = () => {
        addingFromMenu.current = true;
        setOpen(false);
        openCreateRecipe(menuTrigger.current);
    };
    return <div className="min-h-svh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
        <a href="#main-content" className="sr-only z-50 rounded-md bg-primary p-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">К содержимому</a>
        <aside className="sticky top-0 hidden h-svh border-r lg:block"><Sidebar admin={admin} onAddRecipe={openCreateRecipe} /></aside>
        <div className="min-w-0">
            {/* Its height (69px) is assumed by the recipe page block below `sm` (RecipeDetail.tsx, recipe-page UI-003). */}
            <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-3 lg:hidden">
                <AppLogo />
                <Sheet open={open} onOpenChange={setOpen}>
                    <SheetTrigger asChild><Button ref={menuTrigger} variant="outline" size="icon" className="relative" aria-label={hasNews ? withNewsIndicator('Открыть меню') : 'Открыть меню'}>
                        <Menu aria-hidden="true" />
                        {/* Centred on the button's top-right corner (UN-05). */}
                        {hasNews && <NewsIndicator className="absolute -top-[5px] -right-[5px]" />}
                    </Button></SheetTrigger>
                    <SheetContent side="left" className="w-[min(20rem,calc(100vw-1rem))] gap-0 p-0" onCloseAutoFocus={event => {
                        if (!addingFromMenu.current) return;
                        addingFromMenu.current = false;
                        event.preventDefault();
                    }}>
                        <SheetHeader className="sr-only"><SheetTitle>Навигация</SheetTitle><SheetDescription>Разделы семейной книги рецептов</SheetDescription></SheetHeader>
                        <Sidebar admin={admin} mobile onNavigate={() => setOpen(false)} onAddRecipe={addFromMenu} />
                    </SheetContent>
                </Sheet>
            </header>
            {/* RecipeDetail.tsx cancels the `p-5` below `sm` to sit edge to edge (recipe-page UI-003); keep them in sync. */}
            <main id="main-content" tabIndex={-1} className="mx-auto outline-none w-full max-w-6xl p-5 sm:p-8 lg:p-10 xl:p-12"><Outlet /></main>
        </div>
    </div>;
}
