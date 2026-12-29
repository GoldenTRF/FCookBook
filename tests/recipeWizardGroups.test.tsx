import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { RecipeWizard } from '@/components/recipes/wizard/RecipeWizard';
import { IngredientsStage } from '@/components/recipes/wizard/IngredientsStage';
import { useRecentUnits } from '@/components/recipes/wizard/useRecentUnits';
import type { WizardLists } from '@/components/recipes/wizard/wizard-stage-props';
import { checkWizardStage, createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardFieldId, WizardIngredientGroup, WizardIngredientRow, WizardIngredients, WizardState } from '@/types/recipe-wizard';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

// docs/ui-specs/create-recipe-ingredients.md, #191 phase 1: ingredient groups (UI-001 «Добавить группу», UI-002…UI-004,
// UI-027…UI-035), Quick Entry at the end of every group, per-group duplicates (UI-009) and group errors (UI-029, UI-030, UI-056).

const lists: WizardLists = {
    categories: { loading: false, error: false, value: [], retry: () => {}, settled: true },
    groups: { loading: false, error: false, value: [], retry: () => {}, settled: true }
};

function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const row = (id: string, name = ''): WizardIngredientRow =>
    ({ id, name, quantity: '', unit: null, isToTaste: false, isOptional: false, note: null });
const group = (id: string, name: string, rows: WizardIngredientRow[] = []): WizardIngredientGroup => ({ id, name, rows });
const grouped = (...groups: WizardIngredientGroup[]): WizardIngredients => ({ kind: 'grouped', groups });

interface HarnessProps {
    ingredients?: WizardIngredients;
    /** Show every error of a stage check (a failed «Далее»); otherwise only errors of blurred fields (UI-056). */
    validate?: boolean;
    onState?: (state: WizardState) => void;
}

function Harness({ ingredients = { kind: 'ungrouped', rows: [] }, validate = false, onState }: HarnessProps) {
    const [state, setState] = useState<WizardState>(() => ({ ...createInitialWizardState(), ingredients }));
    const [blurred, setBlurred] = useState<ReadonlySet<WizardFieldId>>(new Set());
    const { recentUnits, rememberUnit } = useRecentUnits();
    const [hintGroupId, setHintGroupId] = useState<string | null>(null);
    onState?.(state);
    const errors = checkWizardStage(state, 'ingredients').filter(error => validate || blurred.has(error.field));
    return <>
        <IngredientsStage state={state} onStateChange={setState} errors={errors} photo={null} onPhotoChange={() => {}} lists={lists}
            onFieldBlur={field => setBlurred(current => new Set(current).add(field))} recentUnits={recentUnits} onUnitUsed={rememberUnit} hintGroupId={hintGroupId} onHintGroupChange={setHintGroupId} />
        <button type="button">После</button>
    </>;
}

function renderStage(width: number, props: HarnessProps = {}) {
    setViewport(width);
    let latest = createInitialWizardState();
    const view = render(<Harness {...props} onState={state => { latest = state; }} />);
    return { ...view, state: () => latest };
}

const addGroup = () => screen.getByRole('button', { name: 'Добавить группу' });
const groupNames = () => screen.queryAllByRole('textbox', { name: 'Название группы' }) as HTMLInputElement[];
const quickEntries = () => screen.getAllByRole('textbox', { name: 'Быстрый ввод ингредиента' }) as HTMLInputElement[];
const blocks = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>('[data-slot="field-group"]'));
const groupsOf = (state: WizardState) => state.ingredients.kind === 'grouped' ? state.ingredients.groups : [];

