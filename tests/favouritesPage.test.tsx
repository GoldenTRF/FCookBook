import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import type { FavoriteRecipeListItem } from '../src/types/recipes';
import { deferred } from './authFixtures';
import { categories, makeFavoriteRecipe, makeRecipe } from './recipeFixtures';
import { chooseRecipeAction } from './recipeActions';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/favourites-page.md UI-001, UI-007..UI-024, UI-031..UI-041: the «Избранное» page, its recipe pages and
// states. Flows run through the real application routes; the recipe service is the mocked boundary. jsdom has no layout,
// so sizes and colours are class contracts.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeSavedReadError: fixtures.MockRecipeSavedReadError, RecipePhotoSaveError: fixtures.MockRecipePhotoSaveError,
        RecipeGroupUnavailableError: fixtures.MockRecipeGroupUnavailableError, RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError,
        recipeService: {
            listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
            createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), setRecipeReaction: vi.fn(),
            listFavoriteRecipes: vi.fn(), setRecipeFavorite: vi.fn()
        }
    };
});
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn().mockResolvedValue(null) }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const [soup, dessert] = [categories[1], categories[5]];
const borscht = makeFavoriteRecipe({ id: 'recipe-borscht', title: 'Борщ', categories: [soup], favorited_at: '2026-12-27T10:00:00Z' });
const pie = makeFavoriteRecipe({ id: 'recipe-pie', title: 'Пирог', categories: [dessert], favorited_at: '2026-12-26T10:00:00Z',
    created_by: 'someone-else', author_username: 'anna' });
const cake = makeFavoriteRecipe({ id: 'recipe-cake', title: 'Торт', categories: [dessert], favorited_at: '2026-12-25T10:00:00Z' });
// Each fixture is both a listing item and its recipe detail.
const favourites = [borscht, pie, cake];
const removedText = 'Рецепт убран из «Избранного»';
const failedText = 'Не удалось обновить «Избранное»';

const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const title = () => main().findByRole('heading', { level: 1, name: 'Избранное' });
const cardTitles = () => main().queryAllByRole('heading', { level: 2 }).filter(heading => heading.id.startsWith('recipe-card-'))
    .map(heading => heading.textContent);
const heart = (name: string) => main().getByRole('button', { name: `Убрать из избранного: ${name}` });
const count = () => main().queryByText(/^\d+ рецепт(а|ов)?$/)?.textContent ?? null;
const categoryFilter = () => main().getByRole('button', { name: /^Тип блюда, выбрано: \d+$/ });
const successToast = () => document.querySelector('[data-slot="success-toast"]')?.textContent ?? null;
const errorToast = () => document.querySelector('[data-slot="error-toast"]')?.textContent ?? null;
const iconOf = (element: Element | null | undefined) => classes(element?.querySelector('svg'))
    .filter(name => name.startsWith('lucide-') && name !== 'lucide-icon').at(-1);

