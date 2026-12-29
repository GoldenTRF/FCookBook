import { useRecipeRead, navigateRecipeOptions } from './recipe-state';
import type { RecipeRead } from './recipe-state';
import { useId } from 'react';
import { DropdownMenu as DropdownMenuPrimitive, Popover } from 'radix-ui';
import { ChevronDown, Folder, Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { RECIPE_GROUP_RECIPE_LIMIT, isRecipeGroupFull } from '@/lib/recipe-group-rules';
import { RECIPE_UNITS } from '@/lib/recipe-rules';
import { recipeService } from '@/services/recipes';
import type { Category, RecipeGroup, RecipeGroupSummary } from '@/types/recipes';
import { formatRecipeCount } from './formatRecipeCount';
import { ReadError } from './recipe-ui';

// Trigger states (create-dish-v2-v2 UI-034, UI-035; colours per issue #128): --input at rest, --muted-foreground on hover,
// a 1px ring border instead of the global outline on keyboard focus and while the menu is open.
const triggerClass = 'flex min-h-11 items-center rounded-[5px] border border-input bg-card px-4 py-[11px] text-xs font-medium text-muted-foreground transition-colors outline-none hover:border-muted-foreground focus-visible:border-ring focus-visible:text-foreground data-[state=open]:border-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive';
const menuClass = 'rounded-[5px] border bg-popover px-0.5 py-1 text-popover-foreground shadow-xl';
// Options draw no focus ring: the fill and text highlight is the indicator for pointer and keyboard (ADR 0017). `outline-hidden`
// keeps a transparent outline that forced-colors mode still shows, as in the shadcn menu items.
const optionBaseClass = 'flex min-h-11 w-full items-center rounded-[5px] text-sm/5 text-muted-foreground outline-hidden focus-visible:bg-background focus-visible:text-foreground';
const optionHoverClass = 'hover:bg-background hover:text-foreground';
const optionClass = cn(optionBaseClass, optionHoverClass);

interface NamedOption { id: string; name: string }
interface MultiSelectProps<T extends NamedOption> {
    /** Visible trigger text; the accessible name is "<label>, выбрано: N". */
    label: string; listLabel: string; selected: readonly NamedOption[]; onToggle: (value: T) => void;
    /** A read run each time the menu opens, or a read the caller already holds (my-recipes-groups-filter UI-008). */
    source: (() => Promise<T[]>) | RecipeRead<T[]>;
    loadingText: string; emptyText?: string; invalid?: boolean; describedBy?: string;
    /** Decorative icon before the label (my-recipes-groups-filter UI-006). */
    icon?: LucideIcon;
    /** Recipe count shown at the right end of each option (issue #89 GC-01, GC-02); options without it show none. */
    countOf?: (option: T) => number;
    /** A counter at the right end of each option that is part of its name, e.g. «12/50» (recipe-groups-dialog UI-041). */
    counterOf?: (option: T) => string;
    /** Shown but not selectable: aria-disabled, dimmed, no hover; the arrow keys still reach it (recipe-groups-dialog UI-042). */
    isDisabled?: (option: T) => boolean;
}
type MultiSelectOptionsProps<T extends NamedOption> = Omit<MultiSelectProps<T>, 'label' | 'invalid' | 'describedBy' | 'icon' | 'source'>;

/**
 * Category multiselect (UI-011, UI-012): a full-width trigger with the selected count and a menu that stays open while
 * toggling; the tag icon is an owner decision of issue #93 (AC-7).
 */
export function CategorySelect({ selected, onToggle, error, errorId }: {
    selected: Category[]; onToggle: (value: Category) => void; error?: string; errorId: string;
}) {
    return <>
        {/* aria-required is not allowed on a button (ARIA 1.2), so the required state is part of the description. */}
        <span id="recipe-categories-required" className="sr-only">Обязательное поле</span>
        <MultiSelect label="Тип блюда" listLabel="Типы блюд" icon={Utensils} selected={selected} onToggle={onToggle} source={recipeService.listCategories}
            loadingText="Загрузка типов блюд…" invalid={Boolean(error)}
            describedBy={error ? `recipe-categories-required ${errorId}` : 'recipe-categories-required'} />
    </>;
}
/**
 * Optional group multiselect of the recipe form (recipe-groups UI-055 to UI-057): the category trigger and menu with the
 * folder icon, without required or error state. It reads the groups with their stored recipe counts each time the menu
 * opens (issue #89 GC-03) and shows them as «N/50»; a full group that is neither in the stored recipe nor selected in
 * the form is disabled, so a selection can always be undone (recipe-groups-dialog UI-041, UI-042). The form keeps plain groups, so a toggle passes the group without its count.
 */
export function GroupSelect({ selected, storedIds, onToggle }: {
    selected: RecipeGroup[]; storedIds: readonly string[]; onToggle: (value: RecipeGroup) => void;
}) {
    // The form points to the «Группы» pages, where groups are managed (groups-page UI-062).
    return <MultiSelect<RecipeGroupSummary> label="Группы" listLabel="Группы" icon={Folder} selected={selected}
        onToggle={({ id, name }) => onToggle({ id, name })} source={recipeService.listGroupSummaries}
        counterOf={group => `${group.recipe_count}/${RECIPE_GROUP_RECIPE_LIMIT}`}
        isDisabled={group => isRecipeGroupFull(group.recipe_count,
            storedIds.includes(group.id) || selected.some(item => item.id === group.id))}
        loadingText="Загрузка групп…" emptyText="Групп пока нет. Создайте их в разделе «Группы»." />;
}
/**
 * Group filter of My Recipes (my-recipes-groups-filter UI-007 to UI-009): the form's group menu over the group read the
 * page holds, with the recipe counts the page computes from its listing (issue #89 GC-04).
 */
export function GroupFilterSelect({ selected, onToggle, groups, recipeCounts }: {
    selected: RecipeGroup[]; onToggle: (value: RecipeGroup) => void; groups: RecipeRead<RecipeGroup[]>; recipeCounts: ReadonlyMap<string, number>;
}) {
    return <MultiSelect label="Группы" listLabel="Группы" icon={Folder} selected={selected} onToggle={onToggle} source={groups}
        countOf={group => recipeCounts.get(group.id) ?? 0} loadingText="Загрузка групп…" emptyText="Групп пока нет" />;
}
/** Category filter of the recipe lists (issue #93 AC-1): the form's category menu over the category read the page holds. */
export function CategoryFilterSelect({ selected, onToggle, categories }: {
    selected: Category[]; onToggle: (value: Category) => void; categories: RecipeRead<Category[]>;
}) {
    return <MultiSelect label="Тип блюда" listLabel="Типы блюд" icon={Utensils} selected={selected} onToggle={onToggle} source={categories}
        loadingText="Загрузка типов блюд…" />;
}
function MultiSelect<T extends NamedOption>({ label, selected, invalid, describedBy, icon: Icon, source, ...options }: MultiSelectProps<T>) {
    return <Popover.Root>
        <Popover.Trigger aria-label={`${label}, выбрано: ${selected.length}`} aria-invalid={invalid} aria-describedby={describedBy}
            className={cn(triggerClass, 'w-full justify-between gap-3 hover:bg-background')}>
            {Icon ? <span className="flex items-center gap-1"><Icon aria-hidden="true" className="size-3.5 shrink-0" /><span>{label}</span></span>
                : <span>{label}</span>}
            <span>{selected.length}</span>
        </Popover.Trigger>
        <Popover.Portal><Popover.Content align="start" sideOffset={4} className={cn(menuClass, 'z-50 w-(--radix-popover-trigger-width)')}>
            {typeof source === 'function' ? <ReadOptions read={source} selected={selected} {...options} />
                : <MultiSelectOptions data={source} selected={selected} {...options} />}
        </Popover.Content></Popover.Portal>
    </Popover.Root>;
}
function ReadOptions<T extends NamedOption>({ read, ...options }: MultiSelectOptionsProps<T> & { read: () => Promise<T[]> }) {
    return <MultiSelectOptions data={useRecipeRead(read)} {...options} />;
}
function MultiSelectOptions<T extends NamedOption>({ data, listLabel, selected, onToggle, loadingText, emptyText, countOf, counterOf, isDisabled }: MultiSelectOptionsProps<T> & { data: RecipeRead<T[]> }) {
    const countIdPrefix = useId();
    if (data.loading) return <p role="status" className="px-3 py-2 text-sm">{loadingText}</p>;
    if (data.error) return <div className="p-3"><ReadError retry={data.retry} /></div>;
    if (emptyText && data.value?.length === 0) return <p className="px-3 py-2 text-sm text-muted-foreground">{emptyText}</p>;
    return <div onKeyDown={navigateRecipeOptions} role="listbox" aria-label={listLabel} aria-multiselectable="true" className="max-h-72 overflow-y-auto">
        {data.value?.map((option, index) => {
            const active = selected.some(item => item.id === option.id);
            const count = countOf?.(option);
            const countId = `${countIdPrefix}-${index}`;
            const counter = counterOf?.(option);
            const disabled = isDisabled?.(option) ?? false;
            // Options load after the menu opens, so the first option takes focus once it exists (keyboard opening).
            return <button type="button" role="option" aria-selected={active} aria-describedby={count === undefined ? undefined : countId} key={option.id}
                aria-label={counter === undefined ? undefined : `${option.name} ${counter}`} aria-disabled={disabled || undefined}
                onClick={() => { if (!disabled) onToggle(option); }} autoFocus={index === 0}
                className={cn(optionBaseClass, 'gap-2 px-[13px] py-2 text-left wrap-anywhere', disabled ? 'cursor-default opacity-50' : optionHoverClass, active && 'text-foreground')}>
                <span aria-hidden="true" className={cn('flex size-3.5 shrink-0 items-center justify-center rounded-full border',
                    active ? 'border-primary bg-primary' : 'border-current')}>{active && <span className="size-1.5 rounded-full bg-primary-foreground" />}</span>
                {option.name}
                {/* GC-01, GC-02: the name stays the accessible name; the count is announced as the description in words. */}
                {count !== undefined && <><span id={countId} hidden>{formatRecipeCount(count)}</span>
                    <span aria-hidden="true" className="ml-auto shrink-0 text-xs font-medium text-muted-foreground">{count}</span></>}
                {counter !== undefined && <span className="ml-auto shrink-0 text-xs whitespace-nowrap text-muted-foreground">{counter}</span>}
            </button>;
        })}
    </div>;
}

/** Unit dropdown (UI-015): the offered units plus a stored unit outside the list, shown and kept as stored. */
export function UnitSelect({ value, stored, onChange, label }: { value: string; stored?: string; onChange: (value: string) => void; label: string }) {
    const units: string[] = [...RECIPE_UNITS];
    if (stored && !units.includes(stored)) units.push(stored);
    // The accessible name stays "Единица измерения N" (UI-014); the current unit is announced as the description.
    // Below 640px the trigger is 66px with 12px side padding so every offered unit fits untruncated (create-dish-v2-v6 UI-075).
    const valueId = useId();
    return <DropdownMenu>
        <DropdownMenuTrigger aria-label={label} aria-describedby={valueId} className={cn(triggerClass, 'group w-[66px] shrink-0 justify-between gap-1 px-3 sm:w-[98px] sm:px-4')}>
            <span id={valueId} className="truncate">{value}</span>
            <ChevronDown aria-hidden="true" className="-mx-1 size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className={cn(menuClass, 'min-w-0 ring-0')}>
            <DropdownMenuPrimitive.RadioGroup value={value} onValueChange={onChange}>
                {/* The selected unit has the --primary text (issue #128 supersedes the #85 colour) and the darker --primary-hover text while
                    hovered or highlighted, for 4.5:1 on the --background hover fill (stacked variants outrank the plain hover text). */}
                {units.map(unit => <DropdownMenuPrimitive.RadioItem key={unit} value={unit}
                    className={cn(optionClass, 'cursor-default justify-center px-2 select-none data-[highlighted]:bg-background data-[highlighted]:text-foreground data-[state=checked]:text-primary data-[state=checked]:data-[highlighted]:text-primary-hover data-[state=checked]:hover:text-primary-hover')}>
                    {unit}
                </DropdownMenuPrimitive.RadioItem>)}
            </DropdownMenuPrimitive.RadioGroup>
        </DropdownMenuContent>
    </DropdownMenu>;
}
