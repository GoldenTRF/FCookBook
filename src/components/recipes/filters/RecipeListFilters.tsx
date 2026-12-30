import { useRef, useState } from 'react';
import { ActiveFilters } from './ActiveFilters';
import { FilterButton } from './FilterButton';
import { FiltersPanel } from './FiltersPanel';
import { activeFilterCount } from './filter-config';
import type { FilterSectionConfig } from './filter-config';

interface RecipeListFiltersProps {
    /** The page's sections in display order (UI-016); a new filter adds a config only. */
    sections: readonly FilterSectionConfig[];
    /** Recipes the page list shows under the current selection (UI-018). */
    resultCount: number;
    /** Clears every filter selection of the page (UI-011, UI-019). */
    onReset(): void;
}

/**
 * A recipe list's filters (recipe-filters-panel UI-001, UI-008): the toolbar with the «Фильтры» button that opens the panel,
 * then the active filters row. A fragment, so the page's stack gives the vertical rhythm (UI-002).
 */
export function RecipeListFilters({ sections, resultCount, onReset }: RecipeListFiltersProps) {
    const [open, setOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    return <>
        <div className="flex">
            <FiltersPanel open={open} onOpenChange={setOpen} sections={sections} resultCount={resultCount} onReset={onReset}
                trigger={<FilterButton ref={button} count={activeFilterCount(sections)} />} />
        </div>
        <ActiveFilters sections={sections} onReset={onReset} onRowGone={() => button.current?.focus()} />
    </>;
}
