import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { recipeService } from '@/services/recipes';
import type { RecipeImagePaths } from '@/types/recipes';

/** What the confirmation needs of a recipe: its name and the photo files removed with it. */
export interface RecipeDeleteTarget extends RecipeImagePaths { id: string; title: string }

interface RecipeDeleteDialogProps {
    recipe: RecipeDeleteTarget;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The recipe was deleted while the dialog was mounted. */
    onDeleted: () => void;
    /** Focus target on close: the ⋯ that opened the menu, which has already unmounted (recipe-context-menu UI-014). */
    returnFocus: RefObject<HTMLElement | null>;
}

/**
 * The delete confirmation of the recipe ⋯ menu, the same on the recipe page and the card (recipe-page-0-5-0 UI-056, UI-057;
 * recipe-action-menu UI-019). One request at a time; while it runs the dialog cannot be dismissed. A result after the
 * dialog's owner unmounted changes nothing.
 */
export function RecipeDeleteDialog({ recipe, open, onOpenChange, onDeleted, returnFocus }: RecipeDeleteDialogProps) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const pending = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    async function remove() {
        if (pending.current) return;
        pending.current = true; setBusy(true); setError(false);
        try { await recipeService.deleteRecipe(recipe.id, recipe); if (active.current) { onOpenChange(false); onDeleted(); } }
        catch { if (active.current) setError(true); }
        finally { pending.current = false; if (active.current) setBusy(false); }
    }
    return <AlertDialog.Root open={open} onOpenChange={next => { if (!busy) { onOpenChange(next); setError(false); } }}>
        <AlertDialog.Portal><AlertDialog.Overlay data-slot="recipe-delete-overlay" className="fixed inset-0 z-50 bg-overlay" />
            <AlertDialog.Content onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}
                className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) md:w-[440px]">
                <AlertDialog.Title className="text-lg font-semibold break-words text-popover-foreground">Удалить «{recipe.title}»?</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">Рецепт будет удалён, вы уверены?</AlertDialog.Description>
                {error && <p role="alert" className="mt-4 text-sm text-destructive">Не удалось удалить рецепт. Попробуйте ещё раз.</p>}
                {/* UI-056: «Удалить» above «Отмена» below 768px, «Отмена» then «Удалить» at the right from 768px. */}
                <div className="mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end">
                    <AlertDialog.Cancel asChild><Button variant="outline" disabled={busy} className="w-full md:w-auto">Отмена</Button></AlertDialog.Cancel>
                    <Button disabled={busy} onClick={() => void remove()}
                        className="w-full bg-destructive text-primary-foreground hover:bg-destructive-hover md:w-auto">Удалить</Button>
                </div>
                {busy && <p role="status" className="mt-4 text-sm">Удаление…</p>}
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
