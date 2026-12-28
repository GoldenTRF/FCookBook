import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, Ref } from 'react';
import { Check, LoaderCircle, Pencil, Trash2, X } from 'lucide-react';
import { ActionMenu, ActionMenuItem } from '@/components/common/ActionMenu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RECIPE_GROUP_NAME_MAX } from '@/lib/recipe-group-rules';
import { cn } from '@/lib/utils';
import type { RecipeGroupColor } from '@/types/recipes';
import { GroupColorDot } from './GroupColorDot';

/** The result of a rename request: stored, a duplicate name (shown at the field) or another failure (the caller's toast). */
export type GroupRenameOutcome = 'saved' | 'taken' | 'failed';

export interface GroupTitleProps {
    name: string;
    color: RecipeGroupColor;
    /** Opens in edit mode, e.g. after the folder menu «Переименовать» (groups-page-v2 UI-019). Read on mount only. */
    initialEditing?: boolean;
    /** Sends the trimmed, changed name. */
    onRename: (name: string) => Promise<GroupRenameOutcome>;
    onDelete: () => void;
    headingRef?: Ref<HTMLHeadingElement>;
    menuTriggerRef?: Ref<HTMLButtonElement>;
}

const errorText = { empty: 'Введите название', taken: 'Группа с таким названием уже есть' } as const;
type NameError = keyof typeof errorText;
// UI-040, UI-044: the row is 44px high below 1024px and 40px from 1024px; its parts are 8px apart.
const rowClass = 'flex min-h-11 items-center gap-2 lg:min-h-10';
const iconButtonClass = 'size-11 shrink-0 rounded-(--radius-control) lg:size-10';

/**
 * The title row of the group page (docs/ui-specs/groups-page.md UI-040..UI-042, UI-044..UI-050; groups-page-v2 UI-071): the
 * colour dot, the h1, the rename button and the ⋯ menu, or in edit mode the name field with ✕ and ✓.
 */
export function GroupTitle({ name, color, initialEditing = false, onRename, onDelete, headingRef, menuTriggerRef }: GroupTitleProps) {
    const [editing, setEditing] = useState(initialEditing);
    const [value, setValue] = useState(name);
    const [error, setError] = useState<NameError | null>(null);
    const [pending, setPending] = useState(false);
    const field = useRef<HTMLInputElement | null>(null);
    const renameButton = useRef<HTMLButtonElement | null>(null);
    const wasEditing = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const errorId = useId();
    // UI-045: entering edit mode focuses the field with its text selected; v2 UI-071: leaving it focuses the rename button.
    useEffect(() => {
        if (editing) { field.current?.focus(); field.current?.select(); }
        else if (wasEditing.current) renameButton.current?.focus();
        wasEditing.current = editing;
    }, [editing]);

    const startEditing = () => { setValue(name); setError(null); setEditing(true); };
    const cancel = () => { if (!pending) setEditing(false); };
    async function save(event: FormEvent) {
        event.preventDefault();
        if (pending) return;
        const next = value.trim();
        if (next === '') { setError('empty'); return; }
        if (next === name) { setEditing(false); return; }
        setPending(true);
        const outcome = await onRename(next);
        if (!active.current) return;
        setPending(false);
        if (outcome === 'saved') setEditing(false);
        else if (outcome === 'taken') setError('taken');
    }

    if (!editing) return <div className={rowClass}>
        <DotSlot color={color} />
        {/* UI-040 with the H1 style of UI-007. */}
        <h1 ref={headingRef} tabIndex={-1} className="min-w-0 font-serif text-2xl leading-8 font-semibold wrap-anywhere text-foreground outline-none md:text-[30px] md:leading-[37.5px] md:tracking-[-0.75px]">{name}</h1>
        <Button ref={renameButton} variant="ghost" size="icon" aria-label="Переименовать группу" onClick={startEditing}
            className={cn(iconButtonClass, 'text-icon hover:bg-sidebar-hover hover:text-foreground lg:size-8 dark:hover:bg-sidebar-hover')}>
            <Pencil aria-hidden="true" className="size-4" />
        </Button>
        <span className="flex-1" />
        <ActionMenu variant="group" label="Действия с группой" triggerRef={menuTriggerRef}>
            <ActionMenuItem icon={Pencil} onSelect={startEditing}>Переименовать</ActionMenuItem>
            <ActionMenuItem type="destructive" icon={Trash2} onSelect={onDelete}>Удалить</ActionMenuItem>
        </ActionMenu>
    </div>;

    return <form noValidate onSubmit={event => void save(event)} className="flex flex-col gap-1">
        <div className={rowClass}>
            <DotSlot color={color} />
            <Input ref={field} variant="auth" aria-label="Название группы" autoComplete="off" maxLength={RECIPE_GROUP_NAME_MAX} value={value} disabled={pending}
                aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
                onChange={event => { setValue(event.target.value); setError(null); }}
                onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); cancel(); } }}
                className="h-11 flex-1 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:ring-0 sm:h-11 lg:h-10 lg:w-[480px] lg:flex-none" />
            <Button type="button" variant="ghost" size="icon" aria-label="Отменить переименование" disabled={pending} onClick={cancel}
                className={cn(iconButtonClass, 'text-destructive hover:bg-destructive-soft hover:text-destructive')}>
                <X aria-hidden="true" className="size-5" />
            </Button>
            <Button type="submit" size="icon" aria-label="Сохранить название" disabled={pending} className={iconButtonClass}>
                {pending ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> : <Check aria-hidden="true" className="size-5" />}
            </Button>
        </div>
        {/* UI-047: the error under the field, after the 12px dot slot and its gap. */}
        {error && <p id={errorId} className="pl-5 text-xs text-destructive">{errorText[error]}</p>}
    </form>;
}

/** UI-040: the decorative 12 × 12 dot centred in a 12px slot as tall as the row. */
function DotSlot({ color }: { color: RecipeGroupColor }) {
    return <span className="flex w-3 shrink-0 items-center self-stretch"><GroupColorDot color={color} /></span>;
}
