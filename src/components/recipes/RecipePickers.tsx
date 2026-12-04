import { useRecipeRead, navigateRecipeOptions } from './recipe-state';
import { useEffect, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { recipeService } from '@/services/recipes';
import { ingredientNameSchema, utf8ByteLength } from '@/lib/recipe-rules';
import type { Category, Ingredient } from '@/types/recipes';
import { ReadError } from './recipe-ui';

const popupClass = 'z-50 w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl';
export function CategoryPicker({ selected, onSelect, disabled }: { selected: Category[]; onSelect: (value: Category) => void; disabled: boolean }) {
    const [open, setOpen] = useState(false);
    return <Popover.Root open={open} onOpenChange={setOpen}><Popover.Trigger asChild><Button type="button" variant="outline" disabled={disabled}>Добавить категорию</Button></Popover.Trigger>
        <Popover.Portal><Popover.Content className={popupClass} align="start" sideOffset={6}><CategoryOptions selected={selected} onSelect={value => { onSelect(value); setOpen(false); }} /><Popover.Arrow className="fill-popover" /></Popover.Content></Popover.Portal>
    </Popover.Root>;
}
function CategoryOptions({ selected, onSelect }: { selected: Category[]; onSelect: (value: Category) => void }) {
    const data = useRecipeRead(recipeService.listCategories);
    if (data.loading) return <p role="status">Загрузка категорий…</p>;
    if (data.error) return <ReadError retry={data.retry} />;
    return <div onKeyDown={navigateRecipeOptions} role="listbox" aria-label="Категории" aria-multiselectable="true" className="max-h-72 overflow-y-auto">{data.value?.map(category => <button type="button" role="option" aria-selected={selected.some(item => item.id === category.id)} key={category.id} className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left hover:bg-muted focus-visible:bg-muted" onClick={() => onSelect(category)}>{category.name}{selected.some(item => item.id === category.id) && <Check aria-hidden="true" className="size-4" />}</button>)}</div>;
}
export function IngredientPicker({ selected, onSelect, disabled, onBusy }: { selected: Ingredient[]; onSelect: (value: Ingredient) => void; disabled: boolean; onBusy: (busy: boolean) => void }) {
    const [open, setOpen] = useState(false);
    return <Popover.Root open={open} onOpenChange={setOpen}><Popover.Trigger asChild><Button type="button" variant="outline" disabled={disabled}>Добавить ингредиент</Button></Popover.Trigger>
        <Popover.Portal><Popover.Content className={popupClass} align="start" sideOffset={6}><IngredientOptions selected={selected} onSelect={value => { onSelect(value); setOpen(false); }} onBusy={onBusy} /><Popover.Arrow className="fill-popover" /></Popover.Content></Popover.Portal>
    </Popover.Root>;
}
function IngredientOptions({ selected, onSelect, onBusy }: { selected: Ingredient[]; onSelect: (value: Ingredient) => void; onBusy: (busy: boolean) => void }) {
    const [query, setQuery] = useState('');
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState(false);
    const inFlight = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; onBusy(false); }; }, [onBusy]);
    const data = useRecipeRead(() => recipeService.searchIngredients(query), query);
    const normalized = query.trim().toLowerCase();
    const valid = ingredientNameSchema.safeParse(query);
    const exact = data.value?.some(item => item.name.trim().toLowerCase() === normalized);
    async function create() {
        if (inFlight.current || !valid.success) return;
        inFlight.current = true; setCreating(true); onBusy(true); setError(false);
        try { const ingredient = await recipeService.createIngredient(valid.data); if (active.current) onSelect(ingredient); }
        catch { if (active.current) setError(true); }
        finally { inFlight.current = false; if (active.current) { setCreating(false); onBusy(false); } }
    }
    return <>
        <label htmlFor="ingredient-search" className="text-sm font-medium">Поиск ингредиента</label>
        <Input id="ingredient-search" value={query} disabled={creating} onChange={event => { setQuery(event.target.value); setError(false); }} />
        <p className="text-right text-xs text-muted-foreground">{utf8ByteLength(query)} / 30 байт</p>
        {error && <p role="alert" className="text-sm text-destructive">Не удалось создать ингредиент. Попробуйте ещё раз.</p>}
        {data.loading ? <p role="status">Поиск…</p> : data.error ? <ReadError retry={data.retry} /> : <>
            <div onKeyDown={navigateRecipeOptions} role="listbox" aria-label="Ингредиенты" aria-multiselectable="true" className="max-h-60 overflow-y-auto">{data.value?.map(item => <button type="button" role="option" aria-selected={selected.some(value => value.id === item.id)} disabled={creating} key={item.id} className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left hover:bg-muted focus-visible:bg-muted" onClick={() => onSelect(item)}>{item.name}{selected.some(value => value.id === item.id) && <Check aria-hidden="true" className="size-4" />}</button>)}</div>
            {data.value?.length === 0 && <p className="text-sm text-muted-foreground">Ингредиенты не найдены</p>}
            {normalized && !valid.success && <p role="alert" className="text-sm text-destructive">Название должно содержать не более 30 байт.</p>}
            {valid.success && !exact && <Button type="button" disabled={creating} onClick={() => void create()} className="h-auto min-h-11 w-full whitespace-normal">Создать «{query.trim()}»</Button>}
        </>}
    </>;
}
