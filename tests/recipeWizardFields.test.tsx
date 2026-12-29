import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeWizard } from '@/components/recipes/wizard/RecipeWizard';
import { MainStage } from '@/components/recipes/wizard/MainStage';
import type { RecipeRead } from '@/components/recipes/recipe-state';
import type { WizardLists } from '@/components/recipes/wizard/wizard-stage-props';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import { recipeService } from '@/services/recipes';
import type { RecipeGroupSummary } from '@/types/recipes';
import type { WizardFieldError, WizardState } from '@/types/recipe-wizard';
import { categories } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-wizard.md, phase 3 of #189: stage «Основное», part 2 (UI-043…UI-051, UI-038, UI-067…UI-069).

vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(), listGroupSummaries: vi.fn() } }));
const service = vi.mocked(recipeService);

function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const read = <T,>(value: T, overrides: Partial<RecipeRead<T>> = {}): RecipeRead<T> =>
    ({ loading: false, error: false, value, retry: vi.fn(), settled: true, ...overrides });
const group = (id: string, name: string, recipe_count = 0): RecipeGroupSummary => ({ id, name, recipe_count, color: 1 });
const twoGroups = [group('breakfast', 'Завтраки', 3), group('full', 'Праздник', 50)];

interface HarnessProps {
    errors?: readonly WizardFieldError[];
    initial?: Partial<WizardState>;
    lists?: Partial<WizardLists>;
    onState?: (state: WizardState) => void;
}
function Harness({ errors = [], initial = {}, lists = {}, onState }: HarnessProps) {
    const [state, setState] = useState(() => ({ ...createInitialWizardState(), ...initial }));
    onState?.(state);
    return <MainStage state={state} onStateChange={setState} errors={errors} photo={null} onPhotoChange={() => {}}
        lists={{ categories: read(categories), groups: read(twoGroups), ...lists }} onFieldBlur={() => {}} recentUnits={[]} onUnitUsed={() => {}} hintGroupId={null} onHintGroupChange={() => {}} />;
}
function renderStage(width: number, props: HarnessProps = {}) {
    setViewport(width);
    let latest = createInitialWizardState();
    const view = render(<Harness {...props} onState={state => { latest = state; }} />);
    return { ...view, state: () => latest };
}

const categoryTrigger = () => screen.getByRole('button', { name: /^Тип блюда/ });
const groupTrigger = () => screen.getByRole('button', { name: /^Положить в группу/ });
const timeTrigger = () => screen.getByRole('button', { name: /^Время приготовления/ });
const option = (name: string | RegExp) => screen.getByRole('option', { name });

describe('MainStage: blocks 2–4', () => {
    it('UI-035: block 2 holds the dish types and groups, block 3 time, servings and difficulty, block 4 the description', () => {
        const { container } = renderStage(1280);
        const [, second, third, fourth] = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="field-group"]'));
        expect(within(second).getByRole('button', { name: /^Тип блюда/ })).toBeTruthy();
        expect(within(second).getByRole('button', { name: /^Положить в группу/ })).toBeTruthy();
        expect(within(third).getByRole('button', { name: /^Время приготовления/ })).toBeTruthy();
        expect(within(third).getByRole('spinbutton', { name: 'Порции' })).toBeTruthy();
        expect(within(third).getByRole('radiogroup', { name: 'Сложность' })).toBeTruthy();
        expect(within(fourth).getByRole('textbox', { name: 'Описание' })).toBeTruthy();
    });
});

