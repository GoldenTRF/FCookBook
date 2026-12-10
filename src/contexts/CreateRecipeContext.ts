import { createContext } from 'react';

export interface CreateRecipeContextValue {
    /**
     * Opens the shared create dialog over the current page (owner decisions 2026-12-10). `returnFocus` receives focus
     * when the dialog closes; without it focus returns to the element focused when the dialog opened.
     */
    openCreateRecipe: (returnFocus?: HTMLElement | null) => void;
    /** Counts stored creates; recipe lists re-read when it changes. */
    createdRevision: number;
}

export const CreateRecipeContext = createContext<CreateRecipeContextValue | null>(null);
