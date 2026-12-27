import type { KeyboardEvent, RefObject } from 'react';
import { Popover } from 'radix-ui';
import { useViewport } from '@/hooks/useViewport';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { RecipeReaction } from '@/types/recipes';
import { reactionOptions } from './recipe-reactions';
import { reactionFillClass, reactionFocusClass, reactionStateClass } from './reaction-classes';

// docs/ui-specs/recipe-reactions.md UI-020..UI-029: the picker opened from «Поставить реакцию» in a ⋯ menu.

interface ReactionPickerProps {
    open: boolean;
    onClose: () => void;
    /** The ⋯ the menu opened from: the popover is placed like its menu and focus returns to it on close (UI-021, UI-025, UI-028). */
    anchor: RefObject<HTMLButtonElement | null>;
    /** The sheet's subtitle (UI-026). */
    title: string;
    own: RecipeReaction | null;
    /** Called with the viewer's new reaction, null to remove it (UI-029); the caller ignores it while a save is pending (UI-031). */
    onChoose: (reaction: RecipeReaction | null) => void;
}

const pickerLabel = 'Реакция';
const arrowSteps: Partial<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** A popover from 1024px, a bottom sheet below, by viewport width, not pointer type (UI-020). */
export function ReactionPicker({ open, onClose, anchor, title, own, onChoose }: ReactionPickerProps) {
    const desktop = useViewport() === 'desktop';
    // Both are modal Radix layers: they trap focus against the closing menu returning it to ⋯, and their scroll lock
    // hides the recipe page bottom bar (UI-025, UI-028; recipe-page-0-5-0 UI-063).
    const change = (next: boolean) => { if (!next) onClose(); };
    const returnFocus = (event: Event) => { event.preventDefault(); anchor.current?.focus(); };
    const options = (layout: OptionLayout) => <ReactionOptions layout={layout} own={own}
        onChoose={code => { onChoose(own === code ? null : code); onClose(); }} />;
    if (desktop) return <Popover.Root open={open} onOpenChange={change} modal>
        <Popover.Anchor virtualRef={anchor} />
        <Popover.Portal>
            {/* UI-021: placed as the ⋯ menu (4px below, right edges aligned, flipping above); UI-022: one row, no title.
                The content is the radiogroup itself: no dialog role (UI-020). Tab closes it like the ⋯ menu (UI-025). */}
            <Popover.Content role="radiogroup" aria-label={pickerLabel} align="end" sideOffset={4} onCloseAutoFocus={returnFocus}
                onKeyDown={event => { if (event.key === 'Tab') { event.preventDefault(); onClose(); } }}
                className="z-50 flex gap-0.5 rounded-(--radius-control) bg-popover p-1 text-popover-foreground shadow-(--shadow-menu) outline-none">
                {options('popover')}
            </Popover.Content>
        </Popover.Portal>
    </Popover.Root>;
    return <Sheet open={open} onOpenChange={change}>
        {/* UI-026: no close button; 8px top and 16px bottom padding plus the safe area. */}
        <SheetContent side="bottom" showCloseButton={false} onCloseAutoFocus={returnFocus}
            className="gap-0 rounded-t-[14px] pt-2 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-(--shadow-bar-up)">
            <div aria-hidden="true" data-slot="reaction-sheet-handle" className="mx-auto h-1 w-9 shrink-0 rounded-[2px] bg-border" />
            <SheetHeader className="gap-0.5 px-4 pt-1 pb-2">
                <SheetTitle>{pickerLabel}</SheetTitle>
                <SheetDescription className="wrap-anywhere">{title}</SheetDescription>
            </SheetHeader>
            <div role="radiogroup" aria-label={pickerLabel} className="flex px-4">{options('sheet')}</div>
            <SheetFooter className="mt-0 gap-0 px-4 pt-2 pb-0">
                <SheetClose asChild>
                    <Button variant="outline" className="h-11 w-full rounded-(--radius-control) border-input bg-card">Отмена</Button>
                </SheetClose>
            </SheetFooter>
        </SheetContent>
    </Sheet>;
}

type OptionLayout = 'popover' | 'sheet';
const layoutClass: Record<OptionLayout, string> = {
    // UI-023: 40 × 40 with the emoji centred and the own bar 3px above the bottom edge.
    popover: 'relative size-10 items-center justify-center',
    // UI-027: equal shares of the row, 80px high, emoji, 4px, a caption of at most two lines, the own bar under it.
    sheet: 'h-20 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-1 px-0.5 py-2'
};
const notOwnClass = 'hover:bg-accent active:bg-accent-pressed';

interface ReactionOptionsProps { layout: OptionLayout; own: RecipeReaction | null; onChoose: (code: RecipeReaction) => void }

/**
 * The five options as radios, checked only for the own reaction (UI-024, UI-028). One Tab stop, the own option or 👍,
 * which the modal layer focuses on open; the arrows move focus around the row without choosing; Enter, Space or a click chooses.
 */
function ReactionOptions({ layout, own, onChoose }: ReactionOptionsProps) {
    const tabStop = own ?? reactionOptions[0].code;
    function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        const step = arrowSteps[event.key];
        if (!step) return;
        event.preventDefault();
        const next = event.currentTarget.parentElement?.children[(index + step + reactionOptions.length) % reactionOptions.length];
        if (next instanceof HTMLElement) next.focus();
    }
    return reactionOptions.map(({ code, emoji, name }, index) => {
        const checked = own === code;
        return <button key={code} type="button" role="radio" aria-checked={checked} aria-label={name} tabIndex={code === tabStop ? 0 : -1}
            onClick={() => onChoose(code)} onKeyDown={event => move(event, index)}
            className={cn('group/option flex shrink-0 rounded-(--radius-control)', layoutClass[layout],
                checked ? cn(reactionFillClass.own, reactionStateClass.own) : notOwnClass, reactionFocusClass)}>
            <span aria-hidden="true" className="text-lg/7 font-medium">{emoji}</span>
            {layout === 'sheet' && <span className={cn('line-clamp-2 text-center text-xs/4 wrap-break-word',
                checked ? 'font-semibold text-foreground' : 'font-normal text-muted-foreground group-active/option:text-foreground')}>{name}</span>}
            {checked && <span aria-hidden="true" data-slot="reaction-own-bar" className={cn('h-0.5 rounded-[1px] bg-primary',
                layout === 'popover' ? 'absolute bottom-[3px] left-1/2 w-4 -translate-x-1/2' : 'w-5 shrink-0')} />}
        </button>;
    });
}
