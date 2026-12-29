import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DesktopSidebar } from '@/components/common/DesktopSidebar';
import { RecipeWizard, type RecipeWizardHandle, type RecipeWizardProps } from '@/components/recipes/wizard/RecipeWizard';
import { loadWizardDraft, saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardDraftStorage, WizardStage, WizardState } from '@/types/recipe-wizard';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(),
    processRecipeImage: vi.fn(async () => ({}))
}));
vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

// docs/ui-specs/create-recipe-wizard.md, phase 2 of #194: local draft and leaving (UI-052 controls, UI-062…UI-066).

const USER = 'user-1';
const NOW = new Date(2026, 11, 29, 15, 0);

function memoryStorage(): WizardDraftStorage & { entries: Map<string, string> } {
    const entries = new Map<string, string>();
    return {
        entries,
        getItem: key => entries.get(key) ?? null,
        setItem: (key, value) => { entries.set(key, value); },
        removeItem: key => { entries.delete(key); }
    };
}

function storeDraft(storage: WizardDraftStorage, stage: WizardStage = 'done', savedAt = new Date(2026, 11, 29, 14, 32), userId = USER) {
    const state: WizardState = { ...createInitialWizardState(), title: 'Борщ из черновика' };
    saveWizardDraft(userId, state, stage, savedAt, storage);
}

beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn((file: File) => `blob:${file.name}`), revokeObjectURL: vi.fn() });
});

afterEach(() => {
    vi.useRealTimers();
});

function renderWizard(width: number, extra: Partial<RecipeWizardProps> = {}, storage = memoryStorage()) {
    setViewport(width);
    const props: RecipeWizardProps = { userId: USER, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave: vi.fn(), draftStorage: storage, now: () => NOW, ...extra };
    const view = renderWithAuth(<RecipeWizard {...props} />, memberAuth(), '/recipes');
    return { ...view, props, storage };
}

const titleField = () => screen.getByRole('textbox', { name: 'Название' });
const closeButton = () => screen.getByRole('button', { name: 'Закрыть создание рецепта' });
const leaveDialog = () => screen.queryByRole('alertdialog', { name: 'Закрыть создание рецепта?' });

async function typeTitle(user: ReturnType<typeof userEvent.setup>, text = 'Борщ') {
    await user.type(titleField(), text);
}

