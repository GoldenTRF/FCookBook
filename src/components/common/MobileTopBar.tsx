import { useRef, useState, useSyncExternalStore } from 'react';
import { Menu, Plus } from 'lucide-react';
import { useCreateRecipe } from '@/hooks/useCreateRecipe';
import { useNewsIndicator } from '@/hooks/useNewsIndicator';
import { cn } from '@/lib/utils';
import { Sheet, SheetTrigger } from '@/components/ui/sheet';
import { AppLogo } from './AppLogo';
import { BarIconButton } from './BarIconButton';
import { MobileMenu } from './MobileMenu';
import { NewsIndicator } from './NewsIndicator';
import { withNewsIndicator } from './navigation';
import { scrollToPageTop, subscribeToPage } from './page-scroll';
import { readActiveRecipeSection, readRecipeSectionHeading, scrollToRecipeSection } from '@/components/recipes/recipe-sections';

/** Height of the bar (UI-003); the recipe page section line assumes it (recipe-sections.ts `topBarLine`). */
const barHeight = 56;

// The heading whose text the scrolled bar shows and whose block the title button scrolls back to (top-bar-title-scroll
// UI-005, UI-008): the first h1 in the content.
function findTitleHeading() {
    return document.querySelector<HTMLElement>('#main-content h1');
}

// UI-009: the text of the first h1 in the content once its bottom edge is at or above the bar's bottom edge, else null.
// At the top of the page the content starts below the bar, so the h1 is never under it there. On a recipe page an active
// block (recipe-page-0-5-0 UI-061) shows its heading instead (UI-064).
function readScrolledTitle() {
    if (window.scrollY <= 0) return null;
    const section = readActiveRecipeSection(barHeight);
    if (section && section !== 'about') return readRecipeSectionHeading(section);
    const heading = findTitleHeading();
    if (!heading || heading.getBoundingClientRect().bottom > barHeight) return null;
    return heading.textContent?.trim() || null;
}

function useScrolledTitle() {
    return useSyncExternalStore(subscribeToPage, readScrolledTitle);
}

// top-bar-title-scroll UI-005, UI-007, UI-008: back to the start of the shown heading's block: a recipe block's start to the
// bar's bottom edge (recipe-page-0-5-0 UI-065), otherwise the page top, which the h1 starts. The block is read at the
// moment of activation by the same rule as the shown title.
function scrollToTitleBlock() {
    const section = readActiveRecipeSection(barHeight);
    if (section && section !== 'about') scrollToRecipeSection(section, barHeight);
    else scrollToPageTop();
}

/**
 * Phone and tablet top bar with the ☰ sheet (docs/ui-specs/mobile-top-bar-sheet.md). Mount it with `key={device}`, so
 * that crossing a breakpoint closes an open sheet (UI-028).
 */
export function MobileTopBar({ device, admin }: { device: 'phone' | 'tablet'; admin: boolean }) {
    const [open, setOpen] = useState(false);
    const hasNews = useNewsIndicator() && !admin;
    const { openCreateRecipe } = useCreateRecipe();
    const title = useScrolledTitle();
    const menuTrigger = useRef<HTMLButtonElement>(null);
    // The sheet closes when «Добавить рецепт» is chosen there; the create dialog then returns focus to ☰, and the closing
    // sheet must not move focus out of the dialog that has just opened (UI-040).
    const addingFromMenu = useRef(false);
    const addFromMenu = () => {
        addingFromMenu.current = true;
        setOpen(false);
        openCreateRecipe(menuTrigger.current);
    };
    const skipCloseFocus = () => {
        if (!addingFromMenu.current) return false;
        addingFromMenu.current = false;
        return true;
    };
    const phone = device === 'phone';
    const brand = title === null
        ? <div className="flex min-w-0 flex-1"><AppLogo size="compact" /></div>
        // top-bar-title-scroll UI-001..UI-004: no hover or pressed look; the keyboard ring sits 2px outside the box (radius 7).
        : <button type="button" aria-label={`Наверх: «${title}»`} onClick={scrollToTitleBlock}
            className="h-11 min-w-0 flex-1 truncate rounded-[5px] text-left text-[17px]/6 font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {title}
        </button>;
    const menu = <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
            <BarIconButton ref={menuTrigger} icon={Menu} aria-label={hasNews ? withNewsIndicator('Открыть меню') : 'Открыть меню'}>
                {/* UI-017: the dot's top-left at (23, 4) in the face; the ring takes the face's current fill. */}
                {hasNews && <NewsIndicator className="absolute top-[4px] left-[23px] ring-2 ring-sidebar group-hover/bar-button:ring-sidebar-hover group-active/bar-button:ring-accent-pressed" />}
            </BarIconButton>
        </SheetTrigger>
        <MobileMenu device={device} admin={admin} onClose={() => setOpen(false)} onAddRecipe={addFromMenu} skipCloseFocus={skipCloseFocus} />
    </Sheet>;
    return <header className={cn('sticky top-0 z-30 flex h-14 items-center gap-2 bg-sidebar py-1.5 pr-2', phone ? 'pl-4' : 'pl-2',
        title !== null && 'shadow-(--shadow-bar)')}>
        {phone ? <>{brand}{menu}</> : <>
            {menu}{brand}
            {/* UI-006: no «+» in the admin area, and nothing in its place. */}
            {!admin && <BarIconButton variant="primary" icon={Plus} aria-label="Добавить рецепт" aria-haspopup="dialog"
                onClick={event => openCreateRecipe(event.currentTarget)} />}
        </>}
    </header>;
}
