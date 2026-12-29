import { CircleAlert } from 'lucide-react';
import type { WizardErrorSummary } from '@/types/recipe-wizard';
import { ERROR_SUMMARY_ID, wizardFieldElementId } from './wizard-focus';

export type ErrorSummaryItem = WizardErrorSummary['items'][number];

/** The error summary of a failed full save (create-recipe-wizard UI-032, UI-033): an Inline Notice, tone Error. */
export function ErrorSummary({ summary, onSelect }: { summary: WizardErrorSummary; onSelect(item: ErrorSummaryItem): void }) {
    return <div id={ERROR_SUMMARY_ID} role="alert" tabIndex={-1}
        className="flex gap-3 rounded-[calc(var(--radius)-2px)] bg-destructive-soft p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <CircleAlert aria-hidden="true" className="size-5 shrink-0 text-destructive" />
        <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm font-semibold text-foreground">{summary.title}</p>
            <ul className="flex flex-col gap-1">
                {summary.items.map(item => <li key={item.field} className="flex items-start gap-2 text-sm">
                    <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-destructive" />
                    <a href={`#${wizardFieldElementId(item.field)}`} className="min-w-0 rounded-sm text-foreground underline wrap-anywhere outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={event => { event.preventDefault(); onSelect(item); }}>{item.text}</a>
                </li>)}
            </ul>
        </div>
    </div>;
}
