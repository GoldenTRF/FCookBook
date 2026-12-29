import { createContext, use, useLayoutEffect } from 'react';

/** Shows (true) or stops showing (false) a full-screen view over the app shell. Outside AppShell it does nothing. */
export const FullScreenViewContext = createContext<(shown: boolean) => void>(() => {});

/**
 * Marks the calling component as a full-screen view while it is mounted: the app shell (bars, sidebar, page) is hidden
 * and the view renders its own chrome, as the create wizard does (create-recipe-wizard UI-001). The view itself must
 * render outside the shell, through a portal. A layout effect, so the shell is never painted next to the view.
 */
export function useFullScreenView() {
    const setShown = use(FullScreenViewContext);
    useLayoutEffect(() => {
        setShown(true);
        return () => setShown(false);
    }, [setShown]);
}
