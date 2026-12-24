import { useSyncExternalStore } from 'react';
import { scrollBehavior, scrollToPageTop, subscribeToPage } from '@/components/common/page-scroll';

// The blocks of the recipe page and the one active section shared by the top bar title and the «Разделы рецепта» bar
// (recipe-page-0-5-0 UI-061, UI-062, UI-064, UI-065). The blocks are found by their ids in the content (UI-071).

export type RecipeSectionId = 'about' | 'ingredients' | 'cooking' | 'links';
const blocks = ['ingredients', 'cooking', 'links'] as const;
/** The 56px top bar on phones and tablets; desktop has none, so its line is the viewport top. */
export const topBarLine = 56;

function block(id: RecipeSectionId) {
    return document.querySelector<HTMLElement>(`#main-content #${id}`);
}

/**
 * The active section for a reference line `line` px below the viewport top: the last block whose start has reached it,
 * else «О рецепте»; null outside a loaded recipe page. At the page top nothing is under the line.
 */
export function readActiveRecipeSection(line: number): RecipeSectionId | null {
    if (!block('about')) return null;
    if (window.scrollY <= 0) return 'about';
    let active: RecipeSectionId = 'about';
    for (const id of blocks) {
        const element = block(id);
        // Sub-pixel positions after a programmatic scroll still count as reached.
        if (element && element.getBoundingClientRect().top - line < 1) active = id;
    }
    return active;
}

/** The text of a block's heading: what the top bar shows for an active block (UI-064). */
export function readRecipeSectionHeading(id: RecipeSectionId) {
    return block(id)?.querySelector('h2')?.textContent?.trim() || null;
}

export function useActiveRecipeSection(line: number) {
    return useSyncExternalStore(subscribeToPage, () => readActiveRecipeSection(line));
}

/**
 * UI-062, UI-065: puts a block's start exactly at the reference line (the page top for «О рецепте») and focuses its
 * heading without a scroll of its own; smooth unless reduced motion is preferred (UI-075).
 */
export function scrollToRecipeSection(id: RecipeSectionId, line: number) {
    const element = id === 'about' ? null : block(id);
    if (!element) { scrollToPageTop(); return; }
    window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top - line, behavior: scrollBehavior() });
    element.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
}
