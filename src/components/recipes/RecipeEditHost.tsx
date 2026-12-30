import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ReactNode, Ref, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useNavigationType } from 'react-router';
import type { ToastMessage } from '@/components/common/useToasts';
import { useFullScreenView } from '@/components/common/full-screen-view';
import { useAuth } from '@/hooks/useAuth';
import { deleteWizardDraft } from '@/lib/recipe-wizard-draft';
import { recipeToWizardState, toRecipeUpdate } from '@/lib/recipe-wizard-edit';
import { RecipePhotoSaveError, RecipeSavedReadError, recipeService } from '@/services/recipes';
import type { WizardState } from '@/types/recipe-wizard';
import type { Recipe, RecipePhotoChange } from '@/types/recipes';
import { RecipeWizard, type RecipeWizardHandle, type RecipeWizardSaveFailure } from './wizard/RecipeWizard';
import { WizardAlertDialog } from './wizard/WizardAlertDialog';
import { canModifyRecipe } from './recipe-state';
import { photoNotSavedNotice, saveFailure } from './recipe-save-failure';

const savedNotice: ToastMessage = { message: 'Изменения сохранены', tone: 'success' };

interface RecipeEditHostProps {
    /** Whether the address is the recipe's edit address (<path>/:id/edit, recipe-page-v2 UI-019). */
    editing: boolean;
    /** The recipe shown by the page; the wizard opens only once it is loaded. */
    recipe: Recipe | null;
    /** The page's signed URL of the stored photo, or null (edit UI-009). */
    storedPhotoUrl: string | null;
    /** ×, «← К рецепту» and the no-permission close: the page leaves the edit address by history. */
    onClose: () => void;
    /** A save was stored, also after the wizard was left meanwhile; `stored` is missing when it could not be read back. */
    onPersisted: (stored?: Recipe) => void;
    /** A save succeeded while the wizard was open; the page leaves the edit address and shows `notice`. */
    onSaved: (notice: ToastMessage) => void;
    /** Focus target when the wizard closes (the ⋯ trigger), else `fallbackFocus` (the page h1), as the former edit form. */
    returnFocus: RefObject<HTMLElement | null>;
    fallbackFocus: RefObject<HTMLElement | null>;
    /** The recipe page, kept mounted and hidden while the wizard is shown. */
    children: ReactNode;
}

/**
 * The edit view of a recipe page (docs/ui-specs/create-recipe-wizard-edit.md UI-001): on the edit address the wizard in
 * edit mode replaces the page and the app shell. Back from the edit address asks the wizard's leave rule (UI-020): the
 * wizard stays shown while it asks; staying goes Forward to the edit address again, leaving shows the page.
 */
