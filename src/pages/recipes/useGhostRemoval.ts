import { useEffect, useRef, useState } from 'react';

interface GhostRemovalOptions {
    /** Stores the removal of one ghost from the list. */
    save: (recipeId: string) => Promise<void>;
    onRemoved: () => void;
    onFailed: () => void;
}

/**
 * Removal of ghosts from a list (docs/ui-specs/favourites-ghost-card.md UI-014, UI-015; group-ghost-card.md UI-011,
 * UI-012): a removed ghost leaves the list at once while the save runs, stays gone after success (`onRemoved`) and
 * returns after a failure (`onFailed`). One request per ghost at a time. A result after the owner unmounted changes
 * nothing and reports nothing.
 */
export function useGhostRemoval({ save, onRemoved, onFailed }: GhostRemovalOptions) {
    const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
    const pending = useRef(new Set<string>());
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

    function remove(recipeId: string) {
        if (pending.current.has(recipeId)) return;
        pending.current.add(recipeId);
        setRemoved(current => new Set(current).add(recipeId));
        void save(recipeId).then(() => {
            if (active.current) onRemoved();
        }, () => {
            if (!active.current) return;
            setRemoved(current => {
                const next = new Set(current);
                next.delete(recipeId);
                return next;
            });
            onFailed();
        }).finally(() => pending.current.delete(recipeId));
    }

    return { isRemoved: (recipeId: string) => removed.has(recipeId), remove };
}
