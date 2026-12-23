import { useAuth } from '@/hooks/useAuth';
import { useNewsIndicator } from '@/hooks/useNewsIndicator';
import { AccountMenu } from './AccountMenu';
import { AddRecipeButton } from './AddRecipeButton';
import { AppLogo } from './AppLogo';
import { DisabledRandomItem, NavGroup, NavItemLink } from './nav-items';
import { adminAreaLinks, adminLink, backLink, newsLink, recipeLinks } from './navigation';

/** Desktop side panel at `lg` and wider (docs/ui-specs/sidebar-desktop.md); the ☰ sheet below `lg` is separate. */
export function DesktopSidebar({ admin, onAddRecipe }: { admin: boolean; onAddRecipe: (button: HTMLElement) => void }) {
    const { isAdmin } = useAuth();
    const hasNews = useNewsIndicator() && !admin;
    return <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
        {/* The panel's text colour is --sidebar-foreground; the logo title uses --foreground (UI-007). */}
        <div className="px-4 pt-5 pb-4 text-foreground"><AppLogo /></div>
        {!admin && <div className="px-3 pb-2">
            <AddRecipeButton size="desktop" onClick={event => onAddRecipe(event.currentTarget)} />
        </div>}
        <nav aria-label="Основная навигация" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-2">
            {admin ? <NavGroup label="Администрирование">
                {adminAreaLinks.map(item => <NavItemLink key={item.to} item={item} />)}
            </NavGroup> : <NavGroup label="Рецепты">
                {recipeLinks.map(item => <NavItemLink key={item.to} item={item} />)}
                <DisabledRandomItem />
            </NavGroup>}
            <div className="mt-auto flex flex-col gap-1 pt-1">
                {admin ? <NavItemLink item={backLink} /> : <>
                    <NavItemLink item={newsLink} unread={hasNews} />
                    {isAdmin && <NavItemLink item={adminLink} />}
                </>}
            </div>
        </nav>
        <div className="px-3 pt-2 pb-3"><AccountMenu /></div>
    </div>;
}
