import { createContext } from 'react';

/** Whether the signed-in account has unread News (issue #19). Outside the provider there is nothing to show. */
export const NewsIndicatorContext = createContext(false);
