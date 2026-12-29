import type { ComponentProps } from 'react';
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

// UI-043: 44 / 40 high, padding 0 16, gap 12, radius 5, --card, --input border; hover and error as UI-036; keyboard focus
// --ring border and ring; open --ring border without the ring; disabled 50 %.
const triggerClass = 'flex h-11 w-full min-w-0 items-center gap-3 rounded-(--radius-control) border border-input bg-card px-4 text-xs font-medium outline-none transition-colors lg:h-10 '
    + 'hover:border-muted-foreground dark:hover:border-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring '
    + 'data-[state=open]:border-ring data-[state=open]:ring-0 aria-invalid:border-destructive disabled:pointer-events-none disabled:opacity-50';

interface WizardSelectTriggerProps extends Omit<ComponentProps<'button'>, 'children' | 'value'> {
    /** A leading icon; the unit trigger has none. */
    icon?: LucideIcon;
    /** The shown values, or null for the placeholder. */
    value: string | null;
    placeholder: string;
    /** The count of selected values (multiple choice); shown from 1. */
    count?: number;
    open: boolean;
}

/** Select Trigger (UI-043). Radix trigger props (`aria-haspopup`, `aria-expanded`, `aria-controls`, `ref`) pass through. */
export function WizardSelectTrigger({ icon: Icon, value, placeholder, count = 0, open, className, ...props }: WizardSelectTriggerProps) {
    const Chevron = open ? ChevronUp : ChevronDown;
    return <button type="button" {...props} className={cn(triggerClass, className)}>
        {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0 text-icon" />}
        <span className={cn('min-w-0 flex-1 truncate text-left', value === null ? 'text-muted-foreground' : 'text-foreground')}>{value ?? placeholder}</span>
        {count > 0 && <span className="shrink-0 text-muted-foreground">{count}</span>}
        <Chevron aria-hidden="true" className="size-4 shrink-0 text-icon" />
    </button>;
}
