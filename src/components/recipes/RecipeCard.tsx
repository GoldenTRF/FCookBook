import type { MouseEventHandler } from 'react';
import { Link } from 'react-router';
import placeholderPhoto from '@/assets/recipe-placeholder.jpg';
import type { RecipeListItem } from '@/types/recipes';

export function RecipeCard({ recipe, onClick }: { recipe: RecipeListItem; onClick: MouseEventHandler<HTMLAnchorElement> }) {
    const titleId = `recipe-card-${recipe.id}-title`;
    const categoryListId = recipe.categories.length ? `recipe-card-${recipe.id}-categories` : undefined;

    return <Link to={`/recipes/${recipe.id}`} onClick={onClick} aria-labelledby={titleId} aria-describedby={categoryListId}
        className="group block min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground hover:border-primary hover:shadow-sm focus-visible:border-primary focus-visible:shadow-sm">
        <div aria-hidden="true" className="relative h-[214px] bg-muted">
            <img src={placeholderPhoto} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
            <div className="absolute inset-0 grid place-items-center bg-black/70 text-white">
                <span className="rounded-md border border-current px-3 py-1.5 text-sm font-medium">Placeholder</span>
            </div>
        </div>
        <div className="flex flex-col gap-3 p-4">
            {categoryListId && <ul id={categoryListId} role="list" className="flex flex-wrap gap-2">
                {recipe.categories.map(category => <li key={category.id}
                    className="max-w-full rounded-full bg-background px-3 py-1.5 text-[13px]/4 font-medium wrap-anywhere text-muted-foreground">{category.name}</li>)}
            </ul>}
            <h2 id={titleId} className="text-[22px]/[27px] font-bold wrap-anywhere transition-colors group-focus-visible:text-primary">{recipe.title}</h2>
        </div>
    </Link>;
}
