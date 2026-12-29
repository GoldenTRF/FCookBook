import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeWizard, type RecipeWizardEdit, type RecipeWizardProps } from '@/components/recipes/wizard/RecipeWizard';
import { loadWizardDraft, saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { recipeToWizardState } from '@/lib/recipe-wizard-edit';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardDraftStorage, WizardStage } from '@/types/recipe-wizard';
import { makeIngredient, makeRecipe, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(),
    processRecipeImage: vi.fn(async () => ({}))
}));
vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

// docs/ui-specs/create-recipe-wizard-edit.md, phase R1a of #197: the wizard shell in edit mode
// (UI-002…UI-007, UI-017…UI-019, UI-021, UI-024).

const USER = 'user-1';
const NOW = new Date(2026, 11, 29, 15, 0);
const DRAFT_TIME = new Date(2026, 11, 29, 14, 32);

const recipe = makeRecipe({
    title: 'Творожная запеканка', image_full_path: 'member-1/r/full.webp', image_thumb_path: 'member-1/r/thumb.webp',
    cooking_time_minutes: 60, servings: 6, ingredients: [makeIngredient({ name: 'Творог', quantity: 500, unit: 'г' })],
    steps: [{ id: 's1', title: '', body: 'Смешать творог с яйцами и запечь.' }]
});

function makeEdit(overrides: Partial<RecipeWizardEdit> = {}): RecipeWizardEdit {
    return { recipeId, baseline: recipeToWizardState(recipe, { isCreator: true }), storedPhotoUrl: 'https://img.test/full.webp',
        wasPublished: true, isCreator: true, ...overrides };
}

function memoryStorage(): WizardDraftStorage & { entries: Map<string, string> } {
    const entries = new Map<string, string>();
    return {
        entries,
        getItem: key => entries.get(key) ?? null,
        setItem: (key, value) => { entries.set(key, value); },
        removeItem: key => { entries.delete(key); }
    };
}

/** An edit draft of the recipe (or of `forRecipe`) with a changed title. */
function storeEditDraft(storage: WizardDraftStorage, stage: WizardStage = 'steps', forRecipe = recipeId) {
    const baseline = makeEdit().baseline;
    saveWizardDraft(USER, { ...baseline, title: 'Запеканка из черновика' }, stage, DRAFT_TIME, storage, { recipeId: forRecipe, baseline });
}

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn((file: File) => `blob:${file.name}`), revokeObjectURL: vi.fn() });
});

function renderEdit(width: number, extra: Partial<RecipeWizardProps> = {}, storage = memoryStorage()) {
    setViewport(width);
    const onSave = vi.fn<RecipeWizardProps['onSave']>(async () => undefined);
    const props: RecipeWizardProps = { userId: USER, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave, draftStorage: storage,
        now: () => NOW, edit: makeEdit(), ...extra };
    const view = renderWithAuth(<RecipeWizard {...props} />, memberAuth(), '/recipes');
    return { ...view, props, storage, onSave };
}

const titleField = () => screen.getByRole('textbox', { name: 'Название' });
const closeButton = () => screen.getByRole('button', { name: 'Закрыть редактирование рецепта' });
const leaveDialog = () => screen.queryByRole('alertdialog', { name: 'Закрыть редактирование рецепта?' });
const draftDialog = () => screen.queryByRole('alertdialog', { name: 'Продолжить черновик?' });
const tab = (name: string) => within(screen.getByRole('navigation', { name: 'Этапы' })).getByRole('button', { name });
const TABS = ['Основное', 'Состав', 'Шаги', 'Готово'];

