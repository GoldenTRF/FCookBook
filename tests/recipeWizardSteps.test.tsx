import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeWizard } from '@/components/recipes/wizard/RecipeWizard';
import { StepsStage } from '@/components/recipes/wizard/StepsStage';
import { StepSplitNotice } from '@/components/recipes/wizard/StepSplitNotice';
import type { WizardLists } from '@/components/recipes/wizard/wizard-stage-props';
import { createInitialWizardState, toFullRecipeDraft } from '@/lib/recipe-wizard-validation';
import type { WizardState, WizardStep } from '@/types/recipe-wizard';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-steps.md, phase 1 of #193: step list, Step Editor, fields, reorder and delete (UI-001…UI-022).

vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));
const lists: WizardLists = {
    categories: { loading: false, error: false, value: [], retry: () => {}, settled: true },
    groups: { loading: false, error: false, value: [], retry: () => {}, settled: true }
};

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
});

// No jest-dom in this repository: plain DOM assertions.
function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const step = (id: string, title = '', body = ''): WizardStep => ({ id, title, body });

let latest: WizardState = createInitialWizardState();
function Harness({ steps, onState }: { steps?: WizardStep[]; onState(state: WizardState): void }) {
    const [state, setState] = useState<WizardState>(() => ({ ...createInitialWizardState(), ...(steps && { steps }) }));
    onState(state);
    return <StepsStage state={state} onStateChange={setState} errors={[]} photo={null} onPhotoChange={() => {}} lists={lists} onFieldBlur={() => {}} recentUnits={[]} onUnitUsed={() => {}} hintGroupId={null} onHintGroupChange={() => {}} />;
}

function renderStage(width: number, steps?: WizardStep[]) {
    setViewport(width);
    return render(<Harness steps={steps} onState={state => { latest = state; }} />);
}

const list = () => screen.getByRole('list');
const items = () => within(list()).queryAllByRole('listitem');
const button = (name: string) => screen.getByRole('button', { name });
const description = (position: number) => screen.getByRole('textbox', { name: `Описание шага ${position}` });
const titleOf = (item: HTMLElement) => within(item).getByRole('textbox', { name: 'Название шага' });
const describedText = (element: HTMLElement) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(id => document.getElementById(id)?.textContent ?? '');
const status = () => screen.getByRole('status');
const three = () => [step('a', 'Тесто', 'Замесите'), step('b', '', 'Раскатайте'), step('c', '', 'Выпекайте')];

