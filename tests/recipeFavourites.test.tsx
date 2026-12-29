import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { deferred } from './authFixtures';
import { availableGroupEntries, categories, makeMyRecipe, makeRecipe } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/favourites-page.md UI-025..UI-028 and favourites-page-v2.md UI-001..UI-005 (v2 IDs prefixed): the stored ♥ on the cards of every list and on the recipe page
// (superseding the mock of recipe-card-0-5-0 UI-016 and recipe-page-0-5-0 UI-018). Flows run through the real routes; the
// recipe service is the mocked boundary.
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
            createFullRecipe: vi.fn(), updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), setRecipeReaction: vi.fn(),
            getGroup: vi.fn(), listGroupEntries: vi.fn(), removeUnavailableGroupRecipe: vi.fn(), listFavoriteEntries: vi.fn(), setRecipeFavorite: vi.fn()
        }
    };
});
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn().mockResolvedValue(null) }));
const service = vi.mocked(recipeService);

const pie = makeRecipe({ id: 'recipe-pie', title: 'Пирог' });
const borscht = makeRecipe({ id: 'recipe-borscht', title: 'Борщ', is_favorite: true });
const favouriteError = 'Не удалось обновить «Избранное»';
const addedText = 'Рецепт добавлен в «Избранное»';
const removedText = 'Рецепт убран из «Избранного»';

const main = () => within(screen.getByRole('main', { hidden: true }));
const location = () => screen.getByTestId('location').textContent;
const cardHeart = (title: string) => main().getByRole('button', { name: new RegExp(`^(В избранное|Убрать из избранного): ${title}$`) });
const pageHeart = () => main().getByRole('button', { name: /^(Добавить в избранное|Убрать из избранного)$/ });
const successToast = () => document.querySelector('[data-slot="success-toast"]')?.textContent ?? null;
const errorToast = () => document.querySelector('[data-slot="error-toast"]')?.textContent ?? null;
// toasts.md UI-010: every toast of a page, top to bottom.
const stack = () => Array.from(document.querySelectorAll('[data-slot$="-toast"]'));
const stackTexts = () => stack().map(toast => toast.textContent);
function open(path: string) {
    const user = userEvent.setup();
    renderWithAuth(<AppRoutes />, memberAuth(), path);
    return user;
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    setViewport(1440);
    service.listRecipes.mockResolvedValue([pie, borscht]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ id: 'recipe-mine', title: 'Мой суп', is_favorite: true })]);
    service.getRecipe.mockResolvedValue(pie);
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
});

