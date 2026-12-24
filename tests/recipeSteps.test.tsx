import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeSteps } from '../src/components/recipes/RecipeSteps';
import type { RecipeStep } from '../src/types/recipes';
import { recipeId } from './recipeFixtures';

// docs/ui-specs/recipe-page-0-5-0.md UI-020, UI-021, UI-033..UI-042 (steps), UI-075 (collapse motion). Owner amendment
// 2026-12-24 to UI-038: a done step is unmarked by activating its row again (the whole row is the checkbox); «Показать» /
// «Скрыть» only expands or collapses the text. jsdom has no layout: looks are class contracts.
const storageKey = `fcookbook:recipe-steps:${recipeId}`;
const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const fiveSteps: RecipeStep[] = [
    { id: 's1', title: 'Тесто', body: 'Смешайте муку и масло.\nОхладите 30 минут.' },
    { id: 's2', title: 'Форма', body: 'Раскатайте тесто в форму.' },
    { id: 's3', title: 'Начинка', body: 'Нарежьте яблоки.' },
    { id: 's4', title: 'Выпекание', body: 'Выпекайте 40 минут.' },
    { id: 's5', title: '', body: 'Остудите пирог.\nПодавайте тёплым.' }
];
function renderSteps(steps: RecipeStep[] = fiveSteps) {
    return render(<RecipeSteps recipeId={recipeId} steps={steps} />);
}
const region = () => screen.getByRole('region', { name: 'Приготовление' });
const step = (name: string) => screen.getByRole('checkbox', { name });
const counter = () => region().querySelector('[aria-live="polite"]');
const items = () => within(region()).getAllByRole('listitem');
async function markFirst(user: ReturnType<typeof userEvent.setup>, count: number) {
    for (let index = 0; index < count; index++) await user.click(step(index === 4 ? 'Шаг 5' : `Шаг ${index + 1}: ${fiveSteps[index].title}`));
}

beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe('steps block (UI-020, UI-021, UI-033, UI-034, UI-039)', () => {
    it('UI-020 UI-033 renders a plain section labelled by its h2 with the steps as one ordered list', () => {
        renderSteps();
        expect(region().id).toBe('cooking');
        expect(classes(region()).some(name => name.startsWith('bg-'))).toBe(false);
        const heading = screen.getByRole('heading', { level: 2, name: 'Приготовление' });
        expect(heading.getAttribute('tabindex')).toBe('-1');
        const list = within(region()).getByRole('list');
        expect(list.tagName).toBe('OL');
        expect(classes(list)).toContain('gap-1');
        expect(items()).toHaveLength(5);
    });
    it('UI-021 counts done steps politely and reads «Все шаги выполнены» in --primary', async () => {
        const user = userEvent.setup();
        renderSteps();
        expect(counter()?.textContent).toBe('Выполнено 0 из 5');
        expect(counter()?.getAttribute('aria-atomic')).toBe('true');
        await markFirst(user, 5);
        expect(counter()?.textContent).toBe('Все шаги выполнены');
        expect(classes(counter())).toContain('text-primary');
    });
    it('UI-033 UI-034 lays out the current step as a tonal block with a --primary number and ring, the next ones plain', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 2);
        const current = step('Шаг 3: Начинка');
        expect(classes(current)).toEqual(expect.arrayContaining(['bg-sidebar', 'rounded-[12px]', 'p-2']));
        const number = within(current).getByText('3');
        expect(classes(number)).toEqual(expect.arrayContaining(['size-7', 'rounded-full', 'text-xs', 'font-semibold', 'bg-primary', 'text-primary-foreground']));
        expect(classes(current.querySelector('[data-slot="round-check"]'))).toEqual(expect.arrayContaining(['size-6', 'border-2', 'border-primary', 'bg-card']));
        const next = step('Шаг 4: Выпекание');
        expect(classes(next)).not.toContain('bg-sidebar');
        expect(classes(within(next).getByText('4'))).toEqual(expect.arrayContaining(['bg-muted', 'text-foreground']));
        expect(classes(next.querySelector('[data-slot="round-check"]'))).toEqual(expect.arrayContaining(['border-[1.5px]', 'border-input']));
        expect(classes(within(next).getByText('Выпекание'))).toContain('font-semibold');
        expect(within(next).getByText('Выпекайте 40 минут.')).toBeTruthy();
        expect(classes(within(current).getByText('Начинка').parentElement)).toContain('gap-1');
    });
    it('UI-034 gives steps hover, pressed and keyboard-only ring looks', () => {
        renderSteps();
        expect(classes(step('Шаг 2: Форма'))).toEqual(expect.arrayContaining(['hover:bg-sidebar-hover', 'active:bg-accent-pressed', 'outline-none',
            'focus-visible:ring-2', 'focus-visible:ring-ring', 'focus-visible:ring-offset-2']));
    });
    it('UI-039 names a step without title «Шаг N» and shows only its text', () => {
        renderSteps();
        const fifth = step('Шаг 5');
        // Only the number circle is bold: there is no title line.
        expect([...fifth.querySelectorAll('.font-semibold')].map(element => element.textContent)).toEqual(['5']);
        expect(within(fifth).getByText(/Остудите пирог/)).toBeTruthy();
    });
});

