import { useRef, useState, useSyncExternalStore } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { INGREDIENT_NAME_MAX_LENGTH, INGREDIENT_QUANTITY_MAX_LENGTH } from '@/lib/recipe-rules';
import { cn } from '@/lib/utils';
import { changeQuantityText, describedBy, emptyIngredient, insertQuantityText, isEmptyIngredient, nextKey } from './recipe-form-model';
import type { IngredientRowValue, RowError } from './recipe-form-model';
import { AddRowButton, CharacterCounter, fieldClass, FieldError, textFieldClass } from './recipe-field';
import { UnitSelect } from './RecipePickers';

const wideQuery = '(min-width: 40rem)';
const nameCounterId = 'recipe-ingredient-name-counter';
function subscribeToWidth(onChange: () => void) {
    if (typeof window.matchMedia !== 'function') return () => {};
    const media = window.matchMedia(wideQuery);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
}
// Placeholders cannot follow CSS breakpoints, so the name placeholder reads the `sm` media query (UI-014).
function useWideLayout() {
    return useSyncExternalStore(subscribeToWidth, () => typeof window.matchMedia === 'function' ? window.matchMedia(wideQuery).matches : true);
}

/** Ingredients block (UI-013 to UI-018): editable rows with a trailing entry row, add and remove controls. */
export function RecipeIngredientFields({ rows, onRowsChange, onRowEdited, error, rowErrors }: {
    rows: IngredientRowValue[]; onRowsChange: (rows: IngredientRowValue[]) => void; onRowEdited: (key: number) => void;
    error?: string; rowErrors: Record<number, RowError>;
}) {
    const nameInputs = useRef(new Map<number, HTMLInputElement>());
    // The row whose name counter is shown in the section label row (create-dish-v2-v3 UI-041).
    const [focusedName, setFocusedName] = useState<number | null>(null);
    const focusedRow = rows.find(row => row.key === focusedName);
    const wide = useWideLayout();
    const focusName = (key: number) => nameInputs.current.get(key)?.focus();
    function update(key: number, patch: Partial<IngredientRowValue>) {
        onRowsChange(rows.map(row => row.key === key ? { ...row, ...patch } : row));
        onRowEdited(key);
    }
    function add() {
        const last = rows.at(-1);
        if (last && isEmptyIngredient(last)) { focusName(last.key); return; }
        const key = nextKey(rows);
        flushSync(() => onRowsChange([...rows, emptyIngredient(key)]));
        focusName(key);
    }
    function remove(key: number) {
        const index = rows.findIndex(row => row.key === key);
        const remaining = rows.filter(row => row.key !== key);
        flushSync(() => onRowsChange(remaining));
        const target = remaining[index] ?? remaining[index - 1];
        if (target) focusName(target.key);
    }
    // Quantity filter (UI-045): typed text is reduced to the accepted characters with the caret kept in place;
    // pasted text is filtered before `maxLength` could cut it.
    function applyQuantity(input: HTMLInputElement, row: IngredientRowValue, { value, caret }: { value: string; caret: number }) {
        if (value !== input.value) { input.value = value; input.setSelectionRange(caret, caret); }
        if (value !== row.quantity) update(row.key, { quantity: value });
    }
    function pasteQuantity(event: ClipboardEvent<HTMLInputElement>, row: IngredientRowValue) {
        event.preventDefault();
        const input = event.currentTarget;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        applyQuantity(input, row, insertQuantityText(input.value.slice(0, start), event.clipboardData.getData('text'), input.value.slice(end)));
    }
    function addOnEnter(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        add();
    }
    // Shrinking order below 640px (create-dish-v2-v6 UI-078): the name starts from a 122px basis and only grows, the remove
    // button (44px, at least 24px) has a 1000x shrink factor, so a narrowing row takes almost all of the deficit from the
    // button (< 0.1px from the name) until it reaches 24px; then the name shrinks. Quantity and unit never shrink.
    const removable = rows.length > 1;
    return <div role="group" aria-labelledby="recipe-ingredients-label" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
            <p id="recipe-ingredients-label" className="text-sm/5 font-medium"><span>Ингредиенты</span> <span aria-hidden="true">*</span></p>
            <CharacterCounter id={nameCounterId} value={focusedRow?.name ?? ''} limit={INGREDIENT_NAME_MAX_LENGTH} shown={Boolean(focusedRow)} />
        </div>
        {error && <FieldError id="recipe-ingredients-error">{error}</FieldError>}
        <div className="flex flex-col gap-2">{rows.map((row, index) => {
            const position = index + 1;
            const rowError = rowErrors[row.key];
            const messageIds = rowError?.messages.map((_, number) => `recipe-ingredient-${row.key}-error-${number}`) ?? [];
            const messages = messageIds.length > 0 ? messageIds.join(' ') : rowError && error ? 'recipe-ingredients-error' : undefined;
            return <div key={row.key} className="flex flex-col gap-1">
                <div className={cn('flex items-center', removable ? 'gap-1 sm:gap-2' : 'gap-2')}>
                    <Input ref={element => { if (element) nameInputs.current.set(row.key, element); else nameInputs.current.delete(row.key); }}
                        aria-label={`Название ингредиента ${position}`} placeholder={wide ? 'Название ингредиента' : 'Название'} value={row.name}
                        maxLength={INGREDIENT_NAME_MAX_LENGTH} onFocus={() => setFocusedName(row.key)} onBlur={() => setFocusedName(null)}
                        onChange={event => update(row.key, { name: event.target.value })} onKeyDown={addOnEnter} aria-invalid={Boolean(rowError?.name)}
                        aria-describedby={describedBy(rowError?.name && messages, focusedName === row.key && nameCounterId)} className={cn(textFieldClass, 'min-w-0 grow basis-[122px]')} />
                    <Input aria-label={`Количество ${position}`} inputMode="decimal" value={row.quantity} maxLength={INGREDIENT_QUANTITY_MAX_LENGTH}
                        onChange={event => applyQuantity(event.currentTarget, row, changeQuantityText(row.quantity, event.currentTarget.value))}
                        onPaste={event => pasteQuantity(event, row)} onKeyDown={addOnEnter}
                        aria-invalid={Boolean(rowError?.quantity)} aria-describedby={rowError?.quantity ? messages : undefined}
                        className={cn(fieldClass, 'w-[74px] shrink-0 sm:w-[98px]')} />
                    <UnitSelect label={`Единица измерения ${position}`} value={row.unit} stored={row.stored?.unit ?? undefined}
                        onChange={unit => update(row.key, { unit })} />
                    {removable && <button type="button" onClick={() => remove(row.key)}
                        aria-label={row.name.trim() ? `Удалить ингредиент «${row.name.trim()}»` : `Удалить ингредиент ${position}`}
                        className="inline-flex h-11 w-11 min-w-6 shrink-[1000] items-center justify-center rounded-[5px] text-foreground transition-colors hover:text-destructive disabled:opacity-50 sm:shrink-0">
                        <X aria-hidden="true" className="size-2.5" strokeWidth={3} />
                    </button>}
                </div>
                {rowError?.messages.map((message, number) => <FieldError key={message} id={messageIds[number]}>{message}</FieldError>)}
            </div>;
        })}</div>
        <AddRowButton onClick={add}>Добавить ингредиент</AddRowButton>
    </div>;
}
