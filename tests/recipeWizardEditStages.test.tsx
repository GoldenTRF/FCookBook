import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoneStage } from '@/components/recipes/wizard/DoneStage';
import { IngredientsStage } from '@/components/recipes/wizard/IngredientsStage';
import { MainStage } from '@/components/recipes/wizard/MainStage';
import { StepsStage } from '@/components/recipes/wizard/StepsStage';
import type { WizardEditContext, WizardLists, WizardPhoto, WizardStageProps } from '@/components/recipes/wizard/wizard-stage-props';
import type { WizardUnit } from '@/lib/recipe-wizard-parse';
import { recipeToWizardState } from '@/lib/recipe-wizard-edit';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardIngredientRow, WizardState } from '@/types/recipe-wizard';
import { makeIngredient, makeRecipe } from './recipeFixtures';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-wizard-edit.md, phase R1b of #197: the stage deltas of edit mode (UI-008…UI-016).

const processRecipeImage = vi.hoisted(() => vi.fn());
vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(),
    processRecipeImage
}));
vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

const lists: WizardLists = {
    categories: { loading: false, error: false, value: [], retry: () => {}, settled: true },
    groups: { loading: false, error: false, value: [{ id: 'g1', name: 'Семейные рецепты', recipe_count: 3, color: 1 }], retry: () => {}, settled: true }
};

const editOf = (overrides: Partial<WizardEditContext> = {}): WizardEditContext =>
    ({ storedPhotoUrl: null, wasPublished: true, isCreator: true, storedCookingTime: null, ...overrides });

interface HarnessProps {
    Stage: ComponentType<WizardStageProps>;
    initial: WizardState;
    edit?: WizardEditContext;
    onState?(state: WizardState): void;
    onUnitUsed?(unit: WizardUnit): void;
}

// Mirrors the shell: choosing a file sets the photo and `hasPhoto`; null removes both.
function Harness({ Stage, initial, edit, onState, onUnitUsed = () => {} }: HarnessProps) {
    const [state, setState] = useState(initial);
    const [photo, setPhoto] = useState<WizardPhoto | null>(null);
    onState?.(state);
    function changePhoto(file: File | null) {
        setPhoto(file ? { file, previewUrl: `blob:${file.name}` } : null);
        setState(current => ({ ...current, hasPhoto: file !== null }));
    }
    return <Stage state={state} onStateChange={setState} errors={[]} photo={photo} onPhotoChange={changePhoto} lists={lists}
        onFieldBlur={() => {}} recentUnits={[]} onUnitUsed={onUnitUsed} hintGroupId={null} onHintGroupChange={() => {}} edit={edit} />;
}

function renderStage(width: number, props: HarnessProps) {
    setViewport(width);
    return render(<Harness {...props} />);
}

const state = (overrides: Partial<WizardState> = {}): WizardState => ({ ...createInitialWizardState(), ...overrides });
const row = (overrides: Partial<WizardIngredientRow> = {}): WizardIngredientRow =>
    ({ id: crypto.randomUUID(), name: 'Мука', quantity: '1', unit: 'г', isToTaste: false, isOptional: false, note: null, ...overrides });

beforeEach(() => processRecipeImage.mockReset());