describe('StepsStage: list, adding and the Step Editor', () => {
    it('UI-001, UI-002: a new recipe shows an ol with one empty step; ↑ and ↓ disabled, delete enabled', () => {
        renderStage(375);
        expect(list().tagName).toBe('OL');
        expectClasses(list(), 'flex', 'flex-col', 'gap-3');
        expect(items()).toHaveLength(1);
        expect(latest.steps).toHaveLength(1);
        expect(latest.steps[0]).toMatchObject({ title: '', body: '' });
        expect(button('Переместить шаг 1 выше').hasAttribute('disabled')).toBe(true);
        expect(button('Переместить шаг 1 ниже').hasAttribute('disabled')).toBe(true);
        expect(button('Удалить шаг 1').hasAttribute('disabled')).toBe(false);
    });

    it('UI-001: existing steps render one item each and are not reseeded', () => {
        renderStage(375, three());
        expect(items()).toHaveLength(3);
        expect(latest.steps.map(item => item.id)).toEqual(['a', 'b', 'c']);
    });

    it('UI-003: deleting the only step leaves an empty list and only «Добавить шаг», with no empty text', async () => {
        renderStage(375);
        await userEvent.click(button('Удалить шаг 1'));
        expect(items()).toHaveLength(0);
        expect(latest.steps).toEqual([]);
        expect(button('Добавить шаг')).toBeTruthy();
        expect(screen.queryByText(/нет шагов|пока/i)).toBeNull();
    });

    it('UI-004: «Добавить шаг» is an Outline button with a plus icon, full width 44 below lg and hug 40 on desktop', () => {
        renderStage(375);
        const add = button('Добавить шаг');
        expectClasses(add, 'h-11', 'w-full', 'lg:h-10', 'lg:w-fit', 'bg-card', 'border-input', 'rounded-(--radius-control)', 'gap-2', 'px-4');
        expect(add.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(list().nextElementSibling).toBe(add);
        expectClasses(list().parentElement, 'gap-4');
    });

    it('UI-004, UI-014: «Добавить шаг» appends an empty step, scrolls to it and focuses its description', async () => {
        renderStage(375, three());
        await userEvent.click(button('Добавить шаг'));
        expect(items()).toHaveLength(4);
        expect(latest.steps[3]).toMatchObject({ title: '', body: '' });
        expect(document.activeElement).toBe(description(4));
        expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    });

    it('UI-005: each step is a --sidebar block, radius 12, no border, gap 12, padding 12 below lg and 16 on desktop', () => {
        renderStage(375);
        const block = items()[0];
        expectClasses(block, 'bg-sidebar', 'rounded-[calc(var(--radius)-2px)]', 'flex', 'flex-col', 'gap-3', 'p-3', 'lg:p-4');
        expect(block.className).not.toMatch(/\bborder\b/);
    });

    it('UI-006, UI-007, UI-008: header row with a decorative badge and «Шаг N», even when the step has a title', () => {
        renderStage(1280, three());
        const second = items()[1];
        const label = within(second).getByText('Шаг 2');
        expectClasses(label, 'text-sm', 'font-semibold', 'text-foreground', 'flex-1');
        const row = label.parentElement;
        expectClasses(row, 'flex', 'items-center', 'gap-1', 'h-11', 'lg:h-10');
        const badge = row?.firstElementChild ?? null;
        expectClasses(badge, 'size-6', 'rounded-full', 'bg-primary', 'text-primary-foreground', 'text-xs', 'font-semibold');
        expect(badge?.textContent).toBe('2');
        expect(badge?.getAttribute('aria-hidden')).toBe('true');
        expect(within(items()[0]).getByText('Шаг 1')).toBeTruthy();
        expect(screen.queryByText('Тесто', { selector: 'span,p,h3' })).toBeNull();
    });

    it('UI-009: up, down and delete ghost icon buttons in order, 44 radius 7 below lg and 40 radius 5 on desktop', () => {
        renderStage(375, three());
        const buttons = within(items()[1]).getAllByRole('button');
        expect(buttons.map(item => item.getAttribute('aria-label'))).toEqual(['Переместить шаг 2 выше', 'Переместить шаг 2 ниже', 'Удалить шаг 2']);
        for (const item of buttons) {
            expectClasses(item, 'size-11', 'rounded-[7px]', 'lg:size-10', 'lg:rounded-(--radius-control)', 'text-foreground');
            expect(item.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        }
        expect(buttons[0].parentElement?.className).not.toMatch(/\bgap-/);
    });

    it('UI-010: first has ↑ disabled, last has ↓ disabled, middle has both enabled', () => {
        renderStage(375, three());
        expect(button('Переместить шаг 1 выше').hasAttribute('disabled')).toBe(true);
        expect(button('Переместить шаг 1 ниже').hasAttribute('disabled')).toBe(false);
        expect(button('Переместить шаг 2 выше').hasAttribute('disabled')).toBe(false);
        expect(button('Переместить шаг 2 ниже').hasAttribute('disabled')).toBe(false);
        expect(button('Переместить шаг 3 выше').hasAttribute('disabled')).toBe(false);
        expect(button('Переместить шаг 3 ниже').hasAttribute('disabled')).toBe(true);
        expect(button('Удалить шаг 3').hasAttribute('disabled')).toBe(false);
    });
});

describe('StepEditor: fields', () => {
    it('UI-011: «Название шага» is an optional labelled field with its placeholder and the wizard input look', () => {
        renderStage(375);
        const field = titleOf(items()[0]);
        expect(field.getAttribute('placeholder')).toBe('Например, Тесто');
        expect(field.hasAttribute('required')).toBe(false);
        expectClasses(field, 'h-11', 'lg:h-10', 'bg-card', 'rounded-(--radius-control)');
        const label = within(items()[0]).getByText('Название шага');
        expectClasses(label.closest('label'), 'text-sm', 'font-medium', 'text-foreground');
        expect(label.closest('label')?.textContent).not.toContain('*');
    });

    it('UI-012: the title stops at 50 characters; «N/50» is always visible inside the field and described', async () => {
        renderStage(375);
        const field = titleOf(items()[0]);
        expect(describedText(field)).toContain('0/50');
        await userEvent.type(field, 'а'.repeat(55));
        expect((field as HTMLInputElement).value).toHaveLength(50);
        expect(describedText(field)).toContain('50/50');
        expect(latest.steps[0].title).toHaveLength(50);
        const counter = within(items()[0]).getByText('50/50');
        expectClasses(counter, 'text-xs', 'text-muted-foreground', 'absolute');
    });

    it('UI-013: the description has no visible label, its name, placeholder, minimum heights and grows with content', async () => {
        renderStage(375);
        const area = description(1);
        expect(area.tagName).toBe('TEXTAREA');
        expect(area.getAttribute('placeholder')).toBe('Опишите, что нужно сделать');
        expectClasses(area, 'min-h-33', 'lg:min-h-30', 'field-sizing-content', 'bg-card', 'border-input', 'px-3', 'py-2.5', 'rounded-(--radius-control)');
        expect(within(items()[0]).queryByText('Описание шага 1')).toBeNull();
        await userEvent.type(area, 'Строка{Enter}Вторая');
        expect(latest.steps[0].body).toBe('Строка\nВторая');
    });

    it('UI-014: the description uses the --ring focus border', () => {
        renderStage(375);
        expectClasses(description(1), 'focus-visible:border-ring');
    });

    it('UI-015, UI-016: a 280-character paste is kept whole; «N/150» counts the trimmed value and is described', async () => {
        renderStage(375);
        const area = description(1);
        expect(describedText(area)).toContain('0/150');
        fireEvent.change(area, { target: { value: `  ${'б'.repeat(280)}  ` } });
        expect((area as HTMLTextAreaElement).value).toBe(`  ${'б'.repeat(280)}  `);
        expect(describedText(area)).toContain('280/150');
        const footer = within(items()[0]).getByText('280/150').parentElement;
        expectClasses(footer, 'h-11', 'lg:h-6', 'flex', 'items-center');
    });

    it('UI-017: over 150 the counter turns destructive, the field is invalid with the error; it clears at 150', () => {
        renderStage(375);
        const area = description(1);
        fireEvent.change(area, { target: { value: 'в'.repeat(151) } });
        expect(area.getAttribute('aria-invalid')).toBe('true');
        expect(describedText(area)).toContain('Сократите шаг до 150 символов');
        expectClasses(within(items()[0]).getByText('151/150'), 'text-destructive');
        expectClasses(area, 'aria-invalid:border-destructive');
        fireEvent.change(area, { target: { value: 'в'.repeat(150) } });
        expect(area.getAttribute('aria-invalid')).toBeNull();
        expect(screen.queryByText('Сократите шаг до 150 символов')).toBeNull();
        expectClasses(within(items()[0]).getByText('150/150'), 'text-muted-foreground');
    });

    it('UI-019: empty steps are dropped on save; the rest keep their order, trimmed', () => {
        renderStage(375, [step('a'), step('b', '', '  Разогрейте духовку '), step('c')]);
        expect(toFullRecipeDraft(latest).steps).toEqual([{ title: '', body: 'Разогрейте духовку' }]);
    });
});

describe('StepsStage: reorder and delete', () => {
    it('UI-020, UI-021: ↓ swaps with the next step, keeps focus on ↓ and announces the new position', async () => {
        renderStage(375, three());
        await userEvent.click(button('Переместить шаг 1 ниже'));
        expect(latest.steps.map(item => item.id)).toEqual(['b', 'a', 'c']);
        expect((description(2) as HTMLTextAreaElement).value).toBe('Замесите');
        expect((titleOf(items()[1]) as HTMLInputElement).value).toBe('Тесто');
        expect(document.activeElement).toBe(button('Переместить шаг 2 ниже'));
        expect(status().textContent).toBe('Шаг перемещён на позицию 2');
    });

    it('UI-020: reaching the last position moves focus to the other arrow of the same step', async () => {
        renderStage(375, three());
        await userEvent.click(button('Переместить шаг 2 ниже'));
        expect(latest.steps.map(item => item.id)).toEqual(['a', 'c', 'b']);
        expect(document.activeElement).toBe(button('Переместить шаг 3 выше'));
        expect(status().textContent).toBe('Шаг перемещён на позицию 3');
    });

    it('UI-020: ↑ swaps with the previous step; at the first position focus moves to ↓; the error state moves too', async () => {
        renderStage(375, [step('a', '', 'Первый'), step('b', '', 'г'.repeat(151))]);
        await userEvent.click(button('Переместить шаг 2 выше'));
        expect(latest.steps.map(item => item.id)).toEqual(['b', 'a']);
        expect(description(1).getAttribute('aria-invalid')).toBe('true');
        expect(description(2).getAttribute('aria-invalid')).toBeNull();
        expect(document.activeElement).toBe(button('Переместить шаг 1 ниже'));
        expect(status().textContent).toBe('Шаг перемещён на позицию 1');
    });

    it('UI-022: delete removes the step at once, renumbers, focuses the description now at that position and announces', async () => {
        renderStage(375, three());
        await userEvent.click(button('Удалить шаг 2'));
        expect(latest.steps.map(item => item.id)).toEqual(['a', 'c']);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(within(items()[1]).getByText('Шаг 2')).toBeTruthy();
        expect(document.activeElement).toBe(description(2));
        expect((description(2) as HTMLTextAreaElement).value).toBe('Выпекайте');
        expect(status().textContent).toBe('Шаг 2 удалён');
    });

    it('UI-022: deleting the last step focuses the new last description; deleting the only one focuses «Добавить шаг»', async () => {
        renderStage(375, three().slice(0, 2));
        await userEvent.click(button('Удалить шаг 2'));
        expect(document.activeElement).toBe(description(1));
        expect(status().textContent).toBe('Шаг 2 удалён');
        await userEvent.click(button('Удалить шаг 1'));
        expect(document.activeElement).toBe(button('Добавить шаг'));
        expect(status().textContent).toBe('Шаг 1 удалён');
    });
});

describe('RecipeWizard: steps on save', () => {
    function renderWizard() {
        setViewport(375);
        const props = { userId: 'user-1', draftStorage: null, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave: vi.fn() };
        renderWithAuth(<RecipeWizard {...props} />, memberAuth());
        return props;
    }
    const stepsTab = () => screen.getByRole('button', { name: /^Шаги/ });

    it('UI-018: «Далее» on «Шаги» does not check steps; save lists the over-limit step and its link focuses the description', async () => {
        const props = renderWizard();
        await userEvent.click(stepsTab());
        fireEvent.change(description(1), { target: { value: 'д'.repeat(151) } });
        await userEvent.click(button('Далее'));
        expect(screen.getByText('Этап 4 из 4')).toBeTruthy();
        await userEvent.click(button('Сохранить'));
        expect(props.onSave).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole('link', { name: 'Описание шага 1 — не длиннее 150 символов' }));
        expect(document.activeElement).toBe(description(1));
    });
});

describe('RecipeWizard: an emptied step list stays empty', () => {
    it('UI-002, UI-003: after deleting every step, leaving «Шаги» and coming back shows no items', async () => {
        setViewport(375);
        renderWithAuth(<RecipeWizard userId="user-1" draftStorage={null} onClose={vi.fn()} onOpenMyRecipes={vi.fn()} onSave={vi.fn()} />, memberAuth());
        const descriptions = () => screen.queryAllByRole('textbox', { name: /^Описание шага/ });
        await userEvent.click(screen.getByRole('button', { name: /^Шаги/ }));
        expect(descriptions()).toHaveLength(1);
        await userEvent.click(button('Удалить шаг 1'));
        await userEvent.click(screen.getByRole('button', { name: /^Основное/ }));
        await userEvent.click(screen.getByRole('button', { name: /^Шаги/ }));
        expect(descriptions()).toHaveLength(0);
        expect(button('Добавить шаг')).toBeTruthy();
    });
});

// Phase 2 of #193: paste split (UI-023…UI-027), platforms (UI-028…UI-030) and the live region (UI-031).
const FIVE = 'Разогрейте духовку до 180 градусов.\n\nСмешайте муку и сахар.\n \nДобавьте яйца.\n\n\nВылейте в форму.\n\nВыпекайте 40 минут.';
const notice = () => screen.queryByRole('status', { name: /^Разбить текст/ });
async function pasteInto(position: number, text: string) {
    await userEvent.click(description(position));
    await userEvent.paste(text);
}

describe('StepEditor: paste split notice', () => {
    it('UI-023: a paste that changes nothing does not make the next typed character offer the split', async () => {
        renderStage(375, [step('a', '', 'Замесите тесто.\n\nРаскатайте.')]);
        await userEvent.click(description(1));
        fireEvent.paste(description(1));
        await userEvent.keyboard('!');
        expect(description(1)).toHaveProperty('value', 'Замесите тесто.\n\nРаскатайте.!');
        expect(notice()).toBeNull();
    });

    it('UI-023, UI-024: pasting five blank-line paragraphs shows «Разбить текст на 5 шагов?» under that description', async () => {
        renderStage(375, three());
        await userEvent.clear(description(2));
        await pasteInto(2, FIVE);
        const region = notice();
        expect(region).not.toBeNull();
        expect(region?.textContent).toContain('Разбить текст на 5 шагов?');
        expect(region?.textContent).toContain('Каждый абзац станет отдельным шагом.');
        expect(within(items()[1]).getByRole('status', { name: /^Разбить текст/ })).toBe(region);
        expectClasses(region, 'bg-muted', 'p-4', 'gap-x-3', 'border-0', 'rounded-[calc(var(--radius)-2px)]');
        expectClasses(region?.querySelector('svg') ?? null, 'size-5');
        expect(region?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expectClasses(button('Разбить'), 'h-11', 'lg:h-10', 'bg-primary', 'text-primary-foreground');
        expectClasses(button('Оставить одним шагом'), 'h-11', 'lg:h-10', 'flex-1', 'bg-card', 'border-input');
        expect(region?.parentElement?.lastElementChild).toBe(button('Разбить').parentElement);
    });

    it('UI-023: a paste with single line breaks or numbering only, or typed paragraphs, shows no notice', async () => {
        renderStage(375, [step('a')]);
        await pasteInto(1, '1. Разогрейте духовку.\n2) Смешайте муку.\nШаг 3: Выпекайте.');
        expect(notice()).toBeNull();
        await userEvent.clear(description(1));
        await userEvent.type(description(1), 'Первый{enter}{enter}Второй');
        expect(notice()).toBeNull();
    });

    it('UI-023: the whole resulting content counts, so a paste after existing text can reach two paragraphs', async () => {
        renderStage(375, [step('a', '', 'Замесите тесто.')]);
        await userEvent.click(description(1));
        await userEvent.keyboard('{End}');
        await userEvent.paste('\n\nРаскатайте.');
        expect(notice()?.textContent).toContain('Разбить текст на 2 шага?');
    });

    it('UI-027: «Оставить одним шагом» hides the notice, keeps the text and focuses the description', async () => {
        renderStage(375, [step('a')]);
        await pasteInto(1, FIVE);
        await userEvent.click(button('Оставить одним шагом'));
        expect(notice()).toBeNull();
        expect(latest.steps).toHaveLength(1);
        expect(latest.steps[0].body).toBe(FIVE);
        expect(document.activeElement).toBe(description(1));
    });

    it('UI-027: the next input hides it, blur and other steps do not, a new multi-paragraph paste shows it again', async () => {
        renderStage(375, [step('a'), step('b')]);
        await pasteInto(1, FIVE);
        await userEvent.type(description(2), 'x');
        await userEvent.click(button('Переместить шаг 2 выше'));
        expect(notice()).not.toBeNull();
        await userEvent.type(description(2), 'y');
        expect(notice()).toBeNull();
        // Step «b» («x») now sits first; the new paste joins its text.
        await userEvent.click(description(1));
        await userEvent.keyboard('{End}');
        await userEvent.paste('\n\nЕщё абзац.');
        expect(notice()?.textContent).toContain('Разбить текст на 2 шага?');
    });

    it('UI-030: tab order within a step ends with the notice buttons; disabled arrows are skipped; then «Добавить шаг»', async () => {
        renderStage(375, [step('a'), step('b')]);
        await pasteInto(2, FIVE);
        (document.activeElement as HTMLElement).blur();
        const order: string[] = [];
        for (let press = 0; press < 11; press += 1) {
            await userEvent.tab();
            const active = document.activeElement as HTMLElement;
            order.push(active.getAttribute('aria-label') ?? active.textContent ?? '');
        }
        expect(order).toEqual([
            'Переместить шаг 1 ниже', 'Удалить шаг 1', '0/50', 'Описание шага 1',
            'Переместить шаг 2 выше', 'Удалить шаг 2', '0/50', 'Описание шага 2', 'Разбить', 'Оставить одним шагом', 'Добавить шаг'
        ].map(name => name === '0/50' ? '' : name));
    });
});

describe('StepsStage: «Разбить» and the live region', () => {
    it('UI-025: «Разбить» keeps paragraph 1, inserts the rest after the step, hides the notice, focuses and announces', async () => {
        renderStage(375, [step('a'), step('z', 'Финал', 'Подавайте')]);
        await pasteInto(1, FIVE);
        await userEvent.click(button('Разбить'));
        expect(latest.steps.map(item => item.body)).toEqual([
            'Разогрейте духовку до 180 градусов.', 'Смешайте муку и сахар.', 'Добавьте яйца.', 'Вылейте в форму.', 'Выпекайте 40 минут.', 'Подавайте'
        ]);
        expect(latest.steps.slice(1, 5).every(item => item.title === '')).toBe(true);
        expect(new Set(latest.steps.map(item => item.id)).size).toBe(6);
        expect(items()).toHaveLength(6);
        expect(screen.getByText('Шаг 6')).toBeTruthy();
        expect(notice()).toBeNull();
        expect(document.activeElement).toBe(description(1));
        expect(screen.getByText('Создано шагов: 4')).toBeTruthy();
    });

    it('UI-026: a paragraph over 150 characters is kept whole and shows the over-limit state', async () => {
        renderStage(375, [step('a')]);
        const long = 'д'.repeat(200);
        await pasteInto(1, `Коротко.\n\n${long}`);
        await userEvent.click(button('Разбить'));
        expect((description(2) as HTMLTextAreaElement).value).toBe(long);
        expect(description(2).getAttribute('aria-invalid')).toBe('true');
        expect(describedText(description(2))).toContain('Сократите шаг до 150 символов');
    });

    it('UI-031: one polite region; two moves to the same position are announced again as a new message', async () => {
        renderStage(375, three());
        const regions = screen.getAllByRole('status');
        expect(regions).toHaveLength(1);
        expect(regions[0].getAttribute('aria-live') ?? 'polite').toBe('polite');
        await userEvent.click(button('Переместить шаг 1 ниже'));
        const first = regions[0].firstElementChild;
        expect(first?.textContent).toBe('Шаг перемещён на позицию 2');
        await userEvent.click(button('Переместить шаг 2 выше'));
        await userEvent.click(button('Переместить шаг 1 ниже'));
        const repeated = regions[0].firstElementChild;
        expect(repeated?.textContent).toBe('Шаг перемещён на позицию 2');
        expect(repeated).not.toBe(first);
        expect(regions[0].children).toHaveLength(1);
    });
});

describe('StepSplitNotice: title', () => {
    it.each([[2, '2 шага'], [5, '5 шагов'], [21, '21 шаг'], [11, '11 шагов'], [22, '22 шага']])(
        'UI-024 (owner decision 2026-12-29): %i paragraphs read «Разбить текст на %s?»', (count, words) => {
            render(<StepSplitNotice count={count} onSplit={vi.fn()} onKeep={vi.fn()} />);
            expect(screen.getByRole('status', { name: `Разбить текст на ${words}?` })).toBeTruthy();
        });
});
