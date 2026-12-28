import { startTransition, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CreateRecipeContext } from '@/contexts/CreateRecipeContext';
import type { ToastMessage } from '@/components/common/useToasts';
import { useAuth } from '@/hooks/useAuth';
import { RecipeEditor } from './RecipeEditor';
import { createdRecipeState, isCreateRecipeRequest, samePath } from './create-recipe-navigation';
import { recipeAccessKey } from './recipe-state';
import { recipeScopes } from './recipe-scope';

const myRecipesPath = recipeScopes.mine.path;

/**
 * The one create dialog of the app shell (owner decisions 2026-12-10). It opens over the current page without changing
 * the URL and belongs to the history entry it was opened on, so Back or Forward takes it away with the page and never
 * brings it back. A redirected request opens it once and is then cleared from its entry. Cancel and
 * Escape leave the user where they were; a successful create continues on My Recipes, which shows the notice.
 */
export function CreateRecipeProvider({ children }: { children: ReactNode }) {
    const navigate = useNavigate();
    const location = useLocation();
    const { profile, session } = useAuth();
    // The history entry the dialog was opened on; any other entry closes it (adjusted during render, not in an Effect).
    const [openOn, setOpenOn] = useState<string | null>(null);
    // The entry of a redirected request (create-recipe-navigation.ts) until its state is cleared with a replace; the
    // dialog it opened then moves to the replacing entry, so it behaves exactly like a dialog opened from the sidebar.
    const [requestOn, setRequestOn] = useState<string | null>(null);
    const requested = isCreateRecipeRequest(location.state);
    const returnFocus = useRef<HTMLElement | null>(null);
    if (requested && requestOn !== location.key) {
        setRequestOn(location.key);
        setOpenOn(location.key);
    } else if (!requested && requestOn !== null) {
        setRequestOn(null);
        setOpenOn(openOn === requestOn ? location.key : null);
    } else if (openOn !== null && openOn !== location.key) setOpenOn(null);
    useEffect(() => {
        if (!requested) return;
        // No opener: a focus target of an earlier dialog must not apply to this one.
        returnFocus.current = null;
        void navigate(samePath(location), { replace: true, state: null });
    }, [requested, location, navigate]);
    const [createdRevision, setCreatedRevision] = useState(0);
    // Last focus target when neither returnFocus nor the opener is rendered (a redirected request has no opener): the
    // page h1, else the main landmark. Read when the dialog closes, so it is the page shown then.
    const fallbackFocus = useRef<HTMLElement | null>(null);
    const openCreateRecipe = (target?: HTMLElement | null) => {
        returnFocus.current = target ?? null;
        setOpenOn(location.key);
    };
    const close = () => {
        fallbackFocus.current = document.querySelector<HTMLElement>('#main-content h1') ?? document.getElementById('main-content');
        setOpenOn(null);
    };
    // A stored create re-reads the lists that are shown, also when the dialog was closed meanwhile (history Back). In the
    // transition of the navigation that follows, so a list about to unmount does not read and a list mounted by it reads once.
    const persisted = () => startTransition(() => setCreatedRevision(value => value + 1));
    // React Router navigates in a transition; closing joins it, so the dialog leaves in the commit that shows My Recipes
    // with its notice (issue #53 R1 T-11). On My Recipes itself the entry is replaced rather than duplicated.
    const saved = (notice?: ToastMessage) => startTransition(() => {
        setOpenOn(null);
        const shown = notice ?? { message: 'Успешно создано', tone: 'success' };
        void navigate(myRecipesPath, { replace: location.pathname === myRecipesPath, state: createdRecipeState(shown) });
    });
    return <CreateRecipeContext value={{ openCreateRecipe, createdRevision }}>
        {children}
        {/* Keyed like the recipe pages: another account or access state never keeps the previous draft. */}
        {openOn !== null && <RecipeEditor key={recipeAccessKey(session?.user.id, profile)}
            returnFocus={returnFocus} fallbackFocus={fallbackFocus} onClose={close} onPersisted={persisted} onSaved={(_id, notice) => saved(notice)} />}
    </CreateRecipeContext>;
}
