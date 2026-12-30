import { useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { useViewport } from '@/hooks/useViewport';
import { cn } from '@/lib/utils';
import { CreateRecipeProvider } from '@/components/recipes/CreateRecipeProvider';
import { DesktopSidebar } from './DesktopSidebar';
import { FullScreenViewContext } from './full-screen-view';
import { MobileBottomBar } from './MobileBottomBar';
import { MobileTopBar } from './MobileTopBar';
import { showsBottomBar } from './navigation';

export function AppShell({ admin = false }: { admin?: boolean }) {
    // A full-screen view of a page (the edit wizard, create-recipe-wizard-edit UI-001) hides the whole shell while it is shown.
    // The view renders into a slot next to the shell, inside the app root (see useFullScreenView).
    const [fullScreen, setFullScreen] = useState(false);
    const [slot, setSlot] = useState<HTMLDivElement | null>(null);
    const view = useMemo(() => ({ setShown: setFullScreen, slot }), [slot]);
    return <FullScreenViewContext value={view}>
        <CreateRecipeProvider><ShellFrame admin={admin} hidden={fullScreen} /></CreateRecipeProvider>
        <div ref={setSlot} className="contents" />
    </FullScreenViewContext>;
}

// Desktop (from 1024 px) gets the side panel (sidebar-desktop.md); phones and tablets the top bar and ☰ sheet
// (mobile-top-bar-sheet.md).
function ShellFrame({ admin, hidden }: { admin: boolean; hidden: boolean }) {
    const viewport = useViewport();
    const { openCreateRecipe } = useCreateRecipe();
    const { pathname } = useLocation();
    const bottomBar = viewport === 'phone' && showsBottomBar(pathname);
    return <div hidden={hidden} className="min-h-svh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <a href="#main-content" className="sr-only z-50 rounded-md bg-primary p-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">К содержимому</a>
        {viewport === 'desktop' && <aside className="sticky top-0 hidden h-svh lg:block"><DesktopSidebar admin={admin} onAddRecipe={openCreateRecipe} /></aside>}
        <div className="min-w-0">
            {/* Its height (56px) is the recipe page section line (recipe-sections.ts, recipe-page-0-5-0 UI-061). */}
            {viewport !== 'desktop' && <MobileTopBar key={viewport} device={viewport} admin={admin} />}
            {/* app-shell-margins UI-001 and v2 UI-007: 16 / 24 / 32 on all sides, at most 1552 wide with the padding. The recipe page
                columns (recipe-page-0-5-0 UI-003..UI-006) and AccountPage.tsx (UI-004) build on these values; keep them in sync. */}
            {/* UI-003 (mobile-bottom-bar UI-017): content ends above the bar and its raised button (56 + 10) with the 16px gap. */}
            <main id="main-content" tabIndex={-1} className={cn('mx-auto outline-none w-full max-w-[1552px] p-4 md:p-6 lg:p-8',
                bottomBar && 'pb-[calc(82px+env(safe-area-inset-bottom))]')}><Outlet /></main>
        </div>
        {bottomBar && <MobileBottomBar />}
    </div>;
}
