import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Dialog } from 'radix-ui';
import { Pencil, Settings, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RECIPE_GROUP_LIMIT, recipeGroupNameError } from '@/lib/recipe-group-rules';
import type { RecipeGroupNameError } from '@/lib/recipe-group-rules';
import {
    recipeService, RecipeGroupLimitError, RecipeGroupNameInvalidError, RecipeGroupNameTakenError, RecipeGroupNotFoundError
} from '@/services/recipes';
import type { RecipeGroupSummary } from '@/types/recipes';
import { FieldError, FieldLabel, textFieldClass } from './recipe-field';
import { formatRecipeCount } from './formatRecipeCount';
import { useRecipeRead } from './recipe-state';

const nameMessages: Record<RecipeGroupNameError, string> = {
    empty: 'Введите название', 'too-long': 'Не больше 30 символов', taken: 'Такая группа уже есть'
};
const limitHint = `Можно создать не больше ${RECIPE_GROUP_LIMIT} групп`;
const saveFailed = 'Не удалось сохранить. Попробуйте ещё раз.';
const missingNotice = 'Группа уже удалена';

/** The field message for a rejected create or rename (GM-05); a missing group is handled separately (GM-08). */
function saveErrorMessage(error: unknown, name: string): string {
    if (error instanceof RecipeGroupNameTakenError) return nameMessages.taken;
    if (error instanceof RecipeGroupLimitError) return limitHint;
    if (error instanceof RecipeGroupNameInvalidError) return recipeGroupNameError(name, []) === 'empty' ? nameMessages.empty : nameMessages['too-long'];
    return saveFailed;
}

/**
 * «Настроить группы» and the dialog «Мои группы» of My Recipes (docs/requirements.md GM-01..GM-09, GM-12). The dialog
 * reads the group summaries each time it opens; `onChanged` runs once when it closes after at least one successful change.
 */
export function RecipeGroupsDialog({ onChanged }: { onChanged: () => void }) {
    const [open, setOpen] = useState(false);
    const changed = useRef(false);
    const toggle = (next: boolean) => {
        if (!next && changed.current) onChanged();
        changed.current = false;
        setOpen(next);
    };
    // Radix returns focus to the trigger on close (GM-09).
    return <Dialog.Root open={open} onOpenChange={toggle}>
        <Dialog.Trigger asChild>
            <Button variant="ghost" size="icon" aria-label="Настроить группы"><Settings aria-hidden="true" /></Button>
        </Dialog.Trigger>
        <Dialog.Portal>
            <Dialog.Overlay data-slot="recipe-groups-overlay" className="fixed inset-0 z-50 bg-foreground/40" />
            <GroupsDialogContent onChange={() => { changed.current = true; }} />
        </Dialog.Portal>
    </Dialog.Root>;
}

type RowMode = { kind: 'rename'; id: string; value: string; error: string } | { kind: 'delete'; id: string; error: string };

