import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeWizard } from '@/components/recipes/wizard/RecipeWizard';
import type { Category } from '@/types/recipes';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

const processRecipeImage = vi.hoisted(() => vi.fn());
vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(),
    processRecipeImage
}));
const categories: Category[] = [{ id: 'soup', name: 'Суп' }];
vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => categories), listGroupSummaries: vi.fn(async () => []) } }));

// docs/ui-specs/create-recipe-wizard.md, phase 4 of #189: bottom bar, «Далее» and full save checks, error summary
// (UI-021…UI-034, UI-067…UI-069).

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    processRecipeImage.mockReset().mockResolvedValue({});
});

afterEach(() => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
});

function renderWizard(width: number) {
    setViewport(width);
    const props = { userId: 'user-1', draftStorage: null, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave: vi.fn() };
    const view = renderWithAuth(<RecipeWizard {...props} />, memberAuth());
    return { ...view, props };
}

function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const button = (name: string) => screen.getByRole('button', { name });
const bar = () => screen.getByText(/^Этап \d из 4$/).closest('[data-slot="wizard-bottom-bar"]');
const titleInput = () => screen.getByRole('textbox', { name: 'Название' });
const tabStatus = (name: string) => {
    const tab = button(name);
    if (tab.querySelector('svg.lucide-circle-alert')) return 'error';
    return tab.querySelector('svg.lucide-check') ? 'done' : 'none';
};
const summary = () => screen.queryByRole('alert');

const quickEntry = () => screen.getByRole('textbox', { name: 'Быстрый ввод ингредиента' });

async function addIngredient(line: string) {
    await userEvent.type(quickEntry(), `${line}{Enter}`);
}

async function fillMain() {
    await userEvent.type(titleInput(), 'Борщ');
    await chooseSoup();
}

