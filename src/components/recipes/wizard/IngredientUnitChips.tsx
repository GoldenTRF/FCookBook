import type { PointerEvent } from 'react';
import { WIZARD_UNITS, type WizardUnit } from '@/lib/recipe-wizard-parse';
import { cn } from '@/lib/utils';
import { isWizardUnit, unitOutsideList } from './wizard-units';

interface IngredientUnitChipsProps {
    /** UI-037: the two units set most recently in this session, newest first. */
    recentUnits: readonly WizardUnit[];
    /** A unit of the list, or a stored unit outside it (edit mode), shown as the last chip (create-recipe-wizard-edit UI-011). */
    value: string;
    onChoose(unit: WizardUnit): void;
}

// A pointer press must not take focus from Quantity: the on-screen keyboard stays open (UI-039).
const keepFocus = (event: PointerEvent<HTMLButtonElement>) => event.preventDefault();

/**
 * The unit chip strip under a row (create-recipe-ingredients UI-037, UI-038): the recent units, then the unit list
 * without repeats; chips 36 high with a 44 tap zone, the row's current unit pressed.
 */
export function IngredientUnitChips({ recentUnits, value, onChoose }: IngredientUnitChipsProps) {
    const extra = unitOutsideList(value);
    const units: string[] = [...new Set([...recentUnits, ...WIZARD_UNITS]), ...(extra === null ? [] : [extra])];
    return <div data-slot="unit-chips" className="flex gap-2 overflow-x-auto">
        {units.map(unit => <button key={unit} type="button" aria-pressed={unit === value} onPointerDown={keepFocus} onClick={() => { if (isWizardUnit(unit)) onChoose(unit); }}
            className={cn('my-1 h-9 min-w-11 shrink-0 rounded-(--radius-control) px-3 text-sm whitespace-nowrap text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
                unit === value ? 'bg-sidebar-active-item' : 'bg-muted')}>
            {unit}
        </button>)}
    </div>;
}
