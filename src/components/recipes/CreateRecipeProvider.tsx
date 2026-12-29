import { startTransition, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CreateRecipeContext } from '@/contexts/CreateRecipeContext';
import type { ToastMessage } from '@/components/common/useToasts';
import { useAuth } from '@/hooks/useAuth';
import { RecipeImageValidationError } from '@/lib/recipe-image-processing';
import { deleteWizardDraft } from '@/lib/recipe-wizard-draft';
import { toFullRecipeDraft, toRecipeCreateOptions } from '@/lib/recipe-wizard-validation';
import { RecipeGroupFullError, RecipeGroupUnavailableError, RecipePhotoSaveError, RecipeSavedReadError, recipeService } from '@/services/recipes';
import type { WizardState } from '@/types/recipe-wizard';
import { RecipeWizard, type RecipeWizardHandle, type RecipeWizardSaveFailure } from './wizard/RecipeWizard';
import { createdRecipeState, isCreateRecipeRequest, isWizardEntryOf, samePath, wizardEntryState } from './create-recipe-navigation';
import { recipeAccessKey } from './recipe-state';
import { recipeScopes } from './recipe-scope';

const myRecipesPath = recipeScopes.mine.path;
const createdNotice: ToastMessage = { message: 'Рецепт создан', tone: 'success' };
const photoNotSavedNotice: ToastMessage = { message: 'Рецепт сохранён, но фото не загружено', tone: 'info' };

// create-recipe-wizard UI-055 and the owner decisions of 2026-12-29 (#195): why nothing was stored.
function saveFailure(error: unknown): RecipeWizardSaveFailure {
    if (error instanceof RecipeImageValidationError) return { kind: 'photo-rejected' };
    if (error instanceof RecipeGroupUnavailableError) return { kind: 'notice', message: 'Одна из выбранных групп удалена. Выберите группы заново.', refreshGroups: true };
    if (error instanceof RecipeGroupFullError) return { kind: 'notice', message: 'Одна из выбранных групп уже заполнена. Выберите группы заново.', refreshGroups: true };
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23503') {
        return { kind: 'notice', message: 'Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.' };
    }
    return { kind: 'notice', message: 'Не удалось сохранить рецепт. Попробуйте ещё раз.' };
}

