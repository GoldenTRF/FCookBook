import { useEffect, useRef, useState } from 'react';
import { AlertDialog } from 'radix-ui';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
    closeAutoFocus, groupDialogButtonClass, groupDialogCancelClass, groupDialogContentClass, groupDialogFooterClass, groupDialogOverlayClass, groupDialogTitleClass
} from './group-dialog';

export interface GroupDeleteDialogProps {
    open: boolean;
    /** The group's name for the title. */
    name: string;
    /** Runs the delete request; the caller shows its toasts. The dialog closes when it settles, also on a rejection (UI-034). */
    onConfirm: () => Promise<void>;
    onClose: () => void;
    /** Focus target on close when the element that opened the dialog is gone, e.g. a menu item (UI-067). */
    returnFocus?: () => HTMLElement | null;
}

/**
 * Delete confirmation of a group (docs/ui-specs/groups-page.md UI-031, UI-032), shared by the «Группы» list and the group
 * page. While the request runs nothing can dismiss it.
 */
export function GroupDeleteDialog({ open, name, onConfirm, onClose, returnFocus }: GroupDeleteDialogProps) {
    const [pending, setPending] = useState(false);
    const running = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

    async function confirm() {
        if (running.current) return;
        running.current = true; setPending(true);
        try { await onConfirm(); } catch { /* the caller reports failures (UI-034) */ }
        finally {
            running.current = false;
            if (active.current) { setPending(false); onClose(); }
        }
    }

    return <AlertDialog.Root open={open} onOpenChange={next => { if (!next && !running.current) onClose(); }}>
        <AlertDialog.Portal>
            {/* UI-031: unlike a plain alert dialog, a click on the overlay closes it while nothing is pending. */}
            <AlertDialog.Overlay data-slot="group-dialog-overlay" className={groupDialogOverlayClass} onClick={() => { if (!running.current) onClose(); }} />
            <AlertDialog.Content className={groupDialogContentClass} onEscapeKeyDown={event => { if (running.current) event.preventDefault(); }}
                onCloseAutoFocus={closeAutoFocus(returnFocus)}>
                <AlertDialog.Title className={groupDialogTitleClass}>Удалить группу «{name}»?</AlertDialog.Title>
                <AlertDialog.Description className="text-sm text-muted-foreground">Рецепты останутся, удалится только группа.</AlertDialog.Description>
                <div className={groupDialogFooterClass}>
                    <AlertDialog.Cancel asChild>
                        <Button variant="outline" disabled={pending} className={cn(groupDialogButtonClass, groupDialogCancelClass)}>Отмена</Button>
                    </AlertDialog.Cancel>
                    <Button disabled={pending} onClick={() => void confirm()}
                        className={cn(groupDialogButtonClass, 'bg-destructive text-primary-foreground hover:bg-destructive-hover')}>
                        {pending && <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
                        {pending ? 'Удаление…' : 'Удалить'}
                    </Button>
                </div>
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
