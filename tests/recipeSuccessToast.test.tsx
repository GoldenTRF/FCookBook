import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { SuccessToast } from '@/components/recipes/SuccessToast';
import type { SuccessNotice } from '@/components/recipes/SuccessToast';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction } from './recipeActions';

// Issue #53: success toast after create, edit and delete (owner requirements T-01..T-12, no Figma spec).
// Flows run through the real application routes (T-12); timing and styling are tested on the component
// with fake timers. jsdom has no layout or animation engine, so layout and motion are class contracts.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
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
// The list may show its own loading status while refreshing, so pick the toast by its text.
const toasts = () => screen.queryAllByRole('status').filter(element => /^Успешно/.test(announcement(element)));
async function findToast(message: string) {
    return waitFor(() => {
        const [toast, ...rest] = toasts();
        expect(rest).toHaveLength(0);
        expect(toast && announcement(toast)).toBe(message);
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
            if (/^Успешно/.test(text)) records.push({ text, obscured: modal || region.closest('[aria-hidden="true"]') !== null });
        }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-hidden'] });
    return { records, stop: () => observer.disconnect() };
}
// The persistent region must stay outside Radix `hideOthers` (it skips `[aria-live]` elements) while a modal is open.
function expectRegionExposed() {
    const region = document.querySelector('[role="status"][aria-live="polite"][aria-atomic="true"]');
    expect(region).not.toBeNull();
    expect(region?.closest('[aria-hidden="true"]')).toBeNull();
}
async function fillRequired(user: User) {
    await screen.findByRole('dialog', { name: 'Создать блюдо' });
    await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), 'Паста с томатами');
    await user.click(screen.getByRole('button', { name: /^Категория, выбрано: \d+$/ }));
    await user.click(await screen.findByRole('option', { name: 'Первое' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Категории' })).toBeNull());
    await user.type(screen.getByRole('textbox', { name: 'Название ингредиента 1' }), 'Томаты');
    await user.type(screen.getByRole('textbox', { name: 'Количество 1' }), '2');
}
async function saveEdit(user: User) {
    renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}/edit`);
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
    await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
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
    service.createRecipe.mockResolvedValue(makeRecipe());
    service.updateRecipe.mockResolvedValue(makeRecipe());
    service.deleteRecipe.mockResolvedValue(undefined);
});
afterEach(() => { vi.useRealTimers(); });

describe('recipe success toast flows (issue #53)', () => {
    // Owner decisions 2026-12-10 AC-3, AC-4: the old create URL opens the dialog over My Recipes; a create stays there.
    it('T-01 T-12 returns to the list after creating and shows "Успешно создано" without a dialog', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes/new');
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        const toast = await findToast('Успешно создано');
        expect(location()).toBe('/my-recipes');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(toast.contains(document.activeElement)).toBe(false);
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    // recipe-page UI-009, UI-010: an edit returns to the recipe page and the notice shows over it.
    it('T-01 T-12 returns to the recipe page after editing and shows "Успешно сохранено"', async () => {
        const user = userEvent.setup();
        await saveEdit(user);
        await findToast('Успешно сохранено');
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
    });
    it('T-01 T-12 counts a stored edit whose re-read failed as a success', async () => {
        const { MockRecipeSavedReadError } = await import('./recipeFixtures');
        service.updateRecipe.mockRejectedValue(new MockRecipeSavedReadError(recipeId, new Error('private reload')));
        const user = userEvent.setup();
        await saveEdit(user);
        await findToast('Успешно сохранено');
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(document.body.textContent).not.toContain('private reload');
        expect(service.updateRecipe).toHaveBeenCalledTimes(1);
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
    it('T-10 replaces a visible toast with the next success', async () => {
        const user = userEvent.setup();
        await saveEdit(user);
        await findToast('Успешно сохранено');
        await confirmDelete(user);
        await findToast('Успешно удалено');
        expect(location()).toBe('/recipes');
    });
    it('T-07 T-09 removes the toast from the recipe page after 3 seconds and the exit', async () => {
        const user = userEvent.setup({ advanceTimers: ms => vi.advanceTimersByTime(ms) });
        renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}/edit`);
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        // Fake timers start once the dialog is ready, so that only the toast timing is controlled by the test (the edit
        // dialog now opens after the page has loaded the recipe, and Radix finishes its setup on a scheduled render).
        vi.useFakeTimers({ shouldAdvanceTime: true });
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await findToast('Успешно сохранено');
        act(() => { vi.advanceTimersByTime(3000); });
        act(() => { vi.advanceTimersByTime(200); });
        expect(toasts()).toHaveLength(0);
        expect(location()).toBe(`/recipes/${recipeId}`);
    });
    it('R1 T-11 announces "Успешно создано" only once the editor no longer obscures the region', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes/new');
        await fillRequired(user);
        expectRegionExposed();
        const probe = recordAnnouncements();
        try {
            await user.click(screen.getByRole('button', { name: 'Создать' }));
            await findToast('Успешно создано');
        } finally { probe.stop(); }
        expect(probe.records.length).toBeGreaterThan(0);
        expect(probe.records.filter(record => record.obscured)).toEqual([]);
    });
    // Owner decisions 2026-12-10 AC-3: started from the sidebar on another page, the create lands on a newly mounted My
    // Recipes list; its notice must still arrive only after the dialog is gone.
    it('R1 T-11 announces "Успешно создано" after a create from another page only once the editor no longer obscures the region', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/news');
        await user.click(within(screen.getByRole('navigation', { name: 'Основная навигация' })).getByRole('button', { name: 'Добавить рецепт' }));
        await fillRequired(user);
        const probe = recordAnnouncements();
        try {
            await user.click(screen.getByRole('button', { name: 'Создать' }));
            await findToast('Успешно создано');
        } finally { probe.stop(); }
        expect(location()).toBe('/my-recipes');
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
        service.updateRecipe.mockRejectedValue(new Error('private failure'));
        const user = userEvent.setup();
        await saveEdit(user);
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось сохранить рецепт. Попробуйте ещё раз.');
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
    it('shows no toast when the editor is cancelled or closed with Escape', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), `/recipes/${recipeId}/edit`);
        await screen.findByRole('textbox', { name: 'Название блюда' });
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await chooseRecipeAction(user, await screen.findByRole('article', { name: 'Пирог' }), 'Изменить');
        await screen.findByRole('dialog', { name: 'Редактировать блюдо' });
        await user.keyboard('{Escape}');
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        expect(toasts()).toHaveLength(0);
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
});