describe('WizardSelectTrigger', () => {
    it('UI-043, UI-044: the dish type trigger looks like a field and shows the placeholder', () => {
        renderStage(375);
        const trigger = categoryTrigger();
        expect(trigger.getAttribute('aria-label')).toBe('Тип блюда: Выберите тип блюда');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.textContent).toContain('Выберите тип блюда');
        expectClasses(trigger, 'h-11', 'lg:h-10', 'px-4', 'gap-3', 'rounded-(--radius-control)', 'bg-card', 'border', 'border-input',
            'text-xs', 'font-medium', 'focus-visible:border-ring', 'focus-visible:ring-2', 'data-[state=open]:border-ring', 'disabled:opacity-50');
        expect(screen.getByText('Тип блюда', { selector: 'label span, p span' })).toBeTruthy();
    });

    it('UI-043, UI-044: chosen dish types are joined in list order with their count; the list controls are announced', async () => {
        const { state } = renderStage(1280);
        await userEvent.click(categoryTrigger());
        expect(categoryTrigger().getAttribute('aria-expanded')).toBe('true');
        const controls = categoryTrigger().getAttribute('aria-controls');
        expect(controls && document.getElementById(controls)).toBeTruthy();
        await userEvent.click(option('Салат'));
        await userEvent.click(option('Суп'));
        expect(state().categoryIds).toEqual(['salad', 'first-course']);
        expect(categoryTrigger().getAttribute('aria-label')).toBe('Тип блюда: Суп, Салат, выбрано: 2');
        expect(categoryTrigger().textContent).toBe('Суп, Салат2');
    });

    it('UI-044: a categories error marks the trigger and shows the message', () => {
        renderStage(375, { errors: [{ stage: 'main', field: 'categories', message: 'Выберите хотя бы один тип блюда', summary: 'Тип блюда' }] });
        const trigger = categoryTrigger();
        expect(trigger.getAttribute('aria-invalid')).toBe('true');
        const message = screen.getByText('Выберите хотя бы один тип блюда');
        expect(trigger.getAttribute('aria-describedby')?.split(' ')).toContain(message.closest('p')?.id);
    });

    it('UI-045: the groups trigger shows «Без группы» and is not required', () => {
        renderStage(375);
        const trigger = groupTrigger();
        expect(trigger.getAttribute('aria-label')).toBe('Положить в группу: Без группы');
        expect(trigger.textContent).toContain('Без группы');
        expect(screen.queryByText('Положить в группу')?.parentElement?.textContent).not.toContain('*');
    });
});

