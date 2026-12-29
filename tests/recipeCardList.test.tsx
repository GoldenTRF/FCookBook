import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { recipeActionsTrigger } from './recipeActions';
import { setViewport } from './viewport';

// Spec: docs/ui-specs/recipe-card-0-5-0.md (frozen, issue #138): the card on «Все рецепты» and «Мои рецепты», through the
// real application routes. jsdom has no layout, so the grid (UI-001) is a class contract.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), listGroupSummaries: vi.fn()
} }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn().mockResolvedValue(null) }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const scopes = ['/recipes', '/my-recipes'] as const;
const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const cardLink = (name = 'Пирог') => main().findByRole('link', { name });
const actionsOf = (name = 'Пирог') => screen.getByRole('button', { name: `Действия: ${name}`, hidden: true });
// toasts.md UI-010: a toast card in the page's status region, among the stacked ones.
const toast = (message: string) => waitFor(() => expect(Array.from(document.querySelectorAll('[role="status"] [data-slot$="-toast"]'))
    .some(card => card.textContent === message)).toBe(true));
const listReads = (list: string) => list === '/recipes' ? service.listRecipes : service.listRecipesByCreator;
async function chooseCardAction(user: User, item: string, name = 'Пирог') {
    await user.click(actionsOf(name));
    await user.click(await screen.findByRole('menuitem', { name: item }));
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([]);
});

// recipe-card-0-5-0 UI-001 with app-shell-margins-v2 UI-008 (owner, 2026-12-24): at most 4 columns, the 4th from 1600px.
describe('recipe card grid (UI-001)', () => {
    it.each(scopes)('UI-001 UI-008 lays the %s cards out in 1, 2 (from 768px), 3 (from 1280px) and 4 (from 1600px) equal columns with 16/24px gaps', async list => {
        open(list);
        const card = (await cardLink()).parentElement;
        const grid = card?.parentElement ?? null;
        expect(classes(grid)).toEqual(expect.arrayContaining(['grid', 'grid-cols-1', 'gap-4', 'md:grid-cols-2', 'md:gap-6', 'xl:grid-cols-3',
            'min-[100rem]:grid-cols-4']));
        expect(classes(grid).some(name => /grid-cols-([5-9]|\d\d)$/.test(name))).toBe(false);
        expect(classes(grid).some(name => name.startsWith('@min-'))).toBe(false);
    });
});

// recipe-action-menu UI-015 supersedes the own-only ⋯ of UI-019; UI-004 the item list of UI-023.
describe('card actions (recipe-action-menu UI-004, UI-015)', () => {
    it('recipe-action-menu UI-015 shows ⋯ on every card, also other users\' and creatorless ones', async () => {
        service.listRecipes.mockResolvedValue([makeRecipe(), makeRecipe({ id: 'other-recipe', title: 'Чужой суп', created_by: 'other' }),
            makeRecipe({ id: 'orphan-recipe', title: 'Сирота', created_by: null })]);
        open('/recipes', memberAuth({ profile: makeProfile({ role: 'admin' }), isAdmin: true }));
        await cardLink('Чужой суп');
        for (const name of ['Пирог', 'Чужой суп', 'Сирота']) expect(actionsOf(name)).toBeTruthy();
    });
    it('recipe-action-menu UI-004 lists the card items on «Мои рецепты»', async () => {
        open('/my-recipes'); const user = userEvent.setup();
        await cardLink();
        await user.click(actionsOf());
        expect((await screen.findAllByRole('menuitem')).map(item => item.textContent))
            .toEqual(['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить']);
    });
});

