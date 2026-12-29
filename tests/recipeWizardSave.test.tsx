import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { RecipeImageValidationError } from '@/lib/recipe-image-processing';
import { saveWizardDraft, wizardDraftKey } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { RecipeGroupSummary } from '@/types/recipes';
import type { WizardState } from '@/types/recipe-wizard';
import { recipeService } from '../src/services/recipes';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { makeMyRecipe, MockRecipeGroupFullError, MockRecipeGroupUnavailableError, MockRecipePhotoSaveError, MockRecipeSavedReadError } from './recipeFixtures';
import { categories } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-wizard.md UI-001, UI-052…UI-055, UI-064 and the owner decisions of 2026-12-29 (#195): the
// create triggers open the wizard, which saves through recipeService.createFullRecipe. Flows run through the real routes.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/content/news', () => ({ newsReleases: [] }));
const processRecipeImage = vi.hoisted(() => vi.fn());
vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(), processRecipeImage
}));
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return { RecipeSavedReadError: fixtures.MockRecipeSavedReadError, RecipePhotoSaveError: fixtures.MockRecipePhotoSaveError,
        RecipeGroupUnavailableError: fixtures.MockRecipeGroupUnavailableError, RecipeGroupFullError: fixtures.MockRecipeGroupFullError,
        recipeService: {
            listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
            listGroupSummaries: vi.fn(), createFullRecipe: vi.fn(), createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
        } };
});
const service = vi.mocked(recipeService);

const created = makeMyRecipe({ id: 'created-1', title: 'Борщ', created_by: 'member-1' });
const group = (id: string, recipeCount = 0) => ({ id, name: `Группа ${id}`, color: 'green', recipe_count: recipeCount }) as unknown as RecipeGroupSummary;
const row = (id: string, name: string, quantity: string, unit: string | null) =>
    ({ id, name, quantity, unit, isToTaste: false, isOptional: false, note: null });
const fullState: WizardState = {
    ...createInitialWizardState(), title: 'Борщ', description: 'Наваристый', categoryIds: ['first-course'], groupIds: ['g1', 'g2'],
    cookingTime: 90, servings: 4, difficulty: 'hard',
    ingredients: { kind: 'grouped', groups: [
        { id: 'a', name: 'Основа', rows: [row('r1', 'Свёкла', '2', 'шт.')] },
        { id: 'b', name: 'Заправка', rows: [{ ...row('r2', 'Соль', '', null), isToTaste: true }, { ...row('r3', 'Сметана', '100', 'г'), isOptional: true, note: 'жирная' }] }
    ] },
    steps: [{ id: 's1', title: 'Варить', body: 'Два часа' }], visibility: 'public',
    links: [{ id: 'l1', url: 'https://example.com/borsch', label: 'Источник' }]
};
const location = () => screen.getByTestId('location').textContent;
const notice = () => screen.queryAllByRole('alert').map(element => element.textContent);
const toastTexts = () => screen.queryAllByRole('status').map(region => region.textContent ?? '').filter(text => /^Рецепт/.test(text));
const sidebarAdd = () => within(screen.getByRole('complementary')).getByRole('button', { name: 'Добавить рецепт' });
const draftStored = () => localStorage.getItem(wizardDraftKey('member-1')) !== null;

function open(path: string) {
    return renderWithAuth(<AppRoutes />, memberAuth(), path);
}
// Opens the wizard from the desktop sidebar and resumes the seeded draft (UI-063), so every field holds a value.
async function openWithDraft(state: WizardState, path = '/my-recipes') {
    saveWizardDraft('member-1', state, 'main', new Date());
    const view = open(path); const user = userEvent.setup();
    await user.click(sidebarAdd());
    await user.click(await screen.findByRole('button', { name: 'Продолжить' }));
    await waitFor(() => expect((screen.getByRole('textbox', { name: /^Название/ }) as HTMLInputElement).value).toBe(state.title));
    return { user, view };
}
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Сохранить' }));

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ created_by: 'member-1' })]);
    service.getRecipe.mockResolvedValue(created);
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([group('g1'), group('g2')]);
    service.createFullRecipe.mockResolvedValue(created);
    processRecipeImage.mockResolvedValue({});
});

