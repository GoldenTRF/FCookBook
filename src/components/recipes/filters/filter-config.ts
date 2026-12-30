import type { LucideIcon } from 'lucide-react';
import type { RecipeRead } from '../recipe-state';

export interface FilterChoice { id: string; name: string }
export interface FilterSectionConfig {
    id: string; title: string; icon: LucideIcon; options: RecipeRead<FilterChoice[]>;
    /** The selected options in option order (UI-008 chip order, UI-023 section badge); kept by the caller while the options re-read. */
    selected: readonly FilterChoice[];
    onToggle(id: string): void; loadingText: string; emptyText: string; countOf?(id: string): number | undefined;
}
/** The «Фильтры» badge number (UI-005): all selected options across sections, 0 while any option read is pending. */
export function activeFilterCount(sections: readonly FilterSectionConfig[]): number {
    if (sections.some(section => section.options.loading)) return 0;
    return sections.reduce((total, section) => total + section.selected.length, 0);
}
