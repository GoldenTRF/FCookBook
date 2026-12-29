import { useEffect, useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Dialog } from 'radix-ui';
import { CircleAlert, Plus, X } from 'lucide-react';
import { ReadError } from '@/components/recipes/recipe-ui';
import { Toasts } from '@/components/common/Toasts';
import { useToasts } from '@/components/common/useToasts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RECIPE_GROUP_LIMIT, RECIPE_GROUP_RECIPE_LIMIT } from '@/lib/recipe-group-rules';
import { cn } from '@/lib/utils';
import { RecipeGroupLimitError, RecipeGroupNameTakenError, recipeService } from '@/services/recipes';
import type { RecipeGroup, RecipeGroupColor, RecipeGroupSummary } from '@/types/recipes';
import { GroupColorDot } from './GroupColorDot';
import { GroupCreateDialog, type GroupCreateOutcome } from './GroupCreateDialog';
import { groupDialogCancelClass, groupDialogOverlayClass } from './group-dialog';
import { useRecipeGroupSelection, type RecipeGroupSelection } from './useRecipeGroupSelection';

export interface RecipeGroupsDialogProps {
    recipe: { id: string; title: string };
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** A save was stored while the dialog was open: the groups that now hold the recipe, in list order (UI-024, UI-034 … UI-036). */
    onSaved: (groups: RecipeGroup[]) => void;
    /** The ⋯ that opened the menu; focus returns to it on close while it still exists (UI-003). */
    returnFocus: RefObject<HTMLElement | null>;
}

const createFailure = 'Не удалось создать группу. Попробуйте ещё раз.';

// UI-004, UI-006: the whole viewport on --background below 768px; from 768px a centred 480px --popover surface.
const contentClass = 'fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none '
    + 'md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[calc(100svh-2rem)] md:w-[480px] md:-translate-x-1/2 md:-translate-y-1/2 '
    + 'md:gap-4 md:rounded-lg md:bg-popover md:p-6 md:text-popover-foreground md:shadow-(--shadow-menu)';
const buttonClass = 'h-11 rounded-(--radius-control) px-4 text-sm font-medium md:h-10';
const outlineClass = cn(buttonClass, groupDialogCancelClass);

/**
 * «Группы рецепта» (docs/ui-specs/recipe-groups-dialog.md UI-004 … UI-033): the user's groups with checkboxes and «N/50»
 * counters, «Новая группа» with «N/100» and the nested create dialog, one save. The content mounts on each opening, so
 * every opening reads again and starts from the stored memberships (UI-020, UI-026).
 */
export function RecipeGroupsDialog({ recipe, open, onOpenChange, onSaved, returnFocus }: RecipeGroupsDialogProps) {
    // The create failure toast (UI-019, toasts.md) outlives a closing nested dialog, so it belongs to the dialog, not its content.
    const { show, toasts } = useToasts();
    return <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
            <Dialog.Overlay data-slot="recipe-groups-overlay" className={groupDialogOverlayClass} />
            <GroupsContent recipe={recipe} onClose={() => onOpenChange(false)} onSaved={onSaved} returnFocus={returnFocus}
                onCreateFailed={() => show(createFailure, 'error')} />
            <Toasts {...toasts} />
        </Dialog.Portal>
    </Dialog.Root>;
}

interface GroupsContentProps extends Pick<RecipeGroupsDialogProps, 'recipe' | 'onSaved' | 'returnFocus'> {
    onClose: () => void;
    onCreateFailed: () => void;
}