export function RecipeEditHost({ editing, recipe, storedPhotoUrl, onClose, onPersisted, onSaved, returnFocus, fallbackFocus, children }: RecipeEditHostProps) {
    const { profile } = useAuth();
    const navigate = useNavigate();
    const navigationType = useNavigationType();
    // The wizard itself leaves the edit address (×, back link, sidebar, save): the history change asks nothing.
    const [leaving, setLeaving] = useState(false);
    // Back left the edit address while the wizard was shown; it stays until its leave rule answers.
    const [held, setHeld] = useState(false);
    const [wasEditing, setWasEditing] = useState(editing);
    const allowed = recipe !== null && profile?.status === 'approved' && canModifyRecipe(profile, recipe.created_by);
    if (wasEditing !== editing) {
        setWasEditing(editing);
        setHeld(!editing && !leaving && allowed && navigationType === 'POP');
        if (!editing) setLeaving(false);
    }
    const shown = (editing || held) && allowed;
    const wizard = useRef<RecipeWizardHandle>(null);
    const backGesture = useEffectEvent(() => wizard.current?.requestLeave(() => setHeld(false), () => void navigate(1)));
    useEffect(() => {
        if (held) backGesture();
    }, [held]);
    // Whether the edit address is still shown when a save completes (Back may have left it meanwhile).
    const editingRef = useRef(editing);
    useEffect(() => { editingRef.current = editing; });
    const leave = (go: () => void) => { setLeaving(true); go(); };
    // Focus returns to the page once the wizard is gone, in a timer task: after the app shell is shown again.
    const wasShown = useRef(false);
    useEffect(() => {
        if (shown) { wasShown.current = true; return; }
        if (!wasShown.current) return;
        wasShown.current = false;
        const timer = setTimeout(() => [returnFocus.current, fallbackFocus.current].find(element => element?.isConnected)?.focus());
        return () => clearTimeout(timer);
    }, [shown, returnFocus, fallbackFocus]);
    return <>
        <div className="contents" hidden={shown}>{children}</div>
        {shown && <EditWizard key={recipe.id} ref={wizard} recipe={recipe} storedPhotoUrl={storedPhotoUrl}
            onClose={() => leave(onClose)} onNavigate={to => leave(() => void navigate(to))} onPersisted={onPersisted}
            onSaved={notice => { if (editingRef.current) leave(() => onSaved(notice)); }} />}
        {/* The former edit form's no-permission notice: the page stays, closing leaves the edit address. */}
        <WizardAlertDialog open={editing && recipe !== null && !allowed} title="Редактирование рецепта"
            description="Недостаточно прав для редактирования рецепта."
            actions={[{ label: 'Отмена', variant: 'outline', onSelect: onClose, dismiss: true }]} />
    </>;
}

interface EditWizardProps {
    ref: Ref<RecipeWizardHandle>;
    recipe: Recipe;
    storedPhotoUrl: string | null;
    onClose: () => void;
    onNavigate: (to: string) => void;
    onPersisted: (stored?: Recipe) => void;
    onSaved: (notice: ToastMessage) => void;
}

// The wizard over the whole screen, outside the hidden shell; the recipe it opened is read once on mount.
function EditWizard({ ref, recipe, storedPhotoUrl, onClose, onNavigate, onPersisted, onSaved }: EditWizardProps) {
    const slot = useFullScreenView();
    const { profile, session } = useAuth();
    const userId = session?.user.id ?? '';
    const [opened] = useState(() => {
        const isCreator = recipe.created_by !== null && recipe.created_by === profile?.id;
        return { recipeId: recipe.id, isCreator, wasPublished: recipe.is_published, baseline: recipeToWizardState(recipe, { isCreator }) };
    });
    const stored = (saved: Recipe | undefined, notice: ToastMessage) => {
        deleteWizardDraft(userId, undefined, opened.recipeId);
        onPersisted(saved);
        onSaved(notice);
    };
    // edit UI-022, UI-023: one update of everything the wizard holds; a stored update never keeps the wizard open.
    const save = async (state: WizardState, photo: File | null): Promise<RecipeWizardSaveFailure | undefined> => {
        const { draft, publish } = toRecipeUpdate(state, opened);
        const change: RecipePhotoChange = photo ? { kind: 'replace', file: photo }
            : opened.baseline.hasPhoto && !state.hasPhoto ? { kind: 'remove' } : { kind: 'keep' };
        try {
            stored(await recipeService.updateFullRecipe(opened.recipeId, draft, change, { publish }), savedNotice);
        } catch (error) {
            // Stored but not read back, or stored without the new photo: the page reads the recipe again.
            if (error instanceof RecipeSavedReadError) stored(undefined, savedNotice);
            else if (error instanceof RecipePhotoSaveError) stored(undefined, photoNotSavedNotice);
            else return saveFailure(error);
        }
        return undefined;
    };
    return slot ? createPortal(<RecipeWizard ref={ref} userId={userId} onClose={onClose} onOpenMyRecipes={onClose} onNavigate={onNavigate}
        onSave={save} edit={{ ...opened, storedPhotoUrl }} />, slot) : null;
}
