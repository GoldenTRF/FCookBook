import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction } from './recipeActions';
import { setViewport } from './viewport';
import { saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardState } from '@/types/recipe-wizard';

// Issue #53: success toast after create, edit and delete (owner requirements T-01..T-12, no Figma spec).
// Flows run through the real application routes (T-12); the toast component itself (look, timing, stack) is tested in
// tests/toasts.test.tsx (docs/ui-specs/toasts.md).
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError,
    RecipeGroupFullError: (await import('./recipeFixtures')).MockRecipeGroupFullError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(),
    updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), createFullRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

// What assistive technology reads from a live region: its text without aria-hidden descendants.
function announcement(region: Element) {
    const copy = region.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(element => element.remove());
    return copy.textContent ?? '';
}
const location = () => screen.getByTestId('location').textContent;
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
// The list may show its own loading status while refreshing, so pick the toast region by its text.
const regions = () => screen.queryAllByRole('status').filter(element => /^(Успешно|Рецепт создан|Изменения сохранены)/.test(announcement(element)));
// toasts.md UI-010: the page's success toasts, newest first.
const toasts = () => Array.from(document.querySelectorAll('[data-slot="success-toast"]'));
async function findToast(message: string) {
    return waitFor(() => {
        const [region, ...rest] = regions();
        expect(rest).toHaveLength(0);
        const [toast] = toasts();
        expect(toast && announcement(toast)).toBe(message);
        expect(region?.contains(toast ?? null)).toBe(true);
        return toast;
    });
}
// Records, at each mutation checkpoint, whether a live region carrying success text is obscured: inside an aria-hidden
// subtree or outside a still-open aria-modal dialog. Assistive technology may ignore text that arrives there.
function recordAnnouncements() {
    const records: { text: string; obscured: boolean }[] = [];
    const observer = new MutationObserver(() => {
        for (const region of document.querySelectorAll('[role="status"][aria-live="polite"]')) {
            const text = announcement(region);
            const modal = Array.from(document.querySelectorAll('[aria-modal="true"]')).some(dialog => !dialog.contains(region));
            // #195: the create wizard hides the page under it (create-recipe-wizard UI-001), which obscures a region inside it.
            if (/^(Успешно|Рецепт создан)/.test(text)) records.push({ text, obscured: modal || region.closest('[aria-hidden="true"], [hidden]') !== null
                || document.querySelector('h1')?.textContent === 'Новый рецепт' });
        }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-hidden', 'hidden'] });
    return { records, stop: () => observer.disconnect() };
}
// The persistent region must stay outside Radix `hideOthers` (it skips `[aria-live]` elements) while a modal is open.
function expectRegionExposed() {
    const region = document.querySelector('[role="status"][aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(region?.closest('[aria-hidden="true"]')).toBeNull();
}
// #195: the create view is the wizard; a valid seeded draft is resumed (UI-063) and saved with «Сохранить» (UI-010).
const created = makeMyRecipe({ id: 'created-1', title: 'Паста с томатами', created_by: 'member-1' });
const createdPath = '/my-recipes/created-1';
const validState: WizardState = {
    ...createInitialWizardState(), title: 'Паста с томатами', categoryIds: ['first-course'],
    ingredients: { kind: 'ungrouped', rows: [{ id: 'r1', name: 'Томаты', quantity: '2', unit: null, isToTaste: false, isOptional: false, note: null }] }
};
async function resumeValidDraft(user: User) {
    await user.click(await screen.findByRole('button', { name: 'Продолжить' }));
    await waitFor(() => expect(screen.getByDisplayValue('Паста с томатами')).toBeTruthy());
}
const saveWizard = (user: User) => user.click(screen.getByRole('button', { name: 'Сохранить' }));
// #197: the edit address shows the edit wizard (create-recipe-wizard-edit UI-001); «Сохранить» saves through
// updateFullRecipe and the notice is «Изменения сохранены» (edit UI-022).
const editTitle = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Название' });
const editedNotice = 'Изменения сохранены';
async function openEdit() {
    renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}/edit`);
    await waitFor(() => expect(editTitle().value).toBe('Пирог'));
}
async function saveEdit(user: User) {
    await openEdit();
    await user.type(editTitle(), '!');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
}
async function confirmDelete(user: User) {
    const detail = await screen.findByRole('article', { name: 'Пирог' });
    await chooseRecipeAction(user, detail, 'Удалить');
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
    return detail;
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listCategories.mockResolvedValue(categories);
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.updateFullRecipe.mockResolvedValue(makeRecipe());
    service.deleteRecipe.mockResolvedValue(undefined);
    service.createFullRecipe.mockResolvedValue(created);
    service.listGroupSummaries.mockResolvedValue([]);
    localStorage.clear();
    saveWizardDraft('member-1', validState, 'main', new Date());
});
afterEach(() => { vi.useRealTimers(); });

describe('recipe success toast flows (issue #53)', () => {
    // Owner decisions 2026-12-10 AC-4: the old create URL opens the create view over My Recipes. Since #195 a create lands
    // on the new recipe's page with «Рецепт создан» (create-recipe-wizard UI-054) instead of staying on the list.
    it('T-01 T-12 UI-054 lands on the new recipe page after creating and shows «Рецепт создан» without the wizard', async () => {
        service.getRecipe.mockImplementation(async id => id === created.id ? created : makeRecipe());
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes/new');
        await resumeValidDraft(user);
        await saveWizard(user);
        const toast = await findToast('Рецепт создан');
        expect(location()).toBe(createdPath);
        expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(toast.contains(document.activeElement)).toBe(false);
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    // recipe-page UI-009, UI-010: an edit returns to the recipe page and the notice shows over it.
    it('T-01 T-12 returns to the recipe page after editing and shows «Изменения сохранены»', async () => {
        const user = userEvent.setup();
        await saveEdit(user);
        await findToast(editedNotice);
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
    });
    it('T-01 T-12 counts a stored edit whose re-read failed as a success', async () => {
        const { MockRecipeSavedReadError } = await import('./recipeFixtures');
        service.updateFullRecipe.mockRejectedValue(new MockRecipeSavedReadError(recipeId, new Error('private reload')));
        const user = userEvent.setup();
        await saveEdit(user);
        await findToast(editedNotice);
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(document.body.textContent).not.toContain('private reload');
        expect(service.updateFullRecipe).toHaveBeenCalledTimes(1);
    });
    it('T-01 T-12 returns to the list after deleting and shows "Успешно удалено"', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}`);
        await confirmDelete(user);
        await findToast('Успешно удалено');
        expect(location()).toBe('/recipes');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it('T-10 toasts.md UI-010 shows the next success above the visible one', async () => {
        const user = userEvent.setup();
        await saveEdit(user);
        await findToast(editedNotice);
        await confirmDelete(user);
        await findToast('Успешно удалено');
        expect(location()).toBe('/recipes');
        expect(toasts().map(toast => toast.textContent)).toEqual(['Успешно удалено', editedNotice]);
    });
    it('T-07 T-09 toasts.md UI-014 removes the toast from the recipe page after 4 seconds and the exit', async () => {
        const user = userEvent.setup({ advanceTimers: ms => vi.advanceTimersByTime(ms) });
        await openEdit();
        // Fake timers start once the wizard is ready, so that only the toast timing is controlled by the test.
        vi.useFakeTimers({ shouldAdvanceTime: true });
        await user.type(editTitle(), '!');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await findToast(editedNotice);
        // The toast appeared a few real milliseconds before it was found (the clock also advances with real time).
        act(() => { vi.advanceTimersByTime(3800); });
        expect(toasts().filter(toast => !classes(toast).includes('animate-out'))).toHaveLength(1);
        act(() => { vi.advanceTimersByTime(200); });
        expect(classes(toasts()[0])).toContain('animate-out');
        act(() => { vi.advanceTimersByTime(200); });
        expect(toasts()).toHaveLength(0);
        expect(location()).toBe(`/recipes/${recipeId}`);
    });
    it('R1 T-11 UI-054 announces «Рецепт создан» only once the wizard no longer obscures the region', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes/new');
        await resumeValidDraft(user);
        const probe = recordAnnouncements();
        try {
            await saveWizard(user);
            await findToast('Рецепт создан');
        } finally { probe.stop(); }
        expect(probe.records.length).toBeGreaterThan(0);
        expect(probe.records.filter(record => record.obscured)).toEqual([]);
    });
    // Owner decisions 2026-12-10 AC-3: started from the sidebar on another page, the create lands on a newly mounted My
    // recipe page (#195, UI-054); its notice must still arrive only after the wizard is gone.
    it('R1 T-11 UI-054 announces «Рецепт создан» after a create from another page only once the wizard no longer obscures the region', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/news');
        await user.click(within(screen.getByRole('complementary')).getByRole('button', { name: 'Добавить рецепт' }));
        await resumeValidDraft(user);
        const probe = recordAnnouncements();
        try {
            await saveWizard(user);
            await findToast('Рецепт создан');
        } finally { probe.stop(); }
        expect(location()).toBe(createdPath);
        expect(probe.records.length).toBeGreaterThan(0);
        expect(probe.records.filter(record => record.obscured)).toEqual([]);
    });
    it('R1 T-11 announces "Успешно удалено" only once the detail and confirmation no longer obscure the region', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}`);
        await screen.findByRole('article', { name: 'Пирог' });
        const probe = recordAnnouncements();
        try {
            await chooseRecipeAction(user, screen.getByRole('article', { name: 'Пирог' }), 'Удалить');
            await screen.findByRole('alertdialog');
            expectRegionExposed();
            await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
            await findToast('Успешно удалено');
        } finally { probe.stop(); }
        expect(probe.records.length).toBeGreaterThan(0);
        expect(probe.records.filter(record => record.obscured)).toEqual([]);
    });
    it('shows no toast and stays in the editor when saving fails', async () => {
        service.updateFullRecipe.mockRejectedValue(new Error('private failure'));
        const user = userEvent.setup();
        await saveEdit(user);
        expect(await screen.findByText('Не удалось сохранить рецепт. Попробуйте ещё раз.')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private failure');
        expect(location()).toBe(`/recipes/${recipeId}/edit`);
        expect(toasts()).toHaveLength(0);
    });
    it('shows no toast and keeps the detail when deleting fails', async () => {
        service.deleteRecipe.mockRejectedValue(new Error('private denial'));
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}`);
        const detail = await confirmDelete(user);
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(detail.isConnected).toBe(true);
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(toasts()).toHaveLength(0);
    });
    // The wizard's ways out (edit UI-003, UI-020) replace the former dialog's Отмена and Escape: the desktop back link
    // «К рецепту», then the phone (375 px) header ×.
    it('shows no toast when the edit wizard is closed by the back link or ×', async () => {
        const user = userEvent.setup();
        await openEdit();
        await user.click(screen.getByRole('button', { name: 'К рецепту' }));
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        setViewport(375);
        await chooseRecipeAction(user, await screen.findByRole('article', { name: 'Пирог' }), 'Изменить');
        await waitFor(() => expect(editTitle().value).toBe('Пирог'));
        await user.click(screen.getByRole('button', { name: 'Закрыть редактирование рецепта' }));
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        expect(toasts()).toHaveLength(0);
        expect(service.updateFullRecipe).not.toHaveBeenCalled();
    });
});
