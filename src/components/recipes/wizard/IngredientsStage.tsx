import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useViewport } from '@/hooks/useViewport';
import type { WizardIngredientGroup, WizardIngredientRow, WizardIngredients } from '@/types/recipe-wizard';
import { FieldGroup, WizardFieldMessage } from './wizard-field';
import { createWizardId, pluralizeRu } from '@/lib/recipe-wizard-validation';
import { fieldErrorMessage, groupMoveButtonId, ingredientActionsId, wizardFieldElementId, type StepMove } from './wizard-focus';
import type { IngredientMoveTarget } from './IngredientActions';
import { IngredientGroupHeader } from './IngredientGroupHeader';
import { IngredientQuickEntry } from './IngredientQuickEntry';
import { IngredientRow } from './IngredientRow';
import { WizardAlertDialog } from './WizardAlertDialog';
import type { WizardStageProps } from './wizard-stage-props';

/** Replaces the row with the same id, in the ungrouped list or in its group. */
function replaceRow(ingredients: WizardIngredients, next: WizardIngredientRow): WizardIngredients {
    const update = (rows: WizardIngredientRow[]) => rows.map(row => row.id === next.id ? next : row);
    return ingredients.kind === 'ungrouped'
        ? { kind: 'ungrouped', rows: update(ingredients.rows) }
        : { kind: 'grouped', groups: ingredients.groups.map(group => ({ ...group, rows: update(group.rows) })) };
}

/** Applies `change` to the group with `groupId`; an ungrouped list is returned unchanged. */
function updateGroup(ingredients: WizardIngredients, groupId: string, change: (group: WizardIngredientGroup) => WizardIngredientGroup): WizardIngredients {
    if (ingredients.kind === 'ungrouped') return ingredients;
    return { kind: 'grouped', groups: ingredients.groups.map(group => group.id === groupId ? change(group) : group) };
}

/** UI-019: appends a row to the end of its block, the ungrouped list or the group `groupId`. */
function appendRow(ingredients: WizardIngredients, groupId: string | null, row: WizardIngredientRow): WizardIngredients {
    if (ingredients.kind === 'ungrouped') return { kind: 'ungrouped', rows: [...ingredients.rows, row] };
    return updateGroup(ingredients, groupId ?? '', group => ({ ...group, rows: [...group.rows, row] }));
}

/** UI-033: a row counts as filled when its name is not blank. */
const filledRows = (group: WizardIngredientGroup) => group.rows.filter(row => row.name.trim() !== '');

/** UI-034: the confirmation texts for deleting a group with filled rows. */
function deleteGroupTexts(group: WizardIngredientGroup) {
    const names = filledRows(group).map(row => row.name.trim());
    const word = pluralizeRu(names.length, { one: 'ингредиент', few: 'ингредиента', many: 'ингредиентов' });
    return {
        title: group.name.trim() ? `Удалить группу «${group.name.trim()}»?` : 'Удалить группу?',
        description: `В группе ${names.length} ${word}: ${names.join(', ')}. Они будут удалены вместе с группой.`
    };
}

/** UI-026: removes the row wherever it is. */
function removeRow(ingredients: WizardIngredients, rowId: string): WizardIngredients {
    const keep = (rows: WizardIngredientRow[]) => rows.filter(row => row.id !== rowId);
    return ingredients.kind === 'ungrouped'
        ? { kind: 'ungrouped', rows: keep(ingredients.rows) }
        : { kind: 'grouped', groups: ingredients.groups.map(group => ({ ...group, rows: keep(group.rows) })) };
}

/** UI-022, UI-032: the group's name, or «Группа N» without one. */
const groupLabel = (group: WizardIngredientGroup, index: number) => group.name.trim() || `Группа ${index + 1}`;

const newGroup = (rows: WizardIngredientRow[] = []): WizardIngredientGroup => ({ id: createWizardId(), name: '', rows });