/**
 * The one create view of the app shell (owner decisions 2026-12-10; since #195 the RecipeWizard, create-recipe-wizard
 * UI-001). It opens over the current page without changing the URL and belongs to the history entry it was opened on:
 * it pushes one same-URL entry (wizardEntryState), and the Back gesture that pops it asks the wizard's leave rule
 * (UI-064; UI-052 while saving) instead of leaving the page; staying goes Forward to that entry again. Every way out
 * consumes the entry, so the next Back leaves the page, and Forward never brings the wizard back. A redirected request
 * opens it once and is then cleared from its entry. × leaves the user where they were; a successful create continues on
 * the new recipe's page in My Recipes, which shows the notice.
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
    } else if (openOn !== null && openOn !== location.key && !isWizardEntryOf(location.state, openOn)) setOpenOn(null);
    // At the wizard's own entry, or back on the entry under it: before that entry was pushed, or after Back popped it.
    const atWizardEntry = isWizardEntryOf(location.state, openOn);
    const atOpeningEntry = openOn !== null && location.key === openOn;
    const [wizardEntryOf, setWizardEntryOf] = useState<string | null>(null);
    // Forgotten whenever the wizard is closed (×, Back, save, any other way), so a reopen on the same entry pushes again.
    if (openOn === null && wizardEntryOf !== null) setWizardEntryOf(null);
    else if (atWizardEntry && wizardEntryOf !== openOn) setWizardEntryOf(openOn);
    const wizardEntryPushed = openOn !== null && wizardEntryOf === openOn;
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
    // The control that had focus when the wizard opened (UI-064: × returns focus to it).
    const opener = useRef<HTMLElement | null>(null);
    // The focus target after × or «← Мои рецепты», applied once the page is shown again.
    const focusOnClose = useRef<HTMLElement | null>(null);
    const open = openOn !== null;
    useEffect(() => {
        if (open) return;
        const target = focusOnClose.current;
        focusOnClose.current = null;
        target?.focus();
    }, [open]);
    const openCreateRecipe = (target?: HTMLElement | null) => {
        returnFocus.current = target ?? null;
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setOpenOn(location.key);
    };
    const close = () => {
        fallbackFocus.current = document.querySelector<HTMLElement>('#main-content h1') ?? document.getElementById('main-content');
        // The body is no target: it is the "opener" when focus was already lost when the wizard opened.
        focusOnClose.current = [returnFocus.current, opener.current, fallbackFocus.current]
            .find(element => element?.isConnected && element !== document.body) ?? null;
        setOpenOn(null);
    };
    const wizard = useRef<RecipeWizardHandle>(null);
    useEffect(() => {
        if (openOn === null || !atOpeningEntry || wizardEntryPushed || requested) return;
        void navigate(samePath(location), { state: wizardEntryState(openOn) });
    }, [openOn, atOpeningEntry, wizardEntryPushed, requested, location, navigate]);
    // UI-064, UI-052: Back popped the wizard's entry; leaving closes it here, staying (or saving) goes Forward to it again.
    const backGesture = useEffectEvent(() => wizard.current?.requestLeave(close, () => void navigate(1)));
    const poppedWizardEntry = atOpeningEntry && wizardEntryPushed;
    useEffect(() => {
        if (poppedWizardEntry) backGesture();
    }, [poppedWizardEntry]);
    // × and the other ways out from the wizard's entry: Back over it, or a replace of it with the target.
    const leaveTo = (path: string) => {
        if (path !== location.pathname) void navigate(path, { replace: atWizardEntry });
        else if (atWizardEntry) void navigate(-1);
    };
    const leaveWizardEntry = useRef(false);
    useEffect(() => { leaveWizardEntry.current = atWizardEntry; });
    const userId = session?.user.id ?? '';
    // A stored create re-reads the lists that are shown, also when the wizard was closed meanwhile (history Back). In the
    // transition of the navigation that follows, so a list about to unmount does not read and a list mounted by it reads once.
    const persisted = () => startTransition(() => setCreatedRevision(value => value + 1));
    // Whether the wizard of this save is still open when it completes (history Back may have closed it meanwhile).
    const openRef = useRef(openOn);
    useEffect(() => { openRef.current = openOn; });
    // React Router navigates in a transition; closing joins it, so the wizard leaves in the commit that shows the new
    // recipe's page with its notice (RecipesPage consumes createdRecipeState once).
    const stored = (id: string, notice: ToastMessage, savedOn: string | null) => {
        deleteWizardDraft(userId);
        persisted();
        if (savedOn === null || openRef.current !== savedOn) return;
        startTransition(() => {
            setOpenOn(null);
            void navigate(`${myRecipesPath}/${id}`, { replace: leaveWizardEntry.current, state: createdRecipeState(notice) });
        });
    };
    // UI-053…UI-055: one create of everything the wizard holds; a stored recipe never keeps the wizard open (no re-submit).
    const save = async (state: WizardState, photo: File | null): Promise<RecipeWizardSaveFailure | undefined> => {
        const savedOn = openRef.current;
        try {
            const recipe = await recipeService.createFullRecipe(toFullRecipeDraft(state), photo ? { kind: 'replace', file: photo } : undefined,
                toRecipeCreateOptions(state));
            stored(recipe.id, createdNotice, savedOn);
        } catch (error) {
            // Owner 2026-12-29: stored but not re-read is a success; stored without the photo is UI-054 with the Info toast.
            if (error instanceof RecipeSavedReadError) stored(error.recipeId, createdNotice, savedOn);
            else if (error instanceof RecipePhotoSaveError) stored(error.recipeId, photoNotSavedNotice, savedOn);
            else return saveFailure(error);
        }
        return undefined;
    };
    return <CreateRecipeContext value={{ openCreateRecipe, createdRevision }}>
        {/* UI-001: a full-screen view; the page stays mounted but hidden, with the app bars and the sidebar. */}
        <div className="contents" hidden={open}>{children}</div>
        {/* Keyed like the recipe pages: another account or access state never keeps the previous draft (RecipeWizard userId). */}
        {open && <RecipeWizard ref={wizard} key={recipeAccessKey(session?.user.id, profile)} userId={userId}
            onClose={() => { close(); leaveTo(location.pathname); }} onOpenMyRecipes={() => { close(); leaveTo(myRecipesPath); }}
            onNavigate={to => { close(); leaveTo(to); }} onSave={save} />}
    </CreateRecipeContext>;
}
