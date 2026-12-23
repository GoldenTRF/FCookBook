import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronsUpDown, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
    DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { ErrorToast, type SuccessNotice } from '@/components/recipes/SuccessToast';
import { isTheme, themeOptions } from './theme-options';
import { useSignOut } from './useSignOut';
import { version } from '../../../package.json';

// UI-035: the shared dropdown's ring, `shadow-md` and radius are overridden here only. `cn` does not merge a custom
// `shadow-menu` name over `shadow-md` (like `--radius-control`), so the token is applied as `shadow-(--shadow-menu)`.
const contentClass = 'rounded-(--radius-control) shadow-(--shadow-menu) ring-0';
// UI-038, UI-039: 32px items; the highlight is --accent for hover and keyboard alike and keeps text and icon colours.
const itemClass = 'h-8 gap-2 rounded-(--radius-control) px-2 py-0 text-sm font-normal';
// The shared radio item recolours descendants on focus (`focus:**:text-accent-foreground`); the icons keep --icon and the
// check keeps --primary through `!` (UI-038, UI-040).
const radioItemClass = cn(itemClass, 'pr-8 text-popover-foreground focus:bg-accent focus:text-popover-foreground data-[state=checked]:font-medium',
    '[&_svg]:text-icon! [&_[data-slot=dropdown-menu-radio-item-indicator]_svg]:text-primary!');
const signOutItemClass = cn(itemClass, 'data-[variant=destructive]:focus:bg-accent dark:data-[variant=destructive]:focus:bg-accent');

/** Desktop account button and its menu (docs/ui-specs/sidebar-desktop.md UI-029..UI-047) with the sign-out error toast. */
export function AccountMenu() {
    const { profile, isAdmin } = useAuth();
    const { theme, setTheme } = useTheme();
    const { pending, signOut } = useSignOut();
    const [open, setOpen] = useState(false);
    // Lives outside the menu content so that it outlives the menu closing on failure (UI-046).
    const [notice, setNotice] = useState<SuccessNotice | null>(null);
    const username = profile?.username ?? '';

    async function signOutFromMenu() {
        if (pending) return;
        const failure = await signOut();
        if (failure === null) return;
        // Radix returns focus to the account button when the menu closes.
        setOpen(false);
        setNotice(current => ({ id: (current?.id ?? 0) + 1, message: failure }));
    }

    // UI-045: while signing out, Esc, an outside click and the account button cannot close the menu.
    return <>
        <DropdownMenu open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
            <DropdownMenuTrigger asChild>
                <button type="button" aria-label={`Меню аккаунта, ${username}`}
                    className="flex h-13 w-full min-w-0 items-center gap-2.5 rounded-(--radius-control) p-2 text-left outline-none hover:bg-sidebar-hover active:bg-sidebar-hover data-[state=open]:bg-sidebar-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-active-item text-sm font-medium text-foreground">
                        {Array.from(username)[0]?.toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{username}</span>
                        {isAdmin && <span className="block truncate text-xs text-muted-foreground">Администратор</span>}
                    </span>
                    <ChevronsUpDown aria-hidden="true" className="size-5 shrink-0 text-icon" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={12} className={contentClass}>
                <DropdownMenuLabel className="px-2 pt-2 pb-1 text-xs font-normal text-muted-foreground">Тема</DropdownMenuLabel>
                <DropdownMenuRadioGroup aria-label="Тема" value={theme} onValueChange={value => { if (isTheme(value)) setTheme(value); }}>
                    {/* UI-041: choosing a theme keeps the menu open. */}
                    {themeOptions.map(({ value, label, icon: Icon }) => <DropdownMenuRadioItem key={value} value={value}
                        onSelect={event => event.preventDefault()} className={radioItemClass}>
                        <Icon aria-hidden="true" className="size-4" />{label}
                    </DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" disabled={pending} className={signOutItemClass}
                    onSelect={event => { event.preventDefault(); void signOutFromMenu(); }}>
                    <LogOut aria-hidden="true" className="size-4" />{pending ? 'Выходим…' : 'Выйти'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">Версия {version}</p>
            </DropdownMenuContent>
        </DropdownMenu>
        {/* In <body>, so its live region does not split the panel when a Radix modal hides the page (`hideOthers`). */}
        {createPortal(<ErrorToast notice={notice} onDismiss={id => setNotice(current => current?.id === id ? null : current)} />, document.body)}
    </>;
}
