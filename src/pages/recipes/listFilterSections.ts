import { Clock, Flame, Folder, Utensils } from 'lucide-react';
import type { FilterChoice, FilterSectionConfig } from '@/components/recipes/filters';
import type { RecipeRead } from '@/components/recipes/recipe-state';

/** The part of a list filter (useListFilter, useFixedListFilter) that a panel section needs. */
interface ListFilter { options: RecipeRead<FilterChoice[]>; selected: readonly FilterChoice[]; toggle(option: FilterChoice): void }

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

/** Options that are known up front: never loading, failed or empty (recipe-filters-difficulty-time UI-005). */
export interface FixedOptions extends RecipeRead<FilterChoice[]> { value: FilterChoice[] }
const fixedOptions = (value: FilterChoice[]): FixedOptions => ({ loading: false, error: false, settled: true, value, retry: () => undefined });

/** «Сложность» options in level order; the id is the recipe's difficulty (UI-003). */
export const difficultyOptions = fixedOptions([{ id: 'easy', name: 'Легко' }, { id: 'medium', name: 'Средне' }, { id: 'hard', name: 'Сложно' }]);

// UI-004: each range includes its upper bound in minutes.
const cookingTimeRanges = [
    { id: 'up-to-15', name: 'До 15 мин', max: 15 }, { id: '15-30', name: '15–30 мин', max: 30 }, { id: '30-60', name: '30–60 мин', max: 60 },
    { id: '60-120', name: '1–2 ч', max: 120 }, { id: 'over-120', name: 'Больше 2 ч', max: Infinity }
];
export const cookingTimeOptions = fixedOptions(cookingTimeRanges.map(({ id, name }) => ({ id, name })));
/** The «Время приготовления» option of a cooking time; none without a time (UI-004). */
export function cookingTimeRangeIds(minutes: number | null): string[] {
    const range = minutes === null ? undefined : cookingTimeRanges.find(({ max }) => minutes <= max);
    return range ? [range.id] : [];
}

// Fixed options never show the loading or empty texts.
/** The «Сложность» section (recipe-filters-difficulty-time UI-002, UI-003). */
export function difficultyFilterSection(filter: ListFilter): FilterSectionConfig {
    return { id: 'difficulty', title: 'Сложность', icon: Flame, options: filter.options, selected: filter.selected, onToggle: toggleById(filter),
        loadingText: '', emptyText: '' };
}
/** The «Время приготовления» section (UI-002, UI-004). */
export function cookingTimeFilterSection(filter: ListFilter): FilterSectionConfig {
    return { id: 'cooking-time', title: 'Время приготовления', icon: Clock, options: filter.options, selected: filter.selected, onToggle: toggleById(filter),
        loadingText: '', emptyText: '' };
}
