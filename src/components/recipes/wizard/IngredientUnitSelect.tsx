import { useState, type Ref } from 'react';
import { WIZARD_UNITS, type WizardUnit } from '@/lib/recipe-wizard-parse';
import { WizardListSurface } from './WizardListSurface';
import { WizardSelectTrigger } from './WizardSelectTrigger';
import { WizardSingleOptionList } from './WizardSingleOptionList';

const label = 'Единица';
const options = WIZARD_UNITS.map(unit => ({ value: unit, text: unit }));

interface IngredientUnitSelectProps {
    value: WizardUnit;
    onChange(unit: WizardUnit): void;
    desktop: boolean;
    className?: string;
    /** The trigger, focused after «по вкусу» from the chip strip (UI-039). */
    ref?: Ref<HTMLButtonElement>;
}

/**
 * The unit trigger and its single-choice list (create-recipe-ingredients UI-012): a popover under the trigger on desktop,
 * a bottom sheet «Единица» below lg; the selected unit is checked and a choice closes the list.
 */
export function IngredientUnitSelect({ value, onChange, desktop, className, ref }: IngredientUnitSelectProps) {
    const [open, setOpen] = useState(false);
    function choose(unit: WizardUnit) {
        onChange(unit);
        setOpen(false);
    }
    return <WizardListSurface desktop={desktop} open={open} onOpenChange={setOpen} title={label} popoverClassName="min-w-35 p-1"
        trigger={<WizardSelectTrigger ref={ref} value={value} placeholder={label} open={open} aria-label={label} className={className} />}>
        <WizardSingleOptionList label={label} options={options} value={value} onChoose={choose} onCancel={() => setOpen(false)} desktop={desktop} />
    </WizardListSurface>;
}