describe('RecipeWizard local draft', () => {
    it('UI-062: a change is written for this user about 500 ms after typing stops, without the photo', async () => {
        vi.useFakeTimers();
        const { storage, container } = renderWizard(390);
        fireEvent.change(titleField(), { target: { value: 'Борщ' } });
        act(() => { vi.advanceTimersByTime(400); });
        expect(loadWizardDraft(USER, storage)).toBeNull();
        fireEvent.change(titleField(), { target: { value: 'Борщ красный' } });
        // A photo chosen before the write: the state then holds it, the draft still does not.
        const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement;
        fireEvent.change(picker, { target: { files: [new File(['x'], 'dish.png', { type: 'image/png' })] } });
        await act(async () => { await Promise.resolve(); });
        expect(screen.getByRole('presentation').getAttribute('src')).toBe('blob:dish.png');
        act(() => { vi.advanceTimersByTime(400); });
        expect(loadWizardDraft(USER, storage)).toBeNull();
        act(() => { vi.advanceTimersByTime(150); });
        const stored = [...storage.entries.values()].join('');
        expect(stored).not.toContain('hasPhoto');
        expect(stored).not.toContain('dish.png');
        expect(stored).not.toContain('blob:');
        const draft = loadWizardDraft(USER, storage);
        expect(draft?.state.title).toBe('Борщ красный');
        expect(draft?.state.hasPhoto).toBe(false);
        expect(draft?.stage).toBe('main');
        expect(draft?.savedAt.getTime()).toBe(NOW.getTime());
        expect(loadWizardDraft('user-2', storage)).toBeNull();
    });

    it('UI-062: a change still waiting for its write is stored when the wizard unmounts', () => {
        vi.useFakeTimers();
        const { storage, unmount } = renderWizard(390);
        fireEvent.change(titleField(), { target: { value: 'Борщ' } });
        act(() => { vi.advanceTimersByTime(200); });
        unmount();
        expect(loadWizardDraft(USER, storage)?.state.title).toBe('Борщ');
    });

    it('UI-065: after «Удалить черновик» an unmount stores no draft', async () => {
        const user = userEvent.setup();
        const { storage, unmount } = renderWizard(390);
        await typeTitle(user);
        await user.click(closeButton());
        await user.click(screen.getByRole('button', { name: 'Удалить черновик' }));
        unmount();
        expect(storage.entries.size).toBe(0);
    });

    it('UI-063: a saved draft is offered on open; «Продолжить» has focus, restores the values and opens the saved stage', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeDraft(storage, 'done');
        renderWizard(390, {}, storage);
        const dialog = screen.getByRole('alertdialog', { name: 'Продолжить черновик?' });
        expect(dialog.textContent).toContain('Черновик от 14:32 сохранён на этом устройстве.');
        const resume = within(dialog).getByRole('button', { name: 'Продолжить' });
        expect(document.activeElement).toBe(resume);
        await user.click(resume);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Готово' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: /Основное/ }));
        expect((titleField() as HTMLInputElement).value).toBe('Борщ из черновика');
    });

    it('UI-063: an older draft shows its date; Esc means «Продолжить»; the offer does not overwrite the draft', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeDraft(storage, 'main', new Date(2026, 11, 27, 9, 5));
        renderWizard(390, {}, storage);
        const dialog = screen.getByRole('alertdialog', { name: 'Продолжить черновик?' });
        expect(dialog.textContent).toContain('Черновик от 27.12.2026 09:05 сохранён на этом устройстве.');
        await new Promise(resolve => setTimeout(resolve, 600));
        expect(loadWizardDraft(USER, storage)?.state.title).toBe('Борщ из черновика');
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect((titleField() as HTMLInputElement).value).toBe('Борщ из черновика');
    });

    it('UI-063: «Начать заново» deletes the draft and shows an empty «Основное»', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeDraft(storage, 'done');
        renderWizard(390, {}, storage);
        await user.click(screen.getByRole('button', { name: 'Начать заново' }));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'Основное' })).toBeTruthy();
        expect((titleField() as HTMLInputElement).value).toBe('');
        expect(storage.entries.size).toBe(0);
    });

    it('UI-062: a draft of another account on this device is never offered', () => {
        const storage = memoryStorage();
        storeDraft(storage, 'main', new Date(2026, 11, 29, 14, 32), 'user-2');
        renderWizard(390, {}, storage);
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
});

