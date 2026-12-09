import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isSafeRecipeUrl } from './recipe-state';
import { formatIngredientAmount } from './formatIngredientAmount';
import type { Category, Ingredient, RecipeIngredient, RecipeLink } from '@/types/recipes';

export function ReadError({ retry }: { retry: () => void }) {
    return <div className="space-y-3"><p role="alert" className="text-destructive">Не удалось загрузить данные. Попробуйте ещё раз.</p><Button variant="outline" onClick={retry}>Повторить</Button></div>;
}

const categoryColors: Record<string, string> = {
    breakfast: 'text-amber-800 dark:text-amber-300', lunch: 'text-orange-800 dark:text-orange-300',
    dinner: 'text-violet-800 dark:text-violet-300', 'first-course': 'text-teal-800 dark:text-teal-300',
    'main-course': 'text-rose-800 dark:text-rose-300', appetizer: 'text-lime-800 dark:text-lime-300',
    snack: 'text-sky-800 dark:text-sky-300', dessert: 'text-pink-800 dark:text-pink-300', drink: 'text-indigo-800 dark:text-indigo-300'
};
export function RecipeChips({ items, categories = false, onRemove, disabled = false }: {
    items: (Category | Ingredient)[]; categories?: boolean; onRemove?: (id: string) => void; disabled?: boolean;
}) {
    return <div className="flex flex-wrap gap-2">{items.map(item => <span key={item.id} className={`group inline-flex max-w-full items-center gap-1 rounded-full border border-current px-3 py-1 text-sm ${categories ? categoryColors[item.id] ?? 'text-primary' : 'text-primary'}`}>
        <span className="break-words">{item.name}</span>{onRemove && <button type="button" disabled={disabled} className={`inline-flex min-h-8 min-w-8 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring ${categories ? '' : 'text-foreground hover:text-destructive [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100'}`} aria-label={`Удалить ${item.name}`} onClick={() => onRemove(item.id)}><X className="size-4" aria-hidden="true" /></button>}
    </span>)}</div>;
}
export function RecipeLinks({ links }: { links: RecipeLink[] }) {
    return <div className="flex flex-wrap gap-x-4">{links.map((link, index) => isSafeRecipeUrl(link.url) && <a key={index} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center text-sm/5 break-all text-foreground underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">{link.label || link.url}</a>)}</div>;
}
export function CategoryPills({ categories, id }: { categories: Category[]; id?: string }) {
    return <ul id={id} role="list" className="flex flex-wrap gap-2">
        {categories.map(category => <li key={category.id}
            className="max-w-full rounded-full bg-background px-3 py-1.5 text-[13px]/4 font-medium wrap-anywhere text-muted-foreground">{category.name}</li>)}
    </ul>;
}
function AmountText({ value }: { value: string }) {
    return <span title={value} className="max-w-[50%] truncate text-right text-muted-foreground">{value}</span>;
}
export function IngredientRows({ ingredients }: { ingredients: RecipeIngredient[] }) {
    return <ul role="list" className="flex flex-col gap-2">
        {ingredients.map(ingredient => <li key={ingredient.id} className="flex gap-2 pl-3 text-sm/5">
            <span aria-hidden="true" className="flex h-5 w-[5px] shrink-0 items-center"><span className="size-[5px] rounded-full bg-muted-foreground" /></span>
            <span className="min-w-0 flex-1 wrap-anywhere">{ingredient.name}</span>
            <AmountText value={formatIngredientAmount(ingredient.quantity, ingredient.unit)} />
        </li>)}
    </ul>;
}
