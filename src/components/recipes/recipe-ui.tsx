import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isSafeRecipeUrl } from './recipe-state';
import type { Category, Ingredient, RecipeLink } from '@/types/recipes';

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
    return <div className="flex flex-wrap gap-2">{links.map((link, index) => isSafeRecipeUrl(link.url) && <a key={index} href={link.url} target="_blank" rel="noopener noreferrer" className="max-w-full break-all rounded-lg border border-accent px-3 py-2 text-accent hover:bg-accent/10 focus-visible:bg-accent/10">{link.label || link.url}</a>)}</div>;
}
