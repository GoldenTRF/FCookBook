import { useId, useState } from 'react';
import type { KeyboardEvent, Ref } from 'react';
import { cn } from '@/lib/utils';
import type { RecipeIngredient, RecipeIngredientGroup } from '@/types/recipes';
import { recipeIngredientAmount } from './recipe-ingredient-amount';
import { EmptyNote, RoundCheck, SectionHeading } from './recipe-page-parts';
import { ServingsStepper } from './ServingsStepper';
import { useStoredChecks } from './useStoredChecks';

interface RecipeIngredientsProps {
    recipeId: string;
    ingredients: RecipeIngredient[];
    groups: RecipeIngredientGroup[];
    servings: number;
    headingRef?: Ref<HTMLHeadingElement>;
    panelRef?: Ref<HTMLElement>;
    className?: string;
}

interface Row { ingredient: RecipeIngredient; index: number }
interface Group { id: string; name: string; rows: Row[] }

// Rows by stored group order, each group in its stored row order (UI-027). Ungrouped ingredients come first, as one list
// without a subheading, like an unnamed group.
function groupRows(ingredients: RecipeIngredient[], groups: RecipeIngredientGroup[]): Group[] {
    const rows = ingredients.map((ingredient, index) => ({ ingredient, index }));
    const known = new Set(groups.map(group => group.id));
    const ungrouped = rows.filter(({ ingredient }) => ingredient.group_id === null || !known.has(ingredient.group_id));
    return [{ id: '', name: '', rows: ungrouped },
        ...groups.map(group => ({ ...group, rows: rows.filter(({ ingredient }) => ingredient.group_id === group.id) }))]
        .filter(group => group.rows.length > 0);
}

function counterText(checked: number, total: number) {
    return checked === total ? { text: `Всё отмечено · ${total} из ${total}`, done: true } : { text: `Отмечено ${checked} из ${total}`, done: false };
}

/**
 * The «Ингредиенты» panel of the recipe page (recipe-page-0-5-0 UI-020..UI-032): heading with counter, servings, then the
 * groups of checkable rows. Checks are kept per device (UI-042); the chosen servings are page state only (UI-024).
 */
export function RecipeIngredients({ recipeId, ingredients, groups, servings, headingRef, panelRef, className }: RecipeIngredientsProps) {
    const headingId = useId();
    const [chosen, setChosen] = useState({ servings, value: servings });
    // A save that changes the recipe's servings starts the stepper again from them.
    if (chosen.servings !== servings) setChosen({ servings, value: servings });
    const value = chosen.servings === servings ? chosen.value : servings;
    // Everything a row shows except the scaled amount; servings never reset the checks (UI-042).
    const checks = useStoredChecks(`fcookbook:recipe-ingredients:${recipeId}`, { groups, ingredients: ingredients.map(item => [item.name, item.quantity,
        item.unit, item.note, item.is_optional, item.is_to_taste, item.group_id]) });
    const total = ingredients.length;
    return <section ref={panelRef} id="ingredients" aria-labelledby={headingId} className={cn('flex flex-col rounded-[12px] bg-sidebar p-4 lg:p-6', className)}>
        <SectionHeading id={headingId} headingRef={headingRef}
            counter={total > 0 ? counterText(ingredients.filter((_, index) => checks.checked.has(index)).length, total) : undefined}>Ингредиенты</SectionHeading>
        {total === 0 ? <div className="mt-4"><EmptyNote>Ингредиенты не добавлены</EmptyNote></div> : <>
            <div className="mt-4"><ServingsStepper value={value} servings={servings} onChange={next => setChosen({ servings, value: next })} /></div>
            <div className="mt-6 flex flex-col gap-2">
                {groupRows(ingredients, groups).map(group => <div key={group.id} className="flex flex-col gap-1">
                    {group.name && <h3 className="text-sm font-semibold text-foreground wrap-anywhere">{group.name}</h3>}
                    <ul role="list" className="flex flex-col">
                        {group.rows.map(({ ingredient, index }) => <li key={index}>
                            <IngredientRow ingredient={ingredient} checked={checks.checked.has(index)} onToggle={() => checks.toggle(index)}
                                amount={recipeIngredientAmount(ingredient, value, servings)} />
                        </li>)}
                    </ul>
                </div>)}
            </div>
        </>}
    </section>;
}

interface IngredientRowProps {
    ingredient: RecipeIngredient;
    checked: boolean;
    amount: ReturnType<typeof recipeIngredientAmount>;
    onToggle: () => void;
}
/** One checkable row (UI-028..UI-031): the whole row is the checkbox, named by the ingredient name. */
function IngredientRow({ ingredient, checked, amount, onToggle }: IngredientRowProps) {
    const nameId = useId();
    const amountId = useId();
    const noteId = useId();
    const optionalId = useId();
    // The name alone names the checkbox (UI-030); the chip, the amount and the note describe it.
    const describedBy = [ingredient.is_optional && optionalId, amount && amountId, ingredient.note && noteId].filter(Boolean).join(' ') || undefined;
    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) onToggle();
    }
    return <div role="checkbox" aria-checked={checked} tabIndex={0} aria-labelledby={nameId} aria-describedby={describedBy}
        onClick={onToggle} onKeyDown={onKeyDown}
        className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[8px] px-2 py-2.5 outline-none select-none hover:bg-sidebar-hover active:bg-accent-pressed focus-visible:ring-2 focus-visible:ring-ring lg:min-h-10 lg:py-2.5">
        <span className="flex h-6 items-center lg:h-5"><RoundCheck checked={checked} size="sm" /></span>
        <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex flex-wrap items-center gap-x-2">
                <span id={nameId} className={cn('text-base wrap-anywhere lg:text-sm', checked ? 'text-muted-foreground line-through' : 'text-foreground')}>{ingredient.name}</span>
                {ingredient.is_optional && <span id={optionalId} className="inline-flex h-5 items-center rounded-(--radius-control) bg-muted px-1.5 text-xs font-medium text-muted-foreground">необязательно</span>}
            </span>
            {ingredient.note && <span id={noteId} className="text-xs text-muted-foreground wrap-anywhere">{ingredient.note}</span>}
        </span>
        {amount && <span id={amountId} data-slot="ingredient-amount" className={cn('shrink-0 text-right text-base lg:text-sm',
                amount.emphasis ? 'font-semibold' : 'font-normal', amount.emphasis && !checked ? 'text-foreground' : 'text-muted-foreground')}>{amount.text}</span>}
    </div>;
}
