import { ArrowLeft, BookOpen, Compass, LayoutDashboard, Newspaper, ShieldCheck, Users, type LucideIcon } from 'lucide-react';

/** Accessible name of a control that carries the unread-News dot (issue #19). */
export const withNewsIndicator = (name: string) => `${name}, есть новости`;

/** «Все рецепты» and «Мои рецепты» stay current on nested paths; every other item only on an exact match. */
export function isCurrentNavPath(pathname: string, to: string) {
    return to === '/recipes' || to === '/my-recipes' ? pathname === to || pathname.startsWith(`${to}/`) : pathname === to;
}

// Navigation items shared by the desktop panel (sidebar-desktop.md) and the ☰ sheet (mobile-top-bar-sheet.md).
export interface NavLinkItem { to: string; label: string; icon: LucideIcon }

export const recipeLinks: NavLinkItem[] = [
    { to: '/recipes', label: 'Все рецепты', icon: Compass },
    { to: '/my-recipes', label: 'Мои рецепты', icon: BookOpen }
];
export const newsLink: NavLinkItem = { to: '/news', label: 'Новости', icon: Newspaper };
export const adminLink: NavLinkItem = { to: '/admin', label: 'Администрирование', icon: ShieldCheck };
export const adminAreaLinks: NavLinkItem[] = [
    { to: '/admin', label: 'Обзор', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Пользователи', icon: Users }
];
export const backLink: NavLinkItem = { to: '/recipes', label: 'Вернуться к рецептам', icon: ArrowLeft };

/** mobile-bottom-bar UI-002: the only paths that show the phone bottom bar. */
export const bottomBarPaths: ReadonlySet<string> = new Set(['/recipes', '/my-recipes', '/news', '/account']);
