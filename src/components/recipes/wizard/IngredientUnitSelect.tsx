import { useState, type Ref } from 'react';
import { WIZARD_UNITS, type WizardUnit } from '@/lib/recipe-wizard-parse';
import { WizardListSurface } from './WizardListSurface';
import { WizardSelectTrigger } from './WizardSelectTrigger';
import { WizardSingleOptionList } from './WizardSingleOptionList';
import { isWizardUnit, unitOutsideList } from './wizard-units';

const label = 'Единица';

interface IngredientUnitSelectProps {
    /** A unit of the list, or a stored unit outside it (edit mode, UI-011), offered last and only on this row. */
    value: string;
    onChange(unit: WizardUnit): void;
    desktop: boolean;
    className?: string;
    /** The trigger, focused after «по вкусу» from the chip strip (UI-039). */
    ref?: Ref<HTMLButtonElement>;
}

/**
 * The unit trigger and its single-choice list (create-recipe-ingredients UI-012): a popover under the trigger on desktop,
 * a bottom sheet «Единица» below lg; the selected unit is checked and a choice closes the list. A stored unit outside the list
 * is the last option (create-recipe-wizard-edit UI-011); choosing it again changes nothing.
 */
export function IngredientUnitSelect({ value, onChange, desktop, className, ref }: IngredientUnitSelectProps) {
    const [open, setOpen] = useState(false);
    const extra = unitOutsideList(value);
    const options = [...WIZARD_UNITS, ...(extra === null ? [] : [extra])].map(unit => ({ value: unit, text: unit }));
    function choose(unit: string) {
        if (isWizardUnit(unit)) onChange(unit);
        setOpen(false);
    }
    return <WizardListSurface desktop={desktop} open={open} onOpenChange={setOpen} title={label} popoverClassName="min-w-35 p-1"
        trigger={<WizardSelectTrigger ref={ref} value={value} placeholder={label} open={open} aria-label={label} className={className} />}>
        <WizardSingleOptionList label={label} options={options} value={value} onChoose={choose} onCancel={() => setOpen(false)} desktop={desktop} />
    </WizardListSurface>;
}
