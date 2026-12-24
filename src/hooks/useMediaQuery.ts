import { useSyncExternalStore } from 'react';

/**
 * Whether a media query matches, re-rendering when it changes. Without `matchMedia` (non-browser environments) the
 * answer is `fallback`.
 */
export function useMediaQuery(query: string, fallback: boolean): boolean {
    return useSyncExternalStore(onChange => {
        if (typeof window.matchMedia !== 'function') return () => {};
        const list = window.matchMedia(query);
        list.addEventListener('change', onChange);
        return () => list.removeEventListener('change', onChange);
    }, () => typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : fallback);
}
