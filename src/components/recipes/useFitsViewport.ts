import { useEffect, useState } from 'react';

/**
 * Whether an element plus `margin` fits the viewport height, re-measured when either changes (recipe-page-0-5-0 UI-007:
 * the ingredients column sticks only while it fits). Pass `ref` to the element.
 */
export function useFitsViewport(margin: number) {
    const [element, setElement] = useState<HTMLElement | null>(null);
    const [fits, setFits] = useState(true);
    useEffect(() => {
        if (!element) return;
        const measure = () => setFits(element.getBoundingClientRect().height + margin <= window.innerHeight);
        const frame = requestAnimationFrame(measure);
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        window.addEventListener('resize', measure);
        return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('resize', measure); };
    }, [element, margin]);
    return { ref: setElement, fits };
}
