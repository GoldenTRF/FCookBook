import { useSyncExternalStore } from 'react';
import type { MouseEvent } from 'react';
import { Carrot, ChefHat, FileText, Link as LinkIcon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useViewport } from '@/hooks/useViewport';
import { cn } from '@/lib/utils';
import { scrollToRecipeSection, topBarLine, useActiveRecipeSection } from './recipe-sections';
import type { RecipeSectionId } from './recipe-sections';

const items: { id: RecipeSectionId; label: string; icon: LucideIcon }[] = [
    { id: 'about', label: 'О рецепте', icon: FileText },
    { id: 'ingredients', label: 'Ингредиенты', icon: Carrot },
    { id: 'cooking', label: 'Приготовление', icon: ChefHat },
    { id: 'links', label: 'Ссылки', icon: LinkIcon }
];

// Radix modal layers (the ⋯ menu, the ☰ sheet, dialogs) lock the page scroll by marking the body with this attribute
// (react-remove-scroll-bar); it is the one signal shared by overlays this page does not own (UI-063).
const scrollLock = 'data-scroll-locked';
function subscribeToScrollLock(onChange: () => void) {
    const observer = new MutationObserver(onChange);
    observer.observe(document.body, { attributes: true, attributeFilter: [scrollLock] });
    return () => observer.disconnect();
}
const isScrollLocked = () => document.body.hasAttribute(scrollLock);

/**
 * The «Разделы рецепта» bar below 1280px (recipe-page-0-5-0 UI-058..UI-063): fixed to the viewport bottom, one item per
 * block, the active section marked; hidden while a menu, sheet or dialog is open. Pass `links` when the «Ссылки» block exists.
 */
export function RecipeSectionBar({ links }: { links: boolean }) {
    const wide = useMediaQuery('(min-width: 80rem)', true);
    const labelled = useMediaQuery('(min-width: 22.5rem)', true);
    const overlay = useSyncExternalStore(subscribeToScrollLock, isScrollLocked);
    // The reference line: the top bar's bottom edge on phones and tablets, the viewport top on desktop (UI-061).
    const line = useViewport() === 'desktop' ? 0 : topBarLine;
    const active = useActiveRecipeSection(line);
    if (wide || overlay) return null;
    const shown = links ? items : items.filter(item => item.id !== 'links');
    // Four labelled items share the rest by content; three or icons-only are equal (UI-059).
    const equal = !labelled || shown.length < 4;
    function activate(event: MouseEvent<HTMLAnchorElement>, id: RecipeSectionId) {
        event.preventDefault();
        scrollToRecipeSection(id, line);
    }
    return <nav aria-label="Разделы рецепта"
        className="fixed inset-x-0 bottom-0 z-20 bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-(--shadow-bar-up) lg:left-[16.5rem]">
        <div className="mx-auto flex h-14 max-w-[720px] items-center gap-1 p-1">
            {shown.map(({ id, label, icon: Icon }) => {
                const current = id === active;
                return <a key={id} href={`#${id}`} aria-current={current ? 'true' : undefined} aria-label={labelled ? undefined : label}
                    onClick={event => activate(event, id)}
                    className={cn('flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[8px] px-2 outline-none',
                        'hover:bg-sidebar-hover active:bg-accent-pressed focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
                        equal ? 'flex-1 basis-0' : 'flex-auto',
                        current ? 'bg-sidebar-hover hover:bg-sidebar-hover active:bg-sidebar-hover' : 'text-sidebar-foreground')}>
                    <Icon aria-hidden="true" className={cn(labelled ? 'size-5' : 'size-6', current && 'text-primary')} />
                    {labelled && <span className={cn('truncate text-xs', current && 'font-semibold text-foreground')}>{label}</span>}
                </a>;
            })}
        </div>
    </nav>;
}
