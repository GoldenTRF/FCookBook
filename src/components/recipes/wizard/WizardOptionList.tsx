import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { navigateRecipeOptions, type RecipeRead } from '../recipe-state';
import { ReadError } from '../recipe-ui';
import { wizardInputClass } from './wizard-field';

export interface WizardOption { id: string; name: string }

interface WizardOptionListProps<T extends WizardOption> {
    label: string;
    read: RecipeRead<T[]>;
    selectedIds: readonly string[];
    onToggle(id: string): void;
    onDone(): void;
    desktop: boolean;
    /** The search field shows from this many options (0: always). */
    searchFrom: number;
    loadingText: string;
    emptyText?: string;
    /** A counter at the right of the name that is part of the option's name, e.g. «12/50». */
    counterOf?: (option: T) => string;
    /** Shown but not selectable (a full group). */
    isDisabled?: (option: T) => boolean;
}

const normalize = (text: string) => text.trim().toLocaleLowerCase('ru');

/**
 * Multi-select list content (UI-046): optional search, a multiselectable listbox of 44 high rows with a checkbox on the right
 * (the whole row toggles at once), «Ничего не найдено» and «Готово». Loading, error and empty states as recipe-groups UI-057.
 */
export function WizardOptionList<T extends WizardOption>({ label, read, selectedIds, onToggle, onDone, desktop, searchFrom, loadingText, emptyText, counterOf, isDisabled }: WizardOptionListProps<T>) {
    const [query, setQuery] = useState('');
    const done = <Button onClick={onDone} className="mt-1 h-11 w-full lg:h-10">Готово</Button>;
    if (read.loading) return <><p role="status" className="px-2 py-2 text-sm">{loadingText}</p>{done}</>;
    if (read.error) return <><div className="p-2"><ReadError retry={read.retry} /></div>{done}</>;
    const options = read.value ?? [];
    if (emptyText && options.length === 0) return <><p className="px-2 py-2 text-sm text-muted-foreground">{emptyText}</p>{done}</>;
    const shown = options.filter(option => normalize(option.name).includes(normalize(query)));
    return <>
        {options.length >= searchFrom && <Input type="search" aria-label={`Поиск: ${label}`} placeholder="Поиск" value={query}
            onChange={event => setQuery(event.target.value)} className={cn(wizardInputClass, 'shrink-0')} />}
        {shown.length === 0 ? <p role="status" className="px-2 py-3 text-sm text-muted-foreground">Ничего не найдено</p>
            : <div role="listbox" aria-label={label} aria-multiselectable="true" onKeyDown={navigateRecipeOptions}
                className={cn('flex min-h-0 flex-col gap-1 overflow-y-auto', desktop && 'max-h-66')}>
                {shown.map(option => {
                    const active = selectedIds.includes(option.id);
                    const counter = counterOf?.(option);
                    const disabled = isDisabled?.(option) ?? false;
                    return <button key={option.id} type="button" role="option" aria-selected={active} aria-disabled={disabled || undefined}
                        aria-label={counter === undefined ? undefined : `${option.name} ${counter}`}
                        onClick={() => { if (!disabled) onToggle(option.id); }}
                        className={cn('flex h-11 w-full shrink-0 items-center gap-3 rounded-(--radius-control) px-3 text-left text-sm text-foreground outline-hidden focus-visible:bg-accent',
                            disabled ? 'cursor-default opacity-50' : 'hover:bg-accent')}>
                        <span className="min-w-0 flex-1 truncate">{option.name}</span>
                        {counter !== undefined && <span className="shrink-0 text-xs font-medium whitespace-nowrap text-muted-foreground">{counter}</span>}
                        {/* The look of ui/checkbox, drawn here: a native checkbox cannot sit inside the option button. */}
                        <span aria-hidden="true" className={cn('grid size-5 shrink-0 place-items-center rounded-(--radius-control) border-[1.5px]',
                            active ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card')}>
                            {active && <Check strokeWidth={3} className="size-3.5" />}
                        </span>
                    </button>;
                })}
            </div>}
        {done}
    </>;
}
