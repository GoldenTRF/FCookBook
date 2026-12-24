import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeIngredients } from '../src/components/recipes/RecipeIngredients';
import type { RecipeIngredient, RecipeIngredientGroup } from '../src/types/recipes';
import { makeIngredient, recipeId } from './recipeFixtures';

// docs/ui-specs/recipe-page-0-5-0.md UI-020..UI-032, UI-042 (ingredients). jsdom has no layout: sizes, colours and spacing
// are asserted as class contracts; behaviour through roles and text.
const storageKey = `fcookbook:recipe-ingredients:${recipeId}`;
const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const groups: RecipeIngredientGroup[] = [{ id: 'g1', name: 'Для теста' }, { id: 'g2', name: 'Для начинки' }];
const frameIngredients: RecipeIngredient[] = [
    makeIngredient({ id: 'i1', name: 'Мука пшеничная', quantity: 300, unit: 'г', group_id: 'g1' }),
    makeIngredient({ id: 'i2', name: 'Сливочное масло', quantity: 150, unit: 'г', note: 'холодное', group_id: 'g1' }),
    makeIngredient({ id: 'i3', name: 'Соль', quantity: null, unit: null, is_to_taste: true, group_id: 'g1' }),
    makeIngredient({ id: 'i4', name: 'Яйцо', quantity: 1, unit: 'шт.', group_id: 'g2' }),
    makeIngredient({ id: 'i5', name: 'Вода', quantity: null, unit: null, note: 'чтобы покрыла овощи', group_id: 'g2' }),
    makeIngredient({ id: 'i6', name: 'Зелень для подачи', quantity: null, unit: 'пучок', is_optional: true, group_id: 'g2' })
];
const ten = Array.from({ length: 10 }, (_, index) => makeIngredient({ id: `n${index}`, name: `Ингредиент ${index + 1}`, quantity: index + 1, unit: 'г' }));

function renderIngredients({ ingredients = frameIngredients, ingredientGroups = groups, servings = 6 }: {
    ingredients?: RecipeIngredient[]; ingredientGroups?: RecipeIngredientGroup[]; servings?: number;
} = {}) {
    return render(<RecipeIngredients recipeId={recipeId} ingredients={ingredients} groups={ingredientGroups} servings={servings} />);
}
const region = () => screen.getByRole('region', { name: 'Ингредиенты' });
const row = (name: string) => screen.getByRole('checkbox', { name });
const spin = () => screen.getByRole('spinbutton', { name: 'Порции' });
const counter = () => region().querySelector('[aria-live="polite"]');

beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe('ingredients heading and counter (UI-020, UI-021, UI-022)', () => {
    it('UI-020 UI-022 renders a tonal section labelled by an h2 «Ингредиенты» without the counter in its name', () => {
        renderIngredients({ ingredients: ten, ingredientGroups: [] });
        const heading = screen.getByRole('heading', { level: 2, name: 'Ингредиенты' });
        expect(heading.getAttribute('tabindex')).toBe('-1');
        expect(classes(heading)).toEqual(expect.arrayContaining(['font-serif', 'font-semibold', 'text-xl/[26px]', 'lg:text-[22px]/7', 'text-foreground', 'outline-none']));
        expect(region().id).toBe('ingredients');
        expect(classes(region())).toEqual(expect.arrayContaining(['bg-sidebar', 'rounded-[12px]', 'p-4', 'lg:p-6']));
        expect(classes(region()).some(name => name.startsWith('border'))).toBe(false);
    });
    it('UI-021 counts checked rows politely and reads «Всё отмечено · M из M» in --primary when all are checked', async () => {
        const user = userEvent.setup();
        renderIngredients({ ingredients: ten, ingredientGroups: [] });
        expect(counter()?.textContent).toBe('Отмечено 0 из 10');
        expect(counter()?.getAttribute('aria-atomic')).toBe('true');
        expect(classes(counter())).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground']));
        for (const index of [1, 2, 3]) await user.click(row(`Ингредиент ${index}`));
        expect(counter()?.textContent).toBe('Отмечено 3 из 10');
        for (let index = 4; index <= 10; index++) await user.click(row(`Ингредиент ${index}`));
        expect(counter()?.textContent).toBe('Всё отмечено · 10 из 10');
        expect(classes(counter())).toContain('text-primary');
    });
});

