import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { FilterSectionConfig } from './filter-config';

interface ActiveFiltersProps {
    sections: readonly FilterSectionConfig[];
    /** Clears every filter selection of the page (UI-011). */
    onReset(): void;
    /** Takes focus when the row disappears: after «Сбросить» or the removal of the only chip. */
    onRowGone(): void;
}

/**
 * The active filters row (recipe-filters-panel UI-008 to UI-011): a chip per selected option in section and option order,
 * then «Сбросить». Not rendered without a selection.
 */
export function ActiveFilters({ sections, onReset, onRowGone }: ActiveFiltersProps) {
    const row = useRef<HTMLDivElement>(null);
    // UI-010: after a removal the button now at the removed chip's index takes focus: the next chip, else «Сбросить».
    const focusIndex = useRef<number | null>(null);
    useEffect(() => {
        const index = focusIndex.current;
        if (index === null) return;
        focusIndex.current = null;
        row.current?.querySelectorAll('button')[index]?.focus();
    });
    const chips = sections.flatMap(section => section.selected.map(option => ({ section, option })));
    if (chips.length === 0) return null;
    return <div ref={row} className="flex flex-wrap items-center gap-2">
        {chips.map(({ section, option }, index) => {
            const Icon = section.icon;
            return <button key={`${section.id}:${option.id}`} type="button" aria-label={`Убрать фильтр «${option.name}»`}
                onClick={() => {
                    if (chips.length === 1) onRowGone(); else focusIndex.current = index;
                    section.onToggle(option.id);
                }}
                className="group/chip inline-flex min-h-11 min-w-0 items-center outline-none">
                <span className="inline-flex h-9 min-w-0 items-center gap-1 rounded-(--radius-control) bg-muted pr-2 pl-3 transition-colors group-hover/chip:bg-secondary group-active/chip:bg-accent-pressed group-focus-visible/chip:outline-2 group-focus-visible/chip:outline-solid group-focus-visible/chip:outline-ring">
                    <Icon aria-hidden="true" className="size-3.5 shrink-0 text-icon" />
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">{option.name}</span>
                    <X aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover/chip:text-foreground group-active/chip:text-foreground" />
                </span>
            </button>;
        })}
        <Button variant="link" onClick={() => { onReset(); onRowGone(); }}
            className="h-9 rounded-(--radius-control) px-4 text-primary-hover">Сбросить</Button>
    </div>;
}
