/** Shape of the account button in the desktop panel and the ☰ sheet (sidebar-desktop UI-030, mobile-top-bar-sheet UI-044). */
export const accountButtonClass = 'flex h-13 w-full min-w-0 items-center gap-2.5 rounded-(--radius-control) p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/** First character of the username in upper case, shown in the avatar. */
export const usernameInitial = (username: string) => Array.from(username)[0]?.toUpperCase();
