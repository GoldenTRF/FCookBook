import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction, recipeActionsLabel, recipeActionsTrigger } from './recipeActions';

// Spec: docs/ui-specs/recipe-context-menu.md (frozen, issue #69); its two-item list (UI-008) is superseded by
// recipe-context-menu-v2.md UI-019 (three items, publication item in the middle; tests/recipePublication.test.tsx). Flows run through the real application routes.
// jsdom has no layout, so sizes, position and colours (UI-001, UI-002, UI-006, UI-007, UI-009, UI-010) are asserted
// as class contracts; pixels, hover and dark theme need a browser check.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);

const location = () => screen.getByTestId('location').textContent;
const page = (name: string) => screen.findByRole('article', { name });
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const classes = (element: Element) => element.getAttribute('class')?.split(/\s+/) ?? [];
const as = (id: string, role: 'member' | 'admin') => memberAuth({ profile: makeProfile({ id, role }), isAdmin: role === 'admin' });

beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.updateFullRecipe.mockResolvedValue(makeRecipe());
    service.listGroupSummaries.mockResolvedValue([]);
    service.deleteRecipe.mockResolvedValue(undefined);
});

describe('trigger presence and semantics (UI-001, UI-002, UI-004, UI-005)', () => {
    it.each([['creator', 'member-1', 'member'], ['approved admin', 'other', 'admin']] as const)('UI-004 shows the trigger to the %s', async (_label, id, role) => {
        open(`/recipes/${recipeId}`, as(id, role));
        expect(recipeActionsTrigger(await page('Пирог'))).toBeTruthy();
    });
    // recipe-page-0-5-0 UI-018, UI-047 supersede UI-004 for other users; recipe-action-menu UI-003 sets the Viewer items.
    it('recipe-action-menu UI-003 UI-016 shows the trigger with «Поставить реакцию», «Поделиться», «Группы…» to another approved user', async () => {
        open(`/recipes/${recipeId}`, as('other', 'member'));
        await userEvent.setup().click(recipeActionsTrigger(await page('Пирог')));
        expect(within(await screen.findByRole('menu')).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Группы…']);
    });
    it('UI-004 renders no trigger while loading, on not-found and on error', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe> | null>(); service.getRecipe.mockReturnValue(pending.promise);
        open(`/my-recipes/${recipeId}`);
        await page('Загрузка рецепта');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
        await act(async () => pending.resolve(null));
        await page('Рецепт не найден');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    it('UI-004 renders no trigger on the load error', async () => {
        service.getRecipe.mockRejectedValue(new Error('x'));
        open(`/recipes/${recipeId}`);
        await page('Не удалось загрузить данные');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    // create-recipe-wizard-edit UI-001: the edit wizard replaces the page, which stays mounted and hidden.
    it('UI-004 keeps the trigger on the page behind the edit wizard', async () => {
        open(`/my-recipes/${recipeId}/edit`);
        await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' });
        expect(screen.getByRole('button', { name: recipeActionsLabel, hidden: true })).toBeTruthy();
    });
    // recipe-page-0-5-0 UI-014 supersedes UI-001: the trigger ends the author row under the title.
    it('recipe-page-0-5-0 UI-014 places the trigger at the end of the author row, after the title', async () => {
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        const trigger = recipeActionsTrigger(block);
        const row = trigger.closest('[data-slot="recipe-author-row"]') as HTMLElement;
        expect(row).not.toBeNull();
        expect(row.lastElementChild?.lastElementChild).toBe(trigger);
        expect(within(block).getByRole('heading', { level: 1 }).compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    // recipe-page-0-5-0 UI-016 supersedes the look of UI-002 and UI-003; the semantics of UI-005 stay.
    it('UI-005 recipe-page-0-5-0 UI-016 is an outlined icon button with menu-button semantics and a hidden ellipsis', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const trigger = recipeActionsTrigger(await page('Пирог'));
        expect(trigger.getAttribute('data-variant')).toBe('outline');
        expect(classes(trigger)).toEqual(expect.arrayContaining(['size-11', 'lg:size-9', 'rounded-(--radius-control)', 'bg-card', 'border-input']));
        expect(trigger.textContent).toBe('');
        const icon = trigger.querySelector('svg') as SVGElement;
        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(icon.getAttribute('class')).toContain('lucide-ellipsis');
        expect(icon.getAttribute('class')).toContain('size-5');
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        await user.click(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        // recipe-action-menu UI-004: six Manager items.
        expect(within(screen.getByRole('menu')).getAllByRole('menuitem')).toHaveLength(6);
    });
});

describe('menu items (UI-007..UI-010, as superseded by recipe-page-0-5-0)', () => {
    async function openMenu() {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await user.click(recipeActionsTrigger(await page('Пирог')));
        return { user, menu: await screen.findByRole('menu') };
    }
    // recipe-page-0-5-0 UI-047, UI-048 supersede UI-006..UI-010: «Поделиться» first, «Скрыть» / «Опубликовать» with eye
    // icons, a separator before «Удалить», the 288px popover and 32/44px items (tests/recipePageRedesign.test.tsx).
    // recipe-action-menu UI-004 supersedes the order: «Поставить реакцию» first and «Группы…» before the publication item.
    it('UI-008 recipe-action-menu UI-004 lists Поставить реакцию, Поделиться, Изменить, Группы…, the publication item, Удалить with hidden icons', async () => {
        const { menu } = await openMenu();
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить']);
        expect(items.every(item => item.querySelector('svg')?.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(menu.querySelectorAll('[role="separator"]')).toHaveLength(1);
    });
    it('UI-010 recipe-page-0-5-0 UI-048 keeps the Default and Destructive types with one layout and no ring', async () => {
        const { menu } = await openMenu();
        const edit = within(menu).getByRole('menuitem', { name: 'Изменить' });
        const remove = within(menu).getByRole('menuitem', { name: 'Удалить' });
        expect(edit.getAttribute('data-type')).toBe('default');
        expect(remove.getAttribute('data-type')).toBe('destructive');
        expect(classes(edit)).toEqual(expect.arrayContaining(['text-popover-foreground', 'focus:bg-accent', 'h-11', 'lg:h-8']));
        expect(classes(remove)).toEqual(expect.arrayContaining(['text-destructive', 'focus:text-destructive', 'focus:bg-accent']));
        // ADR 0017: menu items draw no focus ring (the shadcn item hides the outline); the highlight is the indicator.
        for (const item of [edit, remove]) expect(classes(item)).toContain('outline-hidden');
        for (const item of [edit, remove]) expect(item.getAttribute('data-variant')).not.toBe('destructive');
    });
});

describe('actions (UI-011, UI-012, UI-014, UI-015)', () => {
    it('UI-011 UI-014 Изменить opens the edit route of the same scope and closing returns focus to the trigger', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await chooseRecipeAction(user, block, 'Изменить');
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        expect(location()).toBe(`/my-recipes/${recipeId}/edit`);
        expect(screen.queryByRole('menu', { hidden: true })).toBeNull();
        // The wizard's back link «К рецепту» replaces the former dialog's Отмена (edit UI-020).
        await user.click(screen.getByRole('button', { name: 'К рецепту' }));
        await waitFor(() => expect(location()).toBe(`/my-recipes/${recipeId}`));
        await waitFor(() => expect(document.activeElement).toBe(recipeActionsTrigger(block)));
    });
    it.each(['Отмена', 'Escape'])('UI-012 UI-014 Удалить opens the confirmation and %s returns focus to the trigger', async method => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await chooseRecipeAction(user, block, 'Удалить');
        const confirmation = await screen.findByRole('alertdialog', { name: 'Удалить «Пирог»?' });
        expect(within(confirmation).getByRole('button', { name: 'Отмена' })).toBeTruthy();
        expect(within(confirmation).getByRole('button', { name: 'Удалить' })).toBeTruthy();
        expect(screen.queryByRole('menu', { hidden: true })).toBeNull();
        await waitFor(() => expect(confirmation.contains(document.activeElement)).toBe(true));
        if (method === 'Отмена') await user.click(within(confirmation).getByRole('button', { name: 'Отмена' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(recipeActionsTrigger(block)));
        expect(service.deleteRecipe).not.toHaveBeenCalled();
        expect(location()).toBe(`/recipes/${recipeId}`);
    });
    it('UI-012 confirming the deletion deletes and returns to the same-scope list with "Успешно удалено"', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        service.listRecipesByCreator.mockResolvedValue([]);
        await chooseRecipeAction(user, await page('Пирог'), 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        await waitFor(() => expect(screen.getAllByRole('status').some(region => region.textContent === 'Успешно удалено')).toBe(true));
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({ id: recipeId }));
    });
    it('UI-012 opens the confirmation again after it was cancelled', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await chooseRecipeAction(user, block, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        await chooseRecipeAction(user, block, 'Удалить');
        expect(await screen.findByRole('alertdialog', { name: 'Удалить «Пирог»?' })).toBeTruthy();
    });
    it('UI-015 has no action bar and no standalone Редактировать or Удалить buttons', async () => {
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        expect(within(block).queryByRole('button', { name: 'Редактировать' })).toBeNull();
        expect(within(block).queryByRole('button', { name: 'Удалить' })).toBeNull();
        expect(within(block).queryByRole('button', { name: 'Изменить' })).toBeNull();
        expect([block, ...block.querySelectorAll('*')].some(element => classes(element).includes('sticky'))).toBe(false);
    });
});

describe('keyboard (UI-013, UI-016)', () => {
    it('UI-013 opens by Enter with the first item focused, moves by arrows and closes by Escape onto the trigger', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const trigger = recipeActionsTrigger(await page('Пирог'));
        trigger.focus();
        await user.keyboard('{Enter}');
        const menu = await screen.findByRole('menu');
        // recipe-action-menu UI-014: «Поставить реакцию» is first; the arrows pass the disabled items too, the separator is skipped.
        await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Поставить реакцию' })));
        await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Группы…' }));
        await user.keyboard('{ArrowDown}{ArrowDown}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Удалить' }));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(trigger);
        expect(location()).toBe(`/recipes/${recipeId}`);
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('menu')).toBeTruthy();
    });
    it('UI-013 activates the focused item with Enter', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        recipeActionsTrigger(await page('Пирог')).focus();
        await user.keyboard('{Enter}');
        const menu = await screen.findByRole('menu');
        // recipe-action-menu UI-014: «Поставить реакцию» first, the disabled «Поделиться» is passed, then «Изменить».
        await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Поставить реакцию' })));
        await user.keyboard('{ArrowDown}{ArrowDown}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Изменить' }));
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        expect(location()).toBe(`/recipes/${recipeId}/edit`);
    });
    it('UI-013 closes the menu on Tab', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const trigger = recipeActionsTrigger(await page('Пирог'));
        await user.click(trigger);
        await screen.findByRole('menu');
        await user.tab();
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(trigger);
    });
    // The Tab order (UI-016) is superseded by recipe-page-0-5-0 UI-072 (tests/recipePageRedesign.test.tsx).
});
