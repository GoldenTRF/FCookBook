import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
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
