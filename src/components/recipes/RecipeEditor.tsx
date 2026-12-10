import { canModifyRecipe } from './recipe-state';
import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Dialog } from 'radix-ui';
import { useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import type { Recipe } from '@/types/recipes';
import { RecipeForm } from './RecipeForm';
import { CancelButton, EditorActions, EditorBody } from './recipe-editor-layout';
import { recipeDialogContentClass, recipeDialogOverlayClass, recipeDialogSidePadding } from './recipe-dialog';
import { recipeScopes } from './recipe-scope';
import type { RecipeScope } from './recipe-scope';

interface RecipeEditorProps {
    /** The recipe to edit, already loaded by the recipe page; without it the form creates a recipe. */
    recipe?: Recipe;
    /**
     * A save was stored, also when the dialog was closed meanwhile. `saved` is the stored recipe; it is missing when the
     * save succeeded but the service could not read it back.
     */
    onPersisted: (saved?: Recipe) => void;
    /** A save succeeded while the dialog was open; `notice` replaces the usual success text (photo not saved). */
    onSaved: (recipeId: string, notice?: string) => void;
    scope?: RecipeScope;
    /** Preferred focus target on close when it is rendered; otherwise focus returns to the opener. */
    returnFocus?: RefObject<HTMLElement | null>;
    /** Last focus target on close when neither `returnFocus` nor the opener is still rendered. */
    fallbackFocus?: RefObject<HTMLElement | null>;
}

/**
 * Create form over the recipe list or edit form over the recipe page (docs/ui-specs/create-dish-v2.md,
 * recipe-page UI-009): a centred dialog from `sm`, a full page below. Cancel and Escape close without saving; the
 * scrim does not close it. The edit form does not read the recipe; the page opens it only once the recipe is loaded.
 */
export function RecipeEditor({ recipe, onPersisted, onSaved, scope = 'all', returnFocus, fallbackFocus }: RecipeEditorProps) {
    const navigate = useNavigate();
    const { profile } = useAuth();
    const [saving, setSaving] = useState(false);
    // Radix returns focus to a Dialog.Trigger; this dialog is opened by navigation, so remember the opener instead.
    const opener = useRef<HTMLElement | null>(null);
    const list = recipeScopes[scope];
    const close = () => navigate(recipe ? `${list.path}/${recipe.id}` : list.path);
    const callbacks = { onPersisted, onSaved, onCancel: close, onSavingChange: setSaving };
    return <Dialog.Root open onOpenChange={open => { if (!open && !saving) close(); }}>
        <Dialog.Overlay className={recipeDialogOverlayClass} />
        <Dialog.Content aria-modal="true" className={recipeDialogContentClass}
            onOpenAutoFocus={event => {
                opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                // The photo field precedes the title (owner, 2026-12-10), but the form still opens on the title (UI-029).
                // A disabled title cannot take focus; Radix then focuses the first focusable element in the dialog.
                const title = event.currentTarget instanceof HTMLElement ? event.currentTarget.querySelector<HTMLElement>('#recipe-title') : null;
                title?.focus();
                if (title && document.activeElement === title) event.preventDefault();
            }}
            onCloseAutoFocus={event => {
                event.preventDefault();
                const target = [returnFocus?.current, opener.current, fallbackFocus?.current]
                    // The body is no target: it is the "opener" when focus was already lost when the dialog opened.
                    .find(element => element?.isConnected && element !== document.body);
                target?.focus();
            }}
            onInteractOutside={event => event.preventDefault()}
            onEscapeKeyDown={event => { if (saving) event.preventDefault(); }}>
            <div className={`flex min-h-28 shrink-0 flex-col justify-center gap-1 ${recipeDialogSidePadding} py-4`}>
                <Dialog.Title className="break-words font-serif text-[28px]/9 font-bold">{recipe ? 'Редактировать блюдо' : 'Создать блюдо'}</Dialog.Title>
                {recipe ? <Dialog.Description className="sr-only">Редактирование рецепта</Dialog.Description>
                    : <Dialog.Description className="text-sm/5 text-muted-foreground">
                        <span className="sm:hidden">Добавьте рецепт в вашу книгу.</span>
                        <span className="hidden sm:inline">Сохраните любимый рецепт в семейной книге.</span>
                    </Dialog.Description>}
            </div>
            {recipe && !canModifyRecipe(profile, recipe.created_by) ? <>
                <EditorBody><p role="alert" className="text-destructive">Недостаточно прав для редактирования рецепта.</p></EditorBody>
                <EditorActions><CancelButton onClick={close} /></EditorActions>
            </> : <RecipeForm recipe={recipe} {...callbacks} />}
        </Dialog.Content>
    </Dialog.Root>;
}
