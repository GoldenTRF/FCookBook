import { createContext, useContext, useId, useState } from 'react';
import type { ReactNode, Ref } from 'react';
import { Ellipsis } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
    DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** Item types differ only in colours (text, icon, highlight); layout and typography are shared (recipe-context-menu UI-010). */
export type ActionMenuItemType = 'default' | 'destructive';
/**
 * `page`: the recipe page menu (docs/ui-specs/recipe-page-0-5-0.md UI-016, UI-047..UI-051). `card`: the 0.5.0 recipe
 * card menu (docs/ui-specs/recipe-card-0-5-0.md UI-019, UI-022, UI-024, UI-025). `folder`: the group folder tile menu
 * (docs/ui-specs/groups-page.md UI-015..UI-017). `group`: the group page title menu (groups-page UI-042).
 */
export type ActionMenuVariant = 'page' | 'card' | 'folder' | 'group';

// The overrides of the shadcn item highlight colours (`focus:bg-accent`, `focus:**:text-accent-foreground`) keep other
// menus unchanged (UI-018). The highlight is the item's focus indicator, so both hover and keyboard focus use `focus:`.
const itemTypeClasses: Record<ActionMenuItemType, string> = {
    default: 'text-popover-foreground focus:text-popover-foreground [&_svg]:text-icon not-data-[variant=destructive]:focus:**:text-icon',
    destructive: 'text-destructive focus:text-destructive [&_svg]:text-destructive not-data-[variant=destructive]:focus:**:text-destructive'
};

interface VariantStyle {
    trigger: string; triggerSize: 'icon' | 'icon-sm'; triggerIcon: string; content: string; sideOffset: number; item: string; itemIcon: string;
    /** Opens above the trigger when the menu does not fit above the phone bottom bar (recipe-action-menu UI-012). */
    avoidBottomBar: boolean;
}
// The recipe ⋯ menu on the card and the recipe page (docs/ui-specs/recipe-action-menu.md UI-010, UI-011): 288px everywhere,
// 44px items below 1024px and 32px from 1024px; labels weight 500 (recipe-action-menu-v2 UI-025), the hint stays 400.
const recipeMenuContent = 'w-[288px] rounded-(--radius-control) bg-popover p-1 shadow-(--shadow-menu) ring-0';
const recipeMenuItem = 'h-11 gap-2 rounded-(--radius-control) px-2 py-0 text-sm font-medium whitespace-nowrap focus:bg-accent lg:h-8';
const variantStyles: Record<ActionMenuVariant, VariantStyle> = {
    page: {
        // recipe-page-0-5-0 UI-016: an outline icon button, 44px with a 20px icon on mobile, 36px with 16px from 1024px; the
        // pressed look while the menu is open; the keyboard ring 2px outside.
        trigger: 'size-11 rounded-(--radius-control) border border-input bg-card text-foreground hover:bg-sidebar-hover hover:text-foreground '
            + 'active:bg-accent-pressed aria-expanded:bg-accent-pressed aria-expanded:text-foreground dark:border-input dark:bg-card dark:hover:bg-sidebar-hover '
            + 'focus-visible:border-input focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:size-9',
        triggerSize: 'icon', triggerIcon: 'size-5 lg:size-4',
        // UI-048: no border; UI-049: 4px below the trigger, right edges aligned.
        content: recipeMenuContent, sideOffset: 4, item: recipeMenuItem, itemIcon: 'size-4', avoidBottomBar: true
    },
    card: {
        // 28px visible, 44px touch area on hover-less screens (UI-019); the keyboard ring is an outline 2px outside, which
        // needs `outline-solid` over the Button's `outline-none`.
        trigger: 'relative size-7 rounded-(--radius-control) border-0 bg-transparent text-secondary-foreground hover:bg-accent hover:text-secondary-foreground '
            + 'aria-expanded:bg-accent aria-expanded:text-secondary-foreground active:bg-accent-pressed dark:hover:bg-accent '
            + "[@media(hover:none)]:after:absolute [@media(hover:none)]:after:-inset-2 [@media(hover:none)]:after:content-[''] "
            + 'focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
        triggerSize: 'icon-sm', triggerIcon: 'size-4',
        content: recipeMenuContent, sideOffset: 4, item: recipeMenuItem, itemIcon: 'size-4 text-icon', avoidBottomBar: true
    },
    folder: {
        // groups-page UI-015: a ghost button, 40px from 768px; below 768px a 36px surface in a 44px touch area. The keyboard
        // ring is an outline 2px outside, which needs `outline-solid` over the Button's `outline-none`.
        trigger: 'relative size-9 rounded-(--radius-control) border-0 bg-transparent text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-foreground '
            + 'aria-expanded:bg-sidebar-hover aria-expanded:text-sidebar-foreground active:bg-accent-pressed dark:hover:bg-sidebar-hover md:size-10 '
            + "max-md:after:absolute max-md:after:-inset-1 max-md:after:content-[''] "
            + 'focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
        triggerSize: 'icon', triggerIcon: 'size-5',
        // UI-016: the width hugs the longest item; surface and items as the page menu.
        content: 'w-max rounded-(--radius-control) bg-popover p-1 shadow-(--shadow-menu) ring-0',
        sideOffset: 4,
        item: 'h-11 gap-2 rounded-(--radius-control) px-2 py-0 text-sm whitespace-nowrap focus:bg-accent lg:h-8',
        itemIcon: 'size-4', avoidBottomBar: false
    },
    group: {
        // groups-page UI-042: an always visible ghost button, 44px below 1024px and 40px from 1024px; menu as UI-016.
        trigger: 'size-11 rounded-(--radius-control) border-0 bg-transparent text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-foreground '
            + 'aria-expanded:bg-sidebar-hover aria-expanded:text-sidebar-foreground active:bg-accent-pressed dark:hover:bg-sidebar-hover lg:size-10 '
            + 'focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
        triggerSize: 'icon', triggerIcon: 'size-5',
        content: 'w-max rounded-(--radius-control) bg-popover p-1 shadow-(--shadow-menu) ring-0',
        sideOffset: 4,
        item: 'h-11 gap-2 rounded-(--radius-control) px-2 py-0 text-sm whitespace-nowrap focus:bg-accent lg:h-8',
        itemIcon: 'size-4', avoidBottomBar: false
    }
};

