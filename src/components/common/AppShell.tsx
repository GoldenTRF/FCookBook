import { Outlet, useLocation } from 'react-router';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { useViewport } from '@/hooks/useViewport';
import { cn } from '@/lib/utils';
import { CreateRecipeProvider } from '@/components/recipes/CreateRecipeProvider';
import { DesktopSidebar } from './DesktopSidebar';
import { MobileBottomBar } from './MobileBottomBar';
import { MobileTopBar } from './MobileTopBar';
import { bottomBarPaths } from './navigation';

export function AppShell({ admin = false }: { admin?: boolean }) {
    return <CreateRecipeProvider><ShellFrame admin={admin} /></CreateRecipeProvider>;
}

// Desktop (from 1024 px) gets the side panel (sidebar-desktop.md); phones and tablets the top bar and ☰ sheet
// (mobile-top-bar-sheet.md).
function ShellFrame({ admin }: { admin: boolean }) {
    const viewport = useViewport();
    const { openCreateRecipe } = useCreateRecipe();
    const { pathname } = useLocation();
    const bottomBar = viewport === 'phone' && bottomBarPaths.has(pathname);
    return <div className="min-h-svh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <a href="#main-content" className="sr-only z-50 rounded-md bg-primary p-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">К содержимому</a>
        {viewport === 'desktop' && <aside className="sticky top-0 hidden h-svh lg:block"><DesktopSidebar admin={admin} onAddRecipe={openCreateRecipe} /></aside>}
        <div className="min-w-0">
            {/* Its height (56px) is assumed by the recipe page block below `sm` (RecipeDetail.tsx, recipe-page UI-003). */}
            {viewport !== 'desktop' && <MobileTopBar key={viewport} device={viewport} admin={admin} />}
            {/* RecipeDetail.tsx cancels the `p-5` below `sm` to sit edge to edge (recipe-page UI-003); keep them in sync. */}
            {/* mobile-bottom-bar UI-017: content ends above the bar and its raised button (56 + 10) with the usual 20px gap. */}
            <main id="main-content" tabIndex={-1} className={cn('mx-auto outline-none w-full max-w-6xl p-5 sm:p-8 lg:p-10 xl:p-12',
                bottomBar && 'pb-[calc(86px+env(safe-area-inset-bottom))] sm:pb-[calc(86px+env(safe-area-inset-bottom))]')}><Outlet /></main>
        </div>
        {bottomBar && <MobileBottomBar />}
    </div>;
}