describe('publish/hide from the card (UI-032)', () => {
    it.each(scopes)('UI-032 hides a %s recipe in place with «Рецепт скрыт», focus on ⋯ and no list re-read', async list => {
        service.setRecipePublished.mockResolvedValue(false);
        open(list); const user = userEvent.setup();
        const link = await cardLink();
        expect(within(link).queryByText('Скрыт')).toBeNull();
        await chooseCardAction(user, 'Скрыть');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Скрыть' }));
        await toast('Рецепт скрыт');
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(within(await cardLink()).getByText('Скрыт')).toBeTruthy();
        expect(document.activeElement).toBe(actionsOf());
        expect(location()).toBe(list);
        expect(listReads(list)).toHaveBeenCalledTimes(1);
        await user.click(actionsOf());
        expect((await screen.findAllByRole('menuitem')).at(-2)?.textContent).toBe('Опубликовать');
    });
    it('UI-032 publishes a hidden recipe in place with «Рецепт опубликован»', async () => {
        service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ is_published: false })]);
        service.setRecipePublished.mockResolvedValue(true);
        open('/my-recipes'); const user = userEvent.setup();
        expect(within(await cardLink()).getByText('Скрыт')).toBeTruthy();
        await chooseCardAction(user, 'Опубликовать');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Опубликовать' }));
        await toast('Рецепт опубликован');
        expect(within(await cardLink()).queryByText('Скрыт')).toBeNull();
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, true);
    });
    it('UI-032 keeps the card in step with a publish on the recipe page after a hide from the card', async () => {
        service.setRecipePublished.mockImplementation(async (_id, published) => published);
        service.getRecipe.mockResolvedValue(makeRecipe({ is_published: false }));
        open('/my-recipes'); const user = userEvent.setup();
        await cardLink();
        await chooseCardAction(user, 'Скрыть');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Скрыть' }));
        await toast('Рецепт скрыт');
        await user.click(await cardLink());
        const page = await screen.findByRole('article', { name: 'Пирог' });
        await user.click(recipeActionsTrigger(page));
        await user.click(await screen.findByRole('menuitem', { name: 'Опубликовать' }));
        await toast('Рецепт опубликован');
        await user.click(within(page).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(within(await cardLink()).queryByText('Скрыт')).toBeNull();
        await user.click(actionsOf());
        expect((await screen.findAllByRole('menuitem')).at(-2)?.textContent).toBe('Скрыть');
    });
});

describe('«Изменить» from the card (UI-027)', () => {
    // create-recipe-wizard-edit UI-001: the edit address shows the edit wizard; its «Название» field starts from the recipe.
    async function openEditor(user: User, list: string) {
        open(list);
        await cardLink();
        await chooseCardAction(user, 'Изменить');
        expect(location()).toBe(`${list}/${recipeId}/edit`);
        const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' });
        await waitFor(() => expect(title.value).toBe('Пирог'));
        return title;
    }
    // The wizard's ways out replace the former dialog's Отмена and Escape (edit UI-003, UI-020): the desktop back link
    // «К рецепту» and the phone (375 px) header ×.
    it.each(scopes.flatMap(list => (['back link', '×'] as const).map(method => [list, method] as const)))(
        'UI-027 closes the %s editor by %s back to the list with focus on the card ⋯', async (list, method) => {
            if (method === '×') setViewport(375);
            const user = userEvent.setup();
            await openEditor(user, list);
            await user.click(screen.getByRole('button', { name: method === '×' ? 'Закрыть редактирование рецепта' : 'К рецепту' }));
            await waitFor(() => expect(location()).toBe(list));
            expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull();
            expect(screen.queryByRole('article')).toBeNull();
            await waitFor(() => expect(document.activeElement).toBe(actionsOf()));
            expect(service.updateFullRecipe).not.toHaveBeenCalled();
        });
    // edit UI-022: the save notice «Изменения сохранены».
    it.each(scopes)('UI-027 saves the %s editor back to the list with the notice, the updated card and focus on its ⋯', async list => {
        const user = userEvent.setup();
        const title = await openEditor(user, list);
        const saved = makeMyRecipe({ title: 'Новый пирог' });
        service.updateFullRecipe.mockResolvedValue(saved);
        listReads(list).mockResolvedValue([saved]);
        await user.clear(title);
        await user.type(title, 'Новый пирог');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Изменения сохранены');
        await waitFor(() => expect(location()).toBe(list));
        expect(await cardLink('Новый пирог')).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(actionsOf('Новый пирог')));
    });
});