describe('marking, done and unmarking (UI-035..UI-038 with the owner amendment)', () => {
    it('UI-035 marks a step by click: it collapses, the next not-done step becomes current and takes focus', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 2);
        await user.click(step('Шаг 3: Начинка'));
        expect(step('Шаг 3: Начинка').getAttribute('aria-checked')).toBe('true');
        expect(classes(step('Шаг 4: Выпекание'))).toContain('bg-sidebar');
        expect(document.activeElement).toBe(step('Шаг 4: Выпекание'));
        expect(counter()?.textContent).toBe('Выполнено 3 из 5');
    });
    it('UI-035 UI-073 marks by Space on the focused step', async () => {
        const user = userEvent.setup();
        renderSteps();
        step('Шаг 1: Тесто').focus();
        await user.keyboard(' ');
        expect(step('Шаг 1: Тесто').getAttribute('aria-checked')).toBe('true');
        expect(document.activeElement).toBe(step('Шаг 2: Форма'));
    });
    it('UI-035 marks a step after a later not-done step and focuses the first not-done one', async () => {
        const user = userEvent.setup();
        renderSteps();
        await user.click(step('Шаг 2: Форма'));
        expect(document.activeElement).toBe(step('Шаг 1: Тесто'));
        expect(classes(step('Шаг 1: Тесто'))).toContain('bg-sidebar');
    });
    it('UI-035 keeps focus on the step just marked when no not-done step remains', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 5);
        expect(document.activeElement).toBe(step('Шаг 5'));
        expect(within(region()).getAllByRole('checkbox').every(box => !classes(box).includes('bg-sidebar'))).toBe(true);
    });
    it('UI-036 collapses a done step to one struck line with its check and «Показать»', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 1);
        const done = step('Шаг 1: Тесто');
        expect(classes(done)).toEqual(expect.arrayContaining(['min-h-11']));
        expect(classes(done.querySelector('[data-slot="round-check"]'))).toContain('bg-sidebar-active-item');
        const title = within(done).getByText('Тесто');
        expect(classes(title)).toEqual(expect.arrayContaining(['line-through', 'text-muted-foreground', 'truncate']));
        expect(within(items()[0]).queryByText(/Смешайте/)).toBeNull();
        const show = within(items()[0]).getByRole('button', { name: 'Показать' });
        expect(show.getAttribute('aria-expanded')).toBe('false');
        expect(classes(show)).toEqual(expect.arrayContaining(['text-sm', 'font-medium', 'text-secondary-foreground']));
        expect(done.contains(show)).toBe(false);
    });
    it('UI-036 UI-039 shows the first text line of a done step without title', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 5);
        const done = step('Шаг 5');
        expect(classes(within(done).getByText('Остудите пирог.'))).toContain('line-through');
        expect(within(done).queryByText(/Подавайте/)).toBeNull();
    });
    it('UI-037 «Показать» expands the full text unstruck and «Скрыть» collapses it, keeping focus and the check', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 1);
        const show = within(items()[0]).getByRole('button', { name: 'Показать' });
        await user.click(show);
        const hide = within(items()[0]).getByRole('button', { name: 'Скрыть' });
        expect(hide.getAttribute('aria-expanded')).toBe('true');
        const text = document.getElementById(hide.getAttribute('aria-controls') ?? '');
        expect(text?.textContent).toContain('Смешайте муку и масло.');
        expect(classes(text)).toEqual(expect.arrayContaining(['text-muted-foreground']));
        expect(classes(text)).not.toContain('line-through');
        expect(document.activeElement).toBe(hide);
        expect(step('Шаг 1: Тесто').getAttribute('aria-checked')).toBe('true');
        await user.click(hide);
        expect(within(items()[0]).getByRole('button', { name: 'Показать' }).getAttribute('aria-expanded')).toBe('false');
        expect(within(items()[0]).queryByText(/Охладите/)).toBeNull();
    });
    it('UI-038 unmarks a done step by activating its row: it returns as current, keeps focus and the counter drops', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 3);
        await user.click(step('Шаг 2: Форма'));
        const second = step('Шаг 2: Форма');
        expect(second.getAttribute('aria-checked')).toBe('false');
        expect(classes(second)).toContain('bg-sidebar');
        expect(document.activeElement).toBe(second);
        expect(counter()?.textContent).toBe('Выполнено 2 из 5');
        expect(within(items()[1]).queryByRole('button', { name: 'Показать' })).toBeNull();
    });
    it('UI-038 unmarks by Space and returns a later step as next, not current', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 1);
        await user.click(step('Шаг 3: Начинка'));
        step('Шаг 3: Начинка').focus();
        await user.keyboard(' ');
        expect(step('Шаг 3: Начинка').getAttribute('aria-checked')).toBe('false');
        expect(classes(step('Шаг 3: Начинка'))).not.toContain('bg-sidebar');
        expect(document.activeElement).toBe(step('Шаг 3: Начинка'));
    });
    it('UI-075 animates the collapse only without reduced motion', async () => {
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 1);
        const motion = classes(step('Шаг 1: Тесто')).filter(name => /animate|duration|fade/.test(name));
        expect(motion.length).toBeGreaterThan(0);
        expect(motion.every(name => name.startsWith('motion-safe:'))).toBe(true);
        expect(motion).toContain('motion-safe:duration-150');
    });
});

