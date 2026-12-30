import { useState } from 'react';
import { Clock } from 'lucide-react';
import { WIZARD_COOKING_TIMES, type WizardCookingTime } from '@/types/recipe-wizard';
import { WizardLabel } from './wizard-field';
import { WizardListSurface } from './WizardListSurface';
import { WizardSelectTrigger } from './WizardSelectTrigger';
import { WizardSingleOptionList } from './WizardSingleOptionList';

const label = 'Время приготовления';
const placeholder = 'Выберите время';
const longest = WIZARD_COOKING_TIMES[WIZARD_COOKING_TIMES.length - 1];
const presets: readonly number[] = WIZARD_COOKING_TIMES;
const minutesText = (minutes: number) => minutes === longest ? `${minutes}+ мин` : `${minutes} мин`;

/** A stored time outside the presets (create-recipe-wizard-edit UI-010), or null. */
const extraMinutes = (value: WizardCookingTime) => value !== null && !presets.includes(value) ? value : null;

// UI-047: «Не указано» (null), then the saved minutes in numeric order (with the extra stored time, if any); the longest is «120+ мин».
function timeOptions(extra: number | null): { value: WizardCookingTime; text: string }[] {
    const minutes = extra === null ? presets : [...presets, extra].sort((a, b) => a - b);
    return [{ value: null, text: 'Не указано' }, ...minutes.map(value => ({ value, text: minutesText(value) }))];
}

/** «Время приготовления» (UI-047, UI-048): a single-choice Select Trigger and its list; a choice sets the value and closes. */
export function WizardTimeSelect({ value, onChange, desktop, stored = null }: {
    value: WizardCookingTime; onChange(value: WizardCookingTime): void; desktop: boolean;
    /** Edit mode: the opened recipe's time; one outside the presets stays offered after another choice (UI-010). */
    stored?: WizardCookingTime;
}) {
    const [open, setOpen] = useState(false);
    const options = timeOptions(extraMinutes(value) ?? extraMinutes(stored));
    const id = 'wizard-cooking-time';
    const shown = value === null ? null : options.find(option => option.value === value)?.text ?? null;
    function choose(next: WizardCookingTime) {
        onChange(next);
        setOpen(false);
    }
    return <div className="flex min-w-0 flex-col gap-2">
        <WizardLabel htmlFor={id}>{label}</WizardLabel>
        <WizardListSurface desktop={desktop} open={open} onOpenChange={setOpen} title={label} popoverClassName="min-w-50 p-1"
            trigger={<WizardSelectTrigger id={id} icon={Clock} value={shown} placeholder={placeholder} open={open} aria-label={`${label}: ${shown ?? placeholder}`} />}>
            <WizardSingleOptionList label={label} options={options} value={value} onChoose={choose} onCancel={() => setOpen(false)} desktop={desktop} />
        </WizardListSurface>
    </div>;
}
