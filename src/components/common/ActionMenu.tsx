import { useState } from 'react';
import type { ReactNode, Ref } from 'react';
import { Ellipsis } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** Item types differ only in colours (text, icon, highlight); layout and typography are shared (recipe-context-menu UI-010). */
export type ActionMenuItemType = 'default' | 'destructive';

// The overrides of the shadcn item highlight colours (`focus:bg-accent`, `focus:**:text-accent-foreground`) keep other
// menus unchanged (UI-018). The highlight is the item's focus indicator, so both hover and keyboard focus use `focus:`.
const itemTypeClasses: Record<ActionMenuItemType, string> = {
    default: 'text-foreground focus:text-foreground not-data-[variant=destructive]:focus:**:text-foreground',
    destructive: 'text-destructive focus:text-destructive not-data-[variant=destructive]:focus:**:text-destructive'
};
const itemLayoutClass = 'min-h-11 gap-2 rounded-(--radius-control) px-3 py-0 text-sm whitespace-nowrap focus:bg-background';
// Design shadow 0 4 8 0 of --foreground (#302B25) at 13%; no shadow token exists (UI-007, same value in both themes).
const contentClass = 'w-[200px] rounded-(--radius-control) border border-border bg-popover px-[3px] py-[5px] shadow-[0_4px_8px_0_rgb(48_43_37/0.13)] ring-0';

interface ActionMenuProps {
    /** Accessible name of the icon-only trigger. */
    label: string;
    triggerRef?: Ref<HTMLButtonElement>;
    children: ReactNode;
}

/** "⋯" button with a dropdown of actions (docs/ui-specs/recipe-context-menu.md UI-002..UI-009, UI-013). */
export function ActionMenu({ label, triggerRef, children }: ActionMenuProps) {
    const [open, setOpen] = useState(false);
    // Radix keeps focus in the menu on Tab; the spec closes it instead, returning focus to the trigger (UI-013).
    return <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
            <Button ref={triggerRef} variant="outline" size="icon" aria-label={label}
                className="rounded-(--radius-control) bg-transparent dark:border-border dark:bg-transparent dark:hover:bg-muted dark:aria-expanded:bg-muted">
                <Ellipsis aria-hidden="true" className="size-5" />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className={contentClass}
            onKeyDown={event => { if (event.key === 'Tab') setOpen(false); }}>{children}</DropdownMenuContent>
    </DropdownMenu>;
}

interface ActionMenuItemProps {
    type?: ActionMenuItemType;
    icon: LucideIcon;
    onSelect: () => void;
    /** Shown but not selectable, e.g. while its request runs (recipe-context-menu-v2 UI-023); the shadcn disabled look. */
    disabled?: boolean;
    children: ReactNode;
}

export function ActionMenuItem({ type = 'default', icon: Icon, onSelect, disabled = false, children }: ActionMenuItemProps) {
    return <DropdownMenuItem data-type={type} onSelect={onSelect} disabled={disabled} className={cn(itemLayoutClass, itemTypeClasses[type])}>
        <Icon aria-hidden="true" className="size-5" />{children}
    </DropdownMenuItem>;
}
