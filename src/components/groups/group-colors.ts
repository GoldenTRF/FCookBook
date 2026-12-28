import type { RecipeGroupColor } from '@/types/recipes';

/** The group colours in display order with their Russian names (docs/ui-specs/groups-page.md UI-017, UI-022). */
export const groupColorOptions: readonly { color: RecipeGroupColor; name: string }[] = [
    { color: 7, name: 'Жёлтый' }, { color: 1, name: 'Красный' }, { color: 2, name: 'Бирюзовый' }, { color: 3, name: 'Оранжевый' },
    { color: 4, name: 'Фиолетовый' }, { color: 5, name: 'Зелёный' }, { color: 6, name: 'Розовый' }, { color: 8, name: 'Синий' }
];

// Full class names so that Tailwind generates them; N is the token --group-N (UI-063).
const textClasses: Record<RecipeGroupColor, string> = {
    1: 'text-group-1', 2: 'text-group-2', 3: 'text-group-3', 4: 'text-group-4', 5: 'text-group-5', 6: 'text-group-6', 7: 'text-group-7', 8: 'text-group-8'
};
const backgroundClasses: Record<RecipeGroupColor, string> = {
    1: 'bg-group-1', 2: 'bg-group-2', 3: 'bg-group-3', 4: 'bg-group-4', 5: 'bg-group-5', 6: 'bg-group-6', 7: 'bg-group-7', 8: 'bg-group-8'
};

/** `text-group-N`: drawing in the group's colour through `currentColor` (folder glyph, UI-012). */
export const groupColorTextClass = (color: RecipeGroupColor) => textClasses[color];
/** `bg-group-N`: a filled shape in the group's colour (dots and swatches). */
export const groupColorBackgroundClass = (color: RecipeGroupColor) => backgroundClasses[color];