/** The space the fixed phone bottom bar takes at the viewport bottom, 0 without the bar (MobileBottomBar). */
function bottomBarInset() {
    const bar = document.querySelector('[data-slot="app-bottom-bar"]');
    return bar ? Math.max(0, window.innerHeight - bar.getBoundingClientRect().top) : 0;
}
const VariantContext = createContext<ActionMenuVariant>('page');

interface ActionMenuProps {
    /** Accessible name of the icon-only trigger. */
    label: string;
    triggerRef?: Ref<HTMLButtonElement>;
    triggerId?: string;
    variant?: ActionMenuVariant;
    /** Placement and visibility of the trigger in its container, e.g. the folder tile's corner and hover reveal. */
    triggerClassName?: string;
    onOpenChange?: (open: boolean) => void;
    children: ReactNode;
}

/** "⋯" button with a dropdown of actions (docs/ui-specs/recipe-context-menu.md UI-002..UI-009, UI-013). */
export function ActionMenu({ label, triggerRef, triggerId, variant = 'page', triggerClassName, onOpenChange, children }: ActionMenuProps) {
    const [open, setOpen] = useState(false);
    const [bottomInset, setBottomInset] = useState(0);
    const style = variantStyles[variant];
    const change = (next: boolean) => {
        // Measured on opening: "fits below" ends at the top of a bottom bar that stays visible (recipe-action-menu UI-012).
        if (next && style.avoidBottomBar) setBottomInset(bottomBarInset());
        setOpen(next); onOpenChange?.(next);
    };
    // Radix keeps focus in the menu on Tab; the spec closes it instead, returning focus to the trigger (UI-013).
    return <DropdownMenu open={open} onOpenChange={change}>
        <DropdownMenuTrigger asChild>
            <Button ref={triggerRef} id={triggerId} variant={variant === 'page' ? 'outline' : 'ghost'} size={style.triggerSize} aria-label={label}
                className={cn(style.trigger, triggerClassName)}>
                <Ellipsis aria-hidden="true" className={style.triggerIcon} />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={style.sideOffset} collisionPadding={{ bottom: bottomInset }} className={style.content}
            onKeyDown={event => { if (event.key === 'Tab') change(false); }}>
            <VariantContext value={variant}>{children}</VariantContext>
        </DropdownMenuContent>
    </DropdownMenu>;
}