// Owner with the RecipesPage clearing rule: a dismissal clears only the notice it belongs to (R2).
function StatefulOwner({ incoming }: { incoming: SuccessNotice }) {
    const [notice, setNotice] = useState<SuccessNotice | null>(incoming);
    const [seen, setSeen] = useState(incoming.id);
    if (incoming.id !== seen) { setSeen(incoming.id); setNotice(incoming); }
    return <SuccessToast notice={notice} onDismiss={id => setNotice(current => current?.id === id ? null : current)} />;
}

describe('SuccessToast component (issue #53)', () => {
    const onDismiss = vi.fn();
    const show = (id = 1, message = 'Успешно создано') => <SuccessToast notice={{ id, message }} onDismiss={onDismiss} />;
    const region = () => screen.getByRole('status');
    const toast = () => region().querySelector('[data-slot="success-toast"]');
    const entering = ['animate-in', 'slide-in-from-top-[calc(100%+1rem)]', 'duration-300', 'ease-out'];
    const leaving = ['animate-out', 'slide-out-to-top-[calc(100%+1rem)]', 'duration-200', 'ease-in', 'fill-mode-forwards'];
    beforeEach(() => { vi.useFakeTimers(); });

    it('R1 T-11 keeps an empty polite atomic live region before any notice', () => {
        render(<SuccessToast notice={null} onDismiss={onDismiss} />);
        const region = screen.getByRole('status');
        expect(region.getAttribute('aria-live')).toBe('polite');
        expect(region.getAttribute('aria-atomic')).toBe('true');
        expect(announcement(region)).toBe('');
    });
    it('R1 T-11 puts the notice text into the existing region', () => {
        const { rerender } = render(<SuccessToast notice={null} onDismiss={onDismiss} />);
        const region = screen.getByRole('status');
        rerender(show());
        expect(screen.getByRole('status')).toBe(region);
        expect(announcement(region)).toBe('Успешно создано');
    });
    it('T-02 T-11 announces the text politely with a decorative primary-colored check icon', () => {
        render(show());
        expect(announcement(region())).toBe('Успешно создано');
        const icon = toast()?.querySelector('svg');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(icon)).toContain('text-primary');
        expect(classes(icon)).toContain('shrink-0');
        expect(document.activeElement).toBe(document.body);
    });
    it('T-03 T-04 uses the dialog card surface, a column below sm and a row from sm with 16/10/8px spacing (class contract)', () => {
        render(show());
        const card = classes(toast());
        for (const name of ['bg-card', 'text-card-foreground', 'rounded-3xl', 'border', 'shadow-xl',
            'flex', 'flex-col', 'sm:flex-row', 'items-center', 'text-center', 'px-4', 'py-2.5', 'gap-2']) expect(card).toContain(name);
        expect(card.filter(name => /(^|:)bg-(?!card$)/.test(name))).toEqual([]);
    });
    it('T-05 places the toast fixed at the top center above other layers within the viewport (class contract)', () => {
        render(show());
        for (const name of ['fixed', 'inset-x-0', 'top-4', 'z-50', 'flex', 'justify-center', 'pointer-events-none']) expect(classes(region())).toContain(name);
        for (const name of ['pointer-events-auto', 'max-w-[calc(100vw-2rem)]', 'wrap-anywhere']) expect(classes(toast())).toContain(name);
    });
    it('T-06 T-07 T-09 slides in, stays for 3 seconds, slides out faster and then reports dismissal', () => {
        render(show());
        expect(classes(toast())).toEqual(expect.arrayContaining(entering));
        act(() => { vi.advanceTimersByTime(2999); });
        expect(classes(toast())).toEqual(expect.arrayContaining(entering));
        expect(classes(toast())).not.toContain('animate-out');
        act(() => { vi.advanceTimersByTime(1); });
        expect(classes(toast())).toEqual(expect.arrayContaining(leaving));
        expect(classes(toast())).not.toContain('animate-in');
        act(() => { vi.advanceTimersByTime(199); });
        expect(onDismiss).not.toHaveBeenCalled();
        act(() => { vi.advanceTimersByTime(1); });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });
    it('T-09 finishes on the exit animation end but ignores the enter animation end', () => {
        render(show());
        fireEvent.animationEnd(toast() as Element);
        expect(classes(toast())).not.toContain('animate-out');
        act(() => { vi.advanceTimersByTime(3000); });
        fireEvent.animationEnd(toast() as Element);
        expect(onDismiss).toHaveBeenCalledTimes(1);
        act(() => { vi.advanceTimersByTime(1000); });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });
    it('T-08 starts the exit immediately when clicked', () => {
        render(show());
        act(() => { vi.advanceTimersByTime(500); });
        fireEvent.click(toast() as Element);
        expect(classes(toast())).toEqual(expect.arrayContaining(leaving));
        act(() => { vi.advanceTimersByTime(200); });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });
    it('T-07 keeps its timer when the owner re-renders with a new callback for the same notice', () => {
        const { rerender } = render(show());
        act(() => { vi.advanceTimersByTime(2000); });
        const next = vi.fn();
        rerender(<SuccessToast notice={{ id: 1, message: 'Успешно создано' }} onDismiss={next} />);
        act(() => { vi.advanceTimersByTime(1000); });
        expect(classes(toast())).toContain('animate-out');
        act(() => { vi.advanceTimersByTime(200); });
        expect(next).toHaveBeenCalledTimes(1);
        expect(onDismiss).not.toHaveBeenCalled();
    });
    it('R2 reports which notice was dismissed', () => {
        render(show(7, 'Успешно сохранено'));
        act(() => { vi.advanceTimersByTime(3000); });
        act(() => { vi.advanceTimersByTime(200); });
        expect(onDismiss).toHaveBeenCalledExactlyOnceWith(7);
    });
    it('R3 T-10 shows a notice arriving during the exit with the enter animation and keeps it in a stateful owner', () => {
        const { rerender } = render(<StatefulOwner incoming={{ id: 1, message: 'Успешно сохранено' }} />);
        act(() => { vi.advanceTimersByTime(3000); });
        expect(classes(toast())).toContain('animate-out');
        rerender(<StatefulOwner incoming={{ id: 2, message: 'Успешно удалено' }} />);
        act(() => { vi.advanceTimersByTime(200); });
        expect(announcement(region())).toBe('Успешно удалено');
        expect(classes(toast())).toEqual(expect.arrayContaining(entering));
        expect(classes(toast())).not.toContain('animate-out');
        act(() => { vi.advanceTimersByTime(2799); });
        expect(announcement(region())).toBe('Успешно удалено');
    });
    it('T-10 replaces the text and restarts the 3 second timer for a new notice', () => {
        const { rerender } = render(show(1, 'Успешно сохранено'));
        act(() => { vi.advanceTimersByTime(2000); });
        rerender(show(2, 'Успешно удалено'));
        expect(announcement(region())).toBe('Успешно удалено');
        expect(classes(toast())).toEqual(expect.arrayContaining(entering));
        act(() => { vi.advanceTimersByTime(2999); });
        expect(classes(toast())).not.toContain('animate-out');
        act(() => { vi.advanceTimersByTime(1); });
        expect(classes(toast())).toContain('animate-out');
        act(() => { vi.advanceTimersByTime(200); });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });
});
