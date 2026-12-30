import type { ComponentProps } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FilterCountBadge } from './FilterCountBadge';

type FilterButtonProps = Omit<ComponentProps<typeof Button>, 'children'> & {
    /** Selected options across the page's sections (UI-005); 0 renders no badge. */
    count: number;
};

/**
 * The «Фильтры» button (recipe-filters-panel UI-004 to UI-007): label at every width, 44px below 768px and 40px from 768px.
 * It spreads the remaining props and forwards `ref`, so it works as the panel's `SheetTrigger asChild`.
 */
export function FilterButton({ count, className, ...props }: FilterButtonProps) {
    return <Button variant="outline" aria-label={count > 0 ? `Фильтры, выбрано: ${count}` : undefined} {...props}
        className={cn('h-11 gap-2 self-start rounded-(--radius-control) border-input bg-card px-4 text-foreground hover:bg-sidebar-hover active:bg-accent-pressed md:h-10',
            'aria-expanded:bg-card dark:border-input dark:bg-card dark:hover:bg-sidebar-hover',
            'focus-visible:border-input focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring', count > 0 && 'pr-3', className)}>
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Фильтры
        <FilterCountBadge count={count} />
    </Button>;
}