describe('no steps and storage (UI-040, UI-041, UI-042)', () => {
    it('UI-041 keeps the heading, shows «Шаги не добавлены» and no counter', () => {
        renderSteps([]);
        expect(screen.getByRole('heading', { level: 2, name: 'Приготовление' })).toBeTruthy();
        expect(screen.getByText('Шаги не добавлены')).toBeTruthy();
        expect(screen.queryByText(/Выполнено/)).toBeNull();
        expect(screen.queryByRole('list')).toBeNull();
    });
    it('UI-040 UI-042 restores done steps, the current step and the counter on the next open', async () => {
        const user = userEvent.setup();
        const first = renderSteps();
        await markFirst(user, 2);
        expect(localStorage.getItem(storageKey)).not.toContain('Тесто');
        first.unmount();
        renderSteps();
        expect(step('Шаг 1: Тесто').getAttribute('aria-checked')).toBe('true');
        expect(step('Шаг 2: Форма').getAttribute('aria-checked')).toBe('true');
        expect(classes(step('Шаг 3: Начинка'))).toContain('bg-sidebar');
        expect(counter()?.textContent).toBe('Выполнено 2 из 5');
        expect(within(items()[0]).getByRole('button', { name: 'Показать' })).toBeTruthy();
    });
    it.each([
        ['a title', (steps: RecipeStep[]) => steps.map((item, index) => index === 0 ? { ...item, title: 'Основа' } : item)],
        ['a text', (steps: RecipeStep[]) => steps.map((item, index) => index === 3 ? { ...item, body: 'Выпекайте 45 минут.' } : item)],
        ['the order', (steps: RecipeStep[]) => [steps[1], steps[0], ...steps.slice(2)]]
    ])('UI-042 starts with no step done when %s changed', async (_name, change) => {
        const user = userEvent.setup();
        const first = renderSteps();
        await markFirst(user, 1);
        first.unmount();
        renderSteps(change(fiveSteps));
        expect(within(region()).getAllByRole('checkbox').every(box => box.getAttribute('aria-checked') === 'false')).toBe(true);
    });
    it('UI-042 marks in memory when the storage throws', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
        const user = userEvent.setup();
        renderSteps();
        await markFirst(user, 1);
        expect(step('Шаг 1: Тесто').getAttribute('aria-checked')).toBe('true');
    });
});

describe('step text for assistive technology (UI-033, review finding 2026-12-24)', () => {
    // Checkbox children are presentational: the body must reach the checkbox as its accessible description.
    it('UI-033 describes a titled not-done step with its body, keeping «Шаг N: title» as the name', () => {
        renderSteps();
        expect(screen.getByRole('checkbox', { name: 'Шаг 2: Форма', description: 'Раскатайте тесто в форму.' })).toBeTruthy();
    });
    it('UI-033 describes an untitled not-done step with its body, keeping «Шаг N» as the name', () => {
        renderSteps();
        expect(screen.getByRole('checkbox', { name: 'Шаг 5', description: fiveSteps[4].body })).toBeTruthy();
    });
});
