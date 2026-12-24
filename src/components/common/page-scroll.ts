// Shared by the top bar title (top-bar-title-scroll) and the recipe page section navigation (recipe-page-0-5-0 UI-061).

/**
 * Notifies on page scroll and resize, and at most once per animation frame on content changes in `main` (a heading
 * text can arrive after loading or change with the route).
 */
export function subscribeToPage(onChange: () => void) {
    window.addEventListener('scroll', onChange, { passive: true });
    window.addEventListener('resize', onChange);
    let frame: number | null = null;
    const onMutation = () => {
        if (frame !== null) return;
        frame = requestAnimationFrame(() => {
            frame = null;
            onChange();
        });
    };
    const main = document.getElementById('main-content');
    const observer = main ? new MutationObserver(onMutation) : null;
    if (main) observer?.observe(main, { childList: true, subtree: true, characterData: true });
    return () => {
        window.removeEventListener('scroll', onChange);
        window.removeEventListener('resize', onChange);
        observer?.disconnect();
        if (frame !== null) cancelAnimationFrame(frame);
    };
}

/** Smooth programmatic scrolling, instant when the user prefers reduced motion (top-bar-title-scroll UI-007). */
export function scrollBehavior(): ScrollBehavior {
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return reduce ? 'auto' : 'smooth';
}

/** Scrolls to the page top and focuses the first h1 of the content without a scroll of its own (top-bar-title-scroll UI-005, UI-008). */
export function scrollToPageTop() {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    document.querySelector<HTMLElement>('#main-content h1')?.focus({ preventScroll: true });
}
