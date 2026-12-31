/**
 * Browser persistence of the recipe list filters, one entry per filter and user (issue #91 groups, issue #93 categories
 * per page, issue #158 «Избранное» categories). The key `fcookbook:my-recipes-groups:<profileId>` predates the categories and must not change. Never throws.
 */
export type ListFilterName = 'my-recipes-groups' | 'my-recipes-categories' | 'all-recipes-categories' | 'favourites-categories'
    // Issue #229: difficulty and cooking time per page.
    | 'my-recipes-difficulty' | 'all-recipes-difficulty' | 'favourites-difficulty' | 'my-recipes-time' | 'all-recipes-time' | 'favourites-time';

export function listFilterKey(filter: ListFilterName, profileId: string): string {
    return `fcookbook:${filter}:${profileId}`;
}

/** The stored selection of the user; empty when missing, corrupt or unreadable. Entries are unique non-empty strings. */
export function readSelectedIds(filter: ListFilterName, profileId: string): string[] {
    if (!profileId) return [];
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(listFilterKey(filter, profileId)) ?? 'null');
        if (!Array.isArray(stored)) return [];
        const ids = stored.filter((id: unknown): id is string => typeof id === 'string' && id !== '');
        return [...new Set(ids)];
    } catch {
        return [];
    }
}

/** Stores the user's selection; a failed write (unavailable storage, quota) is ignored. */
export function writeSelectedIds(filter: ListFilterName, profileId: string, ids: readonly string[]): void {
    if (!profileId) return;
    try {
        localStorage.setItem(listFilterKey(filter, profileId), JSON.stringify(ids));
    } catch {
        // The selection then lasts only for the current page view.
    }
}