function GroupsContent({ recipe, onClose, onSaved, returnFocus, onCreateFailed }: GroupsContentProps) {
    const selection = useRecipeGroupSelection(recipe.id, onSaved, onClose);
    const { phase, saving } = selection;
    const closeRef = useRef<HTMLButtonElement | null>(null);
    const cancelRef = useRef<HTMLButtonElement | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const newGroupRef = useRef<HTMLButtonElement | null>(null);
    const checkboxIdPrefix = useId();
    const checkboxId = (groupId: string) => `${checkboxIdPrefix}-${groupId}`;

    // UI-023: after the first successful read (or when a retry removed the focused control) focus the first enabled checkbox,
    // else «Новая группа», else «Отмена». While loading or failed, focus stays on «Закрыть» (set on open).
    const initialFocusDone = useRef(false);
    useEffect(() => {
        if (phase !== 'ready') return;
        const lost = document.activeElement === null || document.activeElement === document.body;
        if (initialFocusDone.current && !lost) return;
        initialFocusDone.current = true;
        const checkbox = listRef.current?.querySelector<HTMLInputElement>('input[type="checkbox"]:not(:disabled)');
        const newGroup = newGroupRef.current && !newGroupRef.current.disabled ? newGroupRef.current : null;
        (checkbox ?? newGroup ?? cancelRef.current)?.focus();
    }, [phase]);

    const nested = useNestedCreate(selection, onCreateFailed);
    const returnFromCreate = () => {
        const created = nested.takeCreated();
        return (created && document.getElementById(checkboxId(created))) || newGroupRef.current;
    };
    // UI-025: a running save cannot be dismissed.
    const blockWhileSaving = (event: Event) => { if (saving) event.preventDefault(); };
    return <Dialog.Content aria-modal="true" className={contentClass}
        onOpenAutoFocus={event => { event.preventDefault(); closeRef.current?.focus(); }}
        onCloseAutoFocus={event => {
            event.preventDefault();
            // UI-003, except UI-034: a card that left the group page took its ⋯ with it; the page places focus then.
            const target = returnFocus.current;
            if (target?.isConnected) target.focus();
        }}
        onEscapeKeyDown={blockWhileSaving} onInteractOutside={blockWhileSaving}>
        {/* UI-005, UI-006: «Закрыть» first in the DOM (left on phones); from 768px the row is reversed with the title first. */}
        <div className="flex h-14 shrink-0 items-center gap-1 pr-4 pl-1 md:h-auto md:flex-row-reverse md:gap-4 md:p-0">
            <Dialog.Close asChild>
                <Button ref={closeRef} variant="ghost" size="icon" aria-label="Закрыть" disabled={saving}
                    className="size-11 shrink-0 rounded-(--radius-control) text-sidebar-foreground md:size-10">
                    <X aria-hidden="true" className="size-5" />
                </Button>
            </Dialog.Close>
            <Dialog.Title className="min-w-0 flex-1 truncate text-[17px] leading-6 font-semibold text-foreground md:font-serif md:text-xl md:leading-[26px] md:whitespace-normal md:text-popover-foreground md:wrap-anywhere">
                Группы рецепта
            </Dialog.Title>
        </div>
        {/* Below 768px this part scrolls between the fixed header and footer; from 768px it dissolves (`contents`) so that
            only the body scrolls and the description and the notice stay in place (UI-004, UI-006, UI-027). */}
        <div data-slot="recipe-groups-scroll" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 md:contents">
            <Dialog.Description className="text-sm text-muted-foreground wrap-anywhere">
                Отметьте группы для «{recipe.title}». Группы видны только вам.
            </Dialog.Description>
            <div data-slot="recipe-groups-body" className="flex flex-col gap-4 md:-mx-1 md:min-h-0 md:overflow-y-auto md:px-1">
                {phase === 'loading' ? <p role="status" className="text-sm">Загрузка групп…</p>
                    : phase === 'error' ? <ReadError retry={selection.retry} />
                    : <>
                        {selection.groups.length === 0
                            ? <p className="text-sm text-muted-foreground">Групп пока нет. Создайте первую.</p>
                            : <div ref={listRef} role="group" aria-label="Группы" className="flex flex-col">
                                {selection.groups.map(group => <GroupRow key={group.id} id={checkboxId(group.id)} group={group}
                                    checked={selection.isChecked(group.id)} disabled={saving || selection.isFull(group)}
                                    onToggle={() => selection.toggle(group.id)} />)}
                            </div>}
                        <NewGroupRow buttonRef={newGroupRef} count={selection.groups.length} disabled={saving} onCreate={nested.open} />
                    </>}
            </div>
            {selection.notice && <SaveNotice>{selection.notice}</SaveNotice>}
        </div>
        {/* UI-005, UI-006: «Отмена» then «Сохранить» at the right from 768px; below, both full width with «Сохранить» on top. */}
        <div className="flex shrink-0 flex-col-reverse gap-2 bg-background px-4 py-3 shadow-(--shadow-bar-up) md:flex-row md:justify-end md:bg-transparent md:p-0 md:shadow-none">
            <Dialog.Close asChild>
                <Button ref={cancelRef} variant="outline" disabled={saving} className={cn(outlineClass, 'w-full md:w-auto')}>Отмена</Button>
            </Dialog.Close>
            <Button disabled={phase !== 'ready' || saving} onClick={selection.save} className={cn(buttonClass, 'w-full md:w-auto')}>Сохранить</Button>
        </div>
        {phase === 'ready' && <GroupCreateDialog open={nested.isOpen} groups={selection.groups} pending={nested.pending} onCreate={nested.create}
            onClose={nested.close} returnFocus={returnFromCreate} />}
    </Dialog.Content>;
}