describe('RecipeWizard edit mode: titles and navigation', () => {
    it('UI-002, UI-003: below lg the header reads «Редактирование» and × closes at once without changes', async () => {
        const user = userEvent.setup();
        const { props } = renderEdit(375);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Редактирование');
        await user.click(closeButton());
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(leaveDialog()).toBeNull();
    });

    it('UI-002, UI-004: on desktop the H1 reads «Редактирование рецепта» and «← К рецепту» leaves at once without changes', async () => {
        const user = userEvent.setup();
        const { props } = renderEdit(1440);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Редактирование рецепта');
        expect(screen.queryByRole('button', { name: 'Мои рецепты' })).toBeNull();
        await user.click(screen.getByRole('button', { name: 'К рецепту' }));
        expect(props.onOpenMyRecipes).toHaveBeenCalledTimes(1);
    });

    it('UI-005, UI-006: the wizard opens on «Основное» with the saved values, and header «Сохранить» saves them', async () => {
        const user = userEvent.setup();
        const { onSave } = renderEdit(375);
        expect(tab('Основное').getAttribute('aria-current')).toBe('step');
        expect((titleField() as HTMLInputElement).value).toBe('Творожная запеканка');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(onSave).toHaveBeenCalledTimes(1);
        const [state, photo] = onSave.mock.calls[0];
        expect(state).toMatchObject({ title: 'Творожная запеканка', hasPhoto: true, servings: 6, cookingTime: 60 });
        expect(photo).toBeNull();
    });

    it('UI-007: all four tabs show the Done look on open, also for a recipe without steps', () => {
        renderEdit(375, { edit: makeEdit({ baseline: recipeToWizardState({ ...recipe, steps: [] }, { isCreator: true }) }) });
        for (const name of TABS) expect(tab(name).querySelector('svg.lucide-check'), name).not.toBeNull();
    });

    it('UI-017: on stage 4 the primary button reads «Сохранить изменения» and saves', async () => {
        const user = userEvent.setup();
        const { onSave } = renderEdit(375);
        await user.click(tab('Готово'));
        await user.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
        expect(onSave).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('button', { name: 'Сохранить рецепт' })).toBeNull();
    });

    it('UI-024: no stage of edit mode offers «Вставить списком»', async () => {
        const user = userEvent.setup();
        renderEdit(375);
        for (const name of TABS) {
            await user.click(tab(name));
            expect(screen.queryByText('Вставить списком'), name).toBeNull();
        }
    });
});

