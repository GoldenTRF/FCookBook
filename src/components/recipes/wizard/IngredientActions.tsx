import { useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type Ref, type TouchEvent } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, Carrot, Check, ChevronRight, Ellipsis, Folder, FolderInput, MessageSquare, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuSeparator,
    DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

/** A group the row can be moved to (UI-022, UI-025); `label` is the name or «Группа N». */
export interface IngredientMoveTarget { id: string; label: string; current: boolean }

interface IngredientActionsProps {
    triggerRef: Ref<HTMLButtonElement>;
    triggerId: string;
    /** The ingredient name as typed. */
    name: string;
    /** UI-021: the subtitle group name; `undefined` in an ungrouped list or for a group without a name. */
    groupName?: string;
    desktop: boolean;
    isOptional: boolean;
    hasNote: boolean;
    /** UI-021, UI-024: the groups, only when there are ≥ 2. */
    moveTargets?: readonly IngredientMoveTarget[];
    onToggleOptional(): void;
    /** UI-026: shows the note field; the returned callback focuses it once the surface has closed. */
    onAddNote(): () => void;
    onRemoveNote(): void;
    /** UI-026: the stage moves focus itself. */
    onMove(groupId: string): void;
    onDelete(): void;
}

// UI-021: Sheet Items at least 44 high.
const sheetItemClass = 'flex min-h-11 w-full items-center gap-3 rounded-(--radius-control) px-2 text-left text-sm font-medium text-popover-foreground '
    + 'outline-none hover:bg-accent focus-visible:bg-accent [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-icon';
const destructiveItemClass = 'text-destructive [&_svg]:text-destructive';
const disabledItemClass = 'opacity-50 hover:bg-transparent';
// UI-024: keyboard focus is the --accent background, no ring.
const menuItemClass = 'h-8 gap-2 rounded-(--radius-control) px-2 py-0 text-sm font-medium focus:bg-accent [&_svg]:text-icon';
// UI-023: a downward swipe of at least this many pixels that is more vertical than horizontal closes the sheet.
const swipeDistance = 50;
const sheetContentSelector = '[data-slot="sheet-content"]';

/**
 * The ⋯ actions of an Ingredient Row (create-recipe-ingredients UI-021…UI-026): a bottom sheet with a second
 * «Переместить в группу» level below lg, a dropdown menu with a submenu on desktop. Closing without an action returns focus to ⋯.
 */
