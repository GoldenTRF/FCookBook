import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/common/AppShell';
import { CreateRecipeProvider } from '@/components/recipes/CreateRecipeProvider';
import { recipeEntryState } from '@/components/recipes/recipe-history';
import { loadWizardDraft } from '@/lib/recipe-wizard-draft';
import { RecipesPage } from '@/pages/recipes/RecipesPage';
import { recipeService } from '@/services/recipes';
import { makeIngredient, makeRecipe, MockRecipePhotoSaveError, MockRecipeSavedReadError, recipeId } from './recipeFixtures';
import { makeProfile, makeSession } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-wizard-edit.md, phase R2a of #197: the recipe page hosts the wizard on <path>/:id/edit
// (UI-001, UI-020, UI-022, UI-023; host side of UI-006, UI-009). Closing follows recipe-page-v2 UI-019.

vi.mock('@/services/recipe-images', () => ({ getThumbUrl: vi.fn(async () => 'https://img.test/full.webp') }));
vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(),
    processRecipeImage: vi.fn(async () => ({}))
}));
vi.mock('@/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError,
    RecipeGroupFullError: (await import('./recipeFixtures')).MockRecipeGroupFullError, recipeService: {
    listRecipes: vi.fn(async () => []), listRecipesByCreator: vi.fn(async () => []), getRecipe: vi.fn(), listCategories: vi.fn(async () => []),
    listGroupSummaries: vi.fn(async () => []), updateFullRecipe: vi.fn(), deleteRecipe: vi.fn()
} }));
const service = vi.mocked(recipeService);

const USER = 'member-1';
const pagePath = `/my-recipes/${recipeId}`;
const editPath = `${pagePath}/edit`;
const recipe = makeRecipe({
    title: 'Творожная запеканка', image_full_path: 'member-1/r/full.webp', image_thumb_path: 'member-1/r/thumb.webp',
    cooking_time_minutes: 60, servings: 6, is_published: true, ingredients: [makeIngredient({ name: 'Творог', quantity: 500, unit: 'г' })],
    steps: [{ id: 's1', title: '', body: 'Смешать творог с яйцами и запечь.' }]
});

function EditLink() {
    return <Link to={editPath} state={recipeEntryState('page')}>Открыть редактирование</Link>;
}
// The browser Back gesture: MemoryRouter has no window history, so the test pops its entry through the router.
function HistoryBack() {
    const navigate = useNavigate();
    return <button type="button" onClick={() => void navigate(-1)}>История назад</button>;
}
function routes() {
    return <CreateRecipeProvider><HistoryBack /><Routes>
        <Route path="/my-recipes/:id" element={<><RecipesPage scope="mine" /><EditLink /></>} />
        <Route path="/my-recipes/:id/edit" element={<RecipesPage scope="mine" editor />} />
    </Routes></CreateRecipeProvider>;
}

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setViewport(375);
    Element.prototype.scrollIntoView = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn((file: File) => `blob:${file.name}`), revokeObjectURL: vi.fn() });
    service.getRecipe.mockResolvedValue(recipe);
    service.updateFullRecipe.mockImplementation(async (_id, draft) => ({ ...recipe, title: draft.title }));
});

const titleField = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' });
const closeButton = () => screen.getByRole('button', { name: 'Закрыть редактирование рецепта' });
const location = () => screen.getByTestId('location').textContent;
// The wizard renders through a portal outside the page; its photo tile, not the hidden page photo.
const wizardPhoto = () => document.querySelector('[data-slot="wizard-column"] img[src="https://img.test/full.webp"]');
const pageArticle = () => document.querySelector('article');
const hasStatus = (message: string) => screen.queryAllByRole('status').some(element => element.textContent === message);

async function openEdit(auth = memberAuth()) {
    const user = userEvent.setup();
    const view = renderWithAuth(routes(), auth, editPath);
    await titleField();
    return { user, ...view };
}
async function changeTitle(user: ReturnType<typeof userEvent.setup>, title: string) {
    const field = await titleField();
    await user.clear(field);
    await user.type(field, title);
}