interface ActionMenuItemProps {
    type?: ActionMenuItemType;
    icon: LucideIcon;
    onSelect?: () => void;
    /**
     * Shown but not selectable, e.g. while its request runs (recipe-context-menu-v2 UI-023); the shadcn disabled look. The
     * arrows still reach it and activating it keeps the menu open (recipe-action-menu UI-008, UI-009, UI-014), so it is not
     * a Radix disabled item, which roving focus would skip.
     */
    disabled?: boolean;
    /** A hint under the item, aligned with its label; the item's accessible description, not an item (recipe-page-0-5-0 UI-051). */
    description?: string;
    children: ReactNode;
}

export function ActionMenuItem({ type = 'default', icon: Icon, onSelect, disabled = false, description, children }: ActionMenuItemProps) {
    const variant = useContext(VariantContext);
    const descriptionId = useId();
    const style = variantStyles[variant];
    return <>
        <DropdownMenuItem data-type={type} aria-describedby={description ? descriptionId : undefined}
            aria-disabled={disabled || undefined} data-disabled={disabled ? '' : undefined}
            onSelect={event => { if (disabled) event.preventDefault(); else onSelect?.(); }}
            className={cn(style.item, itemTypeClasses[type])}>
            <Icon aria-hidden="true" className={style.itemIcon} />{children}
        </DropdownMenuItem>
        {description && <p id={descriptionId} className="pr-2 pb-1 pl-8 text-xs text-muted-foreground">{description}</p>}
    </>;
}

/** A 1px `--border` line with 4px above and below between groups of items (recipe-page-0-5-0 UI-048). */
export function ActionMenuSeparator() {
    return <DropdownMenuSeparator className="mx-0 my-1 bg-border" />;
}

/** An item that opens a submenu beside the menu (groups-page UI-016, UI-017); `leading` is shown before the label. */
export function ActionMenuSub({ label, leading, children }: { label: string; leading?: ReactNode; children: ReactNode }) {
    const variant = useContext(VariantContext);
    const style = variantStyles[variant];
    return <DropdownMenuSub>
        <DropdownMenuSubTrigger className={cn(style.item, itemTypeClasses.default, 'data-open:bg-accent data-open:text-popover-foreground')}>
            {leading}{label}
        </DropdownMenuSubTrigger>
        <DropdownMenuPortal>
            <DropdownMenuSubContent sideOffset={4} className={cn(style.content, 'text-popover-foreground')}>
                <VariantContext value={variant}>{children}</VariantContext>
            </DropdownMenuSubContent>
        </DropdownMenuPortal>
    </DropdownMenuSub>;
}

/** A single-choice group of items; `value` is the checked item's value. */
export function ActionMenuRadioGroup({ value, children }: { value: string; children: ReactNode }) {
    return <DropdownMenuRadioGroup value={value}>{children}</DropdownMenuRadioGroup>;
}

/** A `menuitemradio` with a check mark at its end when checked; `leading` is shown before the label. */
export function ActionMenuRadioItem({ value, leading, onSelect, children }: { value: string; leading?: ReactNode; onSelect?: () => void; children: ReactNode }) {
    const variant = useContext(VariantContext);
    return <DropdownMenuRadioItem value={value} onSelect={onSelect} className={cn(variantStyles[variant].item, itemTypeClasses.default, 'pr-8')}>
        {leading}{children}
    </DropdownMenuRadioItem>;
}
