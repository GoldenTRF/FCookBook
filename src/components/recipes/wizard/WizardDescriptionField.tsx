import { ExternalLink } from 'lucide-react';
import { RECIPE_DESCRIPTION_MAX_LENGTH } from '@/lib/recipe-rules';
import { cn } from '@/lib/utils';
import { MARKDOWN_GUIDE_URL } from '../markdown-guide';
import { WizardFieldMessage, WizardLabel } from './wizard-field';

const id = 'wizard-description';
const errorId = 'wizard-description-error';
const counterId = 'wizard-description-counter';
// UI-051: 132 / 120 high, padding 10 12, with the UI-036 looks.
const areaClass = 'h-33 w-full resize-none rounded-(--radius-control) border border-input bg-card px-3 py-2.5 text-base text-foreground outline-none transition-colors lg:h-30 md:text-sm '
    + 'placeholder:text-muted-foreground hover:border-muted-foreground dark:hover:border-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive';

/** «Описание» (UI-051): an optional text area cut at 1000 characters as typed or pasted (UI-038), the Markdown link and the counter. */
export function WizardDescriptionField({ value, onChange, error }: { value: string; onChange(value: string): void; error?: string }) {
    const describedBy = [error && errorId, counterId].filter(Boolean).join(' ');
    return <div className="flex min-w-0 flex-col gap-2">
        <WizardLabel htmlFor={id}>Описание</WizardLabel>
        <textarea id={id} value={value} maxLength={RECIPE_DESCRIPTION_MAX_LENGTH} placeholder="Например, история рецепта или совет по подаче"
            aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={areaClass}
            onChange={event => onChange(event.target.value.slice(0, RECIPE_DESCRIPTION_MAX_LENGTH))} />
        {error && <WizardFieldMessage id={errorId}>{error}</WizardFieldMessage>}
        <div className="flex items-center justify-between gap-3">
            <a href={MARKDOWN_GUIDE_URL} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 rounded-sm text-xs font-medium text-primary-hover underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-6">
                Поддерживается Markdown<ExternalLink aria-hidden="true" className="size-3 shrink-0" />
            </a>
            <span id={counterId} className={cn('shrink-0 text-xs', value.length > RECIPE_DESCRIPTION_MAX_LENGTH ? 'text-destructive' : 'text-muted-foreground')}>
                {value.length}/{RECIPE_DESCRIPTION_MAX_LENGTH}
            </span>
        </div>
    </div>;
}
