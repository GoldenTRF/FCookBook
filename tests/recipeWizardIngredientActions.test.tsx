import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { IngredientsStage } from '@/components/recipes/wizard/IngredientsStage';
import type { WizardLists } from '@/components/recipes/wizard/wizard-stage-props';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardIngredientGroup, WizardIngredientRow, WizardIngredients, WizardState } from '@/types/recipe-wizard';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-ingredients.md, #191 phase 2: the ⋯ actions of an ingredient row — the phone and tablet
// Actions Sheet (UI-021…UI-023), the desktop Ingredient Menu (UI-024, UI-025) and the results (UI-026).

const lists: WizardLists = {
    categories: { loading: false, error: false, value: [], retry: () => {}, settled: true },
    groups: { loading: false, error: false, value: [], retry: () => {}, settled: true }
};

const row = (id: string, name: string, extra: Partial<WizardIngredientRow> = {}): WizardIngredientRow =>
    ({ id, name, quantity: '', unit: null, isToTaste: false, isOptional: false, note: null, ...extra });
const group = (id: string, name: string, rows: WizardIngredientRow[] = []): WizardIngredientGroup => ({ id, name, rows });
const grouped = (...groups: WizardIngredientGroup[]): WizardIngredients => ({ kind: 'grouped', groups });
const ungrouped = (...rows: WizardIngredientRow[]): WizardIngredients => ({ kind: 'ungrouped', rows });

function Harness({ ingredients, onState }: { ingredients: WizardIngredients; onState(state: WizardState): void }) {
    const [state, setState] = useState<WizardState>(() => ({ ...createInitialWizardState(), ingredients }));
    onState(state);
    return <IngredientsStage state={state} onStateChange={setState} errors={[]} photo={null} onPhotoChange={() => {}} lists={lists}
        onFieldBlur={() => {}} recentUnits={[]} onUnitUsed={() => {}} />;
}

function renderStage(width: number, ingredients: WizardIngredients) {
    setViewport(width);
    let latest = createInitialWizardState();
    render(<Harness ingredients={ingredients} onState={state => { latest = state; }} />);
    return { user: userEvent.setup(), state: () => latest };
}

const actions = (name: string) => screen.getByRole('button', { name: `Действия: ${name}` });
const names = () => (screen.queryAllByRole('textbox', { name: 'Название ингредиента' }) as HTMLInputElement[]).map(input => input.value);
const twoGroups = () => grouped(group('g1', 'Тесто', [row('a', 'Мука'), row('b', 'Соль')]), group('g2', 'Крем', [row('c', 'Сливки')]));