describe('♥ on recipe cards (favourites-page UI-025..UI-028, v2 UI-001..UI-005)', () => {
    it('UI-025 shows the stored state of each card on «Все рецепты» and «Мои рецепты»', async () => {
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('false');
        expect(cardHeart('Пирог').getAttribute('aria-label')).toBe('В избранное: Пирог');
        expect(cardHeart('Борщ').getAttribute('aria-pressed')).toBe('true');
        expect(cardHeart('Борщ').getAttribute('aria-label')).toBe('Убрать из избранного: Борщ');
        await user.click(screen.getByRole('link', { name: 'Мои рецепты' }));
        await main().findByRole('link', { name: 'Мой суп' });
        expect(cardHeart('Мой суп').getAttribute('aria-pressed')).toBe('true');
    });
    it('UI-025 UI-026 flips at once and saves the new state for the recipe, without navigation', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('true');
        expect(cardHeart('Пирог').getAttribute('aria-label')).toBe('Убрать из избранного: Пирог');
        expect(service.setRecipeFavorite).toHaveBeenCalledExactlyOnceWith('recipe-pie', true);
        expect(location()).toBe('/recipes');
        await act(async () => { save.resolve(true); await save.promise; });
        expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('true');
    });
    it('UI-026 turns an on ♥ off with Enter and Space alike', async () => {
        service.setRecipeFavorite.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Борщ' });
        cardHeart('Борщ').focus();
        await user.keyboard('{Enter}');
        await waitFor(() => expect(cardHeart('Борщ').getAttribute('aria-pressed')).toBe('false'));
        await waitFor(() => expect(service.setRecipeFavorite).toHaveBeenCalledOnce());
        await user.keyboard(' ');
        await waitFor(() => expect(cardHeart('Борщ').getAttribute('aria-pressed')).toBe('true'));
        expect(service.setRecipeFavorite).toHaveBeenLastCalledWith('recipe-borscht', true);
    });
    it('UI-027 ignores taps on a ♥ while its save is pending, without a disabled look, and keeps other ♥ usable', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValueOnce(save.promise).mockResolvedValue(false);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await user.click(cardHeart('Пирог'));
        await user.click(cardHeart('Пирог'));
        expect(service.setRecipeFavorite).toHaveBeenCalledOnce();
        expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('true');
        expect(cardHeart('Пирог').hasAttribute('disabled')).toBe(false);
        expect(cardHeart('Пирог').hasAttribute('aria-busy')).toBe(false);
        await user.click(cardHeart('Борщ'));
        expect(service.setRecipeFavorite).toHaveBeenLastCalledWith('recipe-borscht', false);
        expect(cardHeart('Борщ').getAttribute('aria-pressed')).toBe('false');
        await act(async () => { save.resolve(true); await save.promise; });
        await user.click(cardHeart('Пирог'));
        expect(service.setRecipeFavorite).toHaveBeenCalledTimes(3);
    });
    it('UI-025 adopts the state the server stored', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        expect(service.setRecipeFavorite).toHaveBeenCalledExactlyOnceWith('recipe-pie', true);
        await waitFor(() => expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('false'));
    });
    it('UI-028 reverts the ♥ and shows the error toast when the save fails', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await act(async () => { save.reject(new Error('offline')); await save.promise.catch(() => undefined); });
        expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('false');
        expect(errorToast()).toBe(favouriteError);
        expect(successToast()).toBeNull();
    });
    it('v2 UI-001 shows «Рецепт добавлен в «Избранное»» once liking a card on «Все рецепты» succeeds', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        expect(successToast()).toBeNull();
        await act(async () => { save.resolve(true); await save.promise; });
        expect(successToast()).toBe(addedText);
        expect(errorToast()).toBeNull();
    });
    it('v2 UI-002 shows «Рецепт убран из «Избранного»» once unliking a card on «Мои рецепты» succeeds and keeps the card', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        const user = open('/my-recipes');
        await main().findByRole('link', { name: 'Мой суп' });
        await user.click(cardHeart('Мой суп'));
        await waitFor(() => expect(successToast()).toBe(removedText));
        expect(main().getByRole('link', { name: 'Мой суп' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Отменить' })).toBeNull();
    });
    it('v2 UI-001 UI-002 shows the toasts for a card on the group page', async () => {
        service.getGroup.mockResolvedValue({ id: 'group-dacha', name: 'Дачное', recipe_count: 2, color: 2 });
        service.listGroupEntries.mockResolvedValue(availableGroupEntries([pie, borscht]));
        service.setRecipeFavorite.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
        const user = open('/groups/group-dacha');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await waitFor(() => expect(successToast()).toBe(addedText));
        await user.click(cardHeart('Борщ'));
        await waitFor(() => expect(successToast()).toBe(removedText));
        expect(main().getByRole('link', { name: 'Борщ' })).toBeTruthy();
    });
    it('v2 UI-003 names the state the server stored, not the one requested', async () => {
        service.setRecipeFavorite.mockResolvedValue(false);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        expect(service.setRecipeFavorite).toHaveBeenCalledExactlyOnceWith('recipe-pie', true);
        await waitFor(() => expect(successToast()).toBe(removedText));
    });
    // toasts.md UI-010, UI-011 replace the single replaced success toast of v2 UI-005.
    it('toasts.md UI-010 stacks two quick successes, the newest on top', async () => {
        const first = deferred<boolean>();
        const second = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await user.click(cardHeart('Борщ'));
        await act(async () => { first.resolve(true); await first.promise; });
        expect(successToast()).toBe(addedText);
        await act(async () => { second.resolve(false); await second.promise; });
        expect(stackTexts()).toEqual([removedText, addedText]);
    });
    it('toasts.md UI-010 shows a success and a failure of the list in one stack, the newest on top', async () => {
        const first = deferred<boolean>();
        const second = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await user.click(cardHeart('Борщ'));
        await act(async () => { first.resolve(true); await first.promise; });
        await act(async () => { second.reject(new Error('offline')); await second.promise.catch(() => undefined); });
        expect(stackTexts()).toEqual([favouriteError, addedText]);
        const [error, success] = stack();
        expect(error.parentElement).toBe(success.parentElement);
    });
    it('v2 UI-005 shows no success toast when a save succeeds after leaving the list', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await user.click(screen.getByRole('link', { name: 'Мои рецепты' }));
        await main().findByRole('link', { name: 'Мой суп' });
        await act(async () => { save.resolve(true); await save.promise; });
        expect(successToast()).toBeNull();
    });
    it('UI-028 shows no stale toast on another page when a save fails after leaving the list', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        await user.click(cardHeart('Пирог'));
        await user.click(screen.getByRole('link', { name: 'Мои рецепты' }));
        await main().findByRole('link', { name: 'Мой суп' });
        await act(async () => { save.reject(new Error('offline')); await save.promise.catch(() => undefined); });
        expect(errorToast()).toBeNull();
    });
    it('UI-041 liking a recipe touches no group', async () => {
        service.setRecipeFavorite.mockResolvedValue(true);
        const user = open('/recipes');
        await main().findByRole('link', { name: 'Пирог' });
        const groupReads = service.listGroups.mock.calls.length;
        await user.click(cardHeart('Пирог'));
        await waitFor(() => expect(service.setRecipeFavorite).toHaveBeenCalledOnce());
        expect(service.listGroups.mock.calls.length).toBe(groupReads);
        expect(service.updateFullRecipe).not.toHaveBeenCalled();
    });
});

