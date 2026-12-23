/** Accessible name of a control that carries the unread-News dot (issue #19). */
export const withNewsIndicator = (name: string) => `${name}, есть новости`;

/** «Все рецепты» and «Мои рецепты» stay current on nested paths; every other item only on an exact match. */
export function isCurrentNavPath(pathname: string, to: string) {
    return to === '/recipes' || to === '/my-recipes' ? pathname === to || pathname.startsWith(`${to}/`) : pathname === to;
}
