import { useSyncExternalStore } from 'react';

/**
 * Layout classes of the app shell: phone below 48rem, tablet from 48rem, desktop from 64rem (768 and 1024 px at the default
 * 16 px font). The queries use rem like Tailwind's `md` and `lg`, so the JS answer matches the CSS at any browser font size.
 */
export type Viewport = 'phone' | 'tablet' | 'desktop';

const tabletQuery = '(min-width: 48rem)';
const desktopQuery = '(min-width: 64rem)';
const queries = [tabletQuery, desktopQuery];

function subscribe(onChange: () => void) {
    if (typeof window.matchMedia !== 'function') return () => {};
    const lists = queries.map(query => window.matchMedia(query));
    for (const list of lists) list.addEventListener('change', onChange);
    return () => { for (const list of lists) list.removeEventListener('change', onChange); };
}

// Without `matchMedia` (non-browser environments) the shell falls back to the desktop layout.
function snapshot(): Viewport {
    if (typeof window.matchMedia !== 'function') return 'desktop';
    if (window.matchMedia(desktopQuery).matches) return 'desktop';
    return window.matchMedia(tabletQuery).matches ? 'tablet' : 'phone';
}

/** The current viewport class; re-renders when the window crosses the `md` or `lg` breakpoint. */
export function useViewport(): Viewport {
    return useSyncExternalStore(subscribe, snapshot);
}