describe('RecipeWizard leaving', () => {
    it('UI-064: without changes × leaves at once', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(390);
        await user.click(closeButton());
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(leaveDialog()).toBeNull();
    });

    it('UI-064 (owner decision 2026-12-29): deleting the only empty step is not a change, × leaves at once', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(390);
        await user.click(screen.getByRole('button', { name: /^Шаги/ }));
        await user.click(screen.getByRole('button', { name: 'Удалить шаг 1' }));
        expect(screen.queryByRole('textbox', { name: /^Описание шага/ })).toBeNull();
        await user.click(closeButton());
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(leaveDialog()).toBeNull();
    });

    it('UI-064 (owner decision 2026-12-29): a chosen photo alone is a change, × opens the dialog', async () => {
        const user = userEvent.setup();
        const { props, container } = renderWizard(390);
        const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement;
        fireEvent.change(picker, { target: { files: [new File(['x'], 'dish.png', { type: 'image/png' })] } });
        await act(async () => { await Promise.resolve(); });
        expect(screen.getByRole('presentation').getAttribute('src')).toBe('blob:dish.png');
        await user.click(closeButton());
        expect(leaveDialog()).not.toBeNull();
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('UI-064, UI-065: with changes × opens the dialog; «Остаться» (initial focus) and Esc keep the wizard and refocus ×', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(390);
        await typeTitle(user);
        await user.click(closeButton());
        const dialog = leaveDialog();
        expect(dialog?.textContent).toContain('Черновик останется на этом устройстве.');
        const stay = within(dialog as HTMLElement).getByRole('button', { name: 'Остаться' });
        expect(document.activeElement).toBe(stay);
        await user.click(stay);
        expect(leaveDialog()).toBeNull();
        expect(document.activeElement).toBe(closeButton());
        await user.click(closeButton());
        await user.keyboard('{Escape}');
        expect(leaveDialog()).toBeNull();
        expect(document.activeElement).toBe(closeButton());
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('UI-065: «Закрыть» leaves and keeps the draft', async () => {
        const user = userEvent.setup();
        const { props, storage } = renderWizard(390);
        await typeTitle(user);
        await user.click(closeButton());
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(loadWizardDraft(USER, storage)?.state.title).toBe('Борщ');
    });

    it('UI-065: «Удалить черновик» deletes the draft and leaves', async () => {
        const user = userEvent.setup();
        const { props, storage } = renderWizard(390);
        await typeTitle(user);
        await user.click(closeButton());
        await user.click(screen.getByRole('button', { name: 'Удалить черновик' }));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        await new Promise(resolve => setTimeout(resolve, 600));
        expect(storage.entries.size).toBe(0);
    });

    it('UI-064: a wizard restored from a draft counts as changed', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeDraft(storage, 'main');
        const { props } = renderWizard(390, {}, storage);
        await user.click(screen.getByRole('button', { name: 'Продолжить' }));
        await user.click(closeButton());
        expect(leaveDialog()).not.toBeNull();
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('UI-064: on desktop «← Мои рецепты» with changes asks first and «Закрыть» opens «Мои рецепты»', async () => {
        const user = userEvent.setup();
        const { props } = renderWizard(1280);
        await typeTitle(user);
        await user.click(screen.getByRole('button', { name: 'Мои рецепты' }));
        expect(props.onOpenMyRecipes).not.toHaveBeenCalled();
        await user.click(within(leaveDialog() as HTMLElement).getByRole('button', { name: 'Закрыть' }));
        expect(props.onOpenMyRecipes).toHaveBeenCalledTimes(1);
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('UI-064 (owner, #194): a sidebar item leaves at once without changes', async () => {
        const user = userEvent.setup();
        renderWizard(1280);
        await user.click(screen.getByRole('link', { name: 'Избранное' }));
        expect(screen.getByTestId('location').textContent).toBe('/favourites');
    });

    it('UI-064 (owner, #194): with changes a sidebar item asks first and continues to its target on «Закрыть»', async () => {
        const user = userEvent.setup();
        renderWizard(1280);
        await typeTitle(user);
        await user.click(screen.getByRole('link', { name: 'Избранное' }));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await user.click(within(leaveDialog() as HTMLElement).getByRole('button', { name: 'Закрыть' }));
        expect(screen.getByTestId('location').textContent).toBe('/favourites');
    });

    it('UI-064 (owner, #194): with changes the sidebar logo asks first and continues to «/» on «Закрыть»', async () => {
        const user = userEvent.setup();
        renderWizard(1280);
        await typeTitle(user);
        await user.click(screen.getByRole('link', { name: 'FCookBook' }));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await user.click(within(leaveDialog() as HTMLElement).getByRole('button', { name: 'Закрыть' }));
        expect(screen.getByTestId('location').textContent).toBe('/');
    });

    it('UI-063, UI-065: a pointer-down on the overlay does nothing in either dialog', async () => {
        const user = userEvent.setup();
        const storage = memoryStorage();
        storeDraft(storage);
        const { props } = renderWizard(390, {}, storage);
        const overlay = () => document.querySelector('[data-slot="wizard-alert-overlay"]') as HTMLElement;
        const offer = () => screen.queryByRole('alertdialog', { name: 'Продолжить черновик?' });
        fireEvent.pointerDown(overlay());
        expect(offer()).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Начать заново' }));
        await typeTitle(user);
        await user.click(closeButton());
        fireEvent.pointerDown(overlay());
        expect(leaveDialog()).not.toBeNull();
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('UI-064: the Back handle runs the same leave flow, and nothing starts while saving', async () => {
        const user = userEvent.setup();
        const ref = createRef<RecipeWizardHandle>();
        const back = vi.fn();
        renderWizard(390, { ref });
        act(() => { ref.current?.requestLeave(back); });
        expect(back).toHaveBeenCalledTimes(1);
        await typeTitle(user);
        act(() => { ref.current?.requestLeave(back); });
        expect(leaveDialog()).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        expect(back).toHaveBeenCalledTimes(2);
    });

    it('UI-052, UI-064: while saving neither the Back handle nor a sidebar item starts a leave', async () => {
        const user = userEvent.setup();
        const ref = createRef<RecipeWizardHandle>();
        const back = vi.fn();
        renderWizard(1280, { ref, saving: true });
        act(() => { ref.current?.requestLeave(back); });
        expect(back).not.toHaveBeenCalled();
        await user.click(screen.getByRole('link', { name: 'Избранное' }));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(leaveDialog()).toBeNull();
    });

    it('UI-066: an alert dialog card with labelled title and text; buttons cancel, third, confirm in DOM, stacked in reverse below lg', async () => {
        const user = userEvent.setup();
        renderWizard(390);
        await typeTitle(user);
        await user.click(closeButton());
        const dialog = leaveDialog() as HTMLElement;
        expect(dialog.getAttribute('aria-describedby')).toBeTruthy();
        expect(document.getElementById(dialog.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Черновик останется на этом устройстве.');
        for (const name of ['bg-popover', 'rounded-lg', 'p-6', 'shadow-(--shadow-menu)', 'w-[calc(100vw-2rem)]', 'lg:w-[440px]']) expect(dialog.className.split(' ')).toContain(name);
        const buttons = within(dialog).getAllByRole('button');
        expect(buttons.map(button => button.textContent)).toEqual(['Остаться', 'Удалить черновик', 'Закрыть']);
        const row = buttons[0].parentElement as HTMLElement;
        for (const name of ['flex-col-reverse', 'gap-2', 'lg:flex-row', 'lg:justify-end']) expect(row.className.split(' ')).toContain(name);
        for (const button of buttons) expect(button.className.split(' ')).toEqual(expect.arrayContaining(['max-lg:h-11', 'max-lg:w-full']));
        expect(buttons[1].className.split(' ')).toEqual(expect.arrayContaining(['border-destructive', 'text-destructive']));
        const title = screen.getByText('Закрыть создание рецепта?');
        expect(title.className.split(' ')).toEqual(expect.arrayContaining(['text-lg', 'font-semibold']));
        expect(document.querySelector('[data-slot="wizard-alert-overlay"]')?.className).toContain('bg-overlay');
    });
});

describe('RecipeWizard saving, «Основное» controls', () => {
    it('UI-052: difficulty, the photo tile and the servings stepper are dimmed and inoperable while saving', async () => {
        const user = userEvent.setup();
        renderWizard(390, { saving: true });
        const difficulty = screen.getByRole('radiogroup', { name: 'Сложность' });
        expect(difficulty.className).toContain('[fieldset:disabled_&]:opacity-50');
        expect(difficulty.className).toContain('[fieldset:disabled_&]:pointer-events-none');
        const tile = document.querySelector('[data-slot="photo-tile"]') as HTMLElement;
        expect(tile.className).toContain('[fieldset:disabled_&]:opacity-50');
        expect(tile.className).toContain('[fieldset:disabled_&]:pointer-events-none');
        const servings = screen.getByRole('spinbutton');
        expect(servings.parentElement?.className).toContain('[fieldset:disabled_&]:opacity-50');
        servings.focus();
        await user.keyboard('{ArrowUp}');
        expect(servings.getAttribute('aria-valuenow')).toBe('1');
    });
});

describe('DesktopSidebar onNavItemClick', () => {
    it('passes each nav item activation with its target, so a caller can hold the navigation', async () => {
        const user = userEvent.setup();
        const onNavItemClick = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
        renderWithAuth(<DesktopSidebar admin={false} onAddRecipe={vi.fn()} onNavItemClick={onNavItemClick} />, memberAuth(), '/recipes');
        await user.click(screen.getByRole('link', { name: 'Избранное' }));
        expect(onNavItemClick).toHaveBeenCalledWith(expect.anything(), '/favourites');
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });

    it('passes the logo activation with «/»; without a handler the logo navigates', async () => {
        const user = userEvent.setup();
        const onNavItemClick = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
        const held = renderWithAuth(<DesktopSidebar admin={false} onAddRecipe={vi.fn()} onNavItemClick={onNavItemClick} />, memberAuth(), '/recipes');
        await user.click(screen.getByRole('link', { name: 'FCookBook' }));
        expect(onNavItemClick).toHaveBeenCalledWith(expect.anything(), '/');
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        held.unmount();
        renderWithAuth(<DesktopSidebar admin={false} onAddRecipe={vi.fn()} />, memberAuth(), '/recipes');
        await user.click(screen.getByRole('link', { name: 'FCookBook' }));
        expect(screen.getByTestId('location').textContent).toBe('/');
    });
});
