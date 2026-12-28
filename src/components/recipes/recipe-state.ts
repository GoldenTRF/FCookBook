import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { UserProfile } from '@/types/auth';

export function canModifyRecipe(profile: UserProfile | null, creator: string | null) {
    return profile?.status === 'approved' && (profile.role === 'admin' || (creator !== null && profile.id === creator));
}

/**
 * The viewer's role towards a recipe for its ⋯ menu (docs/ui-specs/recipe-action-menu.md UI-002): the creator, an approved
 * administrator who is not the creator, or a viewer. Presentation only; the database authorizes every change (UI-024).
 */
export type RecipeViewerRole = 'creator' | 'administrator' | 'viewer';
export function recipeViewerRole(profile: UserProfile | null, creator: string | null): RecipeViewerRole {
    if (!canModifyRecipe(profile, creator)) return 'viewer';
    return creator !== null && profile?.id === creator ? 'creator' : 'administrator';
}

/** Identity of the signed-in account and its access state; recipe views keyed by it never keep another account's state. */
export function recipeAccessKey(userId: string | undefined, profile: UserProfile | null) {
    return `${userId ?? ''}:${profile?.id ?? ''}:${profile?.status ?? ''}:${profile?.role ?? ''}`;
}

export interface RecipeRead<T> {
    loading: boolean; error: boolean; value?: T; retry: () => void;
    /** A response for the current request key has arrived, possibly for an earlier attempt (pending retry). */
    settled: boolean;
}

// Each response belongs to a request identity and retry attempt. Old responses
// cannot replace a newer request, including during the loading transition.
export function useRecipeRead<T>(read: () => Promise<T>, requestKey: string | number = ''): RecipeRead<T> {
    const readRef = useRef(read);
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<{ key: string | number; attempt: number; error: boolean; value?: T }>();
    useEffect(() => { readRef.current = read; }, [read]);
    useEffect(() => {
        let active = true;
        void readRef.current().then(value => {
            if (active) setState({ key: requestKey, attempt, error: false, value });
        }, () => {
            if (active) setState({ key: requestKey, attempt, error: true });
        });
        return () => { active = false; };
    }, [requestKey, attempt]);
    const current = state?.key === requestKey && state.attempt === attempt ? state : undefined;
    return { loading: !current, error: current?.error ?? false, value: current?.value, retry: () => setAttempt(value => value + 1),
        settled: state?.key === requestKey };
}

export function isSafeRecipeUrl(value: string) {
    try { const url = new URL(value); return url.protocol === 'http:' || url.protocol === 'https:'; } catch { return false; }
}

/** Only links that pass the safe-URL rule are displayable (recipe-page-0-5-0 UI-045, UI-046). */
export const displayableLinks = <T extends { url: string }>(links: T[]) => links.filter(link => isSafeRecipeUrl(link.url));

export function navigateRecipeOptions(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="option"]:not(:disabled)'));
    if (options.length === 0) return;
    event.preventDefault();
    const index = options.findIndex(option => option === document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : event.key === 'ArrowDown' ? (index + 1) % options.length : (index - 1 + options.length) % options.length;
    options[next].focus();
}