describe('servings (UI-023, UI-024, UI-025, UI-026)', () => {
    it('UI-023 UI-024 starts at the recipe servings with a named 1..100 spinbutton between «−» and «+»', () => {
        renderIngredients();
        expect(screen.getByText('Порции')).toBeTruthy();
        expect(spin().getAttribute('aria-valuenow')).toBe('6');
        expect(spin().getAttribute('aria-valuemin')).toBe('1');
        expect(spin().getAttribute('aria-valuemax')).toBe('100');
        expect(spin().textContent).toBe('6');
        const stepper = spin().parentElement;
        expect(classes(stepper)).toEqual(expect.arrayContaining(['h-11', 'w-[136px]', 'bg-card', 'border', 'border-input', 'rounded-(--radius-control)']));
        const buttons = within(stepper as HTMLElement).getAllByRole('button');
        expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual(['Уменьшить порции', 'Увеличить порции']);
        for (const button of buttons) expect(classes(button)).toEqual(expect.arrayContaining(['size-11', 'hover:bg-secondary', 'disabled:opacity-50', 'focus-visible:ring-inset']));
    });
    it('UI-024 changes by one with the buttons and the arrow keys and clamps at 1 and 100', async () => {
        const user = userEvent.setup();
        renderIngredients({ servings: 2 });
        await user.click(screen.getByRole('button', { name: 'Увеличить порции' }));
        expect(spin().getAttribute('aria-valuenow')).toBe('3');
        spin().focus();
        await user.keyboard('{ArrowDown}{ArrowLeft}');
        expect(spin().getAttribute('aria-valuenow')).toBe('1');
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Уменьшить порции' }).disabled).toBe(true);
        await user.keyboard('{ArrowDown}');
        expect(spin().getAttribute('aria-valuenow')).toBe('1');
        await user.keyboard('{ArrowUp}{ArrowRight}');
        expect(spin().getAttribute('aria-valuenow')).toBe('3');
    });
    it('UI-024 disables «+» at 100 and ArrowUp keeps 100', async () => {
        const user = userEvent.setup();
        renderIngredients({ servings: 100 });
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Увеличить порции' }).disabled).toBe(true);
        spin().focus();
        await user.keyboard('{ArrowUp}');
        expect(spin().getAttribute('aria-valuenow')).toBe('100');
    });
    it('UI-024 starts at the recipe servings again on every open', async () => {
        const user = userEvent.setup();
        const first = renderIngredients();
        await user.click(screen.getByRole('button', { name: 'Увеличить порции' }));
        first.unmount();
        renderIngredients();
        expect(spin().getAttribute('aria-valuenow')).toBe('6');
    });
    it('UI-025 shows «в рецепте N ·» with «Вернуть» only while the value differs, and «Вернуть» resets and focuses the value', async () => {
        const user = userEvent.setup();
        renderIngredients();
        expect(screen.queryByRole('button', { name: 'Вернуть' })).toBeNull();
        for (let step = 0; step < 3; step++) await user.click(screen.getByRole('button', { name: 'Увеличить порции' }));
        expect(screen.getByText('в рецепте 6 ·')).toBeTruthy();
        const reset = screen.getByRole('button', { name: 'Вернуть' });
        expect(classes(reset)).toEqual(expect.arrayContaining(['text-sm', 'font-medium', 'text-primary', 'hover:text-primary-hover']));
        await user.click(reset);
        expect(spin().getAttribute('aria-valuenow')).toBe('6');
        expect(screen.queryByText('в рецепте 6 ·')).toBeNull();
        expect(document.activeElement).toBe(spin());
    });
    it('UI-026 UI-042 recalculates amounts, keeps «по вкусу», empty amounts, checks and the counter', async () => {
        const user = userEvent.setup();
        renderIngredients();
        await user.click(row('Мука пшеничная'));
        for (let step = 0; step < 3; step++) await user.click(screen.getByRole('button', { name: 'Увеличить порции' }));
        expect(within(row('Мука пшеничная')).getByText('450 г')).toBeTruthy();
        expect(within(row('Яйцо')).getByText('1,5 шт.')).toBeTruthy();
        expect(within(row('Соль')).getByText('по вкусу')).toBeTruthy();
        expect(within(row('Зелень для подачи')).getByText('пучок')).toBeTruthy();
        expect(row('Мука пшеничная').getAttribute('aria-checked')).toBe('true');
        expect(counter()?.textContent).toBe('Отмечено 1 из 6');
    });
});

