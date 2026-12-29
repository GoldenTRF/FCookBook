import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeWizard } from '@/components/recipes/wizard/RecipeWizard';
import { StageTabs } from '@/components/recipes/wizard/StageTabs';
import { stageStatuses } from '@/components/recipes/wizard/wizard-stage-status';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardStage } from '@/types/recipe-wizard';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

// docs/ui-specs/create-recipe-wizard.md, phase 1 of #189: shell, Stage Tabs and stage change (UI-001…UI-020, UI-067…UI-069).

const scrollIntoView = vi.fn();

beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

function renderWizard(width: number, entry = '/recipes') {
    setViewport(width);
    const props = { userId: 'user-1', draftStorage: null, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave: vi.fn() };
    const view = renderWithAuth(<RecipeWizard {...props} />, memberAuth(), entry);
    return { ...view, props };
}

// No jest-dom in this repository: plain DOM assertions.
function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}
const hasClass = (element: Element | null, name: string) => element?.classList.contains(name) ?? false;

const tab = (name: string) => screen.getByRole('button', { name });
const tabSlot = (button: HTMLElement) => button.querySelector('[data-slot="tab-status"]');

describe('StageTabs', () => {
    function renderTabs(statuses: Partial<Record<WizardStage, 'done' | 'error'>> = {}, current: WizardStage = 'main', layout: 'mobile' | 'desktop' = 'mobile') {
        const onSelect = vi.fn();
        render(<StageTabs current={current} statuses={statuses} layout={layout} onSelect={onSelect} />);
        return onSelect;
    }

    it('UI-012: an ordered list of the four tabs in order', () => {
        renderTabs();
        const list = screen.getByRole('list');
        expect(list.tagName).toBe('OL');
        expect(within(list).getAllByRole('button').map(button => button.textContent)).toEqual(['Основное', 'Состав', 'Шаги', 'Готово']);
        expectClasses(list, 'border-b', 'border-border');
        expectClasses(tab('Основное'), 'h-11');
    });

    it('UI-012: desktop tabs are 40 high', () => {
        renderTabs({}, 'main', 'desktop');
        expectClasses(tab('Основное'), 'h-10', 'px-3');
    });

    it('UI-013: below lg every tab keeps a 14 px status slot, even when empty', () => {
        renderTabs({ main: 'done' });
        for (const name of ['Основное', 'Состав', 'Шаги', 'Готово']) expect(tabSlot(tab(name))).not.toBeNull();
    });

    it('UI-013: on desktop only a tab with a status has an icon slot', () => {
        renderTabs({ main: 'done' }, 'ingredients', 'desktop');
        expect(tabSlot(tab('Основное'))).not.toBeNull();
        expect(tabSlot(tab('Состав'))).toBeNull();
    });

    it('UI-014: the current tab has aria-current="step", medium foreground label and a foreground underline', () => {
        renderTabs({}, 'steps');
        expect(tab('Шаги')?.getAttribute('aria-current')).toBe('step');
        expect(tab('Основное').getAttribute('aria-current')).toBeNull();
        expectClasses(tab('Шаги'), 'font-medium', 'text-foreground');
        expectClasses(tab('Шаги').querySelector('[data-slot="tab-indicator"]'), 'bg-foreground');
        expect(tab('Основное').querySelector('[data-slot="tab-indicator"]')).toBeNull();
        expectClasses(tab('Основное'), 'text-muted-foreground');
    });

    it('UI-014: Done shows a primary check and a secondary-foreground label', () => {
        renderTabs({ main: 'done' }, 'steps');
        expectClasses(tab('Основное').querySelector('svg.lucide-check'), 'text-primary');
        expectClasses(tab('Основное'), 'text-secondary-foreground');
    });

    it('UI-014: Error shows a destructive alert icon, label and, when current, underline', () => {
        renderTabs({ main: 'error' });
        expectClasses(tab('Основное').querySelector('svg.lucide-circle-alert'), 'text-destructive');
        expectClasses(tab('Основное'), 'font-medium', 'text-destructive');
        expectClasses(tab('Основное').querySelector('[data-slot="tab-indicator"]'), 'bg-destructive');
    });

    it('UI-014, UI-067: keyboard focus shows a ring', () => {
        renderTabs();
        expectClasses(tab('Состав'), 'focus-visible:ring-2', 'focus-visible:ring-ring');
    });

    it('UI-016: click, Enter and Space select a tab', async () => {
        const user = userEvent.setup();
        const onSelect = renderTabs();
        await user.click(tab('Готово'));
        tab('Шаги').focus();
        await user.keyboard('{Enter}');
        tab('Состав').focus();
        await user.keyboard(' ');
        expect(onSelect.mock.calls).toEqual([['done'], ['steps'], ['ingredients']]);
    });
});

