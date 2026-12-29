import { useId, type KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';

const min = 1;
const max = 100;
const keySteps: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 };
const buttonClass = 'grid size-11 shrink-0 place-items-center text-foreground outline-none hover:bg-secondary disabled:pointer-events-none disabled:opacity-50 [fieldset:disabled_&]:opacity-100 '
    + 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/** «Порции» (UI-049): a 136×44 stepper over 1–100; − and + stop at the ends; the value is a spinbutton the Up and Down arrows change. */
export function WizardServingsStepper({ value, onChange }: { value: number; onChange(value: number): void }) {
    const labelId = useId();
    const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const step = keySteps[event.key];
        // UI-052: a disabled fieldset (saving) does not disable this custom control by itself.
        if (step === undefined || event.currentTarget.closest('fieldset:disabled')) return;
        event.preventDefault();
        set(value + step);
    }
    return <div className="flex flex-col gap-2">
        <span id={labelId} className="text-sm font-medium text-foreground">Порции</span>
        <div className="flex h-11 w-34 items-center overflow-hidden rounded-(--radius-control) border border-input bg-card [fieldset:disabled_&]:opacity-50">
            <button type="button" aria-label="Уменьшить порции" disabled={value <= min} onClick={() => set(value - 1)} className={buttonClass}>
                <Minus aria-hidden="true" className="size-4" />
            </button>
            <div role="spinbutton" tabIndex={0} aria-labelledby={labelId} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} onKeyDown={onKeyDown}
                className="w-12 shrink-0 text-center text-base font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">{value}</div>
            <button type="button" aria-label="Увеличить порции" disabled={value >= max} onClick={() => set(value + 1)} className={buttonClass}>
                <Plus aria-hidden="true" className="size-4" />
            </button>
        </div>
    </div>;
}
