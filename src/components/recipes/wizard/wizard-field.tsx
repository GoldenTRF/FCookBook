import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/** UI-035: a Field Group block of a stage (fill --sidebar, no border, radius 12, padding 16, 16 between fields). */
export function FieldGroup({ className, children }: { className?: string; children?: ReactNode }) {
    return <div data-slot="field-group" className={cn('flex w-full min-w-0 flex-col gap-4 rounded-[calc(var(--radius)-2px)] bg-sidebar p-4', className)}>{children}</div>;
}

/** UI-036: label text-sm medium; the required «*» is visible only, assistive technology gets `required` from the control. */
export function WizardLabel({ htmlFor, id, required = false, className: extra, children }: { htmlFor?: string; id?: string; required?: boolean; className?: string; children: ReactNode }) {
    const content = <><span>{children}</span>{required && <> <span aria-hidden="true" className="text-destructive">*</span></>}</>;
    const className = cn('text-sm font-medium text-foreground', extra);
    return htmlFor ? <label htmlFor={htmlFor} id={id} className={className}>{content}</label> : <p id={id} className={className}>{content}</p>;
}

/** UI-036, UI-042: `circle-alert` 14 + the message in --destructive, 4 apart; the field refers to it by `id`. */
export function WizardFieldMessage({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
    return <p id={id} className={cn('flex items-start gap-1 text-xs font-medium text-destructive', className)}>
        <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />{children}
    </p>;
}

/**
 * UI-036 look of single-line fields, merged over `Input`: 44 / 40 high, radius 5, --card fill, --input border; hover
 * --muted-foreground (dark: --foreground), focus --ring border and a 2 px --ring ring, error --destructive border.
 */
export const wizardInputClass = 'h-11 px-3 lg:h-10 rounded-(--radius-control) bg-card text-foreground dark:bg-card dark:hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-0 aria-invalid:focus-visible:ring-2 aria-invalid:ring-ring dark:aria-invalid:ring-ring disabled:bg-card dark:disabled:bg-card';

/** UI-036 look of text areas (wizard UI-051, steps UI-013): radius 5, --card fill, --input border, padding 10 12; callers add the height. */
export const wizardAreaClass = 'w-full resize-none rounded-(--radius-control) border border-input bg-card px-3 py-2.5 text-base text-foreground outline-none transition-colors md:text-sm '
    + 'placeholder:text-muted-foreground hover:border-muted-foreground dark:hover:border-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive';
