import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { navigateRecipeOptions } from '../recipe-state';

interface WizardSingleOptionListProps<T> {
    label: string;
    options: readonly { value: T; text: string }[];
    value: T;
    onChoose(value: T): void;
    /** «Отмена» below lg closes the sheet without a change. */
    onCancel(): void;
    desktop: boolean;
}

/**
 * Single-choice list content (create-recipe-wizard UI-047, create-recipe-ingredients UI-012): options 32 high on desktop and
 * 44 below lg, the selected one checked and focused on open; below lg an Outline «Отмена» follows.
 */
export function WizardSingleOptionList<T>({ label, options, value, onChoose, onCancel, desktop }: WizardSingleOptionListProps<T>) {
    return <>
        <div role="listbox" aria-label={label} onKeyDown={navigateRecipeOptions} className="flex flex-col">
            {options.map(option => {
                const selected = option.value === value;
                return <button key={option.text} type="button" role="option" aria-selected={selected} autoFocus={selected}
                    onClick={() => onChoose(option.value)}
                    className={cn('flex w-full shrink-0 items-center gap-2 rounded-sm px-2 text-left text-sm text-foreground outline-hidden hover:bg-accent focus-visible:bg-accent',
                        desktop ? 'h-8' : 'h-11')}>
                    <span className="min-w-0 flex-1 truncate">{option.text}</span>
                    {selected && <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />}
                </button>;
            })}
        </div>
        {!desktop && <Button variant="outline" onClick={onCancel} className="mt-2 h-11 w-full">Отмена</Button>}
    </>;
}
