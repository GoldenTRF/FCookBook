import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui/button';

export interface WizardAlertAction {
    label: string;
    variant: 'default' | 'outline' | 'destructive' | 'destructive-outline';
    onSelect(): void;
    /** The action that has the initial focus and that Esc means (one per dialog). */
    dismiss?: boolean;
}

interface WizardAlertDialogProps {
    open: boolean;
    title: string;
    description: string;
    /** In desktop order: cancel, third, confirm. */
    actions: readonly WizardAlertAction[];
    /** Focus target when the dialog closes (UI-065: the control that opened it). */
    returnFocus?: HTMLElement | null;
}

/**
 * Alert Dialog of the wizard (UI-066): a --popover card, the screen − 32 below lg and 440 on desktop, over --overlay.
 * Below lg the buttons are full width, 44 high and stacked confirm, third, cancel; on desktop one row on the right in
 * DOM order. A click outside does nothing; Radix traps focus and sets role, labelling and description.
 */
export function WizardAlertDialog({ open, title, description, actions, returnFocus }: WizardAlertDialogProps) {
    const dismiss = actions.find(action => action.dismiss);
    return <AlertDialog.Root open={open} onOpenChange={next => { if (!next) dismiss?.onSelect(); }}>
        <AlertDialog.Portal>
            <AlertDialog.Overlay data-slot="wizard-alert-overlay" className="fixed inset-0 z-50 bg-overlay" />
            <AlertDialog.Content onCloseAutoFocus={returnFocus ? event => { event.preventDefault(); returnFocus.focus(); } : undefined}
                className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) outline-none lg:w-[440px]">
                <AlertDialog.Title className="text-lg font-semibold text-foreground wrap-anywhere">{title}</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">{description}</AlertDialog.Description>
                <div className="mt-6 flex flex-col-reverse gap-2 lg:flex-row lg:justify-end">
                    {actions.map(action => action.dismiss
                        ? <AlertDialog.Cancel key={action.label} asChild><Button variant={action.variant} className={buttonClass}>{action.label}</Button></AlertDialog.Cancel>
                        : <Button key={action.label} variant={action.variant} className={buttonClass} onClick={action.onSelect}>{action.label}</Button>)}
                </div>
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}

const buttonClass = 'max-lg:h-11 max-lg:w-full';
