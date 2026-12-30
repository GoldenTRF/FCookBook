import { useState } from 'react';
import type { ReactElement } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { formatRecipeCount } from '../formatRecipeCount';
import { FilterSection } from './FilterSection';
import type { FilterSectionConfig } from './filter-config';

interface FiltersPanelProps {
    open: boolean; onOpenChange(open: boolean): void;
    /** The page's filter sections, in display order (UI-016); a new filter adds a config only. */
    sections: readonly FilterSectionConfig[];
    /** Recipes the page list shows under the current selection (UI-018). */
    resultCount: number;
    /** Clears every filter selection of the page (UI-019). */
    onReset(): void;
    /** The «Фильтры» button. It becomes the dialog trigger, so Radix sets aria-haspopup/aria-expanded and returns focus to it (UI-007, UI-021). */
    trigger: ReactElement;
}

// UI-012, UI-013: full screen below 768px, a 400px right panel from 768px. The widths override the primitive's per-side
// width, so they carry the same `data-[side=right]` variants.
const contentClass = 'gap-0 bg-popover p-0 shadow-(--shadow-menu) data-[side=right]:w-full data-[side=right]:sm:max-w-none md:data-[side=right]:w-100';

/** The modal Filters Panel (recipe-filters-panel UI-012 to UI-022): header, scrolling sections from the config, footer. */
export function FiltersPanel({ open, onOpenChange, sections, resultCount, onReset, trigger }: FiltersPanelProps) {
    return <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="right" showCloseButton={false} aria-modal="true" aria-describedby={undefined} className={contentClass}>
            <div className="flex shrink-0 items-center justify-between gap-2 py-2 pr-1 pl-4 md:pt-4 md:pr-4 md:pb-2 md:pl-6">
                <SheetTitle className="font-sans text-lg font-semibold text-foreground">Фильтры</SheetTitle>
                <SheetClose asChild>
                    <Button variant="ghost" size="icon" aria-label="Закрыть фильтры" className="md:size-10"><X aria-hidden="true" className="size-5" /></Button>
                </SheetClose>
            </div>
            <FilterSections sections={sections} />
            <div className="flex shrink-0 gap-2 p-4 pb-[calc(16px+env(safe-area-inset-bottom))] md:px-6 md:pb-6">
                <Button variant="outline" onClick={onReset} className="h-11 flex-1 border-input bg-card text-foreground md:h-10">Сбросить</Button>
                <SheetClose asChild><Button className="h-11 flex-1 md:h-10">Показать {formatRecipeCount(resultCount)}</Button></SheetClose>
            </div>
        </SheetContent>
    </Sheet>;
}

/** UI-014, UI-016, UI-025: the scrolling body; it mounts with the panel, so every open starts with only the first section expanded. */
function FilterSections({ sections }: { sections: readonly FilterSectionConfig[] }) {
    const [expandedIds, setExpandedIds] = useState<readonly string[]>(() => sections.slice(0, 1).map(section => section.id));
    return <div data-slot="filters-body" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 md:px-6">
        {sections.map(section => <FilterSection key={section.id} section={section} expanded={expandedIds.includes(section.id)}
            onExpandedChange={expanded => setExpandedIds(ids => expanded ? [...ids, section.id] : ids.filter(id => id !== section.id))} />)}
    </div>;
}