describe('Recipe page hosts the edit wizard', () => {
    it('UI-001, UI-006, UI-009: the edit address opens the wizard prefilled, the stored photo shown and the page hidden', async () => {
        await openEdit();
        expect((await titleField()).value).toBe('Творожная запеканка');
        await waitFor(() => expect(wizardPhoto()).not.toBeNull());
        expect(screen.queryByRole('dialog', { name: 'Редактировать блюдо' })).toBeNull();
        expect(pageArticle()?.closest('[hidden]')).not.toBeNull();
        expect(screen.getByText('Положить в группу')).toBeTruthy();
    });

    it('UI-022: a save stores the update by id, deletes the draft and closes onto the recipe page with «Изменения сохранены»', async () => {
        const { user } = await openEdit();
        await changeTitle(user, 'Запеканка с изюмом');
        await waitFor(() => expect(loadWizardDraft(USER, localStorage, recipeId)).not.toBeNull());
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(service.updateFullRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ title: 'Запеканка с изюмом' }),
            { kind: 'keep' }, { publish: null });
        await waitFor(() => expect(location()).toBe(pagePath));
        expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull();
        expect(hasStatus('Изменения сохранены')).toBe(true);
        expect(screen.getByRole('heading', { level: 1, name: 'Запеканка с изюмом' })).toBeTruthy();
        expect(pageArticle()?.closest('[hidden]')).toBeNull();
        expect(loadWizardDraft(USER, localStorage, recipeId)).toBeNull();
    });

    it('UI-009: removing the stored photo saves «remove»; choosing a file saves «replace»', async () => {
        const { user } = await openEdit();
        await waitFor(() => expect(wizardPhoto()).not.toBeNull());
        await user.click(screen.getByRole('button', { name: /Удалить/ }));
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(service.updateFullRecipe.mock.calls[0]?.[2]).toEqual({ kind: 'remove' });
    });

    it('UI-009: a newly chosen file saves «replace» with that file', async () => {
        const { user } = await openEdit();
        const file = new File(['x'], 'dish.png', { type: 'image/png' });
        const picker = document.querySelector<HTMLInputElement>('input[type="file"]:not([capture])') as HTMLInputElement;
        fireEvent.change(picker, { target: { files: [file] } });
        await act(async () => { await Promise.resolve(); });
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(service.updateFullRecipe.mock.calls[0]?.[2]).toEqual({ kind: 'replace', file });
    });

    it('UI-022: stored but not read back is a success that reads the recipe again', async () => {
        service.updateFullRecipe.mockRejectedValue(new MockRecipeSavedReadError(recipeId, new Error('read')));
        const { user } = await openEdit();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(location()).toBe(pagePath));
        expect(hasStatus('Изменения сохранены')).toBe(true);
        expect(service.getRecipe).toHaveBeenCalledTimes(2);
    });

    it('UI-022: stored without the new photo shows the Info toast «Рецепт сохранён, но фото не загружено»', async () => {
        service.updateFullRecipe.mockRejectedValue(new MockRecipePhotoSaveError(recipeId, new Error('upload')));
        const { user } = await openEdit();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(location()).toBe(pagePath));
        expect(document.querySelector('[data-slot="info-toast"]')?.textContent).toBe('Рецепт сохранён, но фото не загружено');
    });

    it('UI-023: a failed save keeps the wizard open with its values and the error notice', async () => {
        service.updateFullRecipe.mockRejectedValue(new Error('network'));
        const { user } = await openEdit();
        await changeTitle(user, 'Запеканка с изюмом');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(await screen.findByText('Не удалось сохранить рецепт. Попробуйте ещё раз.')).toBeTruthy();
        expect(location()).toBe(editPath);
        expect((await titleField()).value).toBe('Запеканка с изюмом');
        expect(loadWizardDraft(USER, localStorage, recipeId)).not.toBeNull();
    });

    it('UI-020: × without changes returns to the recipe page at once', async () => {
        const { user } = await openEdit();
        await user.click(closeButton());
        await waitFor(() => expect(location()).toBe(pagePath));
        expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull();
        expect(pageArticle()?.closest('[hidden]')).toBeNull();
    });

    it('UI-008: an administrator editing another user\'s recipe sees no groups field and the save leaves groups unchanged', async () => {
        const admin = memberAuth({ session: makeSession('admin-1'), profile: makeProfile({ id: 'admin-1', username: 'admin', role: 'admin' }) });
        const { user } = await openEdit(admin);
        expect(screen.queryByText('Положить в группу')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(service.updateFullRecipe.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ group_ids: null }));
    });

    it('a member who may not modify the recipe gets the no-permission notice, and closing returns to the page', async () => {
        const other = memberAuth({ session: makeSession('member-2'), profile: makeProfile({ id: 'member-2', username: 'member_2' }) });
        const user = userEvent.setup();
        renderWithAuth(routes(), other, editPath);
        expect(await screen.findByText('Недостаточно прав для редактирования рецепта.')).toBeTruthy();
        expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(location()).toBe(pagePath));
    });
});