describe('stageStatuses', () => {
    it('UI-015: no status before any check', () => {
        expect(stageStatuses(createInitialWizardState(), [])).toEqual({});
    });

    it('UI-015: after a full check of an empty form, Основное and Состав are Error and Шаги is Done', () => {
        const statuses = stageStatuses(createInitialWizardState(), ['main', 'ingredients', 'steps', 'done']);
        expect(statuses).toMatchObject({ main: 'error', ingredients: 'error', steps: 'done' });
    });

    it('UI-015: an Error turns into Done once the last error is fixed; unchecked stages stay without status', () => {
        const state = { ...createInitialWizardState(), title: 'Борщ', categoryIds: ['soup'] };
        expect(stageStatuses(state, ['main'])).toEqual({ main: 'done' });
    });
});

describe('RecipeWizard, phone and tablet', () => {
    it('UI-001: renders the Wizard Header over the app without changing the address or showing the sidebar', () => {
        renderWizard(375);
        screen.getByRole('heading', { level: 1, name: 'Новый рецепт' });
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(screen.queryByRole('navigation', { name: 'Основная навигация' })).toBeNull();
    });

    it('UI-002…UI-005: the header holds ×, the title and «Сохранить» in order; × closes and «Сохранить» runs the full save check (UI-030)', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(375);
        const header = screen.getByRole('banner');
        expectClasses(header, 'sticky', 'top-0', 'h-14', 'bg-background');
        const controls = within(header).getAllByRole('button');
        expect(controls.map(button => button.getAttribute('aria-label') ?? button.textContent)).toEqual(['Закрыть создание рецепта', 'Сохранить']);
        expectClasses(controls[0], 'size-11');
        expectClasses(controls[1], 'h-11', 'text-primary', 'text-base');
        expectClasses(within(header).getByRole('heading', { level: 1 }), 'truncate', 'min-w-0', 'flex-1');
        await user.click(controls[0]);
        expect(props.onClose).toHaveBeenCalledTimes(1);
        await user.click(controls[1]);
        expect(props.onSave).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toBeTruthy();
    });

    it('UI-006: the header gets the bar shadow only when the page is scrolled', () => {
        renderWizard(375);
        const header = screen.getByRole('banner');
        expect(hasClass(header, 'shadow-(--shadow-bar)')).toBe(false);
        Object.defineProperty(window, 'scrollY', { configurable: true, value: 120 });
        fireEvent.scroll(window);
        expectClasses(header, 'shadow-(--shadow-bar)');
        Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
        fireEvent.scroll(window);
        expect(hasClass(header, 'shadow-(--shadow-bar)')).toBe(false);
    });

    it('UI-007: tabs and body sit in a 640 column from md, with 16 px side padding below', () => {
        renderWizard(800);
        const column = screen.getByRole('list').closest('[data-slot="wizard-column"]');
        expectClasses(column, 'px-4', 'md:max-w-160', 'md:px-0', 'mx-auto');
    });

    it('UI-011: the required note is the first line of the body, 12/16', () => {
        renderWizard(375);
        const note = screen.getByText('Поля, отмеченные *, обязательны');
        expectClasses(note, 'text-xs', 'text-muted-foreground');
        expect(note.compareDocumentPosition(screen.getByRole('heading', { level: 2 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('UI-017: the first stage opens with the h2 «Основное», not focused on open', () => {
        renderWizard(375);
        const heading = screen.getByRole('heading', { level: 2, name: 'Основное' });
        expect(heading?.getAttribute('tabindex')).toBe('-1');
        expectClasses(heading, 'text-base', 'font-semibold', 'text-foreground');
        expect(heading.querySelector('svg.lucide-file-text')?.getAttribute('aria-hidden')).toBe('true');
        expect(document.activeElement).not.toBe(heading);
        expect(screen.getByRole('status').textContent).toBe('');
    });

    it('UI-016…UI-020: a tab opens its stage, focuses its h2, scrolls the tabs up, announces it and adds no history entry', async () => {
        const user = userEvent.setup();
        renderWizard(375);
        await user.click(tab('Шаги'));
        const heading = screen.getByRole('heading', { level: 2, name: 'Приготовление' });
        expect(document.activeElement).toBe(heading);
        expect(tab('Шаги')?.getAttribute('aria-current')).toBe('step');
        // The «Шаги» stage has its own polite region (create-recipe-steps UI-021, UI-022).
        expect(screen.getAllByRole('status').map(region => region.textContent)).toContain('Этап 3 из 4: Шаги');
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByRole('navigation', { name: 'Этапы' }));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await user.click(tab('Состав'));
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Ингредиенты' }));
        expect(screen.getByRole('status').textContent).toBe('Этап 2 из 4: Состав');
        await user.click(tab('Готово'));
        expect(screen.getByRole('heading', { level: 2, name: 'Готово' }).querySelector('svg.lucide-circle-check')).not.toBeNull();
    });

    it('UI-018: the stage slides in only without reduced motion, and the tabs stop below the sticky header', async () => {
        const user = userEvent.setup();
        renderWizard(375);
        await user.click(tab('Шаги'));
        const stage = screen.getByRole('heading', { level: 2 }).closest('[data-slot="wizard-stage"]');
        expectClasses(stage, 'motion-safe:animate-in', 'motion-safe:slide-in-from-right-8', 'motion-safe:duration-250');
        expectClasses(screen.getByRole('navigation', { name: 'Этапы' }), 'scroll-mt-14');
    });
});

describe('RecipeWizard, desktop', () => {
    it('UI-008: the sidebar is shown with no active item and no Wizard Header', () => {
        renderWizard(1280, '/my-recipes');
        const sidebar = screen.getByRole('navigation', { name: 'Основная навигация' });
        expect(within(sidebar).getByRole('link', { name: 'Мои рецепты' }).getAttribute('aria-current')).toBeNull();
        expect(sidebar.querySelector('[data-slot="nav-indicator"]')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Закрыть создание рецепта' })).toBeNull();
        expectClasses(screen.getByRole('list').closest('[data-slot="wizard-column"]'), 'max-w-200', 'py-8', 'gap-6');
    });

    it('UI-009: «← Мои рецепты» calls the leave action', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(1280);
        const back = screen.getByRole('button', { name: 'Мои рецепты' });
        expectClasses(back, 'h-6', 'text-sm', 'text-muted-foreground');
        expect(back.querySelector('svg.lucide-arrow-left')?.getAttribute('aria-hidden')).toBe('true');
        await user.click(back);
        expect(props.onOpenMyRecipes).toHaveBeenCalledTimes(1);
    });

    it('UI-010, UI-011: serif H1, a 40 high «Сохранить» and the 14/20 required note in the page header', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(1280);
        expectClasses(screen.getByRole('heading', { level: 1, name: 'Новый рецепт' }), 'font-serif', 'font-semibold', 'flex-1');
        const save = screen.getByRole('button', { name: 'Сохранить' });
        expectClasses(save, 'h-10', 'text-primary');
        expectClasses(screen.getByText('Поля, отмеченные *, обязательны'), 'text-sm', 'text-muted-foreground');
        await user.click(save);
        expect(props.onSave).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toBeTruthy();
    });

    it('UI-067: focus order is back link, «Сохранить», tabs, stage', () => {
        renderWizard(1280);
        const order = [screen.getByRole('button', { name: 'Мои рецепты' }), screen.getByRole('button', { name: 'Сохранить' }),
            tab('Основное'), screen.getByRole('heading', { level: 2 })];
        for (let index = 1; index < order.length; index++) {
            expect(order[index - 1].compareDocumentPosition(order[index]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        }
    });

    it('UI-012: desktop tabs use the desktop layout', () => {
        renderWizard(1280);
        expectClasses(tab('Основное'), 'h-10');
    });
});
