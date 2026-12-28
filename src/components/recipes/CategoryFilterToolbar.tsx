import type { RecipeRead } from './recipe-state';
import { CategoryFilterSelect } from './RecipePickers';
import type { Category } from '@/types/recipes';

/**
 * A list toolbar with only the «Тип блюда» filter: full width below 640px, a quarter of the list from 640px (groups-page
 * UI-051, favourites-page UI-011).
 */
export function CategoryFilterToolbar({ categories, selected, onToggle }: {
    categories: RecipeRead<Category[]>; selected: Category[]; onToggle: (category: Category) => void;
}) {
    return <div className="flex flex-col gap-4 sm:flex-row">
        <div className="w-full sm:w-1/4">
            <CategoryFilterSelect categories={categories} selected={selected} onToggle={onToggle} />
        </div>
    </div>;
}
