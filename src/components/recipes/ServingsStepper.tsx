import { Minus, Plus } from 'lucide-react';
import { useId, useRef } from 'react';
import type { KeyboardEvent } from 'react';

const min = 1;
const max = 100;
const buttonClass = 'grid size-11 shrink-0 place-items-center text-foreground outline-none hover:bg-secondary disabled:opacity-50 disabled:hover:bg-transparent '
    + 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
const keySteps: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };

interface ServingsStepperProps {
    value: number;
    /** The recipe's own servings: «в рецепте N · Вернуть» while the value differs (UI-025). */
    servings: number;
    onChange: (value: number) => void;
}

/** «Порции» with a 1..100 stepper (recipe-page-0-5-0 UI-023..UI-025); the value is not stored. */
export function ServingsStepper({ value, servings, onChange }: ServingsStepperProps) {
    const labelId = useId();
    const valueRef = useRef<HTMLDivElement>(null);
    const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const step = keySteps[event.key];
        if (step === undefined) return;
        event.preventDefault();
        set(value + step);
    }
    return <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
            <span id={labelId} className="text-sm text-foreground">Порции</span>
            <div className="flex h-11 w-[136px] items-center overflow-hidden rounded-(--radius-control) border border-input bg-card">
                <button type="button" aria-label="Уменьшить порции" disabled={value <= min} onClick={() => set(value - 1)} className={buttonClass}>
                    <Minus aria-hidden="true" className="size-4" />
                </button>
                <div ref={valueRef} role="spinbutton" tabIndex={0} aria-labelledby={labelId} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}
                    onKeyDown={onKeyDown}
                    className="w-12 shrink-0 text-center text-base font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">{value}</div>
                <button type="button" aria-label="Увеличить порции" disabled={value >= max} onClick={() => set(value + 1)} className={buttonClass}>
                    <Plus aria-hidden="true" className="size-4" />
                </button>
            </div>
        </div>
        {value !== servings && <p className="text-sm text-muted-foreground">
            <span>в рецепте {servings} ·</span>{' '}
            <button type="button" onClick={() => { onChange(servings); valueRef.current?.focus(); }}
                className="text-sm font-medium text-primary hover:text-primary-hover">Вернуть</button>
        </p>}
    </div>;
}
