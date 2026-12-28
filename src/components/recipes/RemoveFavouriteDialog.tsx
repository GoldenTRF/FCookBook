import type { RefObject } from 'react';
import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { recipeConfirmButtonsClass, recipeConfirmContentClass, recipeConfirmDestructiveClass, recipeConfirmOverlayClass } from './recipe-dialog';

interface RemoveFavouriteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** «Удалить»: the dialog closes at once and the caller removes the entry in the background (UI-014). */
    onConfirm: () => void;
    /** The control that opened the dialog; focus returns to it when it is still on the page (UI-013). */
    returnFocus: RefObject<HTMLElement | null>;
}

/**
 * «Убрать из избранного?» of a ghost in «Избранное» (docs/ui-specs/favourites-ghost-card.md UI-011..UI-014), with the look
 * of the recipe delete confirmation (recipe-page-0-5-0 UI-056). Radix focuses «Оставить» on open (UI-012); Escape and
 * «Оставить» close it, a scrim click does not (an alert dialog).
 */
export function RemoveFavouriteDialog({ open, onOpenChange, onConfirm, returnFocus }: RemoveFavouriteDialogProps) {
    return <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
        <AlertDialog.Portal><AlertDialog.Overlay data-slot="remove-favourite-overlay" className={recipeConfirmOverlayClass} />
            {/* After a removal the opener has left the page: the list moves focus instead (UI-016). */}
            <AlertDialog.Content onCloseAutoFocus={event => { event.preventDefault(); if (returnFocus.current?.isConnected) returnFocus.current.focus(); }}
                className={recipeConfirmContentClass}>
                <AlertDialog.Title className="text-lg font-semibold text-popover-foreground">Убрать из избранного?</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">
                    Карточку можно убрать из избранного или оставить. Если автор снова опубликует рецепт, она снова откроется.
                </AlertDialog.Description>
                {/* UI-011: «Удалить» above «Оставить» below 768px, «Оставить» then «Удалить» at the right from 768px. */}
                <div className={recipeConfirmButtonsClass}>
                    <AlertDialog.Cancel asChild><Button variant="outline" className="w-full md:w-auto">Оставить</Button></AlertDialog.Cancel>
                    <AlertDialog.Action asChild>
                        <Button onClick={onConfirm} className={recipeConfirmDestructiveClass}>Удалить</Button>
                    </AlertDialog.Action>
                </div>
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