describe('groups and rows (UI-027..UI-031)', () => {
    it('UI-027 renders named groups as h3 in stored order with their rows below', () => {
        renderIngredients();
        const subheadings = within(region()).getAllByRole('heading', { level: 3 });
        expect(subheadings.map(heading => heading.textContent)).toEqual(['Для теста', 'Для начинки']);
        expect(classes(subheadings[0])).toEqual(expect.arrayContaining(['text-sm', 'font-semibold', 'text-foreground']));
        const lists = within(region()).getAllByRole('list');
        expect(lists).toHaveLength(2);
        expect(within(lists[0]).getAllByRole('checkbox').map(box => box.getAttribute('aria-checked'))).toHaveLength(3);
        expect(within(lists[0]).getByRole('checkbox', { name: 'Мука пшеничная' })).toBeTruthy();
        expect(within(lists[1]).getAllByRole('listitem')).toHaveLength(3);
    });
    it('UI-027 shows the rows of an unnamed group without a subheading and a recipe without groups as one list', () => {
        renderIngredients({ ingredientGroups: [{ id: 'g1', name: '' }, { id: 'g2', name: 'Для начинки' }] });
        expect(within(region()).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual(['Для начинки']);
        expect(within(region()).getAllByRole('checkbox')).toHaveLength(6);
    });
    it('UI-027 shows ungrouped ingredients as one plain list', () => {
        renderIngredients({ ingredients: ten, ingredientGroups: [] });
        expect(within(region()).queryAllByRole('heading', { level: 3 })).toHaveLength(0);
        expect(within(region()).getAllByRole('list')).toHaveLength(1);
        expect(within(region()).getAllByRole('checkbox')).toHaveLength(10);
    });
    it('UI-028 UI-031 lays a row out as round check, wrapping name and a non-truncating amount', () => {
        renderIngredients();
        const flour = row('Мука пшеничная');
        expect(classes(flour)).toEqual(expect.arrayContaining(['min-h-11', 'lg:min-h-10', 'rounded-[8px]', 'px-2', 'gap-3']));
        const check = flour.querySelector('[data-slot="round-check"]');
        expect(classes(check)).toEqual(expect.arrayContaining(['size-5', 'rounded-full', 'border-[1.5px]', 'border-input', 'bg-card']));
        expect(check?.getAttribute('aria-hidden')).toBe('true');
        const name = within(flour).getByText('Мука пшеничная');
        expect(classes(name)).toEqual(expect.arrayContaining(['text-base', 'lg:text-sm', 'wrap-anywhere']));
        const amount = within(flour).getByText('300 г');
        expect(classes(amount)).toEqual(expect.arrayContaining(['font-semibold', 'text-foreground', 'text-base', 'lg:text-sm', 'shrink-0', 'text-right']));
        expect(classes(amount)).not.toContain('truncate');
    });
    it('UI-029 renders the five content cases of the frame', () => {
        renderIngredients();
        expect(within(row('Сливочное масло')).getByText('150 г')).toBeTruthy();
        const note = within(row('Сливочное масло')).getByText('холодное');
        expect(classes(note)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        const toTaste = within(row('Соль')).getByText('по вкусу');
        expect(classes(toTaste)).toEqual(expect.arrayContaining(['font-normal', 'text-muted-foreground']));
        expect(within(row('Вода')).getByText('чтобы покрыла овощи')).toBeTruthy();
        expect(row('Вода').querySelector('[data-slot="ingredient-amount"]')).toBeNull();
        const chip = within(row('Зелень для подачи')).getByText('необязательно');
        expect(classes(chip)).toEqual(expect.arrayContaining(['h-5', 'rounded-(--radius-control)', 'bg-muted', 'px-1.5', 'text-xs', 'font-medium', 'text-muted-foreground']));
        expect(classes(within(row('Зелень для подачи')).getByText('пучок'))).toEqual(expect.arrayContaining(['font-normal', 'text-muted-foreground']));
    });
    it('UI-030 toggles a row by click and Space, strikes the checked name and keeps the amount unstruck', async () => {
        const user = userEvent.setup();
        renderIngredients();
        const flour = row('Мука пшеничная');
        expect(flour.getAttribute('aria-checked')).toBe('false');
        expect(flour.tabIndex).toBe(0);
        await user.click(flour);
        expect(flour.getAttribute('aria-checked')).toBe('true');
        expect(classes(within(flour).getByText('Мука пшеничная'))).toEqual(expect.arrayContaining(['line-through', 'text-muted-foreground']));
        expect(classes(within(flour).getByText('300 г'))).toEqual(expect.arrayContaining(['text-muted-foreground']));
        expect(classes(within(flour).getByText('300 г'))).not.toContain('line-through');
        expect(classes(flour.querySelector('[data-slot="round-check"]'))).toEqual(expect.arrayContaining(['bg-sidebar-active-item']));
        expect(counter()?.textContent).toBe('Отмечено 1 из 6');
        flour.focus();
        await user.keyboard(' ');
        expect(flour.getAttribute('aria-checked')).toBe('false');
        expect(counter()?.textContent).toBe('Отмечено 0 из 6');
    });
    it('UI-030 gives the row hover, pressed and keyboard-only ring looks', () => {
        renderIngredients();
        expect(classes(row('Мука пшеничная'))).toEqual(expect.arrayContaining(['hover:bg-sidebar-hover', 'active:bg-accent-pressed',
            'outline-none', 'focus-visible:ring-2', 'focus-visible:ring-ring']));
    });
});

describe('no ingredients (UI-032)', () => {
    it('UI-032 keeps the heading, shows «Ингредиенты не добавлены» and no counter or servings', () => {
        renderIngredients({ ingredients: [], ingredientGroups: [] });
        expect(screen.getByRole('heading', { level: 2, name: 'Ингредиенты' })).toBeTruthy();
        expect(screen.getByText('Ингредиенты не добавлены')).toBeTruthy();
        expect(screen.queryByRole('spinbutton')).toBeNull();
        expect(screen.queryByText(/Отмечено/)).toBeNull();
    });
});

describe('check storage (UI-042)', () => {
    it('UI-042 restores the checks of an unchanged list on the next open and stores no names', async () => {
        const user = userEvent.setup();
        const first = renderIngredients();
        await user.click(row('Мука пшеничная'));
        await user.click(row('Яйцо'));
        const stored = localStorage.getItem(storageKey) ?? '';
        expect(stored).not.toBe('');
        expect(stored).not.toContain('Мука');
        first.unmount();
        renderIngredients();
        expect(row('Мука пшеничная').getAttribute('aria-checked')).toBe('true');
        expect(row('Яйцо').getAttribute('aria-checked')).toBe('true');
        expect(counter()?.textContent).toBe('Отмечено 2 из 6');
    });
    it.each([
        ['a name', (items: RecipeIngredient[]) => items.map((item, index) => index === 0 ? { ...item, name: 'Мука ржаная' } : item)],
        ['an amount', (items: RecipeIngredient[]) => items.map((item, index) => index === 3 ? { ...item, quantity: 2 } : item)],
        ['a note', (items: RecipeIngredient[]) => items.map((item, index) => index === 1 ? { ...item, note: 'мягкое' } : item)],
        ['the order', (items: RecipeIngredient[]) => [items[1], items[0], ...items.slice(2)]]
    ])('UI-042 starts with nothing checked when %s of the list changed', async (_name, change) => {
        const user = userEvent.setup();
        const first = renderIngredients();
        await user.click(row('Сливочное масло'));
        first.unmount();
        renderIngredients({ ingredients: change(frameIngredients) });
        expect(within(region()).getAllByRole('checkbox').every(box => box.getAttribute('aria-checked') === 'false')).toBe(true);
    });
    it('UI-042 starts fresh when a group name changed', async () => {
        const user = userEvent.setup();
        const first = renderIngredients();
        await user.click(row('Яйцо'));
        first.unmount();
        renderIngredients({ ingredientGroups: [groups[0], { id: 'g2', name: 'Начинка' }] });
        expect(row('Яйцо').getAttribute('aria-checked')).toBe('false');
    });
    it('UI-042 checks in memory when the storage throws', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
        const user = userEvent.setup();
        renderIngredients();
        await user.click(row('Яйцо'));
        expect(row('Яйцо').getAttribute('aria-checked')).toBe('true');
    });
    it.each([['invalid JSON', '{'], ['an unexpected shape', '{"hash":1,"checked":"x"}'], ['null', 'null']])('UI-042 ignores a stored entry with %s', (_name, stored) => {
        localStorage.setItem(storageKey, stored);
        renderIngredients();
        expect(within(region()).getAllByRole('checkbox').every(box => box.getAttribute('aria-checked') === 'false')).toBe(true);
    });
});

describe('ingredient row description (UI-028..UI-031, characterization 2026-12-24)', () => {
    it('UI-030 describes a row with its amount, note and «необязательно», keeping the name alone as the label', () => {
        renderIngredients();
        expect(screen.getByRole('checkbox', { name: 'Сливочное масло', description: '150 г холодное' })).toBeTruthy();
        expect(screen.getByRole('checkbox', { name: 'Зелень для подачи', description: 'необязательно пучок' })).toBeTruthy();
        expect(screen.getByRole('checkbox', { name: 'Вода', description: 'чтобы покрыла овощи' })).toBeTruthy();
    });
});