// UI-014: how long a row added by Quick Entry keeps its highlight.
const JUST_ADDED_MS = 1500;
// UI-055: the first Quick Entry of an ungrouped list is the focus target of the `ingredients` error.
const QUICK_ENTRY_ID = wizardFieldElementId('ingredients');
const NO_ROWS_ERROR_ID = `${QUICK_ENTRY_ID}-error`;
const ADD_GROUP_ID = 'wizard-add-group';

/**
 * Stage «Состав» (create-recipe-ingredients UI-001…UI-035): the helper line, the ungrouped block or one
 * block per group (header, Ingredient Rows, Quick Entry), «Добавить группу»; the «at least one ingredient» message (UI-055).
 */
export function IngredientsStage({ state, onStateChange, errors, onFieldBlur, recentUnits, onUnitUsed }: WizardStageProps) {
    const desktop = useViewport() === 'desktop';
    const { ingredients } = state;
    const noRowsError = fieldErrorMessage(errors, 'ingredients');
    const setIngredients = (change: (current: WizardIngredients) => WizardIngredients) =>
        onStateChange(current => ({ ...current, ingredients: change(current.ingredients) }));
    const onRowChange = (next: WizardIngredientRow) => setIngredients(current => replaceRow(current, next));
    const [justAddedId, setJustAddedId] = useState<string | null>(null);
    // UI-003: the group that received the earlier ungrouped rows shows a hint until it has a name.
    const [hintGroupId, setHintGroupId] = useState<string | null>(null);
    // UI-019: one polite region for the stage, shared by every Quick Entry; every message is a new node, so a repeated
    // identical text is announced again.
    const [announcement, setAnnouncement] = useState({ text: '', key: 0 });
    const announce = (text: string) => setAnnouncement(current => ({ text, key: current.key + 1 }));
    // UI-034: the group waiting for the delete confirmation; its delete button gets the focus back on «Отмена» and Esc.
    const [confirm, setConfirm] = useState<{ groupId: string; opener: HTMLElement } | null>(null);
    // The element to focus after the next render (UI-003, UI-031, UI-033).
    const pendingFocus = useRef<string | null>(null);

    useEffect(() => {
        if (justAddedId === null) return;
        const timer = setTimeout(() => setJustAddedId(null), JUST_ADDED_MS);
        return () => clearTimeout(timer);
    }, [justAddedId]);

    useEffect(() => {
        const id = pendingFocus.current;
        if (id === null) return;
        pendingFocus.current = null;
        document.getElementById(id)?.focus();
    });

    function addRow(groupId: string | null, added: WizardIngredientRow) {
        setIngredients(current => appendRow(current, groupId, added));
        setJustAddedId(added.id);
    }

    // UI-026 (flushSync, as WizardLinks: the ref-based pending focus cannot be reached from renderBlock's callbacks): focus to the next row's ⋯, else the previous row's ⋯, else the block's Quick Entry.
    function deleteRow(rows: readonly WizardIngredientRow[], rowId: string, entryId: string) {
        const index = rows.findIndex(item => item.id === rowId);
        const neighbour = rows[index + 1] ?? rows[index - 1];
        flushSync(() => setIngredients(current => removeRow(current, rowId)));
        document.getElementById(neighbour ? ingredientActionsId(neighbour.id) : entryId)?.focus();
    }

    // UI-026: the row goes to the end of the chosen group and keeps focus on its ⋯.
    function moveRow(groups: readonly WizardIngredientGroup[], moved: WizardIngredientRow, groupId: string) {
        const index = groups.findIndex(item => item.id === groupId);
        flushSync(() => setIngredients(current => appendRow(removeRow(current, moved.id), groupId, moved)));
        document.getElementById(ingredientActionsId(moved.id))?.focus();
        announce(`Перенесено в группу «${groupLabel(groups[index], index)}»`);
    }

    // UI-003: the first group takes the existing rows (with the hint) and an empty one follows; else one empty group is appended.
    function addGroup() {
        const appended = newGroup();
        if (ingredients.kind === 'grouped') {
            setIngredients(() => ({ kind: 'grouped', groups: [...ingredients.groups, appended] }));
        } else if (ingredients.rows.length === 0) {
            setIngredients(() => ({ kind: 'grouped', groups: [appended] }));
        } else {
            const first = newGroup(ingredients.rows);
            setIngredients(() => ({ kind: 'grouped', groups: [first, appended] }));
            setHintGroupId(first.id);
        }
        pendingFocus.current = wizardFieldElementId(`group:${appended.id}:name`);
    }

    function renameGroup(groupId: string, name: string) {
        setIngredients(current => updateGroup(current, groupId, group => ({ ...group, name })));
        if (groupId === hintGroupId && name.trim() !== '') setHintGroupId(null);
    }

    // UI-031: focus stays on the pressed arrow, or moves to the other one when the group reaches an edge.
    function moveGroup(groups: readonly WizardIngredientGroup[], index: number, direction: StepMove) {
        const target = direction === 'up' ? index - 1 : index + 1;
        const next = [...groups];
        [next[index], next[target]] = [next[target], next[index]];
        setIngredients(() => ({ kind: 'grouped', groups: next }));
        const atEdge = direction === 'up' ? target === 0 : target === next.length - 1;
        pendingFocus.current = groupMoveButtonId(groups[index].id, atEdge ? (direction === 'up' ? 'down' : 'up') : direction);
    }

    // UI-004, UI-033: focus to the name of the group now at that position, the new last one, or «Добавить группу».
    function removeGroup(groups: readonly WizardIngredientGroup[], groupId: string) {
        const index = groups.findIndex(group => group.id === groupId);
        const next = groups.filter(group => group.id !== groupId);
        setIngredients(() => next.length === 0 ? { kind: 'ungrouped', rows: [] } : { kind: 'grouped', groups: next });
        const focusGroup = next.at(Math.min(index, next.length - 1));
        pendingFocus.current = focusGroup ? wizardFieldElementId(`group:${focusGroup.id}:name`) : ADD_GROUP_ID;
    }

    // UI-033, UI-034: a group with filled rows asks first.
    function requestRemoveGroup(groups: readonly WizardIngredientGroup[], group: WizardIngredientGroup, opener: HTMLElement) {
        if (filledRows(group).length === 0) removeGroup(groups, group.id);
        else setConfirm({ groupId: group.id, opener });
    }

    /** One block (UI-001): the group header, the rows, Quick Entry tied to `entryErrorIds`, then the group's rows error. */
    function renderBlock({ key, header, rows, groupId, groupName, entryId, entryErrorIds, rowsError, onDeleteRow, onMoveRow }: {
        key: string; header?: ReactNode; rows: readonly WizardIngredientRow[]; groupId: string | null; groupName?: string; entryId: string;
        entryErrorIds: readonly (string | null)[]; rowsError?: ReactNode;
        onDeleteRow(rowId: string): void; onMoveRow?(row: WizardIngredientRow, groupId: string): void;
    }) {
        // UI-021, UI-024: «Переместить в группу» only with ≥ 2 groups.
        const groups = ingredients.kind === 'grouped' ? ingredients.groups : [];
        const moveTargets: IngredientMoveTarget[] | undefined = groups.length < 2 ? undefined
            : groups.map((item, index) => ({ id: item.id, label: groupLabel(item, index), current: item.id === groupId }));
        const describedBy = entryErrorIds.filter(Boolean).join(' ') || undefined;
        return <FieldGroup key={key} className="p-3 lg:p-4">
            {header}
            {rows.length > 0 && <ul className="flex flex-col gap-4">
                {rows.map(row => <li key={row.id}>
                    <IngredientRow row={row} onChange={onRowChange} desktop={desktop} justAdded={row.id === justAddedId}
                        recentUnits={recentUnits} onUnitSet={onUnitUsed} onFieldBlur={onFieldBlur} groupName={groupName} moveTargets={moveTargets}
                        onMove={target => onMoveRow?.(row, target)} onDelete={() => onDeleteRow(row.id)} errors={{
                        name: fieldErrorMessage(errors, `ingredient:${row.id}:name`),
                        quantity: fieldErrorMessage(errors, `ingredient:${row.id}:quantity`),
                        note: fieldErrorMessage(errors, `ingredient:${row.id}:note`)
                    }} />
                </li>)}
            </ul>}
            <IngredientQuickEntry id={entryId} errorId={describedBy} onAdd={added => addRow(groupId, added)} announce={announce} />
            {rowsError}
        </FieldGroup>;
    }

    const noRowsErrorId = noRowsError ? NO_ROWS_ERROR_ID : null;
    const confirmGroup = ingredients.kind === 'grouped' ? ingredients.groups.find(group => group.id === confirm?.groupId) : undefined;
    return <>
        <p className="text-sm text-muted-foreground">Нужен хотя бы один ингредиент. Группы — по желанию.</p>
        {noRowsError && <WizardFieldMessage id={NO_ROWS_ERROR_ID} className="text-sm">{noRowsError}</WizardFieldMessage>}
        {ingredients.kind === 'ungrouped'
            ? renderBlock({ key: 'ungrouped', rows: ingredients.rows, groupId: null, entryId: QUICK_ENTRY_ID, entryErrorIds: [noRowsErrorId],
                onDeleteRow: rowId => deleteRow(ingredients.rows, rowId, QUICK_ENTRY_ID) })
            : ingredients.groups.map((group, index) => {
                const entryId = wizardFieldElementId(`group:${group.id}:rows`);
                const rowsError = fieldErrorMessage(errors, `group:${group.id}:rows`);
                const rowsErrorId = rowsError ? `${entryId}-error` : null;
                const header = <IngredientGroupHeader groupId={group.id} name={group.name} position={index + 1} isLast={index === ingredients.groups.length - 1}
                    desktop={desktop} showHint={group.id === hintGroupId} onMove={direction => moveGroup(ingredients.groups, index, direction)}
                    onDelete={event => requestRemoveGroup(ingredients.groups, group, event.currentTarget)}
                    error={fieldErrorMessage(errors, `group:${group.id}:name`)} onNameChange={name => renameGroup(group.id, name)}
                    onNameBlur={() => onFieldBlur(`group:${group.id}:name`)} />;
                // UI-055: in a grouped list the «no ingredients» message is tied to the first group's Quick Entry.
                return renderBlock({
                    key: group.id, header, rows: group.rows, groupId: group.id, groupName: group.name.trim() || undefined, entryId, entryErrorIds: [index === 0 ? noRowsErrorId : null, rowsErrorId],
                    onDeleteRow: rowId => deleteRow(group.rows, rowId, entryId), onMoveRow: (moved, target) => moveRow(ingredients.groups, moved, target),
                    rowsError: rowsErrorId && <WizardFieldMessage id={rowsErrorId} className="text-sm">{rowsError}</WizardFieldMessage>
                });
            })}
        {/* UI-001: full-width Outline with a plus icon, after the blocks. */}
        <Button id={ADD_GROUP_ID} type="button" variant="outline" onClick={addGroup}
            className="h-11 w-full gap-2 rounded-(--radius-control) border-input bg-card px-4 text-foreground lg:h-10">
            <Plus aria-hidden="true" className="size-4" />Добавить группу
        </Button>
        {confirmGroup && ingredients.kind === 'grouped' && <WizardAlertDialog open {...deleteGroupTexts(confirmGroup)} returnFocus={confirm?.opener} actions={[
            { label: 'Отмена', variant: 'outline', dismiss: true, onSelect: () => setConfirm(null) },
            { label: 'Удалить группу', variant: 'destructive', onSelect: () => { setConfirm(null); removeGroup(ingredients.groups, confirmGroup.id); } }
        ]} />}
        <p aria-live="polite" className="sr-only">{announcement.text && <span key={announcement.key}>{announcement.text}</span>}</p>
    </>;
}
