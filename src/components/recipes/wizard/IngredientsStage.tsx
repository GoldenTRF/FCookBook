import { useEffect, useState } from 'react';
import { useViewport } from '@/hooks/useViewport';
import type { WizardIngredientRow, WizardIngredients } from '@/types/recipe-wizard';
import { FieldGroup, WizardFieldMessage } from './wizard-field';
import { fieldErrorMessage, wizardFieldElementId } from './wizard-focus';
import { IngredientQuickEntry } from './IngredientQuickEntry';
import { IngredientRow } from './IngredientRow';
import type { WizardStageProps } from './wizard-stage-props';

/** Replaces the row with the same id, in the ungrouped list or in its group. */
function replaceRow(ingredients: WizardIngredients, next: WizardIngredientRow): WizardIngredients {
    const update = (rows: WizardIngredientRow[]) => rows.map(row => row.id === next.id ? next : row);
    return ingredients.kind === 'ungrouped'
        ? { kind: 'ungrouped', rows: update(ingredients.rows) }
        : { kind: 'grouped', groups: ingredients.groups.map(group => ({ ...group, rows: update(group.rows) })) };
}

// UI-014: how long a row added by Quick Entry keeps its highlight.
const JUST_ADDED_MS = 1500;
// UI-055: the first Quick Entry is the focus target of the `ingredients` error.
const QUICK_ENTRY_ID = wizardFieldElementId('ingredients');
const NO_ROWS_ERROR_ID = `${QUICK_ENTRY_ID}-error`;

/** UI-019: appends a row to the end of the block (until #191, the ungrouped list or the last group). */
function appendRow(ingredients: WizardIngredients, row: WizardIngredientRow): WizardIngredients {
    if (ingredients.kind === 'ungrouped') return { kind: 'ungrouped', rows: [...ingredients.rows, row] };
    const last = ingredients.groups.length - 1;
    return { kind: 'grouped', groups: ingredients.groups.map((group, index) => index === last ? { ...group, rows: [...group.rows, row] } : group) };
}

/**
 * Stage «Состав» (create-recipe-ingredients UI-001, UI-005…UI-017): the helper line and the ungrouped block of
 * Ingredient Rows ending with Quick Entry (UI-018…UI-020); the «at least one ingredient» message (UI-055).
 */
export function IngredientsStage({ state, onStateChange, errors, onFieldBlur, recentUnits, onUnitUsed }: WizardStageProps) {
    const desktop = useViewport() === 'desktop';
    const { ingredients } = state;
    const noRowsError = fieldErrorMessage(errors, 'ingredients');
    // Groups (headers, «Добавить группу», moving rows) come with #191; until then a grouped list shows its rows flat in one block.
    const rows = ingredients.kind === 'ungrouped' ? ingredients.rows : ingredients.groups.flatMap(group => group.rows);
    const onRowChange = (next: WizardIngredientRow) => onStateChange(current => ({ ...current, ingredients: replaceRow(current.ingredients, next) }));
    const [justAddedId, setJustAddedId] = useState<string | null>(null);
    // UI-019: one polite region for the stage (one Quick Entry per group comes with #191); every message is a new node,
    // so a repeated identical text is announced again.
    const [announcement, setAnnouncement] = useState({ text: '', key: 0 });
    const announce = (text: string) => setAnnouncement(current => ({ text, key: current.key + 1 }));
    useEffect(() => {
        if (justAddedId === null) return;
        const timer = setTimeout(() => setJustAddedId(null), JUST_ADDED_MS);
        return () => clearTimeout(timer);
    }, [justAddedId]);
    function addRow(added: WizardIngredientRow) {
        onStateChange(current => ({ ...current, ingredients: appendRow(current.ingredients, added) }));
        setJustAddedId(added.id);
    }
    return <>
        <p className="text-sm text-muted-foreground">Нужен хотя бы один ингредиент. Группы — по желанию.</p>
        {noRowsError && <WizardFieldMessage id={NO_ROWS_ERROR_ID} className="text-sm">{noRowsError}</WizardFieldMessage>}
        <FieldGroup className="p-3 lg:p-4">
            {rows.length > 0 && <ul className="flex flex-col gap-4">
                {rows.map(row => <li key={row.id}>
                    <IngredientRow row={row} onChange={onRowChange} desktop={desktop} justAdded={row.id === justAddedId}
                        recentUnits={recentUnits} onUnitSet={onUnitUsed} onFieldBlur={onFieldBlur} errors={{
                        name: fieldErrorMessage(errors, `ingredient:${row.id}:name`),
                        quantity: fieldErrorMessage(errors, `ingredient:${row.id}:quantity`),
                        note: fieldErrorMessage(errors, `ingredient:${row.id}:note`)
                    }} />
                </li>)}
            </ul>}
            <IngredientQuickEntry id={QUICK_ENTRY_ID} errorId={noRowsError ? NO_ROWS_ERROR_ID : undefined} onAdd={addRow} announce={announce} />
        </FieldGroup>
        <p aria-live="polite" className="sr-only">{announcement.text && <span key={announcement.key}>{announcement.text}</span>}</p>
    </>;
}