async function chooseSoup() {
    await userEvent.click(screen.getByRole('button', { name: /^Тип блюда/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Суп' }));
    await userEvent.keyboard('{Escape}');
}

describe('Wizard Bottom Bar', () => {
    it('UI-021, UI-022: below lg a sticky bar with the centred step label above a full-width 44 high primary', () => {
        renderWizard(375);
        expectClasses(bar(), 'sticky', 'bottom-0', 'bg-background', 'shadow-(--shadow-bar-up)', 'px-4', 'pt-2', 'pb-3', 'gap-2');
        expectClasses(screen.getByText('Этап 1 из 4'), 'text-sm', 'text-muted-foreground', 'text-center');
        expectClasses(button('Далее'), 'h-11', 'flex-1');
    });

    it('UI-021: desktop bar has an 800 row with «Назад», the label and a 40 high primary in order', async () => {
        renderWizard(1280);
        await userEvent.click(button('Состав'));
        expectClasses(bar(), 'sticky', 'bottom-0', 'py-3', 'shadow-(--shadow-bar-up)');
        const row = bar()?.querySelector('.max-w-200');
        expect(Array.from(row?.children ?? []).map(child => child.textContent)).toEqual(['Назад', 'Этап 2 из 4', 'Далее']);
        expectClasses(button('Далее'), 'h-10');
        expectClasses(button('Назад'), 'h-10');
    });

    it('UI-023: «Назад» is hidden on stage 1 and opens the previous stage on stages 2–4', async () => {
        renderWizard(375);
        expect(screen.queryByRole('button', { name: 'Назад' })).toBeNull();
        await userEvent.click(button('Шаги'));
        expect(screen.getByText('Этап 3 из 4')).toBeTruthy();
        expectClasses(button('Назад'), 'h-11');
        await userEvent.click(button('Назад'));
        expect(screen.getByText('Этап 2 из 4')).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Ингредиенты' }));
    });

    it('UI-024: «Далее» with arrow-right on stages 1–3, «Сохранить рецепт» without an icon on stage 4', async () => {
        renderWizard(375);
        expect(button('Далее').querySelector('svg.lucide-arrow-right.size-4')).not.toBeNull();
        await userEvent.click(button('Готово'));
        expect(screen.queryByRole('button', { name: 'Далее' })).toBeNull();
        expect(button('Сохранить рецепт').querySelector('svg')).toBeNull();
    });

    it('UI-025: hidden while the on-screen keyboard is open below lg, the field kept visible, back when it closes', () => {
        const viewport = Object.assign(new EventTarget(), { height: 800 });
        Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        renderWizard(375);
        const scroll = vi.fn();
        titleInput().scrollIntoView = scroll;
        act(() => titleInput().focus());
        act(() => { viewport.height = 450; viewport.dispatchEvent(new Event('resize')); });
        expect(screen.queryByText('Этап 1 из 4')).toBeNull();
        expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
        act(() => { viewport.height = 800; viewport.dispatchEvent(new Event('resize')); });
        expect(screen.getByText('Этап 1 из 4')).toBeTruthy();
    });

    it('UI-025: a small viewport change or no focused field keeps the bar', () => {
        const viewport = Object.assign(new EventTarget(), { height: 800 });
        Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        renderWizard(375);
        act(() => { viewport.height = 450; viewport.dispatchEvent(new Event('resize')); });
        expect(screen.getByText('Этап 1 из 4')).toBeTruthy();
        act(() => { viewport.height = 700; titleInput().focus(); viewport.dispatchEvent(new Event('resize')); });
        expect(screen.getByText('Этап 1 из 4')).toBeTruthy();
    });
});

describe('Enter in single-line fields', () => {
    it('UI-026: below lg Enter in the title moves focus to the next field and keeps the stage', async () => {
        renderWizard(375);
        await userEvent.click(titleInput());
        await userEvent.keyboard('{Enter}');
        expect(document.activeElement).toBe(button('Камера'));
        expect(screen.getByText('Этап 1 из 4')).toBeTruthy();
    });

    it('UI-026: on desktop Enter leaves focus in the field', async () => {
        renderWizard(1280);
        await userEvent.click(titleInput());
        await userEvent.keyboard('{Enter}');
        expect(document.activeElement).toBe(titleInput());
    });
});

describe('«Далее» check', () => {
    it('UI-027: a valid «Основное» opens «Состав» and its tab shows Done', async () => {
        renderWizard(1280);
        await userEvent.type(titleInput(), 'Борщ');
        await chooseSoup();
        await userEvent.click(button('Далее'));
        expect(screen.getByText('Этап 2 из 4')).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Ингредиенты' }));
        expect(tabStatus('Основное')).toBe('done');
    });

    it('UI-027: an empty «Шаги» passes', async () => {
        renderWizard(375);
        await userEvent.click(button('Шаги'));
        await userEvent.click(button('Далее'));
        expect(screen.getByText('Этап 4 из 4')).toBeTruthy();
    });

    it('UI-028: «Далее» on an empty «Основное» shows both errors, focuses the title input and «Этап 1 из 4» stays', async () => {
        renderWizard(375);
        await userEvent.click(button('Далее'));
        expect(screen.getByText('Введите название рецепта')).toBeTruthy();
        expect(screen.getByText('Выберите хотя бы один тип блюда')).toBeTruthy();
        expect(document.activeElement).toBe(titleInput());
        expect(screen.getByText('Этап 1 из 4')).toBeTruthy();
        expect(tabStatus('Основное')).toBe('error');
        expect(tabStatus('Состав')).toBe('none');
        expect(summary()).toBeNull();
    });

    it('UI-029: an error disappears as soon as its value becomes valid', async () => {
        renderWizard(1280);
        await userEvent.click(button('Далее'));
        await userEvent.type(titleInput(), 'Б');
        expect(screen.queryByText('Введите название рецепта')).toBeNull();
        expect(screen.getByText('Выберите хотя бы один тип блюда')).toBeTruthy();
        await chooseSoup();
        expect(screen.queryByText('Выберите хотя бы один тип блюда')).toBeNull();
        expect(tabStatus('Основное')).toBe('done');
    });
});

describe('Full save and error summary', () => {
    it('UI-030: a valid form is saved from the header «Сохранить» and from «Сохранить рецепт»', async () => {
        const { props } = renderWizard(1280);
        await fillMain();
        await userEvent.click(button('Состав'));
        await addIngredient('Свёкла 300 г');
        await userEvent.click(button('Сохранить'));
        expect(props.onSave).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Борщ', visibility: 'private' }), null);
        await userEvent.click(button('Готово'));
        await userEvent.click(button('Сохранить рецепт'));
        expect(props.onSave).toHaveBeenCalledTimes(2);
        expect(summary()).toBeNull();
    });

    it('UI-031, UI-032: an empty form saved from «Основное» shows «Не удалось сохранить: исправьте 3 поля» with the three items', async () => {
        const { props } = renderWizard(375);
        await userEvent.click(button('Сохранить'));
        expect(props.onSave).not.toHaveBeenCalled();
        const alert = summary();
        expect(alert).not.toBeNull();
        expect(within(alert as HTMLElement).getByText('Не удалось сохранить: исправьте 3 поля')).toBeTruthy();
        expect(within(alert as HTMLElement).getAllByRole('link').map(link => link.textContent)).toEqual([
            'Название — обязательное поле', 'Тип блюда — выберите хотя бы один', 'Ингредиенты — добавьте хотя бы один'
        ]);
        expect(document.activeElement).toBe(alert);
        expect(alert?.getAttribute('tabindex')).toBe('-1');
        expectClasses(alert, 'bg-destructive-soft', 'p-4', 'gap-3');
        expect(alert?.querySelector('svg.lucide-circle-alert.text-destructive')).not.toBeNull();
        // Between the h2 row and the first block.
        expect(alert?.previousElementSibling?.tagName).toBe('H2');
        expect(screen.getByText('Введите название рецепта')).toBeTruthy();
        expect(['Основное', 'Состав', 'Шаги', 'Готово'].map(tabStatus)).toEqual(['error', 'error', 'done', 'done']);
    });

    it('UI-031: «Сохранить рецепт» on «Готово» opens the first stage with errors and its summary', async () => {
        const { props } = renderWizard(375);
        await userEvent.click(button('Готово'));
        await userEvent.click(button('Сохранить рецепт'));
        expect(props.onSave).not.toHaveBeenCalled();
        expect(screen.getByText('Этап 1 из 4')).toBeTruthy();
        expect(document.activeElement).toBe(summary());
    });

    it('UI-033: a summary link focuses its field, not the h2', async () => {
        renderWizard(375);
        await userEvent.click(button('Сохранить'));
        await userEvent.click(screen.getByRole('link', { name: 'Тип блюда — выберите хотя бы один' }));
        expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Тип блюда/ }));
        await userEvent.click(screen.getByRole('link', { name: 'Название — обязательное поле' }));
        expect(document.activeElement).toBe(titleInput());
    });

    it('UI-034: the summary count and items update as errors are fixed; «Далее» never shows it', async () => {
        renderWizard(1280);
        await userEvent.click(button('Сохранить'));
        await userEvent.type(titleInput(), 'Борщ');
        expect(within(summary() as HTMLElement).getByText('Не удалось сохранить: исправьте 2 поля')).toBeTruthy();
        await chooseSoup();
        expect(within(summary() as HTMLElement).getAllByRole('link').map(link => link.textContent)).toEqual(['Ингредиенты — добавьте хотя бы один']);
        expect(within(summary() as HTMLElement).getByText('Не удалось сохранить: исправьте 1 поле')).toBeTruthy();
        await userEvent.click(button('Далее'));
        expect(summary()).toBeNull();
    });
});

