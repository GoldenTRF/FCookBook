import { Folder, Utensils } from 'lucide-react';
import type { FilterSectionConfig } from '@/components/recipes/filters';
import type { useListFilter } from './useListFilter';

type ListFilter = ReturnType<typeof useListFilter<{ id: string; name: string }>>;

// The panel toggles by id; the list filter by option. A chip stays removable while the options re-read (it keeps `selected`).
const toggleById = (filter: ListFilter) => (id: string) => {
    const option = (filter.options.value ?? filter.selected).find(item => item.id === id);
    if (option) filter.toggle(option);
};

/** The «Тип блюда» section of a list's Filters Panel (recipe-filters-panel UI-016, UI-026, UI-028). */
export function categoryFilterSection(filter: ListFilter): FilterSectionConfig {
    return { id: 'categories', title: 'Тип блюда', icon: Utensils, options: filter.options, selected: filter.selected, onToggle: toggleById(filter),
        loadingText: 'Загрузка типов блюд…', emptyText: 'Типов блюд пока нет' };
}

/** The «Группы» section of «Мои рецепты» with each group's recipe count (UI-016, UI-027; issue #89 GC-04). */
export function groupFilterSection(filter: ListFilter, recipeCounts: ReadonlyMap<string, number>): FilterSectionConfig {
    return { id: 'groups', title: 'Группы', icon: Folder, options: filter.options, selected: filter.selected, onToggle: toggleById(filter),
        loadingText: 'Загрузка групп…', emptyText: 'Групп пока нет', countOf: id => recipeCounts.get(id) ?? 0 };
}
