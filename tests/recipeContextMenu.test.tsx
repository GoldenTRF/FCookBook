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
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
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
    service.updateRecipe.mockResolvedValue(makeRecipe());
    service.deleteRecipe.mockResolvedValue(undefined);
});

describe('trigger presence and semantics (UI-001, UI-002, UI-004, UI-005)', () => {
    it.each([['creator', 'member-1', 'member'], ['approved admin', 'other', 'admin']] as const)('UI-004 shows the trigger to the %s', async (_label, id, role) => {
        open(`/recipes/${recipeId}`, as(id, role));
        expect(recipeActionsTrigger(await page('Пирог'))).toBeTruthy();
    });
    it('UI-004 renders no trigger for another approved user', async () => {
        open(`/recipes/${recipeId}`, as('other', 'member'));
        await page('Пирог');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    it('UI-004 renders no trigger while loading, on not-found and on error', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe> | null>(); service.getRecipe.mockReturnValue(pending.promise);
        open(`/my-recipes/${recipeId}`);
        await page('Загрузка рецепта');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
        await act(async () => pending.resolve(null));
        await page('Просмотр рецепта');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    it('UI-004 renders no trigger on the load error', async () => {
        service.getRecipe.mockRejectedValue(new Error('x'));
        open(`/recipes/${recipeId}`);
        await page('Ошибка загрузки рецепта');
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    it('UI-004 keeps the trigger on the page behind the edit dialog', async () => {
        open(`/my-recipes/${recipeId}/edit`);
        await screen.findByRole('dialog', { name: 'Редактировать блюдо' });
        expect(screen.getByRole('button', { name: recipeActionsLabel, hidden: true })).toBeTruthy();
    });
    it('UI-001 places the trigger at the end of the Назад row, above the title', async () => {
        open(`/recipes/${recipeId}`);
        const block = await page('Пирог');
        const trigger = recipeActionsTrigger(block);
        const back = within(block).getByRole('button', { name: 'Назад' });
        const row = trigger.parentElement as HTMLElement;
        expect(back.parentElement).toBe(row);
        expect(row.lastElementChild).toBe(trigger);
        expect(classes(row)).toEqual(expect.arrayContaining(['flex', 'items-center', 'justify-between']));
        expect(row.compareDocumentPosition(within(block).getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    it('UI-002 UI-003 UI-005 is an outlined 44px icon button with menu-button semantics and a hidden ellipsis', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const trigger = recipeActionsTrigger(await page('Пирог'));
        expect(trigger.getAttribute('data-variant')).toBe('outline');
        expect(trigger.getAttribute('data-size')).toBe('icon');
        expect(classes(trigger)).toEqual(expect.arrayContaining(['size-11', 'rounded-(--radius-control)', 'bg-transparent']));
        expect(trigger.textContent).toBe('');
        const icon = trigger.querySelector('svg') as SVGElement;
        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(icon.getAttribute('class')).toContain('lucide-ellipsis');
        expect(icon.getAttribute('class')).toContain('size-5');
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        await user.click(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(within(screen.getByRole('menu')).getAllByRole('menuitem')).toHaveLength(3);
    });
});

describe('menu items (UI-007..UI-010)', () => {
    async function openMenu() {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await user.click(recipeActionsTrigger(await page('Пирог')));
        return { user, menu: await screen.findByRole('menu') };
    }
    it('UI-008 v2 UI-019 lists Изменить, the publication item, Удалить with their icons and nothing else', async () => {
        const { menu } = await openMenu();
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map(item => item.textContent)).toEqual(['Изменить', 'Отозвать', 'Удалить']);
        expect(items.map(item => item.querySelector('svg')?.getAttribute('class'))).toEqual([
            expect.stringContaining('lucide-pencil'), expect.stringContaining('lucide-globe-off'), expect.stringContaining('lucide-trash-2')
        ]);
        expect(items.every(item => item.querySelector('svg')?.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(menu.querySelector('[role="separator"]')).toBeNull();
    });
    it('UI-010 gives Изменить the Default type and Удалить the Destructive type', async () => {
        const { menu } = await openMenu();
        const edit = within(menu).getByRole('menuitem', { name: 'Изменить' });
        const remove = within(menu).getByRole('menuitem', { name: 'Удалить' });
        expect(edit.getAttribute('data-type')).toBe('default');
        expect(remove.getAttribute('data-type')).toBe('destructive');
        expect(classes(edit)).toEqual(expect.arrayContaining(['text-foreground', 'focus:text-foreground', 'focus:bg-background']));
        expect(classes(remove)).toEqual(expect.arrayContaining(['text-destructive', 'focus:text-destructive', 'focus:bg-background']));
        // ADR 0017: menu items draw no focus ring (the shadcn item hides the outline); the highlight is the indicator.
        for (const item of [edit, remove]) expect(classes(item)).toContain('outline-hidden');
        // The shadcn highlight colours must not apply; its `data-[variant=destructive]:` classes stay inert.
        for (const item of [edit, remove]) {
            expect(item.getAttribute('data-variant')).not.toBe('destructive');
            const active = classes(item).filter(name => !/^(dark:)?data-\[variant=destructive\]:/.test(name));
            expect(active.some(name => /accent|destructive\/|rounded-md/.test(name))).toBe(false);
        }
    });
    it('UI-009 lays out both types identically: 44px minimum height, square highlight, 20px icon, 8px gap, 12px inset', async () => {
        const { menu } = await openMenu();
        const edit = within(menu).getByRole('menuitem', { name: 'Изменить' });
        const remove = within(menu).getByRole('menuitem', { name: 'Удалить' });
        const layout = (item: HTMLElement) => classes(item).filter(name => !/^(focus:)?text-(foreground|destructive)$|\*\*:text-/.test(name));
        expect(layout(edit)).toEqual(layout(remove));
        expect(classes(edit)).toEqual(expect.arrayContaining(['min-h-11', 'rounded-(--radius-control)', 'gap-2', 'px-3', 'text-sm', 'whitespace-nowrap']));
        expect(edit.querySelector('svg')?.getAttribute('class')).toContain('size-5');
    });
    it('UI-006 UI-007 opens a 200px end-aligned panel 8px below the trigger with the designed border, radius and padding', async () => {
        const { menu } = await openMenu();
        expect(menu.getAttribute('data-align')).toBe('end');
        expect(classes(menu)).toEqual(expect.arrayContaining(['w-[200px]', 'rounded-(--radius-control)', 'border', 'border-border', 'bg-popover', 'px-[3px]', 'py-[5px]', 'ring-0']));
        expect(classes(menu).some(name => name.startsWith('shadow-['))).toBe(true);
        expect(classes(menu)).not.toContain('rounded-lg');
        expect(classes(menu)).not.toContain('shadow-md');
    });
});

describe('actions (UI-011, UI-012, UI-014, UI-015)', () => {
    it('UI-011 UI-014 Изменить opens the edit route of the same scope and cancelling returns focus to the trigger', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await chooseRecipeAction(user, block, 'Изменить');
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
        expect(location()).toBe(`/my-recipes/${recipeId}/edit`);
        expect(screen.queryByRole('menu', { hidden: true })).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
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
    it('UI-013 opens by Enter with Изменить focused, moves by arrows and closes by Escape onto the trigger', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const trigger = recipeActionsTrigger(await page('Пирог'));
        trigger.focus();
        await user.keyboard('{Enter}');
        const menu = await screen.findByRole('menu');
        await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Изменить' })));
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
        await screen.findByRole('menu');
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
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
    // From the focused title the next Tab stop is the first content link (the header row precedes the title);
    // Shift+Tab walks back through the trigger to Назад.
    it('UI-016 orders the Tab stops Назад, trigger, content links', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page('Пирог');
        await waitFor(() => expect(document.activeElement).toBe(within(block).getByRole('heading', { level: 1 })));
        within(block).getByRole('button', { name: 'Назад' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(recipeActionsTrigger(block));
        await user.tab();
        expect(document.activeElement).toBe(within(block).getByRole('link', { name: 'Рецепт бабушки' }));
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(recipeActionsTrigger(block));
    });
});