describe('CreateRecipeProvider opens the wizard', () => {
    it('UI-001: «Добавить рецепт» on «Все рецепты» at 375 px opens the wizard without a URL change and hides the app bars', async () => {
        setViewport(375);
        open('/recipes'); const user = userEvent.setup();
        await screen.findByText('Пока нет рецептов');
        await user.click(screen.getAllByRole('button', { name: 'Добавить рецепт' })[0]);
        expect(await screen.findByRole('button', { name: 'Закрыть создание рецепта' })).toBeTruthy();
        expect(location()).toBe('/recipes');
        expect(screen.queryAllByRole('button', { name: 'Добавить рецепт' })).toEqual([]);
        expect(screen.queryByRole('heading', { name: 'Пока нет рецептов' })).toBeNull();
    });
    it('UI-064: × without changes closes the wizard on the same page and returns focus to the opener', async () => {
        setViewport(834);
        open('/news'); const user = userEvent.setup();
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await user.click(trigger);
        await user.click(within(screen.getByRole('dialog', { name: 'Навигация' })).getByRole('button', { name: 'Добавить рецепт' }));
        await user.click(await screen.findByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Закрыть создание рецепта' })).toBeNull());
        expect(location()).toBe('/news');
        await waitFor(() => expect(document.activeElement).toBe(trigger));
        expect(service.createFullRecipe).not.toHaveBeenCalled();
    });
    it('remounts the wizard on an account change, so the other account starts empty', async () => {
        const { user, view } = await openWithDraft(fullState);
        view.rerenderAuth(memberAuth({ session: makeSession('member-2'), profile: makeProfile({ id: 'member-2' }) }));
        // The shell remounts with the account, which also takes the wizard away; reopened, it never shows member-1's values.
        await waitFor(() => expect(screen.queryByDisplayValue('Борщ')).toBeNull());
        if (!screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })) await user.click(sidebarAdd());
        expect(((await screen.findByRole('textbox', { name: /^Название/ })) as HTMLInputElement).value).toBe('');
        expect(screen.queryByRole('button', { name: 'Продолжить' })).toBeNull();
    });
});

