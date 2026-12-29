import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { RecipeRead } from '../recipe-state';
import { WizardFieldMessage, WizardLabel } from './wizard-field';
import { WizardListSurface } from './WizardListSurface';
import { WizardOptionList, type WizardOption } from './WizardOptionList';
import { WizardSelectTrigger } from './WizardSelectTrigger';

interface WizardMultiSelectProps<T extends WizardOption> {
    /** The trigger id: the focus target of the field's error. */
    id: string;
    label: string;
    required?: boolean;
    icon: LucideIcon;
    placeholder: string;
    read: RecipeRead<T[]>;
    selectedIds: readonly string[];
    onChange(ids: string[]): void;
    error?: string;
    desktop: boolean;
    searchFrom: number;
    loadingText: string;
    emptyText?: string;
    counterOf?: (option: T) => string;
    isDisabled?: (option: T) => boolean;
}

/** A multiple-choice field of the wizard (UI-044, UI-045): label, Select Trigger with the joined values and count, the list. */
export function WizardMultiSelect<T extends WizardOption>({ id, label, required = false, icon, placeholder, read, selectedIds, onChange, error, desktop, ...list }: WizardMultiSelectProps<T>) {
    const [open, setOpen] = useState(false);
    const names = (read.value ?? []).filter(option => selectedIds.includes(option.id)).map(option => option.name);
    const value = names.length > 0 ? names.join(', ') : null;
    const count = selectedIds.length;
    const errorId = `${id}-error`;
    const requiredId = `${id}-required`;
    // aria-required is not allowed on a button, so the required state is part of the description.
    const describedBy = [required && requiredId, error && errorId].filter(Boolean).join(' ') || undefined;
    const toggle = (optionId: string) => onChange(selectedIds.includes(optionId) ? selectedIds.filter(item => item !== optionId) : [...selectedIds, optionId]);
    return <div className="flex min-w-0 flex-col gap-2">
        <WizardLabel htmlFor={id} required={required}>{label}</WizardLabel>
        {required && <span id={requiredId} className="sr-only">Обязательное поле</span>}
        <WizardListSurface desktop={desktop} open={open} onOpenChange={setOpen} title={label} popoverClassName="gap-1 p-2"
            trigger={<WizardSelectTrigger id={id} icon={icon} value={value} placeholder={placeholder} count={count} open={open}
                aria-label={`${label}: ${value ?? placeholder}${count > 0 ? `, выбрано: ${count}` : ''}`}
                aria-invalid={error ? true : undefined} aria-describedby={describedBy} />}>
            <WizardOptionList label={label} read={read} selectedIds={selectedIds} onToggle={toggle} onDone={() => setOpen(false)} desktop={desktop} {...list} />
        </WizardListSurface>
        {error && <WizardFieldMessage id={errorId}>{error}</WizardFieldMessage>}
    </div>;
}
