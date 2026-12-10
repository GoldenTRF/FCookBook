import type { ComponentProps, ReactNode } from 'react';
import { Globe, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { recipeDialogSidePadding as sidePadding } from './recipe-dialog';

export const actionButtonClass = 'rounded-[5px] px-6 text-[13px]/[22px]';

/** The only scrolling part of the recipe editor; header and action bar stay fixed (UI-005). */
export function EditorBody({ children }: { children: ReactNode }) {
    return <div data-slot="recipe-form-body" className={`min-h-0 flex-1 overflow-y-auto ${sidePadding} pb-4`}>{children}</div>;
}
/** Fixed action bar (UI-021) with an optional save error above the buttons (UI-023). */
export function EditorActions({ error, children }: { error?: string; children: ReactNode }) {
    return <div className={`shrink-0 border-t bg-card ${sidePadding} pt-4 pb-6`}>
        {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
        <div className="flex items-center justify-between gap-3">{children}</div>
    </div>;
}
export function CancelButton({ onClick, disabled = false }: { onClick: () => void; disabled?: boolean }) {
    return <Button type="button" variant="ghost" disabled={disabled} onClick={onClick}
        className={`${actionButtonClass} hover:bg-background active:bg-sidebar-active-item disabled:opacity-60`}>Отмена</Button>;
}
// 44px square icon action of the create bar (create-dish-v2-v4 UI-053, v5 UI-066): 20px icon, no layout shift when
// pressed, and the global `:focus-visible` outline instead of the shared button ring (v4 UI-055, v5 UI-068).
const iconActionClass = 'rounded-(--radius-control) [&_svg]:size-5 active:not-aria-[haspopup]:translate-y-0 '
    + 'focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-solid';
/** Icon-only action of the create bar: its name is also the native tooltip (v4 UI-057, v5 UI-070). */
function IconAction({ label, className, ...props }: Omit<ComponentProps<typeof Button>, 'variant' | 'size' | 'aria-label' | 'title'> & { label: string }) {
    return <Button variant="ghost" size="icon" aria-label={label} title={label} className={cn(iconActionClass, className)} {...props} />;
}
/** The create dialog's «Отмена»: a red trash icon that closes without saving (create-dish-v2-v5 UI-064..UI-071). */
export function DiscardButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
    return <IconAction type="button" label="Отмена" disabled={disabled} onClick={onClick}
        className="text-destructive hover:bg-background hover:text-destructive active:bg-sidebar-active-item disabled:opacity-60 dark:hover:bg-background">
        <Trash2 aria-hidden="true" />
    </IconAction>;
}
/**
 * «Создать и опубликовать» (create-dish-v2-v4 UI-051..UI-060). Not a submit button: the first submit button of a form
 * takes Enter, which must create unpublished (UI-059). While `busy` it is disabled like «Создать» (aria-disabled, so it
 * keeps focus) and shows the rest look at 60% (UI-056, UI-060).
 */
export function PublishButton({ onClick, disabled, busy }: { onClick: () => void; disabled: boolean; busy: boolean }) {
    return <IconAction type="button" label="Создать и опубликовать" disabled={disabled} aria-disabled={busy || undefined} onClick={onClick}
        className="text-primary hover:bg-sidebar-active-item hover:text-primary active:border-primary active:bg-sidebar-active-item dark:hover:bg-sidebar-active-item aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:bg-transparent aria-disabled:active:border-transparent aria-disabled:active:bg-transparent">
        <Globe aria-hidden="true" />
    </IconAction>;
}