describe('RecipeWizard save (UI-052…UI-055)', () => {
    it('UI-053, UI-054: saves every field once, deletes the draft, opens the recipe page with «Рецепт создан» and re-reads My Recipes', async () => {
        const { user, view } = await openWithDraft(fullState);
        const photo = new File(['x'], 'borsch.jpg', { type: 'image/jpeg' });
        await user.upload(view.container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement, photo);
        await screen.findByRole('button', { name: 'Заменить' });
        await save(user);
        await waitFor(() => expect(location()).toBe('/my-recipes/created-1'));
        expect(service.createFullRecipe).toHaveBeenCalledTimes(1);
        expect(service.createFullRecipe).toHaveBeenCalledWith({
            title: 'Борщ', description: 'Наваристый', category_ids: ['first-course'], group_ids: ['g1', 'g2'],
            cooking_time_minutes: 90, servings: 4, difficulty: 'hard', ingredient_groups: [{ name: 'Основа' }, { name: 'Заправка' }],
            ingredients: [
                { name: 'Свёкла', quantity: 2, unit: 'шт.', note: '', is_optional: false, is_to_taste: false, group: 0 },
                { name: 'Соль', quantity: null, unit: null, note: '', is_optional: false, is_to_taste: true, group: 1 },
                { name: 'Сметана', quantity: 100, unit: 'г', note: 'жирная', is_optional: true, is_to_taste: false, group: 1 }
            ],
            steps: [{ title: 'Варить', body: 'Два часа' }], links: [{ url: 'https://example.com/borsch', label: 'Источник' }]
        }, { kind: 'replace', file: photo }, { publish: true });
        await waitFor(() => expect(toastTexts()).toEqual(['Рецепт создан']));
        expect(screen.queryByRole('button', { name: 'Сохранить' })).toBeNull();
        expect(draftStored()).toBe(false);
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
    });
    it('UI-052: a second save cannot start while one runs', async () => {
        const pending = deferred<typeof created>();
        service.createFullRecipe.mockReturnValueOnce(pending.promise);
        const { user } = await openWithDraft(fullState);
        await save(user);
        expect(await screen.findByRole('button', { name: 'Сохранение…' })).toBeTruthy();
        await save(user);
        expect(service.createFullRecipe).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve(created));
        await waitFor(() => expect(location()).toBe('/my-recipes/created-1'));
    });
    it.each([
        ['any other failure', new Error('network'), 'Не удалось сохранить рецепт. Попробуйте ещё раз.'],
        ['an unavailable ingredient', { code: '23503' }, 'Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.']
    ])('UI-055: %s keeps the values and the draft and shows its notice until the next attempt', async (_name, error, text) => {
        service.createFullRecipe.mockRejectedValueOnce(error);
        const { user } = await openWithDraft(fullState);
        await save(user);
        await waitFor(() => expect(notice()).toEqual([text]));
        expect((screen.getByRole('textbox', { name: /^Название/ }) as HTMLInputElement).value).toBe('Борщ');
        expect(draftStored()).toBe(true);
        expect(location()).toBe('/my-recipes');
        service.createFullRecipe.mockReturnValueOnce(deferred<typeof created>().promise);
        await save(user);
        await screen.findByRole('button', { name: 'Сохранение…' });
        expect(notice()).toEqual([]);
    });
    it('UI-055: a deleted group shows its notice, re-reads the groups and drops it from the selection', async () => {
        service.createFullRecipe.mockRejectedValueOnce(new MockRecipeGroupUnavailableError());
        const { user } = await openWithDraft(fullState);
        service.listGroupSummaries.mockResolvedValue([group('g2')]);
        await save(user);
        await waitFor(() => expect(notice()).toEqual(['Одна из выбранных групп удалена. Выберите группы заново.']));
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
        await save(user);
        await waitFor(() => expect(service.createFullRecipe).toHaveBeenCalledTimes(2));
        expect(service.createFullRecipe.mock.calls[1][0].group_ids).toEqual(['g2']);
    });
    it('owner 2026-12-29: a group that filled up shows its notice, re-reads the groups and drops the full group', async () => {
        service.createFullRecipe.mockRejectedValueOnce(new MockRecipeGroupFullError());
        const { user } = await openWithDraft(fullState);
        service.listGroupSummaries.mockResolvedValue([group('g1', 50), group('g2', 3)]);
        await save(user);
        await waitFor(() => expect(notice()).toEqual(['Одна из выбранных групп уже заполнена. Выберите группы заново.']));
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
        await save(user);
        await waitFor(() => expect(service.createFullRecipe).toHaveBeenCalledTimes(2));
        expect(service.createFullRecipe.mock.calls[1][0].group_ids).toEqual(['g2']);
    });
    it('UI-055, UI-042: a photo rejected by the save shows the file error, no notice, and keeps the draft', async () => {
        service.createFullRecipe.mockRejectedValueOnce(new RecipeImageValidationError('decode'));
        const { user, view } = await openWithDraft(fullState);
        await user.upload(view.container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement,
            new File(['x'], 'borsch.jpg', { type: 'image/jpeg' }));
        await screen.findByRole('button', { name: 'Заменить' });
        await save(user);
        expect(await screen.findByText('Файл не подходит: JPG, PNG или WebP до 10 МБ')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Заменить' })).toBeNull();
        expect(notice().filter(text => text?.startsWith('Не удалось'))).toEqual([]);
        expect(draftStored()).toBe(true);
    });
    it('UI-054: a stored recipe whose photo failed opens its page with the Info toast', async () => {
        service.createFullRecipe.mockRejectedValueOnce(new MockRecipePhotoSaveError('created-1', new Error('upload')));
        const { user } = await openWithDraft(fullState);
        await save(user);
        await waitFor(() => expect(location()).toBe('/my-recipes/created-1'));
        await waitFor(() => expect(toastTexts()).toEqual(['Рецепт сохранён, но фото не загружено']));
        expect(draftStored()).toBe(false);
    });
    it('owner 2026-12-29: a stored recipe that could not be re-read counts as success', async () => {
        service.createFullRecipe.mockRejectedValueOnce(new MockRecipeSavedReadError('created-1', new Error('read')));
        const { user } = await openWithDraft(fullState);
        await save(user);
        await waitFor(() => expect(location()).toBe('/my-recipes/created-1'));
        await waitFor(() => expect(toastTexts()).toEqual(['Рецепт создан']));
        expect(draftStored()).toBe(false);
    });
});