export function IngredientActions(props: IngredientActionsProps) {
    const { triggerRef, triggerId, name, desktop } = props;
    const [open, setOpen] = useState(false);
    const [level, setLevel] = useState<'root' | 'move'>('root');
    // The focus an action takes once the surface has closed; without one Radix returns focus to ⋯.
    const afterClose = useRef<(() => void) | null>(null);
    const swipeStart = useRef<{ x: number; y: number } | null>(null);

    function run(action: () => void | (() => void), focusHandled: boolean) {
        const focus = action();
        if (focus) afterClose.current = focus;
        else if (focusHandled) afterClose.current = () => {};
        setOpen(false);
    }

    function onCloseAutoFocus(event: Event) {
        const focus = afterClose.current;
        if (!focus) return;
        afterClose.current = null;
        event.preventDefault();
        focus();
    }

    function onOpenChange(next: boolean) {
        setOpen(next);
        if (next) setLevel('root');
    }

    // UI-022: the new level is rendered at once so that its «Назад» takes the focus.
    function openMove(event: { currentTarget: HTMLElement }) {
        const content = event.currentTarget.closest(sheetContentSelector);
        flushSync(() => setLevel('move'));
        content?.querySelector<HTMLElement>('[data-sheet-back]')?.focus();
    }

    function startSwipe(event: TouchEvent) {
        const touch = event.touches[0];
        swipeStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    }

    function endSwipe(event: TouchEvent) {
        const start = swipeStart.current;
        const touch = event.changedTouches[0];
        swipeStart.current = null;
        if (!start || !touch) return;
        const dy = touch.clientY - start.y;
        if (dy >= swipeDistance && dy > Math.abs(touch.clientX - start.x)) setOpen(false);
    }

    const trigger = <Button ref={triggerRef} id={triggerId} type="button" variant="ghost" size="icon" className="size-11 shrink-0 text-icon lg:size-10"
        aria-label={`Действия: ${name.trim() === '' ? 'ингредиент' : name}`}>
        <Ellipsis aria-hidden="true" />
    </Button>;
    const noteLabel = props.hasNote ? 'Удалить примечание' : 'Добавить примечание';
    const noteAction = () => props.hasNote ? props.onRemoveNote() : props.onAddNote();

    if (desktop) return <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={onCloseAutoFocus} className="w-60 rounded-(--radius-control) bg-popover p-1 shadow-(--shadow-menu) ring-0">
            <DropdownMenuCheckboxItem checked={props.isOptional} onSelect={() => run(props.onToggleOptional, false)} className={cn(menuItemClass, 'pr-8')}>
                <Carrot aria-hidden="true" />Необязательный
            </DropdownMenuCheckboxItem>
            <DropdownMenuItem onSelect={() => run(noteAction, !props.hasNote)} className={menuItemClass}>
                <MessageSquare aria-hidden="true" />{noteLabel}
            </DropdownMenuItem>
            {props.moveTargets && <DropdownMenuSub>
                <DropdownMenuSubTrigger className={menuItemClass}><FolderInput aria-hidden="true" />Переместить в группу</DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                    {/* UI-025: Radix flips the submenu to the left when there is no room on the right. */}
                    <DropdownMenuSubContent className="w-60 rounded-(--radius-control) bg-popover p-1 shadow-(--shadow-menu) ring-0">
                        {props.moveTargets.map(target => <DropdownMenuItem key={target.id} disabled={target.current} className={menuItemClass}
                            onSelect={() => run(() => props.onMove(target.id), true)}>
                            <MoveTargetLabel target={target} />
                        </DropdownMenuItem>)}
                    </DropdownMenuSubContent>
                </DropdownMenuPortal>
            </DropdownMenuSub>}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => run(props.onDelete, true)} className={menuItemClass}>
                <Trash2 aria-hidden="true" />Удалить ингредиент
            </DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>;

    return <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" showCloseButton={false} onCloseAutoFocus={onCloseAutoFocus} onTouchStart={startSwipe} onTouchEnd={endSwipe}
            aria-describedby={undefined} className="max-h-[85svh] gap-0 rounded-t-[14px] pb-[env(safe-area-inset-bottom)]">
            <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted" />
            {level === 'root'
                ? <SheetRoot {...props} noteLabel={noteLabel} onNote={() => run(noteAction, !props.hasNote)} run={run}
                    onOpenMove={openMove} />
                : <SheetMoveLevel name={name} targets={props.moveTargets ?? []} onMove={id => run(() => props.onMove(id), true)}
                    onBack={() => setLevel('root')} />}
            <div className="px-4 pt-2 pb-4">
                <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setOpen(false)}>Отмена</Button>
            </div>
        </SheetContent>
    </Sheet>;
}

function MoveTargetLabel({ target }: { target: IngredientMoveTarget }) {
    return <>
        <Folder aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{target.current ? `${target.label} — текущая` : target.label}</span>
        {target.current && <Check aria-hidden="true" />}
    </>;
}

function SheetHeading({ title, subtitle, before }: { title: string; subtitle?: string; before?: ReactNode }) {
    return <SheetHeader className="flex-row items-center gap-2 px-4 pt-3 pb-2">
        {before}
        <div className="flex min-w-0 flex-col gap-0.5">
            <SheetTitle className="text-base font-semibold wrap-anywhere">{title}</SheetTitle>
            {subtitle && <p className="text-sm text-muted-foreground wrap-anywhere">{subtitle}</p>}
        </div>
    </SheetHeader>;
}

interface SheetRootProps extends IngredientActionsProps {
    noteLabel: string;
    onNote(): void;
    run(action: () => void, focusHandled: boolean): void;
    onOpenMove(event: { currentTarget: HTMLElement }): void;
}