function open(path = '/favourites') {
    const user = userEvent.setup();
    const rendered = renderWithAuth(<AppRoutes />, memberAuth(), path);
    return { user, ...rendered };
}
async function chooseCategory(user: User, name: string) {
    await user.click(categoryFilter());
    await user.click(await screen.findByRole('option', { name }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
}
async function listed() {
    await main().findByRole('link', { name: 'Борщ' });
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    setViewport(1440);
    service.listFavoriteRecipes.mockResolvedValue(favourites);
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([]);
    service.getRecipe.mockImplementation(async id => favourites.find(recipe => recipe.id === id) ?? null);
});

describe('routes and header (UI-001, UI-007..UI-010)', () => {
    it('UI-001 UI-008 shows the page in the app shell with the H1 «Избранное» and no link before it', async () => {
        open();
        const h1 = await title();
        expect(screen.getByRole('main').contains(h1)).toBe(true);
        expect(screen.getByRole('navigation', { name: 'Основная навигация' })).toBeTruthy();
        const firstLink = main().queryAllByRole('link')[0];
        expect(firstLink && Boolean(h1.compareDocumentPosition(firstLink) & Node.DOCUMENT_POSITION_PRECEDING)).toBe(false);
        expect(classes(h1)).toEqual(expect.arrayContaining(['font-serif', 'font-semibold', 'text-foreground', 'text-2xl', 'leading-8',
            'lg:text-[30px]', 'lg:leading-[37.5px]', 'lg:tracking-[-0.75px]']));
        expect(service.listFavoriteRecipes).toHaveBeenCalledOnce();
    });
    it('UI-001 renders the recipe page at /favourites/:id and the editor at /favourites/:id/edit', async () => {
        const { unmount } = open('/favourites/recipe-pie');
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        unmount();
        open('/favourites/recipe-pie/edit');
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
    });
    it('UI-009 UI-010 shows «N рецептов» under the H1 with the header and section rhythm', async () => {
        open();
        await listed();
        const text = main().getByText('3 рецепта');
        expect(classes(text)).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground']));
        const header = text.parentElement;
        expect(header?.contains(await title())).toBe(true);
        expect(classes(header)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-1', 'lg:gap-2']));
        expect(classes(header?.parentElement)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-4', 'lg:gap-6']));
    });
    it('UI-009 counts every favourite with Russian plurals, also while a filter narrows the list', async () => {
        const many = Array.from({ length: 12 }, (_, index) => makeFavoriteRecipe({ id: `r${index}`, title: `Рецепт ${index}`,
            categories: index < 2 ? [soup] : [dessert] }));
        service.listFavoriteRecipes.mockResolvedValue(many);
        const { user } = open();
        await main().findByRole('link', { name: 'Рецепт 0' });
        expect(count()).toBe('12 рецептов');
        await chooseCategory(user, 'Суп');
        expect(cardTitles()).toEqual(['Рецепт 0', 'Рецепт 1']);
        expect(count()).toBe('12 рецептов');
    });
});

describe('toolbar (UI-011..UI-013)', () => {
    it('UI-011 offers «Тип блюда» at the list widths and no «Группы» filter; a type narrows the favourites', async () => {
        const { user } = open();
        await listed();
        expect(classes(categoryFilter().closest('.sm\\:w-1\\/4'))).toContain('w-full');
        expect(main().queryByRole('button', { name: /^Группы/ })).toBeNull();
        await chooseCategory(user, 'Десерт');
        expect(cardTitles()).toEqual(['Пирог', 'Торт']);
    });
    it('UI-012 stores the selection for «Избранное» apart from «Все рецепты»', async () => {
        const { user } = open();
        await listed();
        await chooseCategory(user, 'Суп');
        expect(localStorage.getItem('fcookbook:favourites-categories:member-1')).toBe(JSON.stringify(['first-course']));
        await user.click(screen.getByRole('link', { name: 'Все рецепты' }));
        await main().findByRole('heading', { level: 1, name: 'Все рецепты' });
        await waitFor(() => expect(categoryFilter().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0'));
        await user.click(screen.getByRole('link', { name: 'Избранное' }));
        await listed();
        expect(categoryFilter().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        expect(cardTitles()).toEqual(['Борщ']);
    });
    it('UI-013 UI-034 shows the H1, a count skeleton, the toolbar and card skeletons while loading, and no card link', async () => {
        const read = deferred<FavoriteRecipeListItem[]>();
        service.listFavoriteRecipes.mockReturnValue(read.promise);
        open();
        await title();
        await waitFor(() => expect(categoryFilter()).toBeTruthy());
        expect(main().queryAllByRole('link')).toEqual([]);
        expect(count()).toBeNull();
        expect(main().getByText('Загрузка «Избранного»…').closest('[role="status"]')).toBeTruthy();
        expect(screen.getByRole('main').querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(1);
        await act(async () => { read.resolve(favourites); await read.promise; });
        expect(await main().findByRole('link', { name: 'Борщ' })).toBeTruthy();
    });
});

describe('recipe list (UI-014..UI-017)', () => {
    it('UI-014 UI-015 lists the favourites newest first in the shared card grid, own and others\' recipes alike', async () => {
        open();
        await listed();
        expect(cardTitles()).toEqual(['Борщ', 'Пирог', 'Торт']);
        const grid = main().getByRole('link', { name: 'Борщ' }).parentElement?.parentElement;
        expect(classes(grid)).toEqual(expect.arrayContaining(['grid', 'grid-cols-1', 'gap-4', 'md:grid-cols-2', 'md:gap-6', 'xl:grid-cols-3']));
    });
    it('UI-016 shows every ♥ on', async () => {
        open();
        await listed();
        for (const name of ['Борщ', 'Пирог', 'Торт']) expect(heart(name).getAttribute('aria-pressed')).toBe('true');
    });
    it('UI-017 opens a card at /favourites/:id and gives every card the ⋯ menu', async () => {
        const { user } = open();
        await listed();
        expect(main().getByRole('button', { name: 'Действия: Пирог' })).toBeTruthy();
        await user.click(main().getByRole('link', { name: 'Пирог' }));
        expect(location()).toBe('/favourites/recipe-pie');
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
    });
});

describe('removing from «Избранное» (UI-020..UI-024)', () => {
    it('UI-020 removes the card and decrements the count at once while the save runs', async () => {
        service.setRecipeFavorite.mockReturnValue(new Promise(() => undefined));
        const { user } = open();
        await listed();
        await user.click(heart('Пирог'));
        expect(service.setRecipeFavorite).toHaveBeenCalledExactlyOnceWith('recipe-pie', false);
        expect(cardTitles()).toEqual(['Борщ', 'Торт']);
        expect(count()).toBe('2 рецепта');
    });
    it('UI-021 shows the success toast once the save succeeds', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const { user } = open();
        await listed();
        await user.click(heart('Пирог'));
        expect(successToast()).toBeNull();
        await act(async () => { save.resolve(false); await save.promise; });
        expect(successToast()).toBe(removedText);
        expect(screen.queryByRole('button', { name: 'Отменить' })).toBeNull();
        expect(cardTitles()).toEqual(['Борщ', 'Торт']);
    });
    it('UI-022 returns the card to its place with ♥ on, restores the count and shows only the error toast on failure', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const { user } = open();
        await listed();
        await user.click(heart('Пирог'));
        await act(async () => { save.reject(new Error('offline')); await save.promise.catch(() => undefined); });
        expect(cardTitles()).toEqual(['Борщ', 'Пирог', 'Торт']);
        expect(heart('Пирог').getAttribute('aria-pressed')).toBe('true');
        expect(count()).toBe('3 рецепта');
        expect(errorToast()).toBe(failedText);
        expect(successToast()).toBeNull();
        expect(service.listFavoriteRecipes).toHaveBeenCalledOnce();
    });
    it('UI-023 moves keyboard focus to the ♥ of the card that took the place, and a failure does not move it', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const { user } = open();
        await listed();
        heart('Пирог').focus();
        await user.keyboard(' ');
        expect(document.activeElement).toBe(heart('Торт'));
        await act(async () => { save.reject(new Error('offline')); await save.promise.catch(() => undefined); });
        expect(document.activeElement).toBe(heart('Торт'));
    });
    it('UI-023 moves focus to the previous card\'s ♥ when the last card leaves, and to the H1 when none remains', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        service.listFavoriteRecipes.mockResolvedValue([borscht, pie]);
        const { user } = open();
        await listed();
        heart('Пирог').focus();
        await user.keyboard('{Enter}');
        expect(document.activeElement).toBe(heart('Борщ'));
        await user.keyboard('{Enter}');
        expect(document.activeElement).toBe(await title());
    });
    it('UI-024 UI-035 shows the empty state after the last favourite leaves', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        service.listFavoriteRecipes.mockResolvedValue([borscht]);
        const { user } = open();
        await listed();
        await user.click(heart('Борщ'));
        expect(await main().findByRole('heading', { level: 2, name: 'В «Избранном» пока пусто' })).toBeTruthy();
        expect(count()).toBeNull();
    });
    it('UI-024 UI-036 shows the no results state after the last favourite matching the filter leaves', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        const { user } = open();
        await listed();
        await chooseCategory(user, 'Суп');
        await user.click(heart('Борщ'));
        expect(await main().findByRole('heading', { level: 2, name: 'Ничего не найдено' })).toBeTruthy();
        expect(count()).toBe('2 рецепта');
    });
});

describe('recipe page opened from «Избранное» (UI-031, UI-032)', () => {
    it('UI-031 names the back link «Избранное» and returns to /favourites; editing opens /favourites/:id/edit', async () => {
        const { user } = open('/favourites/recipe-borscht');
        const page = await screen.findByRole('article', { name: 'Борщ' });
        const back = main().getByRole('link', { name: 'Избранное' });
        expect(back.getAttribute('href')).toBe('/favourites');
        await chooseRecipeAction(user, page, 'Изменить');
        expect(location()).toBe('/favourites/recipe-borscht/edit');
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
    });
    it('UI-032 v2 UI-004 unliking on the recipe page shows the removed toast and the card is gone on return', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        const { user } = open();
        await listed();
        await user.click(main().getByRole('link', { name: 'Пирог' }));
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(main().getByRole('button', { name: 'Убрать из избранного' }));
        await waitFor(() => expect(main().getByRole('button', { name: 'Добавить в избранное' })).toBeTruthy());
        await waitFor(() => expect(successToast()).toBe(removedText));
        expect(location()).toBe('/favourites/recipe-pie');
        await user.click(main().getByRole('link', { name: 'Избранное' }));
        await listed();
        expect(cardTitles()).toEqual(['Борщ', 'Торт']);
        expect(count()).toBe('2 рецепта');
    });
    it('UI-032 v2 UI-004 keeps the recipe listed when it is liked again before returning, with the added toast', async () => {
        service.setRecipeFavorite.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const { user } = open();
        await listed();
        await user.click(main().getByRole('link', { name: 'Пирог' }));
        await screen.findByRole('article', { name: 'Пирог' });
        await user.click(main().getByRole('button', { name: 'Убрать из избранного' }));
        await waitFor(() => expect(service.setRecipeFavorite).toHaveBeenCalledOnce());
        await user.click(await main().findByRole('button', { name: 'Добавить в избранное' }));
        await waitFor(() => expect(service.setRecipeFavorite).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(successToast()).toBe('Рецепт добавлен в «Избранное»'));
        await user.click(main().getByRole('link', { name: 'Избранное' }));
        await listed();
        expect(cardTitles()).toEqual(['Борщ', 'Пирог', 'Торт']);
        expect(count()).toBe('3 рецепта');
    });
});

