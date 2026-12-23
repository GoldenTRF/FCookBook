import { createContext, useContext, useState } from 'react';
import type { ReactNode, Ref } from 'react';
import { Ellipsis } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** Item types differ only in colours (text, icon, highlight); layout and typography are shared (recipe-context-menu UI-010). */
export type ActionMenuItemType = 'default' | 'destructive';
/**
 * `page`: the recipe page header menu (docs/ui-specs/recipe-context-menu.md), unchanged by 0.5.0. `card`: the 0.5.0 recipe
 * card menu (docs/ui-specs/recipe-card-0-5-0.md UI-019, UI-022, UI-024, UI-025).
 */
export type ActionMenuVariant = 'page' | 'card';

// The overrides of the shadcn item highlight colours (`focus:bg-accent`, `focus:**:text-accent-foreground`) keep other
// menus unchanged (UI-018). The highlight is the item's focus indicator, so both hover and keyboard focus use `focus:`.
const itemTypeClasses: Record<ActionMenuItemType, string> = {
    default: 'text-foreground focus:text-foreground not-data-[variant=destructive]:focus:**:text-foreground',
    destructive: 'text-destructive focus:text-destructive not-data-[variant=destructive]:focus:**:text-destructive'
};

interface VariantStyle { trigger: string; triggerSize: 'icon' | 'icon-sm'; triggerIcon: string; content: string; sideOffset: number; item: string; itemIcon: string }
const variantStyles: Record<ActionMenuVariant, VariantStyle> = {
    page: {
        trigger: 'rounded-(--radius-control) bg-transparent dark:border-border dark:bg-transparent dark:hover:bg-muted dark:aria-expanded:bg-muted',
        triggerSize: 'icon', triggerIcon: 'size-5',
        // Design shadow 0 4 8 0 of --foreground (#302B25) at 13%; no shadow token exists (UI-007, same value in both themes).
        content: 'w-[200px] rounded-(--radius-control) border border-border bg-popover px-[3px] py-[5px] shadow-[0_4px_8px_0_rgb(48_43_37/0.13)] ring-0',
        sideOffset: 8,
        item: 'min-h-11 gap-2 rounded-(--radius-control) px-3 py-0 text-sm whitespace-nowrap focus:bg-background',
        itemIcon: 'size-5'
    },
    card: {
        // 28px visible, 44px touch area on hover-less screens (UI-019); the keyboard ring is an outline 2px outside, which
        // needs `outline-solid` over the Button's `outline-none`.
        trigger: 'relative size-7 rounded-(--radius-control) border-0 bg-transparent text-secondary-foreground hover:bg-accent hover:text-secondary-foreground '
            + 'aria-expanded:bg-accent aria-expanded:text-secondary-foreground active:bg-accent-pressed dark:hover:bg-accent '
            + "[@media(hover:none)]:after:absolute [@media(hover:none)]:after:-inset-2 [@media(hover:none)]:after:content-[''] "
            + 'focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
        triggerSize: 'icon-sm', triggerIcon: 'size-4',
        content: 'w-[200px] rounded-(--radius-control) bg-popover p-1 shadow-(--shadow-menu) ring-0',
        sideOffset: 4,
        // 44px items for touch below 1024px, 32px from 1024px (UI-024); disabled items keep the shadcn 50% opacity (UI-025).
        item: 'h-11 gap-2 rounded-(--radius-control) px-2 py-0 text-sm whitespace-nowrap text-popover-foreground focus:bg-accent '
            + 'focus:text-popover-foreground not-data-[variant=destructive]:focus:**:text-icon lg:h-8',
        itemIcon: 'size-4 text-icon'
    }
};
const VariantContext = createContext<ActionMenuVariant>('page');

interface ActionMenuProps {
    /** Accessible name of the icon-only trigger. */
    label: string;
    triggerRef?: Ref<HTMLButtonElement>;
    triggerId?: string;
    variant?: ActionMenuVariant;
    onOpenChange?: (open: boolean) => void;
    children: ReactNode;
}

/** "⋯" button with a dropdown of actions (docs/ui-specs/recipe-context-menu.md UI-002..UI-009, UI-013). */
export function ActionMenu({ label, triggerRef, triggerId, variant = 'page', onOpenChange, children }: ActionMenuProps) {
    const [open, setOpen] = useState(false);
    const style = variantStyles[variant];
    const change = (next: boolean) => { setOpen(next); onOpenChange?.(next); };
    // Radix keeps focus in the menu on Tab; the spec closes it instead, returning focus to the trigger (UI-013).
    return <DropdownMenu open={open} onOpenChange={change}>
        <DropdownMenuTrigger asChild>
            <Button ref={triggerRef} id={triggerId} variant={variant === 'page' ? 'outline' : 'ghost'} size={style.triggerSize} aria-label={label}
                className={style.trigger}>
                <Ellipsis aria-hidden="true" className={style.triggerIcon} />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={style.sideOffset} className={style.content}
            onKeyDown={event => { if (event.key === 'Tab') change(false); }}>
            <VariantContext value={variant}>{children}</VariantContext>
        </DropdownMenuContent>
    </DropdownMenu>;
}

interface ActionMenuItemProps {
    type?: ActionMenuItemType;
    icon: LucideIcon;
    onSelect?: () => void;
    /** Shown but not selectable, e.g. while its request runs (recipe-context-menu-v2 UI-023); the shadcn disabled look. */
    disabled?: boolean;
    children: ReactNode;
}

export function ActionMenuItem({ type = 'default', icon: Icon, onSelect, disabled = false, children }: ActionMenuItemProps) {
    const variant = useContext(VariantContext);
    const style = variantStyles[variant];
    // The card menu has one colour set (UI-024); item types apply to the page menu.
    return <DropdownMenuItem data-type={type} onSelect={onSelect} disabled={disabled}
        className={cn(style.item, variant === 'page' && itemTypeClasses[type])}>
        <Icon aria-hidden="true" className={style.itemIcon} />{children}
    </DropdownMenuItem>;
}
