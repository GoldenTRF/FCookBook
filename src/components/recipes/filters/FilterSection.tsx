import { useId } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { formatRecipeCount } from '../formatRecipeCount';
import { ReadError } from '../recipe-ui';
import { FilterCountBadge } from './FilterCountBadge';
import type { FilterSectionConfig } from './filter-config';

interface FilterSectionProps { section: FilterSectionConfig; expanded: boolean; onExpandedChange(expanded: boolean): void }

/**
 * One collapsible section of the Filters Panel (recipe-filters-panel UI-023 to UI-028): a header toggle with the section's
 * icon, title and selected count, then its options as checkbox rows, or the option read's loading, error or empty state.
 */
export function FilterSection({ section, expanded, onExpandedChange }: FilterSectionProps) {
    const optionsId = useId();
    const Icon = section.icon;
    const Chevron = expanded ? ChevronUp : ChevronDown;
    return <section className="flex flex-col gap-1">
        <button type="button" aria-expanded={expanded} aria-controls={expanded ? optionsId : undefined} onClick={() => onExpandedChange(!expanded)}
            className="flex min-h-11 w-full items-center gap-2 rounded-(--radius-control) px-2 text-left transition-colors outline-none hover:bg-sidebar-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring">
            <Icon aria-hidden="true" className="size-4 shrink-0 text-icon" />
            <span className="text-sm font-semibold text-foreground">{section.title}</span>
            <FilterCountBadge count={section.selected.length} />
            <Chevron aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground" />
        </button>
        {expanded && <div id={optionsId}><FilterOptions section={section} /></div>}
    </section>;
}

function FilterOptions({ section }: { section: FilterSectionConfig }) {
    const countIdPrefix = useId();
    const { options } = section;
    if (options.loading) return <p role="status" className="py-2 pl-8 text-sm">{section.loadingText}</p>;
    if (options.error) return <div className="py-2 pl-8 text-sm"><ReadError retry={options.retry} /></div>;
    if (!options.value?.length) return <p className="py-2 pl-8 text-sm text-muted-foreground">{section.emptyText}</p>;
    return <ul role="list" aria-label={section.title}>
        {options.value.map((option, index) => {
            const count = section.countOf?.(option.id);
            const countId = `${countIdPrefix}-${index}`;
            return <li key={option.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 py-2 pl-8 text-sm text-foreground">
                    <Checkbox checked={section.selected.some(selected => selected.id === option.id)} onChange={() => section.onToggle(option.id)}
                        aria-describedby={count === undefined ? undefined : countId} />
                    {/* UI-027: the name stays the accessible name; the count is the description in words. */}
                    <span className="min-w-0 wrap-anywhere">{option.name}{count !== undefined && <>
                        <span aria-hidden="true" className="ml-2 text-xs font-medium text-muted-foreground">{count}</span>
                        <span id={countId} hidden>{formatRecipeCount(count)}</span>
                    </>}</span>
                </label>
            </li>;
        })}
    </ul>;
}