describe('IngredientsStage: groups', () => {
    it('UI-001: a full-width outline «Добавить группу» with a plus icon follows the blocks', () => {
        const { container } = renderStage(375);
        const button = addGroup();
        expectClasses(button, 'w-full');
        expect(button.getAttribute('data-variant')).toBe('outline');
        expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        const lastBlock = blocks(container).at(-1) as HTMLElement;
        expect(lastBlock.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('UI-002: a grouped list shows one block per group, each with its header, rows and its own Quick Entry', () => {
        const { container } = renderStage(375, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', 'Крем', [row('b', 'Сливки')])) });
        const [first, second] = blocks(container);
        expect(blocks(container)).toHaveLength(2);
        expect((within(first).getByRole('textbox', { name: 'Название группы' }) as HTMLInputElement).value).toBe('Тесто');
        expect((within(first).getByRole('textbox', { name: 'Название ингредиента' }) as HTMLInputElement).value).toBe('Мука');
        expect((within(second).getByRole('textbox', { name: 'Название ингредиента' }) as HTMLInputElement).value).toBe('Сливки');
        expect(within(first).getByRole('textbox', { name: 'Быстрый ввод ингредиента' }).id).toBe('wizard-group:g1:rows');
        expect(within(second).getByRole('textbox', { name: 'Быстрый ввод ингредиента' }).id).toBe('wizard-group:g2:rows');
        expect(within(first).getByRole('textbox', { name: 'Название группы' }).id).toBe('wizard-group:g1:name');
    });

    it('UI-002: an ungrouped list has one block without a group header', () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', 'Мука')] } });
        expect(groupNames()).toHaveLength(0);
        expect(screen.queryByText('Ингредиенты группы')).toBeNull();
    });

    it('UI-003: with 3 ungrouped rows one press makes group 1 with the rows and the hint, and an empty group 2 with focus', async () => {
        const { state } = renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', 'Мука'), row('b', 'Соль'), row('c', 'Сахар')] } });
        await userEvent.click(addGroup());
        const groups = groupsOf(state());
        expect(groups.map(item => [item.name, item.rows.map(r => r.id)])).toEqual([['', ['a', 'b', 'c']], ['', []]]);
        const hint = screen.getByText('Ингредиенты, добавленные раньше, теперь в этой группе. Назовите её.');
        expectClasses(hint, 'text-sm', 'text-muted-foreground');
        const [firstName, secondName] = groupNames();
        expect(firstName.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(secondName.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
        expect(document.activeElement).toBe(secondName);
    });

    it('UI-003: the hint disappears once group 1 has a name', async () => {
        renderStage(375, { ingredients: { kind: 'ungrouped', rows: [row('a', 'Мука')] } });
        await userEvent.click(addGroup());
        await userEvent.type(groupNames()[0], 'Тесто');
        expect(screen.queryByText('Ингредиенты, добавленные раньше, теперь в этой группе. Назовите её.')).toBeNull();
    });

    it('UI-003: the hint stays while group 1 has no name, also after leaving the stage and coming back', async () => {
        setViewport(375);
        Element.prototype.scrollIntoView = vi.fn();
        renderWithAuth(<RecipeWizard userId="user-1" draftStorage={null} onClose={vi.fn()} onOpenMyRecipes={vi.fn()} onSave={vi.fn()} />, memberAuth());
        const hint = () => screen.queryByText('Ингредиенты, добавленные раньше, теперь в этой группе. Назовите её.');
        await userEvent.click(screen.getByRole('button', { name: /^Состав/ }));
        await userEvent.type(quickEntries()[0], 'Мука{Enter}');
        await userEvent.click(addGroup());
        expect(hint()).not.toBeNull();
        await userEvent.click(screen.getByRole('button', { name: /^Шаги/ }));
        await userEvent.click(screen.getByRole('button', { name: /^Состав/ }));
        expect(hint()).not.toBeNull();
        await userEvent.type(groupNames()[0], 'Тесто');
        expect(hint()).toBeNull();
    });

    it('UI-003: an empty ungrouped list gets group 1 only; a grouped list gets one more empty group; focus on the new name', async () => {
        const { state } = renderStage(375);
        await userEvent.click(addGroup());
        expect(groupsOf(state()).map(item => item.rows.length)).toEqual([0]);
        expect(document.activeElement).toBe(groupNames()[0]);
        expect(screen.queryByText(/Ингредиенты, добавленные раньше/)).toBeNull();
        await userEvent.click(addGroup());
        expect(groupsOf(state())).toHaveLength(2);
        expect(document.activeElement).toBe(groupNames()[1]);
    });

    it('Quick Entry of a group appends to that group; one polite region for the stage', async () => {
        const { state, container } = renderStage(375, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', 'Крем')) });
        await userEvent.type(quickEntries()[0], 'Соль{Enter}');
        expect(groupsOf(state()).map(item => item.rows.map(r => r.name))).toEqual([['Мука', 'Соль'], []]);
        expect(document.activeElement).toBe(quickEntries()[0]);
        await userEvent.type(quickEntries()[1], 'Сливки{Enter}');
        expect(groupsOf(state())[1].rows.map(r => r.name)).toEqual(['Сливки']);
        const regions = container.querySelectorAll('[aria-live="polite"]');
        expect(regions).toHaveLength(1);
        expect(regions[0].textContent).toBe('Добавлен ингредиент: Сливки');
    });

    it('UI-009: the same name in different groups is valid; twice in one group shows the group error on the later row', () => {
        renderStage(375, { validate: true, ingredients: grouped(
            group('g1', 'Тесто', [row('a', 'Мука'), row('b', ' мука ')]), group('g2', 'Крем', [row('c', 'Мука')])
        ) });
        const names = screen.getAllByRole('textbox', { name: 'Название ингредиента' });
        expect(names.map(input => input.getAttribute('aria-invalid'))).toEqual([null, 'true', null]);
        expect(screen.getAllByText('Такой ингредиент уже есть в этой группе')).toHaveLength(1);
    });

    it('UI-029, UI-056: an empty or too long group name shows its error on blur, tied to the field', async () => {
        renderStage(375, { ingredients: grouped(group('g1', '', [row('a', 'Мука')])) });
        const name = groupNames()[0];
        expect(screen.queryByText('Введите название группы')).toBeNull();
        await userEvent.click(name);
        await userEvent.tab();
        const message = screen.getByText('Введите название группы').closest('p');
        expectClasses(message, 'text-destructive');
        expect(name.getAttribute('aria-invalid')).toBe('true');
        expect(name.getAttribute('aria-describedby')?.split(' ')).toContain(message?.id);
        await userEvent.type(name, 'а'.repeat(51));
        expect(screen.getByText('Название группы — не больше 50 символов (сейчас 51)')).toBeTruthy();
        expect(name.value).toHaveLength(51);
    });

    it('UI-030: an empty group shows its error under its Quick Entry on a failed check, tied to it', () => {
        renderStage(375, { validate: true, ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', 'Крем')) });
        const message = screen.getByText('Добавьте в группу хотя бы один ингредиент').closest('p');
        expectClasses(message, 'text-sm', 'text-destructive');
        const entry = quickEntries()[1];
        expect(entry.compareDocumentPosition(message as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(entry.getAttribute('aria-describedby')).toBe(message?.id);
        expect(entry.getAttribute('aria-invalid')).toBe('true');
        expect(quickEntries()[0].getAttribute('aria-invalid')).toBeNull();
    });

    it('UI-035: ingredient rows have no drag handle and no move controls', () => {
        renderStage(375, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука'), row('b', 'Соль')])) });
        expect(screen.queryAllByRole('button', { name: /ингредиент.*(выше|ниже)|Перетащ/i })).toHaveLength(0);
    });
});

const three = () => grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', '', [row('b', 'Соль')]), group('g3', 'Крем', [row('c', 'Сливки')]));
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('IngredientGroupHeader', () => {
    it('UI-027: phone and tablet: label and ↑ ↓ delete (44) on one row, the name input (44) below, then «Ингредиенты группы»', () => {
        renderStage(800, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')])) });
        const name = groupNames()[0];
        const label = screen.getByText('Название группы').closest('label') as HTMLElement;
        const up = button('Переместить группу «Тесто» выше');
        expect(label.parentElement).toBe(up.parentElement);
        expect(name.parentElement).not.toBe(up.parentElement);
        for (const control of [up, button('Переместить группу «Тесто» ниже'), button('Удалить группу «Тесто»')]) expectClasses(control, 'size-11');
        expectClasses(name, 'h-11');
        const caption = screen.getByText('Ингредиенты группы');
        expectClasses(caption, 'text-sm', 'text-muted-foreground');
        expect(name.compareDocumentPosition(caption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByText('*').getAttribute('aria-hidden')).toBe('true');
        expect(name.required).toBe(true);
    });

    it('UI-028: desktop: the name input and ↑ ↓ delete (40) on one line under the label', () => {
        renderStage(1280, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')])) });
        const name = groupNames()[0];
        const up = button('Переместить группу «Тесто» выше');
        expect(name.parentElement).toBe(up.parentElement);
        expectClasses(up, 'lg:size-10');
        const label = screen.getByText('Название группы').closest('label') as HTMLElement;
        expect(label.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(label.parentElement).not.toBe(up.parentElement);
    });

    it('UI-031, UI-032: edge arrows are disabled; labels name the group, an unnamed one as «Группа N»', () => {
        renderStage(375, { ingredients: three() });
        expect(button('Переместить группу «Тесто» выше').disabled).toBe(true);
        expect(button('Переместить группу «Тесто» ниже').disabled).toBe(false);
        expect(button('Переместить группу «Группа 2» выше').disabled).toBe(false);
        expect(button('Удалить группу «Группа 2»')).toBeTruthy();
        expect(button('Переместить группу «Крем» ниже').disabled).toBe(true);
    });

    it('UI-031: the only group has both arrows disabled', () => {
        renderStage(375, { ingredients: grouped(group('g1', 'Тесто')) });
        expect(button('Переместить группу «Тесто» выше').disabled).toBe(true);
        expect(button('Переместить группу «Тесто» ниже').disabled).toBe(true);
    });

    it('UI-031: ↑ and ↓ move the group with its rows; focus stays, or goes to the other arrow at an edge', async () => {
        const { state } = renderStage(375, { ingredients: three() });
        await userEvent.click(button('Переместить группу «Крем» выше'));
        expect(groupsOf(state()).map(item => item.id)).toEqual(['g1', 'g3', 'g2']);
        expect(groupsOf(state())[1].rows.map(r => r.name)).toEqual(['Сливки']);
        expect(document.activeElement).toBe(button('Переместить группу «Крем» выше'));
        await userEvent.click(button('Переместить группу «Крем» выше'));
        expect(groupsOf(state()).map(item => item.id)).toEqual(['g3', 'g1', 'g2']);
        expect(document.activeElement).toBe(button('Переместить группу «Крем» ниже'));
        await userEvent.click(button('Переместить группу «Тесто» ниже'));
        expect(groupsOf(state()).map(item => item.id)).toEqual(['g3', 'g2', 'g1']);
        expect(document.activeElement).toBe(button('Переместить группу «Тесто» выше'));
    });

    it('UI-033: a group without filled rows is deleted at once; focus to the next group name, else the previous', async () => {
        const { state } = renderStage(375, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', 'Пусто', [row('b', '  ')]), group('g3', 'Крем')) });
        await userEvent.click(button('Удалить группу «Пусто»'));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(groupsOf(state()).map(item => item.id)).toEqual(['g1', 'g3']);
        expect(document.activeElement).toBe(groupNames()[1]);
        await userEvent.click(button('Удалить группу «Крем»'));
        expect(document.activeElement).toBe(groupNames()[0]);
    });

    it('UI-004, UI-033: deleting the last group returns to the empty ungrouped list; focus on «Добавить группу»', async () => {
        const { state } = renderStage(375, { ingredients: grouped(group('g1', 'Тесто')) });
        await userEvent.click(button('Удалить группу «Тесто»'));
        expect(state().ingredients).toEqual({ kind: 'ungrouped', rows: [] });
        expect(groupNames()).toHaveLength(0);
        expect(document.activeElement).toBe(addGroup());
    });

    it('UI-034: a group with filled rows asks first; «Отмена» has focus, cancels and returns focus to delete', async () => {
        const { state } = renderStage(375, { ingredients: grouped(
            group('g1', 'Для крема', [row('a', 'Сметана 20 %'), row('b', 'Сахарная пудра'), row('e', ' '), row('c', 'Ванилин')]), group('g2', 'Тесто')
        ) });
        await userEvent.click(button('Удалить группу «Для крема»'));
        const dialog = screen.getByRole('alertdialog');
        expect(within(dialog).getByRole('heading', { name: 'Удалить группу «Для крема»?' })).toBeTruthy();
        expect(within(dialog).getByText('В группе 3 ингредиента: Сметана 20 %, Сахарная пудра, Ванилин. Они будут удалены вместе с группой.')).toBeTruthy();
        const cancel = within(dialog).getByRole('button', { name: 'Отмена' });
        expect(document.activeElement).toBe(cancel);
        expect(within(dialog).getByRole('button', { name: 'Удалить группу' }).getAttribute('data-variant')).toBe('destructive');
        await userEvent.click(cancel);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(groupsOf(state())).toHaveLength(2);
        await new Promise(resolve => setTimeout(resolve, 10));
        expect(document.activeElement).toBe(button('Удалить группу «Для крема»'));
    });

    it('UI-034: «Удалить группу» removes the group and its rows, focus as UI-033; an unnamed group: «Удалить группу?», 1 ингредиент', async () => {
        const { state } = renderStage(375, { ingredients: grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', '', [row('b', 'Соль')])) });
        await userEvent.click(button('Удалить группу «Группа 2»'));
        const dialog = screen.getByRole('alertdialog');
        expect(within(dialog).getByRole('heading', { name: 'Удалить группу?' })).toBeTruthy();
        expect(within(dialog).getByText('В группе 1 ингредиент: Соль. Они будут удалены вместе с группой.')).toBeTruthy();
        await userEvent.keyboard('{Escape}');
        expect(groupsOf(state())).toHaveLength(2);
        await userEvent.click(button('Удалить группу «Группа 2»'));
        await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Удалить группу' }));
        expect(groupsOf(state()).map(item => item.id)).toEqual(['g1']);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        await new Promise(resolve => setTimeout(resolve, 10));
        expect(document.activeElement).toBe(groupNames()[0]);
    });
});
