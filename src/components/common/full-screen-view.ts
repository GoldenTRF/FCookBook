import { createContext, use, useLayoutEffect } from 'react';

interface FullScreenView {
    /** Shows (true) or stops showing (false) a full-screen view over the app shell. */
    setShown: (shown: boolean) => void;
    /** Where the view renders: AppShell's slot next to the hidden shell, inside the app root; null until it is mounted. */
    slot: HTMLElement | null;
}

/** Outside AppShell nothing is hidden and the view renders into the document body. */
export const FullScreenViewContext = createContext<FullScreenView>({
    setShown: () => {},
    slot: typeof document === 'undefined' ? null : document.body
});

/**
 * Marks the calling component as a full-screen view while it is mounted: the app shell (bars, sidebar, page) is hidden
 * and the view renders its own chrome, as the create wizard does (create-recipe-wizard UI-001). The view itself must
 * render through a portal into the returned slot, not after the app root: #root keeps the viewport height, so a view
 * placed after it would start one screen down. A layout effect, so the shell is never painted next to the view.
 */
export function useFullScreenView(): HTMLElement | null {
    const { setShown, slot } = use(FullScreenViewContext);
    useLayoutEffect(() => {
        setShown(true);
        return () => setShown(false);
    }, [setShown]);
    return slot;
}
