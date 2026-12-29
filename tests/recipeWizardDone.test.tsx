import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoneStage } from '@/components/recipes/wizard/DoneStage';
import { RecipeWizard, type RecipeWizardProps } from '@/components/recipes/wizard/RecipeWizard';
import type { WizardLists } from '@/components/recipes/wizard/wizard-stage-props';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardState } from '@/types/recipe-wizard';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

// docs/ui-specs/create-recipe-wizard.md, phase 1 of #194: stage «Готово» (UI-056…UI-061) and the saving state (UI-052).

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
});

function renderWizard(width: number, extra: Partial<RecipeWizardProps> = {}) {
    setViewport(width);
    const props: RecipeWizardProps = { userId: 'user-1', draftStorage: null, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave: vi.fn(), ...extra };
    const view = renderWithAuth(<RecipeWizard {...props} />, memberAuth());
    return { ...view, props };
}

async function openDone(width = 390) {
    const user = userEvent.setup();
    const view = renderWizard(width);
    await user.click(screen.getByRole('button', { name: 'Готово' }));
    return { ...view, user };
}

function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const follows = (later: Node, earlier: Node) => (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const linkInputs = () => screen.queryAllByRole('textbox', { name: 'Ссылка' });

describe('DoneStage', () => {
    it('UI-056: a radiogroup of «Только я» (default) and «Все пользователи» with their descriptions', async () => {
        const { user } = await openDone();
        const group = screen.getByRole('radiogroup', { name: 'Видимость: кто увидит рецепт после сохранения' });
        const onlyMe = within(group).getByRole('radio', { name: /Только я/ });
        const everyone = within(group).getByRole('radio', { name: /Все пользователи/ });
        expect(onlyMe).toHaveProperty('checked', true);
        expect(everyone).toHaveProperty('checked', false);
        expect(within(group).getByText('Скрыт: рецепт видите только вы и администраторы')).toBeTruthy();
        expect(within(group).getByText('Опубликован: рецепт виден всем участникам')).toBeTruthy();
        await user.click(everyone);
        expect(everyone).toHaveProperty('checked', true);
        expect(onlyMe).toHaveProperty('checked', false);
    });

    it('UI-057: the whole card is the label of a native radio, with the Radio Card fills, padding and keyboard ring', async () => {
        await openDone();
        const radio = screen.getByRole('radio', { name: /Только я/ });
        expect(radio.getAttribute('type')).toBe('radio');
        const card = radio.closest('label');
        expectClasses(card, 'p-4', 'gap-3', 'bg-sidebar', 'hover:bg-secondary', 'has-checked:bg-sidebar-active-item',
            'has-focus-visible:ring-2', 'has-focus-visible:ring-ring', 'has-focus-visible:ring-offset-2');
        expectClasses(within(card as HTMLElement).getByText('Только я'), 'text-sm', 'font-medium', 'group-has-checked:font-semibold');
        expect(card?.querySelector('[data-slot="radio-indicator"]')).not.toBeNull();
    });

    it('UI-058: «Ссылки» starts collapsed; each «Добавить ссылку» adds a row above the button and focuses its URL', async () => {
        const { user } = await openDone();
        expect(screen.getByText('Ссылки')).toBeTruthy();
        expect(screen.getByText('Необязательно — например, видео или источник рецепта')).toBeTruthy();
        expect(linkInputs()).toHaveLength(0);
        const add = screen.getByRole('button', { name: 'Добавить ссылку' });
        await user.click(add);
        expect(linkInputs()).toHaveLength(1);
        expect(document.activeElement).toBe(linkInputs()[0]);
        await user.click(add);
        expect(linkInputs()).toHaveLength(2);
        expect(document.activeElement).toBe(linkInputs()[1]);
        expect(follows(add, linkInputs()[1])).toBe(true);
    });

    it('UI-059: URL and title fields, the title cut at 30, × named by title or address removes the row', async () => {
        const { user } = await openDone();
        await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        const url = linkInputs()[0];
        expect(url.getAttribute('type')).toBe('url');
        expect(url.getAttribute('placeholder')).toBe('https://…');
        await user.type(url, 'https://a.ru');
        expect(screen.getByRole('button', { name: 'Удалить ссылку «https://a.ru»' })).toBeTruthy();
        const title = screen.getByPlaceholderText('Название');
        await user.type(title, 'Видео'.padEnd(35, 'я'));
        expect((title as HTMLInputElement).value).toHaveLength(30);
        await user.clear(title);
        await user.type(title, 'Видео');
        await user.click(screen.getByRole('button', { name: 'Удалить ссылку «Видео»' }));
        expect(linkInputs()).toHaveLength(0);
    });

    it('UI-059: below lg every row is its own block; on desktop all rows share one block', async () => {
        const mobile = await openDone(390);
        await mobile.user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await mobile.user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        const blocks = linkInputs().map(input => input.closest('[data-slot="link-block"]'));
        expect(blocks[0]).not.toBe(blocks[1]);
        expectClasses(blocks[0], 'bg-sidebar', 'p-3');
        mobile.unmount();

        const desktop = await openDone(1280);
        await desktop.user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await desktop.user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        const shared = linkInputs().map(input => input.closest('[data-slot="link-block"]'));
        expect(shared[0]).not.toBeNull();
        expect(shared[0]).toBe(shared[1]);
        expectClasses(screen.getAllByPlaceholderText('Название')[0], 'w-60');
    });

    it('UI-059, UI-031: an invalid link from a full save shows its error on «Готово» and the summary link focuses it', async () => {
        const { user } = await openDone();
        await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await user.type(linkInputs()[0], 'видео');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await user.click(screen.getByRole('link', { name: /Ссылка 1/ }));
        const url = linkInputs()[0];
        expect(document.activeElement).toBe(url);
        expect(url.getAttribute('aria-invalid')).toBe('true');
        const message = document.getElementById(url.getAttribute('aria-describedby') ?? '');
        expect(message?.textContent).toBe('Введите ссылку, начинающуюся с http:// или https://');
    });

    it('UI-061: below lg one column in the order Видимость, Ссылки, preview', async () => {
        await openDone(390);
        const visibility = screen.getByRole('radiogroup');
        const links = screen.getByText('Ссылки');
        const preview = screen.getByText('Так будет выглядеть карточка');
        expect(follows(links, visibility)).toBe(true);
        expect(follows(preview, links)).toBe(true);
        expect(document.querySelector('[data-slot="done-columns"]')).toBeNull();
    });

    it('UI-061: on desktop Видимость and Ссылки on the left, the preview with its note on the right', async () => {
        await openDone(1280);
        const columns = document.querySelector('[data-slot="done-columns"]');
        expectClasses(columns, 'grid', 'grid-cols-2');
        const [left, right] = Array.from(columns?.children ?? []);
        expect(within(left as HTMLElement).getByRole('radiogroup')).toBeTruthy();
        expect(within(left as HTMLElement).getByText('Ссылки')).toBeTruthy();
        expect(within(right as HTMLElement).getByText('Так будет выглядеть карточка')).toBeTruthy();
        expect(within(right as HTMLElement).getByText(/из введённых данных/)).toBeTruthy();
    });
});

const loaded = <T,>(value: T) => ({ loading: false, error: false, value, retry: vi.fn(), settled: true });
const lists: WizardLists = {
    categories: loaded([{ id: 'soup', name: 'Супы' }, { id: 'salad', name: 'Салаты' }]),
    groups: loaded([])
};

function renderPreview(state: WizardState, previewUrl: string | null = null) {
    setViewport(390);
    const photo = previewUrl ? { file: new File(['x'], 'a.jpg', { type: 'image/jpeg' }), previewUrl } : null;
    render(<DoneStage state={state} onStateChange={vi.fn()} errors={[]} photo={photo} onPhotoChange={vi.fn()} lists={lists} onFieldBlur={() => {}} recentUnits={[]} onUnitUsed={() => {}} hintGroupId={null} onHintGroupChange={() => {}} />);
    const card = document.querySelector('[data-slot="recipe-card"]');
    expect(card).not.toBeNull();
    return card as HTMLElement;
}

const row = (id: string, name: string) => ({ id, name, quantity: '', unit: null, isToTaste: false, isOptional: false, note: null });

describe('DoneStage card preview', () => {
    it('UI-060: the recipe card from the current values: photo, title, time, servings, ingredients, difficulty and dish types', () => {
        const state: WizardState = {
            ...createInitialWizardState(), title: 'Борщ', cookingTime: 30, servings: 4, difficulty: 'hard', categoryIds: ['soup'],
            ingredients: { kind: 'ungrouped', rows: [row('a', 'Свёкла'), row('b', 'Капуста'), row('c', '')] }
        };
        const card = renderPreview(state, 'blob:photo');
        expect(card.querySelector('img')?.getAttribute('src')).toBe('blob:photo');
        expect(within(card).getByText('Борщ')).toBeTruthy();
        expect(within(card).getByText('30 мин')).toBeTruthy();
        expect(within(card).getByText('4 порции')).toBeTruthy();
        expect(within(card).getByText('2 ингредиента')).toBeTruthy();
        expect(within(card).getByText('Сложность: сложно')).toBeTruthy();
        expect(within(card).getByText('Супы')).toBeTruthy();
        expect(within(card).queryByText('Салаты')).toBeNull();
    });

    it('UI-060: no favourite, no link, nothing focusable, and empty values are not shown', () => {
        const card = renderPreview(createInitialWizardState());
        expect(card.querySelector('a, button, [tabindex]')).toBeNull();
        expect(within(card).queryByRole('heading')).toBeNull();
        expect(within(card).queryByText('--:--')).toBeNull();
        expect(within(card).queryByText('Время приготовления не указано')).toBeNull();
        expect(card.querySelector('img')).toBeNull();
        expect(card.querySelector('[data-slot="recipe-card-hidden-badge"]')).toBeNull();
        expect(screen.getByText('Так будет выглядеть карточка')).toBeTruthy();
        expect(screen.getByText('Фото, название, время, порции, число ингредиентов, сложность и типы блюда — из введённых данных. Пустые поля в превью не показываются.')).toBeTruthy();
    });
});

describe('RecipeWizard saving state', () => {
    it('UI-052: «Сохранение…» is busy and disabled; ×, «Назад», header «Сохранить», tabs and fields are inactive', async () => {
        const user = userEvent.setup();
        setViewport(390);
        const onSave = vi.fn();
        // The owner of the wizard starts the save; the toggle stands in for it.
        function Harness() {
            const [saving, setSaving] = useState(false);
            return <>
                <button type="button" onClick={() => setSaving(true)}>start</button>
                <RecipeWizard userId="user-1" draftStorage={null} onClose={vi.fn()} onOpenMyRecipes={vi.fn()} onSave={onSave} saving={saving} />
            </>;
        }
        renderWithAuth(<Harness />, memberAuth());
        await user.click(screen.getByRole('button', { name: 'Готово' }));
        await user.click(screen.getByRole('button', { name: 'start' }));
        const primary = screen.getByRole('button', { name: /Сохранение…/ });
        expect(primary).toHaveProperty('disabled', true);
        expect(primary.getAttribute('aria-busy')).toBe('true');
        expect(screen.queryByRole('button', { name: 'Сохранить рецепт' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Закрыть создание рецепта' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('button', { name: 'Назад' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('button', { name: 'Сохранить' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('button', { name: 'Основное' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('radio', { name: /Все пользователи/ }).matches(':disabled')).toBe(true);
        expect(screen.getByRole('button', { name: 'Добавить ссылку' }).matches(':disabled')).toBe(true);
        expect(onSave).not.toHaveBeenCalled();
    });

    it('UI-052: on desktop «← Мои рецепты» is inactive while saving', () => {
        renderWizard(1280, { saving: true });
        expect(screen.getByRole('button', { name: 'Мои рецепты' })).toHaveProperty('disabled', true);
        expect(screen.getByRole('textbox', { name: /Название/ }).matches(':disabled')).toBe(true);
    });
});
