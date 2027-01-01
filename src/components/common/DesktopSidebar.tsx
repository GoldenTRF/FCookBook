import type { MouseEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useNewsIndicator } from '@/hooks/useNewsIndicator';
import { AccountMenu } from './AccountMenu';
import { AddRecipeButton } from './AddRecipeButton';
import { AppLogo } from './AppLogo';
import { DisabledRandomItem, NavGroup, NavItemLink } from './nav-items';
import { adminAreaLinks, adminLink, backLink, guideLink, newsLink, recipeLinks } from './navigation';

/**
 * Desktop side panel at `lg` and wider (docs/ui-specs/sidebar-desktop.md); the ☰ sheet below `lg` is separate.
 * `showActiveItem={false}` marks no item as current, for views over the app such as the create-recipe wizard (UI-008).
 * `onNavItemClick` sees every nav item and logo activation with its target before the link navigates; calling
 * `event.preventDefault()` holds the navigation (the wizard asks before leaving, create-recipe-wizard UI-064).
 */
export function DesktopSidebar({ admin, onAddRecipe, showActiveItem = true, onNavItemClick }: {
    admin: boolean; onAddRecipe: (button: HTMLElement) => void; showActiveItem?: boolean;
    onNavItemClick?: (event: MouseEvent<HTMLAnchorElement>, to: string) => void;
}) {
    const { isAdmin } = useAuth();
    const hasNews = useNewsIndicator() && !admin;
    const itemClick = (to: string) => onNavItemClick && ((event: MouseEvent<HTMLAnchorElement>) => onNavItemClick(event, to));
    return <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
        {/* The panel's text colour is --sidebar-foreground; the logo title uses --foreground (UI-007). */}
        <div className="px-4 pt-5 pb-4 text-foreground"><AppLogo onNavigate={itemClick('/')} /></div>
        {!admin && <div className="px-3 pb-2">
            <AddRecipeButton size="desktop" onClick={event => onAddRecipe(event.currentTarget)} />
        </div>}
        <nav aria-label="Основная навигация" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-2">
            {admin ? <NavGroup label="Администрирование">
                {adminAreaLinks.map(item => <NavItemLink key={item.to} item={item} showActive={showActiveItem} onNavigate={itemClick(item.to)} />)}
            </NavGroup> : <NavGroup label="Рецепты">
                {recipeLinks.map(item => <NavItemLink key={item.to} item={item} showActive={showActiveItem} onNavigate={itemClick(item.to)} />)}
                <DisabledRandomItem />
            </NavGroup>}
            <div className="mt-auto flex flex-col gap-1 pt-1">
                {admin ? <NavItemLink item={backLink} showActive={showActiveItem} onNavigate={itemClick(backLink.to)} /> : <>
                    <NavItemLink item={newsLink} unread={hasNews} showActive={showActiveItem} onNavigate={itemClick(newsLink.to)} />
                    <NavItemLink item={guideLink} showActive={showActiveItem} onNavigate={itemClick(guideLink.to)} />
                    {isAdmin && <NavItemLink item={adminLink} showActive={showActiveItem} onNavigate={itemClick(adminLink.to)} />}
                </>}
            </div>
        </nav>
        <div className="px-3 pt-2 pb-3"><AccountMenu /></div>
    </div>;
}