/**
 * UI-017 … UI-019: the nested «Новая группа». A created group joins the list checked (unsaved) and takes focus when the
 * dialog that created it closes; a failure shows the toast, 'taken' and 'limit' are the nested dialog's field states.
 */
function useNestedCreate(selection: RecipeGroupSelection, onFailed: () => void) {
    const [isOpen, setIsOpen] = useState(false);
    const [pending, setPending] = useState(false);
    const openRef = useRef(false);
    const running = useRef(false);
    const created = useRef<string | null>(null);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const setOpen = (value: boolean) => { openRef.current = value; setIsOpen(value); };
    async function create(name: string, color: RecipeGroupColor): Promise<GroupCreateOutcome | null> {
        if (running.current) return null;
        running.current = true; setPending(true);
        try {
            const group = await recipeService.createGroup(name, color);
            if (!active.current) return 'created';
            selection.addCreated(group);
            if (openRef.current) { created.current = group.id; setOpen(false); }
            return 'created';
        } catch (error) {
            const outcome: GroupCreateOutcome = error instanceof RecipeGroupNameTakenError ? 'taken' : error instanceof RecipeGroupLimitError ? 'limit' : 'failed';
            if (outcome === 'failed' && active.current) onFailed();
            return outcome;
        } finally {
            running.current = false;
            if (active.current) setPending(false);
        }
    }
    return {
        isOpen, pending, create,
        open: () => setOpen(true),
        close: () => setOpen(false),
        /** The group created by the dialog that is closing, once. */
        takeCreated: () => { const id = created.current; created.current = null; return id; }
    };
}

// UI-009 … UI-013: the whole row is the checkbox's label; a disabled row is dimmed. The name and counter form the name.
function GroupRow({ id, group, checked, disabled, onToggle }: {
    id: string; group: RecipeGroupSummary; checked: boolean; disabled: boolean; onToggle: () => void;
}) {
    const counter = `${group.recipe_count}/${RECIPE_GROUP_RECIPE_LIMIT}`;
    return <label className={cn('flex min-h-11 w-full cursor-pointer items-center gap-3', disabled && 'cursor-default opacity-50')}>
        <Checkbox id={id} aria-label={`${group.name} ${counter}`} checked={checked} disabled={disabled} onChange={onToggle} />
        <GroupColorDot color={group.color} className="size-4" />
        <span className="min-w-0 flex-1 text-sm text-foreground wrap-anywhere">{group.name}</span>
        <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">{counter}</span>
    </label>;
}

// UI-015, UI-016: «Новая группа» with the own-group counter; at the limit disabled with the hint as its description.
function NewGroupRow({ buttonRef, count, disabled, onCreate }: {
    buttonRef: RefObject<HTMLButtonElement | null>; count: number; disabled: boolean; onCreate: () => void;
}) {
    const hintId = useId();
    const atLimit = count >= RECIPE_GROUP_LIMIT;
    return <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
            <Button ref={buttonRef} variant="outline" aria-haspopup="dialog" aria-describedby={atLimit ? hintId : undefined}
                disabled={disabled || atLimit} onClick={onCreate} className={cn(outlineClass, 'gap-2')}>
                <Plus aria-hidden="true" className="size-4 text-foreground" />Новая группа
            </Button>
            <span className="shrink-0 text-xs text-muted-foreground">{count}/{RECIPE_GROUP_LIMIT}</span>
        </div>
        {atLimit && <p id={hintId} className="text-xs text-muted-foreground">Можно создать не больше {RECIPE_GROUP_LIMIT} групп</p>}
    </div>;
}

// UI-027: Inline Notice Tone=Error.
function SaveNotice({ children }: { children: string }) {
    return <div role="alert" className="flex items-start gap-3 rounded-[12px] bg-destructive-soft p-4">
        <CircleAlert aria-hidden="true" className="size-5 shrink-0 text-destructive" />
        <p className="text-sm text-foreground">{children}</p>
    </div>;
}