describe('Edit mode «Основное»', () => {
    it('UI-008: «Положить в группу» shows for the creator and in create mode, not for another editor', () => {
        const { unmount } = renderStage(1440, { Stage: MainStage, initial: state(), edit: editOf({ isCreator: true }) });
        expect(screen.queryByText('Положить в группу')).not.toBeNull();
        unmount();
        renderStage(1440, { Stage: MainStage, initial: state() });
        expect(screen.queryByText('Положить в группу')).not.toBeNull();
    });

    it('UI-008: an approved administrator editing another user\'s recipe sees no «Положить в группу»', () => {
        renderStage(1440, { Stage: MainStage, initial: state(), edit: editOf({ isCreator: false }) });
        expect(screen.queryByText('Положить в группу')).toBeNull();
        expect(screen.queryByText('Тип блюда')).not.toBeNull();
    });

    it('UI-009: a stored photo opens Filled with «Заменить» and «Удалить»; «Удалить» empties the tile and clears hasPhoto', async () => {
        let current = state();
        const { container } = renderStage(1440, { Stage: MainStage, initial: state({ hasPhoto: true }),
            edit: editOf({ storedPhotoUrl: 'https://cdn.test/full.webp' }), onState: value => { current = value; } });
        expect(container.querySelector('[data-slot="photo-tile"] img')?.getAttribute('src')).toBe('https://cdn.test/full.webp');
        expect(screen.getByRole('button', { name: 'Заменить' })).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
        expect(current.hasPhoto).toBe(false);
        expect(container.querySelector('[data-slot="photo-tile"] img')).toBeNull();
        expect(screen.getByRole('button', { name: 'Выбрать фото' })).toBeTruthy();
    });

    it('UI-009: «Заменить» chooses a file that replaces the stored photo', async () => {
        processRecipeImage.mockResolvedValue({});
        const { container } = renderStage(1440, { Stage: MainStage, initial: state({ hasPhoto: true }),
            edit: editOf({ storedPhotoUrl: 'https://cdn.test/full.webp' }) });
        const picker = container.querySelector('input[type="file"]:not([capture])') as HTMLInputElement;
        const click = vi.spyOn(picker, 'click');
        await userEvent.click(screen.getByRole('button', { name: 'Заменить' }));
        expect(click).toHaveBeenCalled();
        fireEvent.change(picker, { target: { files: [new File(['x'], 'new.png', { type: 'image/png' })] } });
        expect(await screen.findByRole('button', { name: 'Заменить' })).toBeTruthy();
        expect(container.querySelector('[data-slot="photo-tile"] img')?.getAttribute('src')).toBe('blob:new.png');
    });

    it('UI-009: a kept stored photo whose image cannot be shown yet still opens Filled with a placeholder; «Удалить» removes it', async () => {
        let current = state();
        const { container } = renderStage(1440, { Stage: MainStage, initial: state({ hasPhoto: true }),
            edit: editOf({ storedPhotoUrl: null }), onState: value => { current = value; } });
        expect(container.querySelector('[data-slot="photo-tile"] img')).toBeNull();
        expect(container.querySelector('[data-slot="photo-tile"] [data-slot="photo-placeholder"]')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Заменить' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Выбрать фото' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
        expect(current.hasPhoto).toBe(false);
        expect(container.querySelector('[data-slot="photo-tile"] [data-slot="photo-placeholder"]')).toBeNull();
        expect(screen.getByRole('button', { name: 'Выбрать фото' })).toBeTruthy();
    });

    it('UI-009: without a stored photo the field opens Empty', () => {
        const { container } = renderStage(1440, { Stage: MainStage, initial: state({ hasPhoto: false }), edit: editOf({ storedPhotoUrl: null }) });
        expect(container.querySelector('[data-slot="photo-tile"] img')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull();
    });

    it('UI-010: a stored 45 shows «45 мин» on the trigger and as a selected option in numeric order; it stays after another choice', async () => {
        let current = state();
        renderStage(1440, { Stage: MainStage, initial: state({ cookingTime: 45 }), edit: editOf({ storedCookingTime: 45 }), onState: value => { current = value; } });
        const trigger = screen.getByRole('button', { name: 'Время приготовления: 45 мин' });
        await userEvent.click(trigger);
        const list = screen.getByRole('listbox', { name: 'Время приготовления' });
        const options = within(list).getAllByRole('option');
        expect(options.map(option => option.textContent)).toEqual(['Не указано', '15 мин', '30 мин', '45 мин', '60 мин', '90 мин', '120+ мин']);
        expect(within(list).getByRole('option', { name: '45 мин' }).getAttribute('aria-selected')).toBe('true');
        expect(current.cookingTime).toBe(45);
        await userEvent.click(within(list).getByRole('option', { name: '60 мин' }));
        expect(current.cookingTime).toBe(60);
        await userEvent.click(screen.getByRole('button', { name: 'Время приготовления: 60 мин' }));
        const again = screen.getByRole('listbox', { name: 'Время приготовления' });
        expect(within(again).getByRole('option', { name: '45 мин' }).getAttribute('aria-selected')).toBe('false');
        await userEvent.click(within(again).getByRole('option', { name: '45 мин' }));
        expect(current.cookingTime).toBe(45);
    });

    it('UI-010: stored 120 shows «120+ мин»; no time shows the placeholder', () => {
        const { unmount } = renderStage(1440, { Stage: MainStage, initial: state({ cookingTime: 120 }), edit: editOf() });
        expect(screen.getByRole('button', { name: 'Время приготовления: 120+ мин' })).toBeTruthy();
        unmount();
        renderStage(1440, { Stage: MainStage, initial: state({ cookingTime: null }), edit: editOf() });
        expect(screen.getByRole('button', { name: 'Время приготовления: Выберите время' })).toBeTruthy();
    });
});

describe('Edit mode «Состав»', () => {
    const ungrouped = (rows: WizardIngredientRow[]): WizardState => state({ ingredients: { kind: 'ungrouped', rows } });

    it('UI-011: a stored «стакан» shows on its trigger and as the last checked option of that row only', async () => {
        renderStage(1440, { Stage: IngredientsStage, initial: ungrouped([row({ name: 'Молоко', unit: 'стакан' }), row({ name: 'Сахар', unit: 'г' })]), edit: editOf() });
        const [first, second] = screen.getAllByRole('button', { name: 'Единица' });
        expect(first.textContent).toContain('стакан');
        await userEvent.click(first);
        const options = within(screen.getByRole('listbox', { name: 'Единица' })).getAllByRole('option');
        expect(options.at(-1)?.textContent).toBe('стакан');
        expect(options.at(-1)?.getAttribute('aria-selected')).toBe('true');
        expect(options.filter(option => option.getAttribute('aria-selected') === 'true')).toHaveLength(1);
        await userEvent.keyboard('{Escape}');
        await userEvent.click(second);
        const otherOptions = within(screen.getByRole('listbox', { name: 'Единица' })).getAllByRole('option');
        expect(otherOptions.map(option => option.textContent)).not.toContain('стакан');
    });

    it('UI-011: choosing the stored unit keeps it unchanged; another unit replaces it', async () => {
        let current = state();
        const used = vi.fn();
        renderStage(1440, { Stage: IngredientsStage, initial: ungrouped([row({ name: 'Молоко', unit: 'стакан' })]), edit: editOf(),
            onState: value => { current = value; }, onUnitUsed: used });
        const unitOf = () => current.ingredients.kind === 'ungrouped' ? current.ingredients.rows[0].unit : undefined;
        await userEvent.click(screen.getByRole('button', { name: 'Единица' }));
        await userEvent.click(screen.getByRole('option', { name: 'стакан' }));
        expect(unitOf()).toBe('стакан');
        expect(used).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole('button', { name: 'Единица' }));
        await userEvent.click(screen.getByRole('option', { name: 'мл' }));
        expect(unitOf()).toBe('мл');
    });

    it('UI-011: the chip strip of that row ends with a pressed «стакан» chip; other rows have none', async () => {
        renderStage(375, { Stage: IngredientsStage, initial: ungrouped([row({ name: 'Молоко', unit: 'стакан' }), row({ name: 'Сахар', unit: 'г' })]), edit: editOf() });
        const [firstQuantity, secondQuantity] = screen.getAllByRole('textbox', { name: 'Количество' });
        await userEvent.click(firstQuantity);
        let chips = within(document.querySelector('[data-slot="unit-chips"]') as HTMLElement).getAllByRole('button');
        expect(chips.at(-1)?.textContent).toBe('стакан');
        expect(chips.at(-1)?.getAttribute('aria-pressed')).toBe('true');
        expect(chips.filter(chip => chip.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
        await userEvent.click(secondQuantity);
        chips = within(document.querySelector('[data-slot="unit-chips"]') as HTMLElement).getAllByRole('button');
        expect(chips.map(chip => chip.textContent)).not.toContain('стакан');
    });

    it('UI-012: a recipe saved before 0.5.0 opens «Состав» without groups and rows without a second line', () => {
        const initial = recipeToWizardState(makeRecipe({ ingredients: [makeIngredient({ unit: 'стакан', quantity: 1, note: '' })], ingredient_groups: [] }), { isCreator: true });
        const { container } = renderStage(1440, { Stage: IngredientsStage, initial, edit: editOf() });
        expect(screen.getByText('Нужен хотя бы один ингредиент. Группы — по желанию.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Добавить группу' })).toBeTruthy();
        expect(screen.getByRole('textbox', { name: 'Название ингредиента' })).toBeTruthy();
        expect(container.querySelector('[data-slot="ingredient-second-line"]')).toBeNull();
    });
});

describe('Edit mode «Шаги»', () => {
    it('UI-013: a recipe without steps opens with no seeded step, only «Добавить шаг»', () => {
        const initial = recipeToWizardState(makeRecipe({ steps: [] }), { isCreator: true });
        renderStage(1440, { Stage: StepsStage, initial, edit: editOf() });
        expect(screen.queryAllByRole('textbox')).toHaveLength(0);
        expect(screen.getByRole('button', { name: 'Добавить шаг' })).toBeTruthy();
    });
});

describe('Edit mode «Готово»', () => {
    const notice = () => screen.queryByText('Рецепт пропадёт из общего списка');
    const hiddenBadge = () => document.querySelector('[data-slot="recipe-card"]')?.querySelector('[data-slot="recipe-card-hidden-badge"]') ?? null;

    it('UI-014: visibility opens with the stored value selected', () => {
        const { unmount } = renderStage(1440, { Stage: DoneStage, initial: recipeToWizardState(makeRecipe({ is_published: true }), { isCreator: true }), edit: editOf() });
        expect((screen.getByRole('radio', { name: /Все пользователи/ }) as HTMLInputElement).checked).toBe(true);
        unmount();
        renderStage(1440, { Stage: DoneStage, initial: recipeToWizardState(makeRecipe({ is_published: false }), { isCreator: true }), edit: editOf({ wasPublished: false }) });
        expect((screen.getByRole('radio', { name: /Только я/ }) as HTMLInputElement).checked).toBe(true);
    });

    it('UI-015: hiding a published recipe shows the warning notice below the cards; «Все пользователи» removes it', async () => {
        renderStage(375, { Stage: DoneStage, initial: state({ visibility: 'public' }), edit: editOf({ wasPublished: true }) });
        expect(notice()).toBeNull();
        await userEvent.click(screen.getByRole('radio', { name: /Только я/ }));
        const alert = screen.getByRole('alert');
        expect(within(alert).getByText('Рецепт пропадёт из общего списка')).toBeTruthy();
        expect(within(alert).getByText('После сохранения его увидят только вы и администраторы.')).toBeTruthy();
        expect(alert.classList.contains('bg-warning-soft')).toBe(true);
        expect(alert.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(alert.classList.contains('*:[svg]:text-warning-strong')).toBe(true);
        expect(screen.getByRole('radiogroup').nextElementSibling).toBe(alert);
        await userEvent.click(screen.getByRole('radio', { name: /Все пользователи/ }));
        expect(notice()).toBeNull();
    });

    it('UI-015: no notice for a recipe stored as hidden or in create mode', () => {
        const { unmount } = renderStage(1440, { Stage: DoneStage, initial: state({ visibility: 'private' }), edit: editOf({ wasPublished: false }) });
        expect(notice()).toBeNull();
        unmount();
        renderStage(1440, { Stage: DoneStage, initial: state({ visibility: 'private' }) });
        expect(notice()).toBeNull();
    });

    it('UI-016: the preview shows «Скрыт» while «Только я» is selected in edit mode', async () => {
        renderStage(1440, { Stage: DoneStage, initial: state({ visibility: 'public' }), edit: editOf() });
        expect(hiddenBadge()).toBeNull();
        await userEvent.click(screen.getByRole('radio', { name: /Только я/ }));
        expect(hiddenBadge()?.textContent).toBe('Скрыт');
    });

    it('UI-016: create mode keeps the preview without «Скрыт» (create-recipe-wizard UI-060)', () => {
        renderStage(1440, { Stage: DoneStage, initial: state({ visibility: 'private' }) });
        expect(hiddenBadge()).toBeNull();
    });

    it('UI-009: the preview shows the stored photo while it is kept', () => {
        renderStage(1440, { Stage: DoneStage, initial: state({ hasPhoto: true }), edit: editOf({ storedPhotoUrl: 'https://cdn.test/full.webp' }) });
        expect(document.querySelector('[data-slot="recipe-card"] img')?.getAttribute('src')).toBe('https://cdn.test/full.webp');
    });

    it('UI-009: the preview shows no broken image while the kept stored photo cannot be shown yet', () => {
        renderStage(1440, { Stage: DoneStage, initial: state({ hasPhoto: true }), edit: editOf({ storedPhotoUrl: null }) });
        expect(document.querySelector('[data-slot="recipe-card"]')).not.toBeNull();
        expect(document.querySelector('[data-slot="recipe-card"] img')).toBeNull();
    });
});