/** UI-021, UI-022: Up/Down (wrapping), Home and End move focus over the items of a sheet menu; only the active item is tabbable. */
function useRovingMenu() {
    const [active, setActive] = useState(0);
    const items = (menu: HTMLElement) => Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
    function onFocus(event: FocusEvent<HTMLElement>) {
        const index = items(event.currentTarget).indexOf(event.target);
        if (index >= 0) setActive(index);
    }
    function onKeyDown(event: KeyboardEvent<HTMLElement>) {
        const all = items(event.currentTarget);
        const current = all.indexOf(event.target as HTMLElement);
        const last = all.length - 1;
        const next = { ArrowDown: current >= last ? 0 : current + 1, ArrowUp: current <= 0 ? last : current - 1, Home: 0, End: last }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        all[next]?.focus();
    }
    return { menuProps: { onFocus, onKeyDown }, tabIndex: (index: number) => index === active ? 0 : -1 };
}

/** UI-021: the root level of the Actions Sheet. */
function SheetRoot({ name, groupName, isOptional, moveTargets, noteLabel, onNote, run, onToggleOptional, onDelete, onOpenMove }: SheetRootProps) {
    const { menuProps, tabIndex } = useRovingMenu();
    return <>
        <SheetHeading title={name.trim() === '' ? 'Ингредиент' : name} subtitle={groupName ? `Группа «${groupName}»` : undefined} />
        <div role="menu" aria-label="Действия" className="flex flex-col gap-1 px-4" {...menuProps}>
            <button type="button" role="menuitemcheckbox" aria-checked={isOptional} tabIndex={tabIndex(0)} className={sheetItemClass} onClick={() => run(onToggleOptional, false)}>
                <span className="flex-1">Необязательный</span>
                <span aria-hidden="true" className={cn('flex size-4 items-center justify-center rounded-[4px] border border-input',
                    isOptional && 'border-primary bg-primary text-primary-foreground')}>{isOptional && <Check className="size-3.5! text-primary-foreground!" />}</span>
            </button>
            <button type="button" role="menuitem" tabIndex={tabIndex(1)} className={sheetItemClass} onClick={onNote}>
                <MessageSquare aria-hidden="true" />{noteLabel}
            </button>
            {moveTargets && <button type="button" role="menuitem" data-move-to-group="" tabIndex={tabIndex(2)} className={sheetItemClass} onClick={onOpenMove}>
                <FolderInput aria-hidden="true" /><span className="flex-1">Переместить в группу</span><ChevronRight aria-hidden="true" />
            </button>}
            <button type="button" role="menuitem" tabIndex={tabIndex(moveTargets ? 3 : 2)} className={cn(sheetItemClass, destructiveItemClass)} onClick={() => run(onDelete, true)}>
                <Trash2 aria-hidden="true" />Удалить ингредиент
            </button>
        </div>
    </>;
}

/** UI-022: the «Переместить в группу» level; «Назад» returns to the root with focus on «Переместить в группу». */
function SheetMoveLevel({ name, targets, onMove, onBack }: { name: string; targets: readonly IngredientMoveTarget[]; onMove(id: string): void; onBack(): void }) {
    function back(event: { currentTarget: HTMLElement }) {
        const content = event.currentTarget.closest(sheetContentSelector);
        flushSync(onBack);
        content?.querySelector<HTMLElement>('[data-move-to-group]')?.focus();
    }
    const { menuProps, tabIndex } = useRovingMenu();
    return <>
        <SheetHeading title="Переместить в группу" subtitle={name.trim() === '' ? undefined : name} before={
            <Button type="button" variant="ghost" size="icon" aria-label="Назад" data-sheet-back="" className="size-11 shrink-0 text-icon" onClick={back}>
                <ArrowLeft aria-hidden="true" />
            </Button>} />
        <div role="menu" aria-label="Группы" className="flex flex-col gap-1 px-4" {...menuProps}>
            {targets.map((target, index) => <button key={target.id} type="button" role="menuitem" tabIndex={tabIndex(index)} aria-disabled={target.current || undefined}
                className={cn(sheetItemClass, target.current && disabledItemClass)} onClick={() => { if (!target.current) onMove(target.id); }}>
                <MoveTargetLabel target={target} />
            </button>)}
        </div>
    </>;
}