describe('Ingredient Actions Sheet (phone and tablet)', () => {
    it('UI-021: ⋯ opens a sheet titled by the name with the group subtitle and the items; «Переместить в группу» with ≥ 2 groups', async () => {
        const { user } = renderStage(375, twoGroups());
        await user.click(actions('Мука'));
        const sheet = screen.getByRole('dialog', { name: 'Мука' });
        expect(within(sheet).getByText('Группа «Тесто»')).toBeTruthy();
        expect(within(sheet).getByRole('menuitemcheckbox', { name: 'Необязательный' }).getAttribute('aria-checked')).toBe('false');
        expect(within(sheet).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Добавить примечание', 'Переместить в группу', 'Удалить ингредиент']);
        expect(within(sheet).getByRole('button', { name: 'Отмена' })).toBeTruthy();
    });

    it('UI-021: ungrouped: no subtitle, no «Переместить в группу»; an empty name gives «Ингредиент»; a note gives «Удалить примечание»', async () => {
        const { user } = renderStage(768, ungrouped(row('a', '', { note: 'тёплое', isOptional: true })));
        await user.click(actions('ингредиент'));
        const sheet = screen.getByRole('dialog', { name: 'Ингредиент' });
        expect(within(sheet).queryByText(/^Группа/)).toBeNull();
        expect(within(sheet).getByRole('menuitemcheckbox', { name: 'Необязательный' }).getAttribute('aria-checked')).toBe('true');
        expect(within(sheet).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Удалить примечание', 'Удалить ингредиент']);
    });

    it('UI-022: «Переместить в группу» shows the groups with the current one unavailable; «Назад» returns with focus on the item', async () => {
        const { user, state } = renderStage(375, twoGroups());
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitem', { name: 'Переместить в группу' }));
        const sheet = screen.getByRole('dialog', { name: 'Переместить в группу' });
        expect(within(sheet).getByText('Мука')).toBeTruthy();
        const current = within(sheet).getByRole('menuitem', { name: 'Тесто — текущая' });
        expect(current.getAttribute('aria-disabled')).toBe('true');
        await user.click(current);
        expect(state().ingredients).toEqual(twoGroups());
        await user.click(within(sheet).getByRole('button', { name: 'Назад' }));
        expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Переместить в группу' }));
    });

    it('UI-023: «Отмена» and Escape close without changes; focus returns to ⋯', async () => {
        const { user, state } = renderStage(375, twoGroups());
        await user.click(actions('Соль'));
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(actions('Соль'));
        await user.click(actions('Соль'));
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(actions('Соль'));
        expect(state().ingredients).toEqual(twoGroups());
    });
});

describe('Ingredient Menu (desktop)', () => {
    it('UI-024: ⋯ opens a 240 menu with the checkbox item, note, «Переместить в группу» submenu, a separator and delete', async () => {
        const { user } = renderStage(1280, twoGroups());
        await user.click(actions('Мука'));
        const menu = screen.getByRole('menu');
        expect(menu.classList.contains('w-60')).toBe(true);
        expect(within(menu).getByRole('menuitemcheckbox', { name: 'Необязательный' })).toBeTruthy();
        expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Добавить примечание', 'Переместить в группу', 'Удалить ингредиент']);
        expect(within(menu).getByRole('separator')).toBeTruthy();
        expect(within(menu).getByRole('menuitem', { name: 'Удалить ингредиент' }).getAttribute('data-variant')).toBe('destructive');
    });

    it('UI-024: an ungrouped list has no «Переместить в группу»', async () => {
        const { user } = renderStage(1280, ungrouped(row('a', 'Мука')));
        await user.click(actions('Мука'));
        expect(within(screen.getByRole('menu')).queryByRole('menuitem', { name: 'Переместить в группу' })).toBeNull();
    });

    it('UI-025: the submenu lists the groups with the current one unavailable; Escape returns focus to ⋯', async () => {
        const { user } = renderStage(1280, twoGroups());
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitem', { name: 'Переместить в группу' }));
        const current = await screen.findByRole('menuitem', { name: 'Тесто — текущая' });
        expect(current.getAttribute('aria-disabled')).toBe('true');
        expect(screen.getByRole('menuitem', { name: 'Крем' })).toBeTruthy();
        await user.keyboard('{Escape}');
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('menu')).toBeNull();
        expect(document.activeElement).toBe(actions('Мука'));
    });
});

describe('⋯ action results', () => {
    it('UI-026: «Необязательный» toggles the tag; focus returns to ⋯', async () => {
        const { user } = renderStage(1280, ungrouped(row('a', 'Мука')));
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitemcheckbox', { name: 'Необязательный' }));
        expect(screen.getByText('необязательно')).toBeTruthy();
        expect(document.activeElement).toBe(actions('Мука'));
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitemcheckbox', { name: 'Необязательный' }));
        expect(screen.queryByText('необязательно')).toBeNull();
    });

    it('UI-026: «Добавить примечание» shows and focuses the note field; «Удалить примечание» removes it', async () => {
        const { user, state } = renderStage(375, ungrouped(row('a', 'Мука')));
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitem', { name: 'Добавить примечание' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Примечание' }));
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitem', { name: 'Удалить примечание' }));
        expect(screen.queryByRole('textbox', { name: 'Примечание' })).toBeNull();
        expect(state().ingredients).toEqual(ungrouped(row('a', 'Мука')));
    });

    it('UI-026: delete removes the row at once; focus to the next ⋯, else the previous ⋯, else the block\'s Quick Entry', async () => {
        const { user } = renderStage(1280, ungrouped(row('a', 'Мука'), row('b', 'Соль'), row('c', 'Яйцо')));
        await user.click(actions('Соль'));
        await user.click(screen.getByRole('menuitem', { name: 'Удалить ингредиент' }));
        expect(names()).toEqual(['Мука', 'Яйцо']);
        expect(document.activeElement).toBe(actions('Яйцо'));
        await user.click(actions('Яйцо'));
        await user.click(screen.getByRole('menuitem', { name: 'Удалить ингредиент' }));
        expect(document.activeElement).toBe(actions('Мука'));
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitem', { name: 'Удалить ингредиент' }));
        expect(names()).toEqual([]);
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Быстрый ввод ингредиента' }));
    });

    it('UI-026: moving appends to the end of the chosen group, focus to the moved row\'s ⋯, and announces it', async () => {
        const { user, state } = renderStage(375, twoGroups());
        await user.click(actions('Мука'));
        await user.click(screen.getByRole('menuitem', { name: 'Переместить в группу' }));
        await user.click(screen.getByRole('menuitem', { name: 'Крем' }));
        expect(state().ingredients).toEqual(grouped(group('g1', 'Тесто', [row('b', 'Соль')]), group('g2', 'Крем', [row('c', 'Сливки'), row('a', 'Мука')])));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(actions('Мука'));
        expect(screen.getByText('Перенесено в группу «Крем»')).toBeTruthy();
    });

    it('UI-026: desktop: moving from the submenu; an unnamed target group is «Группа N»', async () => {
        const { user, state } = renderStage(1280, grouped(group('g1', 'Тесто', [row('a', 'Мука')]), group('g2', '')));
        await user.click(actions('Мука'));
        // By keyboard: Radix closes a pointer-opened submenu when jsdom's pointer leaves its trigger.
        screen.getByRole('menuitem', { name: 'Переместить в группу' }).focus();
        await user.keyboard('{ArrowRight}');
        const target = await screen.findByRole('menuitem', { name: 'Группа 2' });
        target.focus();
        await user.keyboard('{Enter}');
        expect(state().ingredients).toEqual(grouped(group('g1', 'Тесто'), group('g2', '', [row('a', 'Мука')])));
        expect(document.activeElement).toBe(actions('Мука'));
        expect(screen.getByText('Перенесено в группу «Группа 2»')).toBeTruthy();
    });
});
