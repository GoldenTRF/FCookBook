import type { ComponentProps } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A native checkbox drawn as the Figma Checkbox 365:22814 (docs/ui-specs/recipe-groups-dialog.md UI-010, UI-011): a 20px box,
 * radius 5, --card with a 1.5px --input border, --primary with a 14px --primary-foreground check when checked; hover
 * --primary border or --primary-hover fill; the --ring outline for keyboard focus only. A disabled box keeps its look: the
 * caller dims the whole row. Props and `ref` go to the input, so it keeps native semantics (Space, labels, forms).
 */
export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
    return <span data-slot="checkbox" className="relative inline-flex size-5 shrink-0">
        <input type="checkbox" {...props} className={cn(
            'peer size-5 shrink-0 cursor-pointer appearance-none rounded-(--radius-control) border-[1.5px] border-input bg-card transition-colors outline-none',
            'hover:border-primary checked:border-primary checked:bg-primary checked:hover:border-primary-hover checked:hover:bg-primary-hover',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring',
            'disabled:pointer-events-none disabled:cursor-default',
            className)} />
        <Check aria-hidden="true" strokeWidth={3}
            className="pointer-events-none absolute top-1/2 left-1/2 hidden size-3.5 -translate-x-1/2 -translate-y-1/2 text-primary-foreground peer-checked:block" />
    </span>;
}