describe('Edit wizard and history (recipe-page-v2 UI-019, edit UI-020)', () => {
    async function openFromPage() {
        const user = userEvent.setup();
        renderWithAuth(routes(), memberAuth(), pagePath);
        await user.click(await screen.findByRole('link', { name: 'Открыть редактирование' }));
        await titleField();
        return user;
    }

    it('Back without changes leaves to the recipe page at once', async () => {
        await openFromPage();
        fireEvent.click(screen.getByRole('button', { name: 'История назад', hidden: true }));
        await waitFor(() => expect(location()).toBe(pagePath));
        expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull();
    });

    it('× without changes goes back by history to the recipe page entry', async () => {
        const user = await openFromPage();
        await user.click(closeButton());
        await waitFor(() => expect(location()).toBe(pagePath));
        expect(screen.getByRole('link', { name: 'Открыть редактирование' })).toBeTruthy();
        // As the former edit form: focus returns to the recipe's ⋯ trigger on the page (recipe-context-menu UI-014).
        await waitFor(() => expect(document.activeElement?.getAttribute('aria-haspopup')).toBe('menu'));
        expect(pageArticle()?.contains(document.activeElement)).toBe(true);
    });

    it('Back with changes asks «Закрыть редактирование рецепта?»; «Остаться» keeps the wizard on the edit address', async () => {
        const user = await openFromPage();
        await changeTitle(user, 'Запеканка с изюмом');
        fireEvent.click(screen.getByRole('button', { name: 'История назад', hidden: true }));
        expect(await screen.findByRole('alertdialog', { name: 'Закрыть редактирование рецепта?' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Остаться' }));
        await waitFor(() => expect(location()).toBe(editPath));
        expect((await titleField()).value).toBe('Запеканка с изюмом');
        expect(location()).toBe(editPath);
    });
});

describe('App shell while the edit wizard is shown (UI-001)', () => {
    it('hides the app bars and the page; the wizard is the only view', async () => {
        renderWithAuth(<Routes><Route element={<AppShell />}>
            <Route path="/my-recipes/:id/edit" element={<RecipesPage scope="mine" editor />} />
        </Route></Routes>, memberAuth(), editPath);
        await titleField();
        expect(document.getElementById('main-content')?.closest('[hidden]')).not.toBeNull();
        expect(screen.getAllByRole('main')).toHaveLength(1);
    });

    // Owner browser test: portaled after the app root (#root keeps min-height: 100svh), the wizard began one screen down.
    it('renders the wizard inside the app root, next to the hidden shell, not after it', async () => {
        const { container } = renderWithAuth(<Routes><Route element={<AppShell />}>
            <Route path="/my-recipes/:id/edit" element={<RecipesPage scope="mine" editor />} />
        </Route></Routes>, memberAuth(), editPath);
        await titleField();
        const column = document.querySelector('[data-slot="wizard-column"]');
        expect(container.contains(column)).toBe(true);
        expect(column?.closest('[hidden]')).toBeNull();
    });
});
