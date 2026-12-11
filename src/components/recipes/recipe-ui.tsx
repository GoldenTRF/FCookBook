import { Button } from '@/components/ui/button';
import { isSafeRecipeUrl } from './recipe-state';
import { formatIngredientAmount } from './formatIngredientAmount';
import type { RecipeIngredient, RecipeLink } from '@/types/recipes';

export function ReadError({ retry }: { retry: () => void }) {
    return <div className="space-y-3"><p role="alert" className="text-destructive">Не удалось загрузить данные. Попробуйте ещё раз.</p><Button variant="outline" onClick={retry}>Повторить</Button></div>;
}

export function RecipeLinks({ links }: { links: RecipeLink[] }) {
    return <div className="flex flex-wrap gap-x-4">{links.map((link, index) => isSafeRecipeUrl(link.url) && <a key={index} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center text-sm/5 break-all text-foreground underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">{link.label || link.url}</a>)}</div>;
}
/** Category or group names as a wrapping list of pills (dish-detail-v2 UI-008, recipe-groups UI-062). */
export function NamePills({ items, id }: { items: { id: string; name: string }[]; id?: string }) {
    return <ul id={id} role="list" className="flex flex-wrap gap-2">
        {items.map(item => <li key={item.id}
            className="max-w-full rounded-full bg-background px-3 py-1.5 text-[13px]/4 font-medium wrap-anywhere text-muted-foreground">{item.name}</li>)}
    </ul>;
}
// A fixed 49px right-aligned value column; text wider than the column is cut and kept in `title`
// (dish-detail-v3-ingredient-columns UI-020, UI-021, UI-024, UI-025).
function ValueColumn({ slot, value }: { slot: 'ingredient-quantity' | 'ingredient-unit'; value: string }) {
    return <span data-slot={slot} title={value || undefined} className="w-[49px] shrink-0 truncate text-right">{value}</span>;
}
export function IngredientRows({ ingredients }: { ingredients: RecipeIngredient[] }) {
    return <ul role="list" className="flex flex-col gap-2">
        {ingredients.map(ingredient => <li key={ingredient.id} className="flex gap-2 pl-3 text-sm/5">
            <span aria-hidden="true" className="flex h-5 w-[5px] shrink-0 items-center"><span className="size-[5px] rounded-full bg-muted-foreground" /></span>
            <span className="min-w-0 flex-1 wrap-anywhere">{ingredient.name}</span>{' '}
            {/* The spaces between the flex items are not rendered; they keep the row text as separate words (UI-028). */}
            <span className="flex shrink-0 gap-1 text-muted-foreground">
                <ValueColumn slot="ingredient-quantity" value={formatIngredientAmount(ingredient.quantity, '')} />{' '}
                <ValueColumn slot="ingredient-unit" value={ingredient.unit} />
            </span>
        </li>)}
    </ul>;
}
