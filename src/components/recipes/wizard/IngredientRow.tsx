import { useRef, useState, type FocusEvent } from 'react';
import { CornerDownRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { INGREDIENT_NOTE_MAX_LENGTH, INGREDIENT_QUANTITY_MAX_LENGTH } from '@/lib/recipe-rules';
import { WIZARD_UNIT_NONE, WIZARD_UNIT_TO_TASTE, type WizardUnit } from '@/lib/recipe-wizard-parse';
import { cn } from '@/lib/utils';
import type { WizardFieldId, WizardIngredientRow } from '@/types/recipe-wizard';
import { WizardFieldMessage, wizardInputClass } from './wizard-field';
import { ingredientActionsId, wizardFieldElementId } from './wizard-focus';
import { IngredientActions, type IngredientMoveTarget } from './IngredientActions';
import { IngredientUnitChips } from './IngredientUnitChips';
import { IngredientUnitSelect } from './IngredientUnitSelect';

/** The messages of the row's field errors from the last check (UI-008…UI-010, UI-017). */
export interface IngredientRowErrors { name?: string; quantity?: string; note?: string }

interface IngredientRowProps {
    row: WizardIngredientRow;
    onChange(row: WizardIngredientRow): void;
    errors: IngredientRowErrors;
    desktop: boolean;
    /** UI-014: the row was just added by Quick Entry; the stage clears it after about 1.5 s. */
    justAdded?: boolean;
    /** UI-037: the two units set most recently on any row, newest first (the chip strip below lg). */
    recentUnits?: readonly WizardUnit[];
    /** UI-037: a unit was set on this row from the list or a chip. */
    onUnitSet?(unit: WizardUnit): void;
    /** UI-056: a field of the row lost focus; the wizard shows its error from then on. */
    onFieldBlur?(field: WizardFieldId): void;
    /** UI-021: the subtitle of the ⋯ sheet; only in a grouped list, for a group with a name. */
    groupName?: string;
    /** UI-021, UI-024: the groups for «Переместить в группу», only with ≥ 2 groups. */
    moveTargets?: readonly IngredientMoveTarget[];
    /** UI-026: the stage moves the row and its focus. */
    onMove?(groupId: string): void;
    /** UI-026: the stage deletes the row and moves focus. */
    onDelete?(): void;
}

// UI-016: the Category Chip look (recipe card), a static tag.
const tagClass = 'self-start rounded-(--radius-control) bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground';
// UI-005, UI-006, UI-017: Ghost Icon buttons 44 below lg, 40 on desktop.
const iconButtonClass = 'size-11 shrink-0 text-icon lg:size-10';

/** The unit shown in the trigger and checked in the list (UI-012, UI-013); a stored unit outside the list as is (edit UI-011). */
function rowUnit(row: WizardIngredientRow): string {
    if (row.isToTaste) return WIZARD_UNIT_TO_TASTE;
    return row.unit ?? WIZARD_UNIT_NONE;
}

/** UI-012, UI-013: «по вкусу» clears the quantity; «—» is unit null; another unit re-enables the quantity. */
function withUnit(row: WizardIngredientRow, unit: WizardUnit): WizardIngredientRow {
    if (unit === WIZARD_UNIT_TO_TASTE) return { ...row, quantity: '', unit: null, isToTaste: true };
    return { ...row, unit: unit === WIZARD_UNIT_NONE ? null : unit, isToTaste: false };
}

/** UI-010: cut at 5 characters while typing, shown with a decimal comma. */
const typedQuantity = (value: string) => value.replace('.', ',').slice(0, INGREDIENT_QUANTITY_MAX_LENGTH);

/** `aria-invalid` and `aria-describedby` of a field with an error (UI-056); its message has the id `<field id>-error`. */
const errorProps = (id: string, error: string | undefined) => error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {};

function RowFieldMessage({ fieldId, error }: { fieldId: string; error: string | undefined }) {
    // UI-008: the stage's field errors are text-sm.
    return error ? <WizardFieldMessage id={`${fieldId}-error`} className="text-sm">{error}</WizardFieldMessage> : null;
}

/**
 * Ingredient Row (create-recipe-ingredients UI-005…UI-017): name, quantity, unit and ⋯, then the second line with the
 * «необязательно» tag and the note field; ⋯ opens the actions (UI-021…UI-026).
 */
export function IngredientRow({ row, onChange, errors, desktop, justAdded = false, recentUnits = [], onUnitSet, onFieldBlur, groupName, moveTargets, onMove, onDelete }: IngredientRowProps) {
    const actionsRef = useRef<HTMLButtonElement>(null);
    const quantityRef = useRef<HTMLInputElement>(null);
    const unitRef = useRef<HTMLButtonElement>(null);
    // UI-036: the chip strip shows below lg from the moment Quantity gets focus until focus leaves the row.
    const [chipsOpen, setChipsOpen] = useState(false);
    const nameId = wizardFieldElementId(`ingredient:${row.id}:name`);
    const quantityId = wizardFieldElementId(`ingredient:${row.id}:quantity`);
    const noteId = wizardFieldElementId(`ingredient:${row.id}:note`);
    const blurOf = (part: 'name' | 'quantity' | 'note') => () => onFieldBlur?.(`ingredient:${row.id}:${part}`);

    function setUnit(unit: WizardUnit) {
        onChange(withUnit(row, unit));
        onUnitSet?.(unit);
    }

    // UI-039: a chip keeps focus in Quantity; «по вкусу» disables it, so focus moves to the unit trigger and the strip hides.
    function chooseChip(unit: WizardUnit) {
        setUnit(unit);
        if (unit === WIZARD_UNIT_TO_TASTE) {
            setChipsOpen(false);
            unitRef.current?.focus();
        } else {
            quantityRef.current?.focus();
        }
    }

    function onRowBlur(event: FocusEvent<HTMLDivElement>) {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setChipsOpen(false);
    }

    function removeNote() {
        onChange({ ...row, note: null });
        actionsRef.current?.focus();
    }

    // UI-026: the field appears now; the returned callback focuses it once the ⋯ surface has closed.
    function addNote() {
        onChange({ ...row, note: '' });
        return () => document.getElementById(noteId)?.focus();
    }

    return <div data-slot="ingredient-row" className={cn('flex flex-col gap-2 rounded-(--radius-control) transition-colors motion-reduce:transition-none',
        justAdded && 'bg-sidebar-active-item')} onBlur={onRowBlur}>
        <div data-slot="ingredient-row-fields" className="flex flex-col gap-2 lg:flex-row">
            <div className="flex min-w-0 flex-col gap-1 lg:flex-1">
                {/* UI-008: not cut at 50 (the check reports a longer name). */}
                <Input id={nameId} value={row.name} aria-label="Название ингредиента" placeholder="Название ингредиента"
                    onBlur={blurOf('name')} {...errorProps(nameId, errors.name)} className={cn(wizardInputClass, 'w-full lg:flex-1')}
                    onChange={event => onChange({ ...row, name: event.target.value })} />
                <RowFieldMessage fieldId={nameId} error={errors.name} />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
                <div className="flex min-w-0 gap-2">
                    {/* UI-013: «по вкусу» keeps the field visible but unavailable. */}
                    <Input ref={quantityRef} id={quantityId} value={row.quantity} onFocus={() => setChipsOpen(!row.isToTaste)} aria-label="Количество" placeholder="—" inputMode="decimal" enterKeyHint="next"
                        readOnly={row.isToTaste} aria-disabled={row.isToTaste || undefined} tabIndex={row.isToTaste ? -1 : undefined}
                        onBlur={blurOf('quantity')} {...errorProps(quantityId, errors.quantity)} className={cn(wizardInputClass, 'w-24 shrink-0', row.isToTaste && 'opacity-50')}
                        onChange={event => onChange({ ...row, quantity: typedQuantity(event.target.value) })} />
                    <IngredientUnitSelect ref={unitRef} value={rowUnit(row)} onChange={setUnit} desktop={desktop}
                        className="flex-1 lg:w-35 lg:flex-none" />
                    <IngredientActions triggerRef={actionsRef} triggerId={ingredientActionsId(row.id)} name={row.name} groupName={groupName}
                        desktop={desktop} isOptional={row.isOptional} hasNote={row.note !== null} moveTargets={moveTargets}
                        onToggleOptional={() => onChange({ ...row, isOptional: !row.isOptional })} onAddNote={addNote}
                        onRemoveNote={() => onChange({ ...row, note: null })} onMove={groupId => onMove?.(groupId)} onDelete={() => onDelete?.()} />
                </div>
                <RowFieldMessage fieldId={quantityId} error={errors.quantity} />
            </div>
        </div>
        {chipsOpen && !desktop && <IngredientUnitChips recentUnits={recentUnits} value={rowUnit(row)} onChoose={chooseChip} />}
        {(row.isOptional || row.note !== null) && <div data-slot="ingredient-second-line" className="flex min-w-0 items-start gap-3">
            <CornerDownRight aria-hidden="true" className="mt-3 size-4 shrink-0 text-icon lg:mt-2.5" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
                {row.isOptional && <span className={tagClass}>необязательно</span>}
                {row.note !== null && <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex min-w-0 items-center gap-2">
                        <div className="relative min-w-0 flex-1">
                            {/* UI-017: no truncation; the counter sits inside the field on the right. */}
                            <Input id={noteId} value={row.note} aria-label="Примечание" placeholder="Примечание"
                                onBlur={blurOf('note')} {...errorProps(noteId, errors.note)} className={cn(wizardInputClass, 'w-full pr-14')}
                                onChange={event => onChange({ ...row, note: event.target.value })} />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                                {row.note.length}/{INGREDIENT_NOTE_MAX_LENGTH}
                            </span>
                        </div>
                        <Button type="button" variant="ghost" size="icon" aria-label="Удалить примечание" className={iconButtonClass} onClick={removeNote}>
                            <X aria-hidden="true" />
                        </Button>
                    </div>
                    <RowFieldMessage fieldId={noteId} error={errors.note} />
                </div>}
            </div>
        </div>}
    </div>;
}
