import type { Category, RecipeListItem } from '@/types/recipes';
import { CardCategories, CardMeta, CardPhoto, HiddenBadge, cardBodyClass, cardTitleClass } from './recipe-card-parts';

export interface RecipeCardPreviewProps {
    /** A local object URL of the chosen photo, or null for the placeholder. */
    photoUrl: string | null;
    /** '' hides the title row. */
    title: string;
    facts: Pick<RecipeListItem, 'cooking_time_minutes' | 'servings' | 'ingredient_count' | 'difficulty'>;
    categories: Category[];
    /** Shows «Скрыт» over the photo (create-recipe-wizard-edit UI-016); the create preview leaves it out. */
    hidden?: boolean;
}

/**
 * The card as a static preview (create-recipe-wizard UI-060): the same look without the link, ♥, ⋯, reactions and
 * «Скрыт» (unless `hidden`); nothing in it is focusable. Empty values (title, time, ingredients, dish types) are left out.
 */
export function RecipeCardPreview({ photoUrl, title, facts, categories, hidden = false }: RecipeCardPreviewProps) {
    return <div data-slot="recipe-card" className="@container min-w-0 overflow-hidden rounded-[8px] bg-card text-card-foreground">
        <div className="relative">
            <CardPhoto url={photoUrl} />
            {hidden && <HiddenBadge />}
        </div>
        <div data-slot="recipe-card-body" className={cardBodyClass}>
            {title !== '' && <p className={cardTitleClass}>{title}</p>}
            <CardMeta facts={facts} hideEmptyTime />
            {categories.length > 0 && <CardCategories categories={categories} />}
        </div>
    </div>;
}