describe('WizardMultiSelect list', () => {
    it('UI-046: a desktop popover with search, a multiselectable listbox and toggling rows; «Готово» returns focus', async () => {
        const { state } = renderStage(1280);
        await userEvent.click(categoryTrigger());
        expect(screen.queryByRole('dialog', { name: 'Тип блюда' })).toBeNull();
        expect(screen.getByRole('searchbox')).toBeTruthy();
        const listbox = screen.getByRole('listbox', { name: 'Тип блюда' });
        expect(listbox.getAttribute('aria-multiselectable')).toBe('true');
        expectClasses(listbox, 'max-h-66', 'overflow-y-auto');
        const soup = option('Суп');
        expectClasses(soup, 'h-11');
        expect(soup.getAttribute('aria-selected')).toBe('false');
        await userEvent.click(soup);
        expect(option('Суп').getAttribute('aria-selected')).toBe('true');
        expect(state().categoryIds).toEqual(['first-course']);
        await userEvent.click(option('Суп'));
        expect(state().categoryIds).toEqual([]);
        await userEvent.click(screen.getByRole('button', { name: 'Готово' }));
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(document.activeElement).toBe(categoryTrigger());
    });

    it('UI-046: the search filters the options and «Ничего не найдено» shows when nothing matches', async () => {
        renderStage(1280);
        await userEvent.click(categoryTrigger());
        await userEvent.type(screen.getByRole('searchbox'), 'суп');
        expect(screen.getAllByRole('option').map(item => item.textContent)).toEqual(['Суп']);
        await userEvent.type(screen.getByRole('searchbox'), 'ыы');
        expect(screen.queryAllByRole('option')).toHaveLength(0);
        expect(screen.getByRole('status').textContent).toBe('Ничего не найдено');
    });

    it('UI-046: Esc closes the list and focus returns to the trigger', async () => {
        renderStage(1280);
        await userEvent.click(categoryTrigger());
        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(document.activeElement).toBe(categoryTrigger());
    });

    it('UI-046: below lg the list is a bottom sheet titled by the field label', async () => {
        renderStage(375);
        await userEvent.click(categoryTrigger());
        const sheet = screen.getByRole('dialog', { name: 'Тип блюда' });
        expect(within(sheet).getByRole('listbox', { name: 'Тип блюда' })).toBeTruthy();
        await userEvent.click(within(sheet).getByRole('button', { name: 'Готово' }));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('UI-045, UI-046: groups show «N/50»; a full group is disabled; search only from 8 groups', async () => {
        const { state, unmount } = renderStage(1280);
        await userEvent.click(groupTrigger());
        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(option('Завтраки 3/50')).toBeTruthy();
        const full = option('Праздник 50/50');
        expect(full.getAttribute('aria-disabled')).toBe('true');
        await userEvent.click(full);
        expect(state().groupIds).toEqual([]);
        await userEvent.click(option('Завтраки 3/50'));
        expect(state().groupIds).toEqual(['breakfast']);
        expect(groupTrigger().getAttribute('aria-label')).toBe('Положить в группу: Завтраки, выбрано: 1');
        unmount();
        const eight = Array.from({ length: 8 }, (_, index) => group(`g${index}`, `Группа ${index}`));
        renderStage(1280, { lists: { groups: read(eight) } });
        await userEvent.click(groupTrigger());
        expect(screen.getByRole('searchbox')).toBeTruthy();
    });

    it('UI-045: the groups list shows loading, error with retry and empty states', async () => {
        const retry = vi.fn();
        const { unmount } = renderStage(1280, { lists: { groups: read<RecipeGroupSummary[]>([], { loading: true, value: undefined }) } });
        await userEvent.click(groupTrigger());
        expect(screen.getByRole('status').textContent).toBe('Загрузка групп…');
        unmount();
        const second = renderStage(1280, { lists: { groups: read<RecipeGroupSummary[]>([], { error: true, value: undefined, retry }) } });
        await userEvent.click(groupTrigger());
        await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(retry).toHaveBeenCalledTimes(1);
        second.unmount();
        renderStage(1280, { lists: { groups: read<RecipeGroupSummary[]>([]) } });
        await userEvent.click(groupTrigger());
        expect(screen.getByText('Групп пока нет')).toBeTruthy();
    });
});

describe('RecipeWizard: option reads (#95)', () => {
    beforeEach(() => {
        service.listCategories.mockReset().mockResolvedValue(categories);
        service.listGroupSummaries.mockReset().mockResolvedValue(twoGroups);
        Element.prototype.scrollIntoView = vi.fn();
    });

    it('UI-044, UI-045: dish types and groups are read once per opening; opening a list issues no request', async () => {
        setViewport(1280);
        renderWithAuth(<RecipeWizard userId="user-1" draftStorage={null} onClose={vi.fn()} onOpenMyRecipes={vi.fn()} onSave={vi.fn()} />, memberAuth());
        await userEvent.click(categoryTrigger());
        await screen.findByRole('option', { name: 'Суп' });
        await userEvent.keyboard('{Escape}');
        await userEvent.click(categoryTrigger());
        await userEvent.keyboard('{Escape}');
        await userEvent.click(groupTrigger());
        await screen.findByRole('option', { name: 'Завтраки 3/50' });
        expect(service.listCategories).toHaveBeenCalledTimes(1);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
    });
});

describe('WizardTimeSelect', () => {
    it('UI-047, UI-048: the placeholder, six options in order with «Не указано» selected; a choice closes and returns focus', async () => {
        const { state } = renderStage(1280);
        const trigger = timeTrigger();
        expect(trigger.getAttribute('aria-label')).toBe('Время приготовления: Выберите время');
        await userEvent.click(trigger);
        const options = within(screen.getByRole('listbox', { name: 'Время приготовления' })).getAllByRole('option');
        expect(options.map(item => item.textContent)).toEqual(['Не указано', '15 мин', '30 мин', '60 мин', '90 мин', '120+ мин']);
        expect(options[0].getAttribute('aria-selected')).toBe('true');
        expectClasses(options[1], 'h-8', 'hover:bg-accent', 'focus-visible:bg-accent');
        await userEvent.click(option('120+ мин'));
        expect(state().cookingTime).toBe(120);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(document.activeElement).toBe(timeTrigger());
        expect(timeTrigger().textContent).toContain('120+ мин');
        expect(timeTrigger().getAttribute('aria-label')).toBe('Время приготовления: 120+ мин');
    });

    it('UI-047: «Не указано» returns the trigger to the placeholder', async () => {
        const { state } = renderStage(1280, { initial: { cookingTime: 30 } });
        await userEvent.click(timeTrigger());
        expect(option('30 мин').getAttribute('aria-selected')).toBe('true');
        await userEvent.click(option('Не указано'));
        expect(state().cookingTime).toBeNull();
        expect(timeTrigger().textContent).toContain('Выберите время');
    });

    it('UI-048: Esc closes without change', async () => {
        const { state } = renderStage(1280, { initial: { cookingTime: 60 } });
        await userEvent.click(timeTrigger());
        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(state().cookingTime).toBe(60);
    });

    it('UI-048: below lg a sheet with 44 high options and «Отмена» that closes without change', async () => {
        const { state } = renderStage(375, { initial: { cookingTime: 15 } });
        await userEvent.click(timeTrigger());
        const sheet = screen.getByRole('dialog', { name: 'Время приготовления' });
        expectClasses(within(sheet).getByRole('option', { name: '90 мин' }), 'h-11');
        await userEvent.click(within(sheet).getByRole('button', { name: 'Отмена' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(state().cookingTime).toBe(15);
    });
});

describe('WizardServingsStepper', () => {
    it('UI-049: a 1–100 spinbutton starting at 1; − is disabled at 1; buttons and arrows change it by 1', async () => {
        const { state } = renderStage(375);
        const value = screen.getByRole('spinbutton', { name: 'Порции' });
        expect(value.getAttribute('aria-valuenow')).toBe('1');
        expect(value.getAttribute('aria-valuemin')).toBe('1');
        expect(value.getAttribute('aria-valuemax')).toBe('100');
        expect((screen.getByRole('button', { name: 'Уменьшить порции' }) as HTMLButtonElement).disabled).toBe(true);
        await userEvent.click(screen.getByRole('button', { name: 'Увеличить порции' }));
        expect(state().servings).toBe(2);
        fireEvent.keyDown(value, { key: 'ArrowUp' });
        expect(state().servings).toBe(3);
        fireEvent.keyDown(value, { key: 'ArrowDown' });
        expect(state().servings).toBe(2);
        expect(screen.getByText('Порции').className).toContain('font-medium');
    });

    it('UI-049: + is disabled at 100 and the arrows stay in range', () => {
        const { state } = renderStage(375, { initial: { servings: 100 } });
        expect((screen.getByRole('button', { name: 'Увеличить порции' }) as HTMLButtonElement).disabled).toBe(true);
        fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Порции' }), { key: 'ArrowUp' });
        expect(state().servings).toBe(100);
    });
});

describe('WizardDifficulty', () => {
    it('UI-050: a radiogroup of three options with the card difficulty icon, «Средне» checked at start', () => {
        renderStage(375);
        const group = screen.getByRole('radiogroup', { name: 'Сложность' });
        expectClasses(group, 'bg-muted', 'p-1', 'gap-1', 'rounded-lg', 'w-full');
        const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
        expect(radios.map(radio => radio.closest('label')?.textContent)).toEqual(['Легко', 'Средне', 'Сложно']);
        expect(radios.map(radio => radio.checked)).toEqual([false, true, false]);
        expect(group.querySelectorAll('[data-slot="recipe-card-difficulty-dots"]')).toHaveLength(3);
        expectClasses(radios[1].closest('label'), 'h-14', 'rounded-md', 'has-checked:bg-sidebar-active-item', 'has-focus-visible:ring-2');
    });

    it('UI-050: a click and the arrow keys select', async () => {
        // user-event walks native radio groups with CSS.escape, which jsdom lacks; the browser does the walk itself.
        vi.stubGlobal('CSS', { escape: (value: string) => value.replace(/["\\]/g, '\\$&') });
        const { state } = renderStage(375);
        await userEvent.click(screen.getByRole('radio', { name: 'Сложно' }));
        expect(state().difficulty).toBe('hard');
        await userEvent.keyboard('{ArrowLeft}');
        await waitFor(() => expect(state().difficulty).toBe('medium'));
        vi.unstubAllGlobals();
    });
});

describe('WizardDescriptionField', () => {
    it('UI-051: an optional text area with the placeholder, the Markdown link and an always visible counter', async () => {
        renderStage(375);
        const area = screen.getByRole('textbox', { name: 'Описание' });
        expect(area.tagName).toBe('TEXTAREA');
        expect(area.hasAttribute('required')).toBe(false);
        expect(area.getAttribute('placeholder')).toBe('Например, история рецепта или совет по подаче');
        expectClasses(area, 'h-33', 'lg:h-30', 'px-3', 'py-2.5', 'bg-card', 'border-input', 'rounded-(--radius-control)');
        const counter = screen.getByText('0/1000');
        expectClasses(counter, 'text-xs', 'text-muted-foreground');
        const link = screen.getByRole('link', { name: /Поддерживается Markdown/ });
        expect(link.getAttribute('href')).toBe('https://www.markdownguide.org/cheat-sheet/');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toContain('noopener');
        expectClasses(link, 'text-xs', 'font-medium', 'underline', 'text-primary-hover', 'min-h-11', 'lg:min-h-6');
        await userEvent.type(area, 'Суп');
        expect(screen.getByText('3/1000')).toBeTruthy();
    });

    it('UI-051, UI-038: pasted text is cut at 1000', async () => {
        const { state } = renderStage(375);
        const area = screen.getByRole('textbox', { name: 'Описание' });
        await userEvent.click(area);
        await userEvent.paste('а'.repeat(1005));
        expect(state().description).toHaveLength(1000);
        expect(screen.getByText('1000/1000')).toBeTruthy();
    });

    it('UI-051: a description error marks the field', () => {
        renderStage(375, { errors: [{ stage: 'main', field: 'description', message: 'Слишком длинное описание', summary: 'Описание' }] });
        const area = screen.getByRole('textbox', { name: 'Описание' });
        expect(area.getAttribute('aria-invalid')).toBe('true');
        expect(area.getAttribute('aria-describedby')?.split(' ')).toContain(screen.getByText('Слишком длинное описание').closest('p')?.id);
    });
});