describe('states (UI-033..UI-037)', () => {
    it('UI-035 UI-033 shows the empty state without count or toolbar, linking to «Все рецепты»', async () => {
        service.listFavoriteRecipes.mockResolvedValue([]);
        const { user } = open();
        const heading = await main().findByRole('heading', { level: 2, name: 'В «Избранном» пока пусто' });
        expect(classes(heading)).toEqual(expect.arrayContaining(['text-base', 'font-semibold', 'text-foreground']));
        expect(main().getByText('Отмечайте рецепты сердечком на карточке или на странице рецепта — они появятся здесь.')).toBeTruthy();
        const block = heading.parentElement;
        expect(iconOf(block)).toBe('lucide-heart');
        expect(classes(block?.querySelector('svg'))).toEqual(expect.arrayContaining(['size-6', 'text-icon']));
        expect(block?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(main().queryByRole('button', { name: /^Тип блюда/ })).toBeNull();
        expect(count()).toBeNull();
        const link = main().getByRole('link', { name: 'Все рецепты' });
        expect(iconOf(link)).toBe('lucide-compass');
        expect(classes(link)).toEqual(expect.arrayContaining(['h-11', 'md:h-10', 'px-4', 'rounded-(--radius-control)']));
        await user.click(link);
        expect(location()).toBe('/recipes');
    });
    it('UI-036 shows the no results state with the full count and toolbar; «Сбросить фильтры» shows all favourites', async () => {
        localStorage.setItem('fcookbook:favourites-categories:member-1', JSON.stringify(['salad']));
        const { user } = open();
        const heading = await main().findByRole('heading', { level: 2, name: 'Ничего не найдено' });
        expect(main().getByText('В «Избранном» нет рецептов по выбранным фильтрам.')).toBeTruthy();
        expect(iconOf(heading.parentElement)).toBe('lucide-search-x');
        expect(count()).toBe('3 рецепта');
        expect(categoryFilter()).toBeTruthy();
        const reset = main().getByRole('button', { name: 'Сбросить фильтры' });
        expect(classes(reset)).toEqual(expect.arrayContaining(['h-11', 'md:h-10']));
        await user.click(reset);
        expect(cardTitles()).toEqual(['Борщ', 'Пирог', 'Торт']);
        expect(categoryFilter().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0');
    });
    it('UI-037 shows the error block with the toolbar and no count; «Повторить» reads once more', async () => {
        service.listFavoriteRecipes.mockRejectedValueOnce(new Error('offline'));
        const { user } = open();
        const alert = await main().findByRole('alert');
        expect(within(alert).getByRole('heading', { level: 2, name: 'Не удалось загрузить «Избранное»' })).toBeTruthy();
        expect(within(alert).getByText('Проверьте подключение к интернету и попробуйте ещё раз.')).toBeTruthy();
        expect(await title()).toBeTruthy();
        expect(count()).toBeNull();
        expect(categoryFilter()).toBeTruthy();
        await user.click(within(alert).getByRole('button', { name: 'Повторить' }));
        expect(await main().findByRole('link', { name: 'Борщ' })).toBeTruthy();
        expect(service.listFavoriteRecipes).toHaveBeenCalledTimes(2);
    });
});
