import { useState } from 'react';
import { Check, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { WIZARD_COOKING_TIMES, type WizardCookingTime } from '@/types/recipe-wizard';
import { navigateRecipeOptions } from '../recipe-state';
import { WizardLabel } from './wizard-field';
import { WizardListSurface } from './WizardListSurface';
import { WizardSelectTrigger } from './WizardSelectTrigger';

const label = 'Время приготовления';
const placeholder = 'Выберите время';
const longest = WIZARD_COOKING_TIMES[WIZARD_COOKING_TIMES.length - 1];
// UI-047: «Не указано» (null), then the saved minutes; the longest is «120+ мин».
const options: readonly { value: WizardCookingTime; text: string }[] = [
    { value: null, text: 'Не указано' },
    ...WIZARD_COOKING_TIMES.map(minutes => ({ value: minutes, text: minutes === longest ? `${minutes}+ мин` : `${minutes} мин` }))
];

/** «Время приготовления» (UI-047, UI-048): a single-choice Select Trigger and its list; a choice sets the value and closes. */
export function WizardTimeSelect({ value, onChange, desktop }: { value: WizardCookingTime; onChange(value: WizardCookingTime): void; desktop: boolean }) {
    const [open, setOpen] = useState(false);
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
            <div role="listbox" aria-label={label} onKeyDown={navigateRecipeOptions} className="flex flex-col">
                {options.map(option => {
                    const selected = option.value === value;
                    return <button key={option.text} type="button" role="option" aria-selected={selected} autoFocus={selected}
                        onClick={() => choose(option.value)}
                        className={cn('flex w-full shrink-0 items-center gap-2 rounded-sm px-2 text-left text-sm text-foreground outline-hidden hover:bg-accent focus-visible:bg-accent',
                            desktop ? 'h-8' : 'h-11')}>
                        <span className="min-w-0 flex-1 truncate">{option.text}</span>
                        {selected && <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />}
                    </button>;
                })}
            </div>
            {!desktop && <Button variant="outline" onClick={() => setOpen(false)} className="mt-2 h-11 w-full">Отмена</Button>}
        </WizardListSurface>
    </div>;
}
