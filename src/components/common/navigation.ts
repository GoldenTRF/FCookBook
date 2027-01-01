import { ArrowLeft, BookOpen, CircleQuestionMark, Compass, Folder, Heart, LayoutDashboard, Newspaper, ShieldCheck, Users, type LucideIcon } from 'lucide-react';

/** Accessible name of a control that carries the unread-News dot (issue #19). */
export const withNewsIndicator = (name: string) => `${name}, есть новости`;

const nestedPaths: ReadonlySet<string> = new Set(['/recipes', '/my-recipes', '/groups', '/favourites']);

/**
 * «Все рецепты», «Мои рецепты», «Группы» and «Избранное» stay current on nested paths (groups-page UI-003, favourites-page
 * UI-003); every other item only on an exact match.
 */
export function isCurrentNavPath(pathname: string, to: string) {
    return nestedPaths.has(to) ? pathname === to || pathname.startsWith(`${to}/`) : pathname === to;
}

// Navigation items shared by the desktop panel (sidebar-desktop.md) and the ☰ sheet (mobile-top-bar-sheet.md).
export interface NavLinkItem { to: string; label: string; icon: LucideIcon }

/** groups-page UI-002, UI-004, UI-005. */
export const groupsLink: NavLinkItem = { to: '/groups', label: 'Группы', icon: Folder };
/** favourites-page UI-002, UI-004, UI-005. */
export const favouritesLink: NavLinkItem = { to: '/favourites', label: 'Избранное', icon: Heart };
const myRecipesLink: NavLinkItem = { to: '/my-recipes', label: 'Мои рецепты', icon: BookOpen };
const allRecipesLink: NavLinkItem = { to: '/recipes', label: 'Все рецепты', icon: Compass };
// favourites-page UI-002, UI-005: the order of the primary group in the sidebar and the tablet sheet.
export const recipeLinks: NavLinkItem[] = [favouritesLink, myRecipesLink, groupsLink, allRecipesLink];
/** #237: the phone bottom bar tabs left and right of the centre «Добавить рецепт» button. */
export const bottomBarLinks = { start: [favouritesLink, myRecipesLink], end: [groupsLink, allRecipesLink] } as const;
export const newsLink: NavLinkItem = { to: '/news', label: 'Новости', icon: Newspaper };
export const guideLink: NavLinkItem = { to: '/guide', label: 'Инструкция', icon: CircleQuestionMark };
export const adminLink: NavLinkItem = { to: '/admin', label: 'Администрирование', icon: ShieldCheck };
export const adminAreaLinks: NavLinkItem[] = [
    { to: '/admin', label: 'Обзор', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Пользователи', icon: Users }
];
export const backLink: NavLinkItem = { to: '/recipes', label: 'Вернуться к рецептам', icon: ArrowLeft };

const bottomBarPaths: ReadonlySet<string> = new Set(['/recipes', '/my-recipes', '/news', '/guide', '/account', '/groups', '/favourites']);
// One group page; a recipe opened inside the group (`/groups/:groupId/:id…`) has no bar.
const groupPagePattern = /^\/groups\/[^/]+$/;

/**
 * mobile-bottom-bar UI-002, extended by groups-page UI-006 (owner decision 2026-12-27, issue #173) and favourites-page
 * UI-006: the only paths that show the phone bottom bar.
 */
export function showsBottomBar(pathname: string) {
    return bottomBarPaths.has(pathname) || groupPagePattern.test(pathname);
}
