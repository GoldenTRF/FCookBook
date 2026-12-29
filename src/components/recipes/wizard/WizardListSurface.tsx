import type { ReactElement, ReactNode } from 'react';
import { Popover } from 'radix-ui';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

interface WizardListSurfaceProps {
    desktop: boolean;
    open: boolean;
    onOpenChange(open: boolean): void;
    /** The sheet title below lg: the field label. */
    title: string;
    /** The Select Trigger; it gets the Radix trigger props and focus back on close. */
    trigger: ReactElement;
    /** Extra classes of the desktop popover (padding, gap, min width). */
    popoverClassName?: string;
    children: ReactNode;
}

/**
 * Where a wizard list opens (UI-046, UI-048): on desktop a popover under the trigger (offset 4, the trigger's width, --popover,
 * radius 5, --shadow-menu); below lg a bottom sheet titled by the field. Esc and a click outside close it, and focus returns to the trigger.
 */
export function WizardListSurface({ desktop, open, onOpenChange, title, trigger, popoverClassName, children }: WizardListSurfaceProps) {
    if (desktop) return <Popover.Root open={open} onOpenChange={onOpenChange}>
        <Popover.Trigger asChild>{trigger}</Popover.Trigger>
        <Popover.Portal>
            <Popover.Content align="start" sideOffset={4}
                className={cn('z-50 flex w-(--radix-popover-trigger-width) flex-col rounded-(--radius-control) bg-popover text-popover-foreground shadow-(--shadow-menu) outline-none', popoverClassName)}>
                {children}
            </Popover.Content>
        </Popover.Portal>
    </Popover.Root>;
    return <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" showCloseButton={false} aria-describedby={undefined} className="max-h-[85svh] gap-0 rounded-t-[14px] pb-[env(safe-area-inset-bottom)]">
            <SheetHeader><SheetTitle className="text-base font-semibold">{title}</SheetTitle></SheetHeader>
            <div className="flex min-h-0 flex-col gap-1 px-4 pb-4">{children}</div>
        </SheetContent>
    </Sheet>;
}
