import { useRef, useState } from 'react';
import { textHash } from './text-hash';

// recipe-page-0-5-0 UI-042: checks of one recipe list (ingredients or steps) stay on this device, keyed per recipe, with
// a hash of the list content (never the content itself). A stored entry applies only to a list with the same hash; any
// other shape is ignored. Without storage the checks work in memory until the page is left.
interface StoredChecks { hash: string; checked: number[] }

function isStoredChecks(value: unknown): value is StoredChecks {
    if (typeof value !== 'object' || value === null) return false;
    const { hash, checked } = value as Record<string, unknown>;
    return typeof hash === 'string' && Array.isArray(checked) && checked.every(index => Number.isInteger(index));
}
function readChecks(key: string, hash: string): ReadonlySet<number> {
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
        return isStoredChecks(stored) && stored.hash === hash ? new Set(stored.checked) : new Set();
    } catch {
        return new Set();
    }
}

/**
 * Checked positions of a list whose displayed content is `content` (any value that changes whenever the list does).
 * A changed content (for example after an edit) starts again from the stored entry for the new content.
 */
export function useStoredChecks(key: string, content: unknown) {
    const hash = textHash(JSON.stringify(content));
    const [state, setState] = useState(() => ({ hash, checked: readChecks(key, hash) }));
    if (state.hash !== hash) setState({ hash, checked: readChecks(key, hash) });
    const current = state.hash === hash ? state.checked : readChecks(key, hash);
    // The latest checks, so a toggle never builds on a render that has not happened yet.
    const latest = useRef(state);
    function toggle(index: number) {
        const base = latest.current.hash === hash ? latest.current.checked : current;
        const next = new Set(base);
        if (next.has(index)) next.delete(index); else next.add(index);
        latest.current = { hash, checked: next };
        setState(latest.current);
        try { localStorage.setItem(key, JSON.stringify({ hash, checked: [...next].sort((a, b) => a - b) })); }
        catch { /* The checks still work in memory until the page is left. */ }
    }
    return { checked: current, toggle };
}
