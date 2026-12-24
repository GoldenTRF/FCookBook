import { useSyncExternalStore } from 'react';
import { ArrowUp } from 'lucide-react';
import { scrollToPageTop, subscribeToPage } from '@/components/common/page-scroll';

const scrolledPastViewport = () => window.scrollY > window.innerHeight;

/**
 * «Наверх» (recipe-page-0-5-0 UI-066, UI-067): shown once the page is scrolled by more than one viewport height; scrolls
 * to the page top and focuses the h1. Below 1280px it floats 16px above the «Разделы рецепта» bar.
 */
export function ScrollTopButton() {
    const shown = useSyncExternalStore(subscribeToPage, scrolledPastViewport);
    if (!shown) return null;
    return <button type="button" aria-label="Наверх" onClick={scrollToPageTop}
        className="fixed right-4 bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-(--shadow-menu) outline-none hover:bg-primary-hover active:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:shadow-none xl:right-8 xl:bottom-8">
        <ArrowUp aria-hidden="true" className="size-5" />
    </button>;
}