function GroupsDialogContent({ onChange }: { onChange: () => void }) {
    const read = useRecipeRead(recipeService.listGroupSummaries);
    // Successful changes edit the list locally instead of reading it again; a new read replaces them.
    const [local, setLocal] = useState<{ source: RecipeGroupSummary[]; groups: RecipeGroupSummary[] }>();
    const groups = read.value && local?.source === read.value ? local.groups : read.value;
    const [row, setRow] = useState<RowMode | null>(null);
    const [newName, setNewName] = useState('');
    const [newError, setNewError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const content = useRef<HTMLDivElement | null>(null);
    const baseId = useId();
    const ids = {
        newField: `${baseId}-new`, counter: `${baseId}-counter`, limit: `${baseId}-limit`, newError: `${baseId}-new-error`,
        rename: (id: string) => `${baseId}-rename-${id}`, remove: (id: string) => `${baseId}-delete-${id}`,
        field: (id: string) => `${baseId}-field-${id}`, confirm: (id: string) => `${baseId}-confirm-${id}`
    };
    const focusById = (id: string) => {
        const element = document.getElementById(id);
        (element && !element.matches(':disabled') ? element : content.current)?.focus();
    };
    const setGroups = (next: RecipeGroupSummary[]) => { if (read.value) setLocal({ source: read.value, groups: next }); };

    // One change at a time (GM-08): the controls are disabled and closing is blocked until it settles. The result is
    // committed synchronously so that focus can move to a control that is enabled again.
    async function mutate(task: () => Promise<() => void>, failed: (error: unknown) => void, focusId: () => string) {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setNotice('');
        let settle: () => void;
        try {
            settle = await task();
        } catch (error) {
            // A group deleted elsewhere changed the groups as well: closing re-reads the page (GM-09).
            settle = error instanceof RecipeGroupNotFoundError ? () => { setRow(null); setNotice(missingNotice); read.retry(); onChange(); }
                : () => failed(error);
        }
        busyRef.current = false;
        if (!mounted.current) return;
        flushSync(() => { setBusy(false); settle(); });
        focusById(focusId());
    }
    function cancelRow() {
        if (!row) return;
        flushSync(() => setRow(null));
        focusById(row.kind === 'rename' ? ids.rename(row.id) : ids.remove(row.id));
    }
    function create(event: FormEvent) {
        event.preventDefault();
        if (!groups || busyRef.current) return;
        const invalid = recipeGroupNameError(newName, groups);
        if (invalid) { setNewError(nameMessages[invalid]); return; }
        const name = newName;
        void mutate(async () => {
            const created = await recipeService.createGroup(name);
            return () => { setGroups([...groups, { ...created, recipe_count: 0 }]); setNewName(''); setNewError(''); onChange(); };
        }, error => setNewError(saveErrorMessage(error, name)), () => ids.newField);
    }
    function rename(group: RecipeGroupSummary, value: string) {
        if (!groups || busyRef.current) return;
        if (value.trim() === group.name) { cancelRow(); return; }
        const invalid = recipeGroupNameError(value, groups, group.id);
        if (invalid) { setRow({ kind: 'rename', id: group.id, value, error: nameMessages[invalid] }); return; }
        void mutate(async () => {
            await recipeService.renameGroup(group.id, value);
            return () => {
                setGroups(groups.map(item => item.id === group.id ? { ...item, name: value.trim() } : item));
                setRow(null);
                onChange();
            };
        }, error => setRow({ kind: 'rename', id: group.id, value, error: saveErrorMessage(error, value) }),
        () => document.getElementById(ids.field(group.id)) ? ids.field(group.id) : ids.rename(group.id));
    }
    function remove(group: RecipeGroupSummary) {
        if (!groups || busyRef.current) return;
        const index = groups.indexOf(group);
        const remaining = groups.filter(item => item.id !== group.id);
        // Focus moves to the next row, else the previous one, else the new group field (GM-07).
        const next = remaining[index] ?? remaining[index - 1];
        void mutate(async () => {
            await recipeService.deleteGroup(group.id);
            return () => { setGroups(remaining); setRow(null); onChange(); };
        }, () => setRow({ kind: 'delete', id: group.id, error: saveFailed }),
        () => document.getElementById(ids.confirm(group.id)) ? ids.confirm(group.id) : next ? ids.rename(next.id) : ids.newField);
    }

    const full = (groups?.length ?? 0) >= RECIPE_GROUP_LIMIT;
    return <Dialog.Content ref={content} aria-describedby={undefined}
        onEscapeKeyDown={event => {
            // Esc closes an open rename or delete question first; nothing closes the dialog while a change is pending.
            if (busyRef.current || row) event.preventDefault();
            if (!busyRef.current) cancelRow();
        }}
        onInteractOutside={event => { if (busyRef.current) event.preventDefault(); }}
        className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-3xl border bg-card p-5 text-card-foreground shadow-xl outline-none sm:p-6">
        <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="pt-1.5 font-serif text-2xl font-semibold">Мои группы</Dialog.Title>
            <Dialog.Close asChild>
                <Button variant="ghost" size="icon" disabled={busy} aria-label="Закрыть" className="-mt-1 -mr-2"><X aria-hidden="true" /></Button>
            </Dialog.Close>
        </div>
        {notice && <p role="alert" className="text-sm text-destructive">{notice}</p>}
        {read.loading ? <p role="status">Загрузка групп…</p>
            : read.error || !groups ? <div className="space-y-3">
                <p role="alert" className="text-destructive">Не удалось загрузить группы</p>
                <Button variant="outline" onClick={read.retry}>Повторить</Button>
            </div>
            : <>
                {groups.length === 0 ? <p className="text-muted-foreground">У вас пока нет групп</p>
                    : <ul role="list" aria-label="Группы" className="divide-y">
                        {groups.map(group => <GroupRow key={group.id} group={group} mode={row?.id === group.id ? row : null} busy={busy}
                            ids={{ rename: ids.rename(group.id), remove: ids.remove(group.id), field: ids.field(group.id), confirm: ids.confirm(group.id) }}
                            onStartRename={() => setRow({ kind: 'rename', id: group.id, value: group.name, error: '' })}
                            onRenameChange={value => setRow({ kind: 'rename', id: group.id, value, error: '' })}
                            onRename={value => rename(group, value)}
                            onStartDelete={() => setRow({ kind: 'delete', id: group.id, error: '' })}
                            onDelete={() => remove(group)} onCancel={cancelRow} />)}
                    </ul>}
                <form onSubmit={create} noValidate className="space-y-2">
                    <FieldLabel htmlFor={ids.newField}
                        aside={<span id={ids.counter} className="text-xs text-muted-foreground">{`${groups.length} из ${RECIPE_GROUP_LIMIT}`}</span>}>
                        Название новой группы
                    </FieldLabel>
                    <div className="flex gap-2">
                        <Input id={ids.newField} value={newName} autoComplete="off" disabled={busy || full} aria-invalid={newError ? true : undefined}
                            aria-describedby={[ids.counter, full && ids.limit, newError && ids.newError].filter(Boolean).join(' ')}
                            onChange={event => { setNewName(event.target.value); setNewError(''); }} className={textFieldClass} />
                        <Button type="submit" disabled={busy || full} className="px-4">Добавить</Button>
                    </div>
                    {full && <p id={ids.limit} className="text-xs text-muted-foreground">{limitHint}</p>}
                    {newError && <FieldError id={ids.newError}>{newError}</FieldError>}
                </form>
            </>}
    </Dialog.Content>;
}

interface GroupRowProps {
    group: RecipeGroupSummary; mode: RowMode | null; busy: boolean;
    ids: { rename: string; remove: string; field: string; confirm: string };
    onStartRename: () => void; onRenameChange: (value: string) => void; onRename: (value: string) => void;
    onStartDelete: () => void; onDelete: () => void; onCancel: () => void;
}

/** One group: name and count with icon actions, the inline rename field (GM-06) or the delete question (GM-07). */
function GroupRow({ group, mode, busy, ids, onStartRename, onRenameChange, onRename, onStartDelete, onDelete, onCancel }: GroupRowProps) {
    const quoted = `«${group.name}»`;
    const errorId = `${ids.field}-error`;
    const questionId = `${ids.confirm}-question`;
    if (mode?.kind === 'rename') return <li className="py-3">
        <form noValidate className="space-y-2" onSubmit={event => { event.preventDefault(); onRename(mode.value); }}>
            <Input id={ids.field} value={mode.value} autoComplete="off" autoFocus disabled={busy} aria-label={`Название группы ${quoted}`}
                aria-invalid={mode.error ? true : undefined} aria-describedby={mode.error ? errorId : undefined}
                onChange={event => onRenameChange(event.target.value)} className={textFieldClass} />
            {mode.error && <FieldError id={errorId}>{mode.error}</FieldError>}
            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Отмена</Button>
                <Button type="submit" disabled={busy} className="px-4">Сохранить</Button>
            </div>
        </form>
    </li>;
    if (mode?.kind === 'delete') return <li className="space-y-3 py-3">
        <div id={questionId} className="space-y-1">
            <p className="font-medium wrap-anywhere">{`Удалить группу ${quoted}? Рецепты останутся.`}</p>
            <p className="text-sm text-muted-foreground">{`В группе ${formatRecipeCount(group.recipe_count)}.`}</p>
        </div>
        {mode.error && <p role="alert" className="text-sm text-destructive">{mode.error}</p>}
        <div role="group" aria-labelledby={questionId} className="flex justify-end gap-2">
            <Button variant="outline" autoFocus disabled={busy} onClick={onCancel}>Отмена</Button>
            <Button id={ids.confirm} variant="destructive" disabled={busy} onClick={onDelete}>Удалить</Button>
        </div>
    </li>;
    return <li className="flex items-center gap-1 py-2">
        <div className="min-w-0 flex-1">
            <p data-group-name className="min-w-0 font-medium wrap-anywhere">{group.name}</p>
            <p data-recipe-count className="text-sm text-muted-foreground">{formatRecipeCount(group.recipe_count)}</p>
        </div>
        <Button id={ids.rename} variant="ghost" size="icon" disabled={busy} aria-label={`Переименовать группу ${quoted}`} onClick={onStartRename}>
            <Pencil aria-hidden="true" />
        </Button>
        <Button id={ids.remove} variant="destructive-ghost" size="icon" disabled={busy} aria-label={`Удалить группу ${quoted}`} onClick={onStartDelete}>
            <Trash2 aria-hidden="true" />
        </Button>
    </li>;
}