describe('RecipeWizard edit mode: leaving', () => {
    it('UI-021: with a changed value × opens «Закрыть редактирование рецепта?»; «Удалить черновик» deletes this recipe\'s draft and leaves', async () => {
        const user = userEvent.setup();
        const { props, storage } = renderEdit(375);
        await user.type(titleField(), '!');
        await user.click(closeButton());
        const dialog = leaveDialog();
        expect(dialog).not.toBeNull();
        expect(within(dialog as HTMLElement).getByText('Черновик останется на этом устройстве.')).toBeTruthy();
        expect(props.onClose).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Удалить черновик' }));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(loadWizardDraft(USER, storage, recipeId)).toBeNull();
    });

    it('UI-020: a value changed back to the saved one is no change; leaving happens at once', async () => {
        const user = userEvent.setup();
        const { props } = renderEdit(375);
        await user.type(titleField(), '!');
        await user.type(titleField(), '{Backspace}');
        await user.click(closeButton());
        expect(leaveDialog()).toBeNull();
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('UI-020: a newly chosen photo, and then removing it (the stored photo gone too), count as changes', async () => {
        const user = userEvent.setup();
        const { container, onSave } = renderEdit(375, { edit: makeEdit() });
        const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement;
        fireEvent.change(picker, { target: { files: [new File(['x'], 'dish.png', { type: 'image/png' })] } });
        await act(async () => { await Promise.resolve(); });
        await user.click(closeButton());
        expect(leaveDialog()).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Остаться' }));
        await user.click(screen.getByRole('button', { name: /Удалить/ }));
        await user.click(closeButton());
        expect(leaveDialog()).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Остаться' }));
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(onSave.mock.calls[0]).toEqual([expect.objectContaining({ hasPhoto: false }), null]);
    });
});

describe('RecipeWizard edit mode: local draft', () => {
    it('UI-018: a change is written to this recipe\'s draft only, never to the create draft', async () => {
        vi.useFakeTimers();
        try {
            const { storage } = renderEdit(375);
            fireEvent.change(titleField(), { target: { value: 'Запеканка' } });
            act(() => { vi.advanceTimersByTime(600); });
            expect(loadWizardDraft(USER, storage, recipeId)?.state.title).toBe('Запеканка');
            expect(loadWizardDraft(USER, storage)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it('UI-018: neither the create draft nor another recipe\'s draft is offered', () => {
        const storage = memoryStorage();
        saveWizardDraft(USER, { ...createInitialWizardState(), title: 'Борщ' }, 'main', DRAFT_TIME, storage);
        storeEditDraft(storage, 'steps', 'other-recipe');
        renderEdit(375, {}, storage);
        expect(draftDialog()).toBeNull();
        expect((titleField() as HTMLInputElement).value).toBe('Творожная запеканка');
    });

    it('UI-019: the edit copy, «Продолжить» focused; it restores the draft and its stage, the stored photo kept, all tabs Done, and counts as changed', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeEditDraft(storage, 'steps');
        const { props, onSave } = renderEdit(375, {}, storage);
        const dialog = draftDialog() as HTMLElement;
        expect(within(dialog).getByText('Несохранённые изменения этого рецепта от 14:32 остались на этом устройстве.')).toBeTruthy();
        expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Продолжить' }));
        expect(within(dialog).queryByRole('button', { name: 'Начать заново' })).toBeNull();
        await user.click(within(dialog).getByRole('button', { name: 'Продолжить' }));
        expect(tab('Шаги').getAttribute('aria-current')).toBe('step');
        for (const name of TABS) expect(tab(name).querySelector('svg.lucide-check'), name).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(onSave.mock.calls[0][0]).toMatchObject({ title: 'Запеканка из черновика', hasPhoto: true });
        await user.click(closeButton());
        expect(leaveDialog()).not.toBeNull();
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('UI-019: Esc means «Продолжить»', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeEditDraft(storage, 'main');
        renderEdit(375, {}, storage);
        await user.keyboard('{Escape}');
        expect(draftDialog()).toBeNull();
        expect((titleField() as HTMLInputElement).value).toBe('Запеканка из черновика');
    });

    it('UI-019: «Открыть сохранённый» deletes the draft and shows the saved recipe on «Основное»', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeEditDraft(storage, 'steps');
        const { props } = renderEdit(375, {}, storage);
        await user.click(screen.getByRole('button', { name: 'Открыть сохранённый' }));
        expect(loadWizardDraft(USER, storage, recipeId)).toBeNull();
        expect(tab('Основное').getAttribute('aria-current')).toBe('step');
        expect((titleField() as HTMLInputElement).value).toBe('Творожная запеканка');
        await user.click(closeButton());
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });
});

describe('RecipeWizard edit mode: follow-ups of R1', () => {
    it('UI-010: a stored 45 stays offered after another choice and a stage change (the stage unmounts)', async () => {
        const user = userEvent.setup();
        renderEdit(375, { edit: makeEdit({ baseline: { ...makeEdit().baseline, cookingTime: 45 } }) });
        await user.click(screen.getByRole('button', { name: 'Время приготовления: 45 мин' }));
        await user.click(within(screen.getByRole('listbox', { name: 'Время приготовления' })).getByRole('option', { name: '60 мин' }));
        await user.click(tab('Состав'));
        await user.click(tab('Основное'));
        await user.click(screen.getByRole('button', { name: 'Время приготовления: 60 мин' }));
        const options = within(screen.getByRole('listbox', { name: 'Время приготовления' })).getAllByRole('option');
        expect(options.map(option => option.textContent)).toEqual(['Не указано', '15 мин', '30 мин', '45 мин', '60 мин', '90 мин', '120+ мин']);
    });

    it('UI-009, UI-023: a rejected new photo falls back to the stored photo, so the next save keeps it', async () => {
        const user = userEvent.setup();
        const onSave = vi.fn<RecipeWizardProps['onSave']>()
            .mockResolvedValueOnce({ kind: 'photo-rejected' }).mockResolvedValueOnce(undefined);
        const { container } = renderEdit(375, { onSave });
        const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement;
        fireEvent.change(picker, { target: { files: [new File(['x'], 'dish.png', { type: 'image/png' })] } });
        await act(async () => { await Promise.resolve(); });
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(container.querySelector('img[src="https://img.test/full.webp"]')).not.toBeNull();
        expect(screen.getByText('Файл не подходит: JPG, PNG или WebP до 10 МБ')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(onSave.mock.calls[1]).toEqual([expect.objectContaining({ hasPhoto: true }), null]);
    });
});
