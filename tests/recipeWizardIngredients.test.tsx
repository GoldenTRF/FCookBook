import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IngredientRow } from '@/components/recipes/wizard/IngredientRow';
import { IngredientsStage } from '@/components/recipes/wizard/IngredientsStage';
import { useRecentUnits } from '@/components/recipes/wizard/useRecentUnits';
import type { WizardLists } from '@/components/recipes/wizard/wizard-stage-props';
import { checkWizardStage, createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardIngredientRow, WizardIngredients, WizardState } from '@/types/recipe-wizard';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-ingredients.md, #190: stage body (UI-001), Ingredient Row (UI-005…UI-017), Quick Entry
// (UI-018…UI-020) with the parser outcome (UI-040…UI-045), unit chip strip (UI-036…UI-039), stage validation (UI-055,
// UI-056) and tap zones (UI-058).

const lists: WizardLists = {
    categories: { loading: false, error: false, value: [], retry: () => {}, settled: true },
    groups: { loading: false, error: false, value: [], retry: () => {}, settled: true }
};

// No jest-dom in this repository: plain DOM assertions.
function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const row = (id: string, patch: Partial<WizardIngredientRow> = {}): WizardIngredientRow =>
    ({ id, name: '', quantity: '', unit: null, isToTaste: false, isOptional: false, note: null, ...patch });

interface HarnessProps {
    ingredients?: WizardIngredients;
    /** Show the errors of a stage check of the current state (the wizard shows the last check's errors). */
    validate?: boolean;
    onState?: (state: WizardState) => void;
}

function Harness({ ingredients = { kind: 'ungrouped', rows: [] }, validate = false, onState }: HarnessProps) {
    const [state, setState] = useState<WizardState>(() => ({ ...createInitialWizardState(), ingredients }));
    const { recentUnits, rememberUnit } = useRecentUnits();
    onState?.(state);
    return <IngredientsStage state={state} onStateChange={setState} errors={validate ? checkWizardStage(state, 'ingredients') : []}
        photo={null} onPhotoChange={() => {}} lists={lists} onFieldBlur={() => {}} recentUnits={recentUnits} onUnitUsed={rememberUnit} />;
}

function renderStage(width: number, props: HarnessProps = {}) {
    setViewport(width);
    let latest = createInitialWizardState();
    const view = render(<Harness {...props} onState={state => { latest = state; }} />);
    return { ...view, state: () => latest };
}

const firstRow = (state: WizardState) => state.ingredients.kind === 'ungrouped' ? state.ingredients.rows[0] : undefined;
const nameField = () => screen.getByRole('textbox', { name: 'Название ингредиента' });
const quantityField = () => screen.getByRole('textbox', { name: 'Количество' });
const unitTrigger = () => screen.getByRole('button', { name: 'Единица' });

describe('IngredientsStage: body', () => {
    it('UI-001: the helper line, then one tonal block; no paste button', () => {
        const { container } = renderStage(375);
        const helper = screen.getByText('Нужен хотя бы один ингредиент. Группы — по желанию.');
        expectClasses(helper, 'text-sm', 'text-muted-foreground');
        const blocks = container.querySelectorAll('[data-slot="field-group"]');
        expect(blocks).toHaveLength(1);
        expectClasses(blocks[0], 'bg-sidebar', 'p-3', 'lg:p-4', 'rounded-[calc(var(--radius)-2px)]');
        expect(helper.compareDocumentPosition(blocks[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Вставить списком/ })).toBeNull();
    });

    it('UI-001, UI-002: a new recipe has no rows; rows show in order inside the block', () => {
        const { unmount } = renderStage(375);
        expect(screen.queryByRole('textbox', { name: 'Название ингредиента' })).toBeNull();
        unmount();
        const { container } = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' }), row('b', { name: 'Соль' })] } });
        const block = container.querySelector('[data-slot="field-group"]') as HTMLElement;
        const names = within(block).getAllByRole('textbox', { name: 'Название ингредиента' }) as HTMLInputElement[];
        expect(names.map(input => input.value)).toEqual(['Мука', 'Соль']);
    });

    it('grouped state (until #191): the rows of every group show flat, without group headers', () => {
        renderStage(375, { ingredients: { kind: 'grouped', groups: [
            { id: 'g1', name: 'Тесто', rows: [row('a', { name: 'Мука' })] },
            { id: 'g2', name: 'Крем', rows: [row('b', { name: 'Сливки' })] }
        ] } });
        const names = screen.getAllByRole('textbox', { name: 'Название ингредиента' }) as HTMLInputElement[];
        expect(names.map(input => input.value)).toEqual(['Мука', 'Сливки']);
        expect(screen.queryByText('Название группы')).toBeNull();
    });
});

