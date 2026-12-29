import type { RefObject } from 'react';
import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { recipeConfirmButtonsClass, recipeConfirmContentClass, recipeConfirmDestructiveClass, recipeConfirmOverlayClass } from './recipe-dialog';

/** The texts of a ghost's removal: its button label, and the confirmation title, text and action. */
export interface GhostRemovalCopy {
    action: string;
    title: string;
    description: string;
    confirm: string;
}

interface RemoveGhostDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    copy: GhostRemovalCopy;
    /** The action: the dialog closes at once and the caller removes the entry in the background (UI-014). */
    onConfirm: () => void;
    /** The control that opened the dialog; focus returns to it when it is still on the page (UI-013). */
    returnFocus: RefObject<HTMLElement | null>;
}

/**
 * The removal confirmation of a ghost (docs/ui-specs/favourites-ghost-card.md UI-011..UI-014; group-ghost-card.md UI-009,
 * UI-010), with the look of the recipe delete confirmation (recipe-page-0-5-0 UI-056). Radix focuses «Оставить» on open
 * (UI-012); Escape and «Оставить» close it, a scrim click does not (an alert dialog).
 */
export function RemoveGhostDialog({ open, onOpenChange, copy, onConfirm, returnFocus }: RemoveGhostDialogProps) {
    return <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
        <AlertDialog.Portal><AlertDialog.Overlay data-slot="remove-ghost-overlay" className={recipeConfirmOverlayClass} />
            {/* After a removal the opener has left the page: the list moves focus instead (UI-016). */}
            <AlertDialog.Content onCloseAutoFocus={event => { event.preventDefault(); if (returnFocus.current?.isConnected) returnFocus.current.focus(); }}
                className={recipeConfirmContentClass}>
                <AlertDialog.Title className="text-lg font-semibold text-popover-foreground">{copy.title}</AlertDialog.Title>
                {/* The group copy names the recipe and the group, so long names wrap. */}
                <AlertDialog.Description className="mt-2 text-sm text-muted-foreground wrap-anywhere">{copy.description}</AlertDialog.Description>
                {/* UI-011: the action above «Оставить» below 768px, «Оставить» then the action at the right from 768px. */}
                <div className={recipeConfirmButtonsClass}>
                    <AlertDialog.Cancel asChild><Button variant="outline" className="w-full md:w-auto">Оставить</Button></AlertDialog.Cancel>
                    <AlertDialog.Action asChild>
                        <Button onClick={onConfirm} className={recipeConfirmDestructiveClass}>{copy.confirm}</Button>
                    </AlertDialog.Action>
                </div>
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