describe('♥ on the recipe page (favourites-page UI-025..UI-028, v2 UI-001..UI-003, recipe-page-0-5-0 UI-018)', () => {
    const page = () => screen.findByRole('article', { name: 'Пирог' });
    it('UI-025 shows the state of the recipe it already loaded, without another request', async () => {
        service.getRecipe.mockResolvedValue({ ...pie, is_favorite: true });
        open('/recipes/recipe-pie');
        await page();
        expect(pageHeart().getAttribute('aria-pressed')).toBe('true');
        expect(pageHeart().getAttribute('aria-label')).toBe('Убрать из избранного');
        expect(service.getRecipe).toHaveBeenCalledOnce();
        expect(service.listFavoriteEntries).not.toHaveBeenCalled();
        expect(service.setRecipeFavorite).not.toHaveBeenCalled();
    });
    it('UI-026 UI-027 flips at once, saves once while pending and has no disabled look', async () => {
        const save = deferred<boolean>();
        service.setRecipeFavorite.mockReturnValue(save.promise);
        const user = open('/recipes/recipe-pie');
        await page();
        await user.click(pageHeart());
        expect(pageHeart().getAttribute('aria-pressed')).toBe('true');
        expect(pageHeart().getAttribute('aria-label')).toBe('Убрать из избранного');
        await user.click(pageHeart());
        expect(service.setRecipeFavorite).toHaveBeenCalledExactlyOnceWith('recipe-pie', true);
        expect(pageHeart().getAttribute('aria-pressed')).toBe('true');
        expect(pageHeart().hasAttribute('disabled')).toBe(false);
        expect(location()).toBe('/recipes/recipe-pie');
        await act(async () => { save.resolve(true); await save.promise; });
        expect(pageHeart().getAttribute('aria-pressed')).toBe('true');
    });
    it('UI-028 reverts and shows the error toast when the save fails', async () => {
        service.setRecipeFavorite.mockRejectedValue(new Error('offline'));
        const user = open('/recipes/recipe-pie');
        await page();
        await user.click(pageHeart());
        await waitFor(() => expect(errorToast()).toBe(favouriteError));
        expect(pageHeart().getAttribute('aria-pressed')).toBe('false');
        expect(successToast()).toBeNull();
    });
    it('v2 UI-001 shows «Рецепт добавлен в «Избранное»» once liking on the recipe page succeeds', async () => {
        service.setRecipeFavorite.mockResolvedValue(true);
        const user = open('/recipes/recipe-pie');
        await page();
        await user.click(pageHeart());
        await waitFor(() => expect(successToast()).toBe(addedText));
        expect(errorToast()).toBeNull();
        expect(location()).toBe('/recipes/recipe-pie');
    });
    it('v2 UI-002 shows «Рецепт убран из «Избранного»» once unliking on the recipe page succeeds', async () => {
        service.getRecipe.mockResolvedValue({ ...pie, is_favorite: true });
        service.setRecipeFavorite.mockResolvedValue(false);
        const user = open('/recipes/recipe-pie');
        await page();
        await user.click(pageHeart());
        await waitFor(() => expect(successToast()).toBe(removedText));
    });
    it('UI-025 shows a change made on the page on the card after going back', async () => {
        service.setRecipeFavorite.mockResolvedValue(true);
        const user = open('/recipes');
        await user.click(await main().findByRole('link', { name: 'Пирог' }));
        await page();
        await user.click(pageHeart());
        await waitFor(() => expect(service.setRecipeFavorite).toHaveBeenCalledOnce());
        await user.click(main().getByRole('link', { name: 'Все рецепты' }));
        await main().findByRole('link', { name: 'Пирог' });
        expect(cardHeart('Пирог').getAttribute('aria-pressed')).toBe('true');
    });
});