describe('IngredientRow', () => {
    it('UI-005, UI-006: name line, then quantity 96 · unit (fill / 140) · ⋯ 44 / 40; one line on desktop', () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        const fields = nameField().closest('[data-slot="ingredient-row-fields"]');
        expectClasses(fields, 'flex', 'flex-col', 'gap-2', 'lg:flex-row');
        expectClasses(nameField(), 'w-full', 'h-11', 'lg:h-10', 'bg-card', 'lg:flex-1');
        expectClasses(quantityField(), 'w-24', 'h-11', 'lg:h-10', 'bg-card');
        expectClasses(unitTrigger(), 'flex-1', 'lg:w-35', 'lg:flex-none', 'h-11', 'lg:h-10');
        expectClasses(screen.getByRole('button', { name: 'Действия: Мука' }), 'size-11', 'lg:size-10');
    });

    it('UI-007: no visible labels; aria-labels, placeholders, input attributes and the field ids', async () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a')] } });
        expect(document.querySelector('label')).toBeNull();
        expect(nameField().getAttribute('placeholder')).toBe('Название ингредиента');
        expect(nameField().id).toBe('wizard-ingredient:a:name');
        expect(quantityField().getAttribute('placeholder')).toBe('—');
        expect(quantityField().getAttribute('inputmode')).toBe('decimal');
        expect(quantityField().getAttribute('enterkeyhint')).toBe('next');
        expect(quantityField().id).toBe('wizard-ingredient:a:quantity');
        expect(unitTrigger()).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Действия: ингредиент' })).toBeTruthy();
        await userEvent.type(nameField(), 'Мука');
        expect(screen.getByRole('button', { name: 'Действия: Мука' })).toBeTruthy();
    });

    it('UI-008: the name is not cut at 50; empty and too long errors under the field, tied to it', async () => {
        const view = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a')] }, validate: true });
        expect(screen.getByText('Введите название ингредиента')).toBeTruthy();
        expect(nameField().getAttribute('aria-invalid')).toBe('true');
        const long = 'а'.repeat(60);
        await userEvent.type(nameField(), long);
        expect(firstRow(view.state())?.name).toBe(long);
        const message = screen.getByText('Название — не больше 50 символов (сейчас 60)');
        expectClasses(message.closest('p'), 'text-sm', 'text-destructive');
        expect(nameField().getAttribute('aria-describedby')).toBe(message.closest('p')?.id);
    });

    it('UI-009: a repeated name (trimmed, any case) shows the duplicate error on the later row only', () => {
        renderStage(375, { validate: true, ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' }), row('b', { name: ' мука ' })] } });
        const [first, second] = screen.getAllByRole('textbox', { name: 'Название ингредиента' });
        expect(first.getAttribute('aria-invalid')).toBeNull();
        expect(second.getAttribute('aria-invalid')).toBe('true');
        expect(screen.getAllByText('Такой ингредиент уже есть в списке')).toHaveLength(1);
    });

    it('UI-010: quantity is cut at 5 while typing, shown with a decimal comma; an invalid value shows the error', async () => {
        const view = renderStage(375, { validate: true, ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        await userEvent.type(quantityField(), '0.5');
        expect((quantityField() as HTMLInputElement).value).toBe('0,5');
        expect(firstRow(view.state())?.quantity).toBe('0,5');
        await userEvent.clear(quantityField());
        await userEvent.type(quantityField(), '1234567');
        expect(firstRow(view.state())?.quantity).toBe('12345');
        await userEvent.clear(quantityField());
        await userEvent.type(quantityField(), '1/2');
        expect(screen.getByText('Количество — число больше 0, до 5 символов')).toBeTruthy();
        expect(quantityField().getAttribute('aria-invalid')).toBe('true');
    });

    it('UI-011: name only, quantity with «—», unit without quantity and «по вкусу» show no error', () => {
        renderStage(375, { validate: true, ingredients: { kind: 'ungrouped', rows: [
            row('a', { name: 'Мука' }), row('b', { name: 'Соль', quantity: '2' }), row('c', { name: 'Сахар', unit: 'г' }),
            row('d', { name: 'Перец', isToTaste: true })
        ] } });
        expect(screen.getAllByRole('textbox', { name: 'Название ингредиента' })).toHaveLength(4);
        expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
    });

    it('UI-012: phone opens a sheet «Единица» with the list in order and the selection checked; «г» and «—» are saved', async () => {
        const view = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        await userEvent.click(unitTrigger());
        const sheet = screen.getByRole('dialog', { name: 'Единица' });
        const options = within(sheet).getAllByRole('option');
        expect(options.map(option => option.textContent)).toEqual(['г', 'шт.', 'ст. л.', 'ч. л.', 'мл', 'кг', 'л', 'щепотка', 'по вкусу', '—']);
        expect(within(sheet).getByRole('option', { name: '—' }).getAttribute('aria-selected')).toBe('true');
        await userEvent.click(within(sheet).getByRole('option', { name: 'г' }));
        expect(screen.queryByRole('dialog', { name: 'Единица' })).toBeNull();
        expect(firstRow(view.state())).toMatchObject({ unit: 'г', isToTaste: false });
        expect(unitTrigger().textContent).toContain('г');
        await userEvent.click(unitTrigger());
        expect(screen.getByRole('option', { name: 'г' }).getAttribute('aria-selected')).toBe('true');
        await userEvent.click(screen.getByRole('option', { name: '—' }));
        expect(firstRow(view.state())).toMatchObject({ unit: null, isToTaste: false });
    });

    it('UI-012: desktop opens the list in a popover, not a titled sheet', async () => {
        renderStage(1280, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        await userEvent.click(unitTrigger());
        expect(screen.getByRole('listbox', { name: 'Единица' })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Единица' })).toBeNull();
    });

    it('UI-013: «по вкусу» clears and disables the quantity; another unit re-enables it', async () => {
        const view = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Соль', quantity: '2', unit: 'г' })] } });
        await userEvent.click(unitTrigger());
        await userEvent.click(screen.getByRole('option', { name: 'по вкусу' }));
        expect(firstRow(view.state())).toMatchObject({ quantity: '', unit: null, isToTaste: true });
        const quantity = quantityField() as HTMLInputElement;
        expect(quantity.value).toBe('');
        expect(quantity.getAttribute('aria-disabled')).toBe('true');
        expect(quantity.readOnly).toBe(true);
        expect(quantity.tabIndex).toBe(-1);
        expectClasses(quantity, 'opacity-50');
        expect(unitTrigger().textContent).toContain('по вкусу');
        await userEvent.click(unitTrigger());
        await userEvent.click(screen.getByRole('option', { name: 'шт.' }));
        expect(firstRow(view.state())).toMatchObject({ unit: 'шт.', isToTaste: false });
        expect(quantityField().getAttribute('aria-disabled')).toBeNull();
        expect((quantityField() as HTMLInputElement).readOnly).toBe(false);
    });

    it('UI-014: a just-added row has the --sidebar-active-item highlight with a transition that reduced motion removes', () => {
        setViewport(375);
        const { rerender } = render(<IngredientRow row={row('a', { name: 'Мука' })} onChange={() => {}} errors={{}} desktop={false} justAdded />);
        const element = nameField().closest('[data-slot="ingredient-row"]');
        expectClasses(element, 'bg-sidebar-active-item', 'transition-colors', 'motion-reduce:transition-none');
        rerender(<IngredientRow row={row('a', { name: 'Мука' })} onChange={() => {}} errors={{}} desktop={false} />);
        expect(nameField().closest('[data-slot="ingredient-row"]')?.classList.contains('bg-sidebar-active-item')).toBe(false);
    });

    it('UI-015, UI-016: the second line shows only for an optional row or a note: icon, tag first, then the note', () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [
            row('a', { name: 'Мука' }), row('b', { name: 'Изюм', isOptional: true }), row('c', { name: 'Орехи', isOptional: true, note: 'грецкие' })
        ] } });
        const lines = document.querySelectorAll('[data-slot="ingredient-second-line"]');
        expect(lines).toHaveLength(2);
        expect(lines[0].querySelector('svg[aria-hidden="true"]')).not.toBeNull();
        expectClasses(lines[0].querySelector('svg'), 'size-4', 'text-icon');
        const tags = screen.getAllByText('необязательно');
        expect(tags).toHaveLength(2);
        expect(tags[0].closest('button')).toBeNull();
        expect(tags[0].hasAttribute('tabindex')).toBe(false);
        expect(within(lines[0] as HTMLElement).queryByRole('textbox', { name: 'Примечание' })).toBeNull();
        const note = within(lines[1] as HTMLElement).getByRole('textbox', { name: 'Примечание' });
        expect(tags[1].compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('UI-017: the note field with a counter, no truncation, its error, and × that removes it and focuses ⋯', async () => {
        const view = renderStage(375, { validate: true, ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука', note: '' })] } });
        const note = screen.getByRole('textbox', { name: 'Примечание' });
        expect(note.getAttribute('placeholder')).toBe('Примечание');
        expect(note.id).toBe('wizard-ingredient:a:note');
        expect(screen.getByText('0/50')).toBeTruthy();
        await userEvent.type(note, 'просеять');
        expect(screen.getByText('8/50')).toBeTruthy();
        await userEvent.type(note, 'я'.repeat(50));
        expect(firstRow(view.state())?.note).toHaveLength(58);
        expect(screen.getByText('Примечание — не больше 50 символов')).toBeTruthy();
        expect(note.getAttribute('aria-invalid')).toBe('true');
        const remove = screen.getByRole('button', { name: 'Удалить примечание' });
        expectClasses(remove, 'size-11', 'lg:size-10');
        await userEvent.click(remove);
        expect(firstRow(view.state())?.note).toBeNull();
        expect(screen.queryByRole('textbox', { name: 'Примечание' })).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Действия: Мука' }));
    });
});

const quickEntry = () => screen.getByRole('textbox', { name: 'Быстрый ввод ингредиента' });
const addButton = () => screen.getByRole('button', { name: 'Добавить ингредиент' });
const rowsOf = (state: WizardState) => state.ingredients.kind === 'ungrouped' ? state.ingredients.rows : [];
const liveRegion = () => document.querySelector('[aria-live="polite"]');

describe('Quick Entry', () => {
    afterEach(() => { vi.useRealTimers(); });

    it('UI-018, UI-058: input with aria-label, placeholder and keyboard hints, then the «+» primary icon button, gap 8', () => {
        renderStage(375);
        const input = quickEntry();
        expect(input.getAttribute('placeholder')).toBe('Например, Мука 300 г');
        expect(input.getAttribute('enterkeyhint')).toBe('done');
        expect(input.getAttribute('inputmode')).toBe('text');
        expectClasses(input, 'flex-1', 'h-11', 'lg:h-10');
        const add = addButton();
        // Visible 36 with a 44 tap zone below lg, 40 on desktop.
        expectClasses(add, 'size-9', 'lg:size-10', 'bg-primary', 'after:-inset-1', 'lg:after:inset-0');
        expectClasses(input.parentElement, 'flex', 'gap-2');
        expect(add.parentElement).toBe(input.parentElement);
        expect(screen.queryByRole('button', { name: /Вставить списком/ })).toBeNull();
    });

    it('UI-019: Enter adds the parsed row at the end, above Quick Entry; the field clears and keeps focus; the live region announces it', async () => {
        const view = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        await userEvent.type(quickEntry(), '  Манка 3 ст. л.  {Enter}');
        const rows = rowsOf(view.state());
        expect(rows.map(item => [item.name, item.quantity, item.unit])).toEqual([['Мука', '', null], ['Манка', '3', 'ст. л.']]);
        expect((quickEntry() as HTMLInputElement).value).toBe('');
        expect(document.activeElement).toBe(quickEntry());
        expect(liveRegion()?.textContent).toBe('Добавлен ингредиент: Манка, 3 ст. л.');
        const names = screen.getAllByRole('textbox', { name: 'Название ингредиента' });
        expect(names.map(input => (input as HTMLInputElement).value)).toEqual(['Мука', 'Манка']);
        expect(names[1].compareDocumentPosition(quickEntry()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('UI-019: «+» adds too; the amount part of the announcement is omitted when empty; a «:» line stays an ingredient', async () => {
        const view = renderStage(1280);
        await userEvent.type(quickEntry(), 'Соль');
        await userEvent.click(addButton());
        expect(liveRegion()?.textContent).toBe('Добавлен ингредиент: Соль');
        await userEvent.type(quickEntry(), 'Для крема:{Enter}');
        expect(rowsOf(view.state()).map(item => item.name)).toEqual(['Соль', 'Для крема:']);
    });

    it('UI-019: the same line added twice is announced twice, through the one polite region of the stage', async () => {
        renderStage(375);
        await userEvent.type(quickEntry(), 'Соль{Enter}');
        const first = liveRegion()?.firstElementChild;
        expect(first?.textContent).toBe('Добавлен ингредиент: Соль');
        await userEvent.type(quickEntry(), 'Соль{Enter}');
        const second = liveRegion()?.firstElementChild;
        expect(second?.textContent).toBe('Добавлен ингредиент: Соль');
        expect(second).not.toBe(first);
        expect(document.querySelectorAll('[aria-live="polite"], [role="status"]')).toHaveLength(1);
    });

    it('UI-019, UI-020: an empty or blank field adds nothing; «+» stays enabled; the field has the --ring focus look', async () => {
        const view = renderStage(375);
        expect(addButton().hasAttribute('disabled')).toBe(false);
        await userEvent.click(addButton());
        await userEvent.type(quickEntry(), '   {Enter}');
        await userEvent.click(addButton());
        expect(rowsOf(view.state())).toEqual([]);
        expect(liveRegion()?.textContent ?? '').toBe('');
        expectClasses(quickEntry(), 'focus-visible:ring-2', 'focus-visible:ring-ring');
    });

    it('UI-014, UI-019: the added row is highlighted for about 1.5 s', () => {
        vi.useFakeTimers();
        renderStage(375);
        fireEvent.change(quickEntry(), { target: { value: 'Мука 300 г' } });
        fireEvent.keyDown(quickEntry(), { key: 'Enter' });
        const highlighted = () => nameField().closest('[data-slot="ingredient-row"]')?.classList.contains('bg-sidebar-active-item');
        expect(highlighted()).toBe(true);
        act(() => { vi.advanceTimersByTime(1400); });
        expect(highlighted()).toBe(true);
        act(() => { vi.advanceTimersByTime(200); });
        expect(highlighted()).toBe(false);
    });
});

describe('Quick Entry: parser outcome', () => {
    async function addLine(line: string) {
        await userEvent.clear(quickEntry());
        await userEvent.type(quickEntry(), `${line}{Enter}`);
    }

    it('UI-040…UI-044: markers, formats, separators, synonyms and the name as written become name, quantity and unit', async () => {
        const view = renderStage(375);
        const lines = ['- Мука 300 г', '2) 300 г муки', 'Яйцо — 2 шт', 'Сахар, 300г', '2 яйца', 'Соль по вкусу', 'щепотка соли',
            'Масло 1.5 ст.л.', 'Ваниль 2 чайные ложки', 'Рис 200 грамм'];
        for (const line of lines) await addLine(line);
        expect(rowsOf(view.state()).map(item => [item.name, item.quantity, item.unit, item.isToTaste])).toEqual([
            ['Мука', '300', 'г', false], ['Муки', '300', 'г', false], ['Яйцо', '2', 'шт.', false], ['Сахар', '300', 'г', false],
            ['Яйца', '2', null, false], ['Соль', '', null, true], ['Соли', '', 'щепотка', false], ['Масло', '1,5', 'ст. л.', false],
            ['Ваниль', '2', 'ч. л.', false], ['Рис', '200', 'г', false]
        ]);
        // UI-012: the unit trigger of a row without a recognised unit shows «—».
        expect(screen.getAllByRole('button', { name: 'Единица' })[4].textContent).toContain('—');
    });

    it('UI-040: a marker-only line adds nothing', async () => {
        const view = renderStage(375);
        await addLine('•');
        expect(rowsOf(view.state())).toEqual([]);
    });

    it('UI-042, UI-045: a quantity over 5 characters makes a «Проверьте» row: the whole line as name, no amount, no error', async () => {
        const view = renderStage(375, { validate: true });
        await addLine('мука 1234567 г');
        expect(rowsOf(view.state()).map(item => [item.name, item.quantity, item.unit, item.isToTaste])).toEqual([['Мука 1234567 г', '', null, false]]);
        expect(nameField().getAttribute('aria-invalid')).toBeNull();
        expect(quantityField().getAttribute('aria-invalid')).toBeNull();
    });
});

describe('Unit chip strip', () => {
    const strip = () => document.querySelector('[data-slot="unit-chips"]');
    const chips = () => within(strip() as HTMLElement).getAllByRole('button');
    const chip = (name: string) => within(strip() as HTMLElement).getByRole('button', { name });
    const fixed = ['г', 'шт.', 'ст. л.', 'ч. л.', 'мл', 'кг', 'л', 'щепотка', 'по вкусу', '—'];

    it('UI-036: below lg it shows under the row while Quantity has focus, stays inside the row, hides when focus leaves', async () => {
        renderStage(768, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        expect(strip()).toBeNull();
        await userEvent.click(quantityField());
        expect(strip()).not.toBeNull();
        expect(nameField().closest('[data-slot="ingredient-row"]')?.contains(strip())).toBe(true);
        await userEvent.click(nameField());
        expect(strip()).not.toBeNull();
        await userEvent.click(quickEntry());
        expect(strip()).toBeNull();
    });

    it('UI-036: desktop has no strip', async () => {
        renderStage(1280, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' })] } });
        await userEvent.click(quantityField());
        expect(strip()).toBeNull();
    });

    it('UI-037: the fixed list without history; then the two latest units set on any row first, newest first, no repeats', async () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука' }), row('b', { name: 'Сахар' })] } });
        const quantities = () => screen.getAllByRole('textbox', { name: 'Количество' });
        await userEvent.click(quantities()[0]);
        expect(chips().map(item => item.textContent)).toEqual(fixed);
        await userEvent.click(chip('мл'));
        await userEvent.click(chip('по вкусу'));
        await userEvent.click(quantities()[1]);
        await userEvent.click(chip('кг'));
        await userEvent.click(chip('шт.'));
        expect(chips().map(item => item.textContent)).toEqual(['шт.', 'кг', 'г', 'ст. л.', 'ч. л.', 'мл', 'л', 'щепотка', 'по вкусу', '—']);
    });

    it('UI-038: chips 36 with 4 above and below, at least 44 wide, gap 8, --muted fill; the current unit is pressed', async () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука', unit: 'г' })] } });
        await userEvent.click(quantityField());
        expectClasses(strip(), 'flex', 'gap-2', 'overflow-x-auto');
        expectClasses(chip('шт.'), 'h-9', 'my-1', 'min-w-11', 'bg-muted', 'text-sm', 'text-foreground');
        expect(chip('шт.').getAttribute('aria-pressed')).toBe('false');
        expectClasses(chip('г'), 'bg-sidebar-active-item');
        expect(chip('г').getAttribute('aria-pressed')).toBe('true');
    });

    it('UI-039: a chip sets the unit and keeps focus in Quantity; «по вкусу» applies UI-013, focuses the unit trigger and hides the strip', async () => {
        const view = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', { name: 'Мука', quantity: '2' })] } });
        await userEvent.click(quantityField());
        await userEvent.click(chip('ст. л.'));
        expect(firstRow(view.state())?.unit).toBe('ст. л.');
        expect(document.activeElement).toBe(quantityField());
        expect(chip('ст. л.').getAttribute('aria-pressed')).toBe('true');
        await userEvent.click(chip('по вкусу'));
        expect(firstRow(view.state())).toMatchObject({ isToTaste: true, quantity: '', unit: null });
        expect(document.activeElement).toBe(unitTrigger());
        expect(strip()).toBeNull();
    });
});

describe('IngredientsStage: validation', () => {
    it('UI-055: with no rows the check shows the message under the helper line, tied to the first Quick Entry', () => {
        renderStage(375, { validate: true });
        const message = screen.getByText('Добавьте хотя бы один ингредиент');
        const element = message.closest('p');
        expectClasses(element, 'text-sm', 'text-destructive');
        expect(screen.getByText('Нужен хотя бы один ингредиент. Группы — по желанию.').nextElementSibling).toBe(element);
        expect(quickEntry().id).toBe('wizard-ingredients');
        expect(quickEntry().getAttribute('aria-describedby')).toBe(element?.id);
        expect(quickEntry().getAttribute('aria-invalid')).toBe('true');
    });

    it('UI-055: no message without a failed check or once a row exists', async () => {
        renderStage(375, { validate: true });
        await userEvent.type(quickEntry(), 'Мука{Enter}');
        expect(screen.queryByText('Добавьте хотя бы один ингредиент')).toBeNull();
        expect(quickEntry().getAttribute('aria-describedby')).toBeNull();
        expect(quickEntry().getAttribute('aria-invalid')).toBeNull();
    });
});
