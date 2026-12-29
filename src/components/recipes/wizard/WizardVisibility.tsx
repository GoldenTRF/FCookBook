import { useId, type ReactNode } from 'react';
import { Eye, EyeOff, type LucideIcon } from 'lucide-react';
import type { WizardVisibility as Visibility } from '@/types/recipe-wizard';
import { WizardLabel } from './wizard-field';

const options: readonly { value: Visibility; title: string; description: string; icon: LucideIcon }[] = [
    { value: 'private', title: 'Только я', description: 'Скрыт: рецепт видите только вы и администраторы', icon: EyeOff },
    { value: 'public', title: 'Все пользователи', description: 'Опубликован: рецепт виден всем участникам', icon: Eye }
];

/**
 * «Видимость» (create-recipe-wizard UI-056): a radiogroup of two Radio Cards (UI-057). Each card is the label of a native
 * radio, so arrow keys move and select; the card draws the indicator and the keyboard ring. `children` show right below the
 * cards (create-recipe-wizard-edit UI-015).
 */
export function WizardVisibility({ value, onChange, children }: { value: Visibility; onChange(value: Visibility): void; children?: ReactNode }) {
    const labelId = useId();
    return <div className="flex flex-col gap-2">
        <WizardLabel id={labelId}>Видимость: кто увидит рецепт после сохранения</WizardLabel>
        <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-2">
            {options.map(({ value: option, title, description, icon: Icon }) => <label key={option}
                className="group flex cursor-pointer items-center gap-3 rounded-[calc(var(--radius)-2px)] bg-sidebar p-4 hover:bg-secondary has-checked:bg-sidebar-active-item has-checked:hover:bg-sidebar-active-item has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background has-disabled:cursor-not-allowed has-disabled:opacity-50">
                <input type="radio" name={labelId} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
                <span data-slot="radio-indicator" aria-hidden="true"
                    className="grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] border-icon bg-card group-has-checked:border-2 group-has-checked:border-primary">
                    <span className="hidden size-2 rounded-full bg-primary group-has-checked:block" />
                </span>
                <Icon aria-hidden="true" className="size-5 shrink-0 text-icon" />
                <span className="flex min-w-0 flex-col gap-1">
                    <span data-slot="radio-card-title" className="text-sm font-medium text-foreground group-has-checked:font-semibold">{title}</span>
                    <span className="text-xs text-muted-foreground">{description}</span>
                </span>
            </label>)}
        </div>
        {children}
    </div>;
}
