/** Browser persistence of the "My recipes" group filter (issue #91), one entry per user. Never throws. */
export function myRecipesGroupFilterKey(profileId: string): string {
    return `fcookbook:my-recipes-groups:${profileId}`;
}

/** The stored selection of the user; empty when missing, corrupt or unreadable. Entries are unique non-empty strings. */
export function readSelectedGroupIds(profileId: string): string[] {
    if (!profileId) return [];
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(myRecipesGroupFilterKey(profileId)) ?? 'null');
        if (!Array.isArray(stored)) return [];
        const ids = stored.filter((id: unknown): id is string => typeof id === 'string' && id !== '');
        return [...new Set(ids)];
    } catch {
        return [];
    }
}

/** Stores the user's selection; a failed write (unavailable storage, quota) is ignored. */
export function writeSelectedGroupIds(profileId: string, ids: readonly string[]): void {
    if (!profileId) return;
    try {
        localStorage.setItem(myRecipesGroupFilterKey(profileId), JSON.stringify(ids));
    } catch {
        // The selection then lasts only for the current page view.
    }
}
