import { useId } from 'react';
import { Flame } from 'lucide-react';
import type { RecipeDifficulty } from '@/types/recipes';
import { DifficultyDots } from '../recipe-card-parts';
import { WizardLabel } from './wizard-field';

const levels: readonly RecipeDifficulty[] = ['easy', 'medium', 'hard'];
const words: Record<RecipeDifficulty, string> = { easy: 'Легко', medium: 'Средне', hard: 'Сложно' };

/**
 * «Сложность» (UI-050): a segmented radiogroup of native radios (arrow keys move and select) on a --muted track; each option
 * shows the recipe card difficulty icon above its word; the checked option is filled and gets the keyboard ring.
 * UI-052: inside a disabled fieldset (saving) the radios are disabled and the track is dimmed.
 */
export function WizardDifficulty({ value, onChange }: { value: RecipeDifficulty; onChange(value: RecipeDifficulty): void }) {
    const labelId = useId();
    return <div className="flex flex-col gap-2">
        <WizardLabel id={labelId}>Сложность</WizardLabel>
        <div role="radiogroup" aria-labelledby={labelId} className="flex w-full gap-1 rounded-lg bg-muted p-1 [fieldset:disabled_&]:pointer-events-none [fieldset:disabled_&]:opacity-50">
            {levels.map(level => <label key={level}
                className="flex h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-sm text-secondary-foreground hover:bg-secondary active:bg-accent-pressed has-checked:bg-sidebar-active-item has-checked:hover:bg-sidebar-active-item has-checked:font-semibold has-checked:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input type="radio" name={labelId} value={level} checked={value === level} onChange={() => onChange(level)} className="sr-only" />
                <span aria-hidden="true" className="flex items-center gap-1"><Flame className="size-4 shrink-0 text-icon" /><DifficultyDots value={level} /></span>
                <span className="truncate">{words[level]}</span>
            </label>)}
        </div>
    </div>;
}