describe('«Состав» checks (create-recipe-ingredients)', () => {
    it('UI-055: «Далее» with no ingredients shows the message, focuses the first Quick Entry and stays on stage 2', async () => {
        renderWizard(375);
        await userEvent.click(button('Состав'));
        await userEvent.click(button('Далее'));
        expect(screen.getByText('Добавьте хотя бы один ингредиент')).toBeTruthy();
        expect(document.activeElement).toBe(quickEntry());
        expect(screen.getByText('Этап 2 из 4')).toBeTruthy();
    });

    it('UI-055: in a grouped list with no rows «Далее» focuses the first group\'s Quick Entry', async () => {
        renderWizard(1280);
        await userEvent.click(button('Состав'));
        await userEvent.click(button('Добавить группу'));
        await userEvent.click(button('Добавить группу'));
        await userEvent.click(button('Далее'));
        expect(screen.getByText('Добавьте хотя бы один ингредиент')).toBeTruthy();
        expect(document.activeElement).toBe(screen.getAllByRole('textbox', { name: 'Быстрый ввод ингредиента' })[0]);
    });

    it('UI-055: in a grouped list with no rows the summary link of a failed save focuses the first group\'s Quick Entry', async () => {
        renderWizard(1280);
        await userEvent.click(button('Состав'));
        await userEvent.click(button('Добавить группу'));
        await userEvent.click(button('Сохранить'));
        await userEvent.click(within(summary() as HTMLElement).getByRole('link', { name: 'Ингредиенты — добавьте хотя бы один' }));
        expect(document.activeElement).toBe(screen.getAllByRole('textbox', { name: 'Быстрый ввод ингредиента' })[0]);
    });

    it('new groups, rows and links get ids where crypto.randomUUID is unavailable (plain HTTP)', async () => {
        vi.stubGlobal('crypto', {});
        try {
            renderWizard(1280);
            await userEvent.click(button('Состав'));
            await userEvent.click(button('Добавить группу'));
            await addIngredient('Мука 300 г');
            expect(screen.getAllByRole('textbox', { name: 'Название ингредиента' }).map(input => (input as HTMLInputElement).value)).toEqual(['Мука']);
            await userEvent.click(button('Готово'));
            await userEvent.click(button('Добавить ссылку'));
            expect(screen.getAllByRole('textbox', { name: 'Ссылка' })).toHaveLength(1);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('UI-056: «Далее» shows the field errors and focuses the first one in document order', async () => {
        renderWizard(1280);
        await userEvent.click(button('Состав'));
        await addIngredient('Мука');
        await addIngredient('мука');
        await addIngredient('я'.repeat(51));
        await userEvent.click(button('Далее'));
        const names = screen.getAllByRole('textbox', { name: 'Название ингредиента' });
        expect(screen.getByText('Такой ингредиент уже есть в списке')).toBeTruthy();
        expect(screen.getByText('Название — не больше 50 символов (сейчас 51)')).toBeTruthy();
        expect(names.map(input => input.getAttribute('aria-invalid'))).toEqual([null, 'true', 'true']);
        expect(document.activeElement).toBe(names[1]);
        expect(screen.getByText('Этап 2 из 4')).toBeTruthy();
    });

    it('UI-019: below lg Enter in Quick Entry adds the row and keeps focus there (not the next field)', async () => {
        renderWizard(375);
        await userEvent.click(button('Состав'));
        await addIngredient('Мука 300 г');
        expect(document.activeElement).toBe(quickEntry());
        expect(screen.getAllByRole('textbox', { name: 'Название ингредиента' })).toHaveLength(1);
    });

    it('UI-033: the summary link «Ингредиенты — добавьте хотя бы один» opens «Состав» and focuses its Quick Entry', async () => {
        renderWizard(375);
        await userEvent.click(button('Сохранить'));
        await userEvent.click(screen.getByRole('link', { name: 'Ингредиенты — добавьте хотя бы один' }));
        expect(screen.getByText('Этап 2 из 4')).toBeTruthy();
        expect(document.activeElement).toBe(quickEntry());
    });

    it('UI-034: the summary disappears once the ingredient errors are fixed', async () => {
        renderWizard(1280);
        await fillMain();
        await userEvent.click(button('Состав'));
        await addIngredient('я'.repeat(51));
        await userEvent.click(button('Сохранить'));
        expect(within(summary() as HTMLElement).getByText('Не удалось сохранить: исправьте 1 поле')).toBeTruthy();
        const name = screen.getByRole('textbox', { name: 'Название ингредиента' });
        await userEvent.clear(name);
        await userEvent.type(name, 'Свёкла');
        expect(summary()).toBeNull();
    });
});

describe('«Состав» session state (create-recipe-ingredients)', () => {
    const chipLabels = () => within(document.querySelector('[data-slot="unit-chips"]') as HTMLElement).getAllByRole('button').map(item => item.textContent);

    it('UI-037: the unit history lasts for the whole opening, also after switching stages', async () => {
        renderWizard(375);
        await userEvent.click(button('Состав'));
        await addIngredient('Мука');
        await userEvent.click(screen.getByRole('textbox', { name: 'Количество' }));
        await userEvent.click(within(document.querySelector('[data-slot="unit-chips"]') as HTMLElement).getByRole('button', { name: 'кг' }));
        await userEvent.click(button('Основное'));
        await userEvent.click(button('Состав'));
        await userEvent.click(screen.getByRole('textbox', { name: 'Количество' }));
        expect(chipLabels()[0]).toBe('кг');
    });

    it('UI-056: an ingredient field error also appears on blur of the field, tied to it', async () => {
        renderWizard(375);
        await userEvent.click(button('Состав'));
        await addIngredient('Мука');
        const name = screen.getByRole('textbox', { name: 'Название ингредиента' });
        await userEvent.clear(name);
        expect(screen.queryByText('Введите название ингредиента')).toBeNull();
        await userEvent.tab();
        expect(screen.getByText('Введите название ингредиента')).toBeTruthy();
        expect(name.getAttribute('aria-invalid')).toBe('true');
    });
});

describe('Photo actions after processing (phase 2 fix)', () => {
    it('UI-042: focus on an action returns to the first visible action when processing ends', async () => {
        let finish: (value: unknown) => void = () => {};
        processRecipeImage.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        const { container } = renderWizard(375);
        act(() => button('Галерея').focus());
        const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])');
        Object.defineProperty(picker, 'files', { configurable: true, value: [new File(['x'], 'a.png', { type: 'image/png' })] });
        fireEvent.change(picker as HTMLInputElement);
        expect(screen.queryByRole('button', { name: 'Галерея' })).toBeNull();
        await act(async () => finish({}));
        expect(document.activeElement).toBe(button('Заменить'));
    });
});
