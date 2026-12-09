import { useRecipeRead, navigateRecipeOptions } from './recipe-state';
import { useId } from 'react';
import { DropdownMenu as DropdownMenuPrimitive, Popover } from 'radix-ui';
import { ChevronDown } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { RECIPE_UNITS } from '@/lib/recipe-rules';
import { recipeService } from '@/services/recipes';
import type { Category } from '@/types/recipes';
import { ReadError } from './recipe-ui';

// Trigger states (create-dish-v2-v2 UI-034, UI-035): token borders, a 1px ring border instead of the global outline on
// keyboard focus, and the active border while the menu is open.
const triggerClass = 'flex min-h-11 items-center rounded-[5px] border border-field-border bg-card px-4 py-[11px] text-xs font-medium text-muted-foreground transition-colors outline-none hover:border-field-border-hover focus-visible:border-ring focus-visible:text-foreground data-[state=open]:border-field-border-active disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive';
const menuClass = 'rounded-[5px] border bg-popover px-0.5 py-1 text-popover-foreground shadow-xl';
const optionClass = 'flex min-h-11 w-full items-center rounded-[5px] text-sm/5 text-muted-foreground hover:bg-background hover:text-foreground focus-visible:bg-background focus-visible:text-foreground';

/** Category multiselect (UI-011, UI-012): a full-width trigger with the selected count and a menu that stays open while toggling. */
export function CategorySelect({ selected, onToggle, error, errorId }: {
    selected: Category[]; onToggle: (value: Category) => void; error?: string; errorId: string;
}) {
    return <Popover.Root>
        {/* aria-required is not allowed on a button (ARIA 1.2), so the required state is part of the description. */}
        <span id="recipe-categories-required" className="sr-only">Обязательное поле</span>
        <Popover.Trigger aria-label={`Категория, выбрано: ${selected.length}`} aria-invalid={Boolean(error)}
            aria-describedby={error ? `recipe-categories-required ${errorId}` : 'recipe-categories-required'} className={cn(triggerClass, 'w-full justify-between gap-3 hover:bg-background')}>
            <span>Категория</span><span>{selected.length}</span>
        </Popover.Trigger>
        <Popover.Portal><Popover.Content align="start" sideOffset={4} className={cn(menuClass, 'z-50 w-(--radix-popover-trigger-width)')}>
            <CategoryOptions selected={selected} onToggle={onToggle} />
        </Popover.Content></Popover.Portal>
    </Popover.Root>;
}
function CategoryOptions({ selected, onToggle }: { selected: Category[]; onToggle: (value: Category) => void }) {
    const data = useRecipeRead(recipeService.listCategories);
    if (data.loading) return <p role="status" className="px-3 py-2 text-sm">Загрузка категорий…</p>;
    if (data.error) return <div className="p-3"><ReadError retry={data.retry} /></div>;
    return <div onKeyDown={navigateRecipeOptions} role="listbox" aria-label="Категории" aria-multiselectable="true" className="max-h-72 overflow-y-auto">
        {data.value?.map((category, index) => {
            const active = selected.some(item => item.id === category.id);
            // Options load after the menu opens, so the first option takes focus once it exists (keyboard opening).
            return <button type="button" role="option" aria-selected={active} key={category.id} onClick={() => onToggle(category)} autoFocus={index === 0}
                className={cn(optionClass, 'gap-2 px-[13px] py-2 text-left', active && 'text-foreground')}>
                <span aria-hidden="true" className={cn('flex size-3.5 shrink-0 items-center justify-center rounded-full border',
                    active ? 'border-primary bg-primary' : 'border-current')}>{active && <span className="size-1.5 rounded-full bg-primary-foreground" />}</span>
                {category.name}
            </button>;
        })}
    </div>;
}

/** Unit dropdown (UI-015): the offered units plus a stored unit outside the list, shown and kept as stored. */
export function UnitSelect({ value, stored, onChange, label }: { value: string; stored?: string; onChange: (value: string) => void; label: string }) {
    const units: string[] = [...RECIPE_UNITS];
    if (stored && !units.includes(stored)) units.push(stored);
    // The accessible name stays "Единица измерения N" (UI-014); the current unit is announced as the description.
    const valueId = useId();
    return <DropdownMenu>
        <DropdownMenuTrigger aria-label={label} aria-describedby={valueId} className={cn(triggerClass, 'group w-[65px] shrink-0 justify-between gap-1 sm:w-[98px]')}>
            <span id={valueId} className="truncate">{value}</span>
            <ChevronDown aria-hidden="true" className="-mx-1 size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className={cn(menuClass, 'min-w-0 ring-0')}>
            <DropdownMenuPrimitive.RadioGroup value={value} onValueChange={onChange}>
                {units.map(unit => <DropdownMenuPrimitive.RadioItem key={unit} value={unit}
                    className={cn(optionClass, 'cursor-default justify-center px-2 select-none data-[highlighted]:bg-background data-[highlighted]:text-foreground data-[state=checked]:text-primary')}>
                    {unit}
                </DropdownMenuPrimitive.RadioItem>)}
            </DropdownMenuPrimitive.RadioGroup>
        </DropdownMenuContent>
    </DropdownMenu>;
}
