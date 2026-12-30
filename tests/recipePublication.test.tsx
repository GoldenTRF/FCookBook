import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { recipeActionsTrigger } from './recipeActions';

// Spec: docs/ui-specs/recipe-context-menu-v2.md (frozen, issue #75), UI-019..UI-029; ADR 0016 "Client". Flows run
// through the real application routes; the recipe service is the mocked boundary. jsdom has no layout or computed
// theme, so colours (UI-021, UI-029) are asserted as class contracts.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const location = () => screen.getByTestId('location').textContent;
const page = (name = 'Пирог') => screen.findByRole('article', { name });
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const iconOf = (item: Element) => classes(item.querySelector('svg')).find(name => name.startsWith('lucide-') && name !== 'lucide-icon');
// Each status region's text; a toast region gives each stacked toast's text (toasts.md UI-010).
const statusTexts = () => screen.queryAllByRole('status').flatMap(region => {
    const toasts = Array.from(region.querySelectorAll('[data-slot$="-toast"]'), card => card.textContent ?? '');
    return toasts.length > 0 ? toasts : [region.textContent ?? ''];
});
const publishFailed = 'Не удалось опубликовать рецепт. Попробуйте ещё раз.';
// recipe-page-0-5-0 UI-054 renames «Отозвать» to «Скрыть» on the recipe page, with its toast and failure texts.
const withdrawFailed = 'Не удалось скрыть рецепт. Попробуйте ещё раз.';
const backLink = (block: HTMLElement) => within(block).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ });

async function openMenu(user: User, block: HTMLElement) {
    await user.click(recipeActionsTrigger(block));
    return screen.findByRole('menu');
}
async function choose(user: User, block: HTMLElement, name: 'Опубликовать' | 'Скрыть') {
    const menu = await openMenu(user, block);
    await user.click(within(menu).getByRole('menuitem', { name }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe({ is_published: false }));
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([]);
    service.setRecipePublished.mockImplementation(async (_id, published) => published);
});

describe('item set, rights, label and icon (UI-019, UI-020, UI-021, UI-028, UI-029)', () => {
    it('UI-019 UI-021 recipe-page-0-5-0 UI-047 lists the publication item after Изменить for an unpublished recipe', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const menu = await openMenu(user, await page());
        const items = within(menu).getAllByRole('menuitem');
        // recipe-action-menu UI-004: «Поставить реакцию» first, «Группы…» before the publication item.
        expect(items.map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Опубликовать', 'Удалить']);
        expect(iconOf(items[4])).toBe('lucide-eye');
        expect(items[4].querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(items[4].getAttribute('data-type')).toBe('default');
        expect(items[4].getAttribute('aria-disabled')).toBeNull();
    });
    it('UI-021 UI-028 reads Отозвать with a crossed-out globe for a published recipe; the name is the label', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ is_published: true }));
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const menu = await openMenu(user, await page());
        const item = within(menu).getByRole('menuitem', { name: 'Скрыть' });
        expect(iconOf(item)).toBe('lucide-eye-off');
        expect(within(menu).queryByRole('menuitem', { name: 'Опубликовать' })).toBeNull();
    });
    it('UI-020 shows the item to an approved administrator on another user\'s recipe', async () => {
        open(`/recipes/${recipeId}`, memberAuth({ profile: makeProfile({ id: 'admin-1', role: 'admin' }), isAdmin: true }));
        const user = userEvent.setup();
        const menu = await openMenu(user, await page());
        expect(within(menu).getByRole('menuitem', { name: 'Опубликовать' })).toBeTruthy();
    });
    it('UI-020 offers no publication item to another approved user', async () => {
        open(`/recipes/${recipeId}`, memberAuth({ profile: makeProfile({ id: 'other' }) }));
        const user = userEvent.setup();
        const menu = await openMenu(user, await page());
        expect(within(menu).queryByRole('menuitem', { name: /Опубликовать|Скрыть/ })).toBeNull();
    });
    // recipe-page-0-5-0 UI-017 supersedes UI-027 on the page: an unpublished recipe shows the «Скрыт» badge; a published
    // card in the list shows none.
    it('recipe-page-0-5-0 UI-017 shows «Скрыт» on the page of a hidden recipe and no status text in the list', async () => {
        const status = /Опубликован|Черновик|Приватн|Скрыт/;
        open(`/my-recipes/${recipeId}`);
        expect((await page()).textContent).toContain('Скрыт');
        await userEvent.setup().click(backLink(screen.getByRole('article')));
        await screen.findByRole('heading', { level: 1, name: 'Мои рецепты' });
        await screen.findByText('Пирог');
        expect(document.body.textContent).not.toMatch(status);
    });
});

describe('selecting, success and late results (UI-022, UI-024, UI-026, UI-028)', () => {
    it('UI-022 UI-024 publishes once, keeps the page and focus on the trigger, flips the item and shows the toast', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Опубликовать');
        await waitFor(() => expect(document.activeElement).toBe(recipeActionsTrigger(block)));
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, true);
        await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
        expect(location()).toBe(`/recipes/${recipeId}`);
        // ADR 0016 "Client": the page updates the status it holds; no re-read of the recipe.
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('alert')).toBeNull();
        const menu = await openMenu(user, block);
        const item = within(menu).getByRole('menuitem', { name: 'Скрыть' });
        expect(iconOf(item)).toBe('lucide-eye-off');
        expect(item.getAttribute('aria-disabled')).toBeNull();
    });
    it('UI-024 withdraws a published recipe with «Рецепт отозван» and flips back to Опубликовать', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ is_published: true }));
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Скрыть');
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, false);
        await waitFor(() => expect(statusTexts()).toContain('Рецепт скрыт'));
        expect(location()).toBe(`/my-recipes/${recipeId}`);
        const menu = await openMenu(user, block);
        expect(iconOf(within(menu).getByRole('menuitem', { name: 'Опубликовать' }))).toBe('lucide-eye');
    });
    it('UI-024 shows the stored status the request returned', async () => {
        service.setRecipePublished.mockResolvedValue(false);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Опубликовать');
        await waitFor(() => expect(statusTexts()).toContain('Рецепт скрыт'));
        const menu = await openMenu(user, block);
        expect(within(menu).getByRole('menuitem', { name: 'Опубликовать' })).toBeTruthy();
    });
    it('ADR 0016 raises the list revision so that All Recipes shows the recipe after going back', async () => {
        const recipe = makeRecipe({ is_published: false });
        service.listRecipes.mockResolvedValueOnce([]).mockResolvedValue([{ ...recipe, is_published: true }]);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(1));
        await choose(user, block, 'Опубликовать');
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(2));
        await user.click(backLink(block));
        expect(await screen.findByRole('link', { name: /Пирог/ })).toBeTruthy();
    });
    it('UI-028 works by keyboard: Enter opens, ArrowDown reaches Опубликовать, Enter activates it', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const trigger = recipeActionsTrigger(await page());
        trigger.focus();
        await user.keyboard('{Enter}');
        const menu = await screen.findByRole('menu');
        // recipe-action-menu UI-014: the arrows pass the disabled «Поделиться» and «Группы…» too.
        await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Поставить реакцию' })));
        await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Опубликовать' }));
        await user.keyboard('{Enter}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, true);
        await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
    });
    it('UI-026 ignores a result that arrives after leaving the page but still refreshes the list', async () => {
        const pending = deferred<boolean>();
        service.setRecipePublished.mockReturnValue(pending.promise);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(1));
        await choose(user, block, 'Опубликовать');
        await user.click(backLink(block));
        await screen.findByRole('heading', { level: 1, name: 'Все рецепты' });
        await act(async () => pending.resolve(true));
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(2));
        expect(statusTexts()).not.toContain('Рецепт опубликован');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(location()).toBe('/recipes');
    });
    describe('an edit save whose read may predate a running publish (UI-023 keeps Изменить enabled)', () => {
        async function publishThenSave(user: User) {
            const publish = deferred<boolean>();
            const save = deferred<ReturnType<typeof makeRecipe>>();
            service.setRecipePublished.mockReturnValue(publish.promise);
            service.updateFullRecipe.mockReturnValue(save.promise);
            const block = await page();
            await choose(user, block, 'Опубликовать');
            await user.click(within(await openMenu(user, block)).getByRole('menuitem', { name: 'Изменить' }));
            // create-recipe-wizard-edit UI-001: the edit wizard, its «Название» field prefilled from the recipe.
            const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' });
            await waitFor(() => expect(title.value).toBe('Пирог'));
            await user.type(title, '!');
            await user.click(screen.getByRole('button', { name: 'Сохранить' }));
            await waitFor(() => expect(service.updateFullRecipe).toHaveBeenCalledTimes(1));
            return { block, publish, save };
        }
        async function expectItem(user: User, block: HTMLElement, name: 'Опубликовать' | 'Скрыть') {
            await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull());
            const menu = await openMenu(user, block);
            expect(within(menu).getByRole('menuitem', { name })).toBeTruthy();
        }
        it('keeps the publish result when the stale save resolves first', async () => {
            open(`/recipes/${recipeId}`); const user = userEvent.setup();
            const { block, publish, save } = await publishThenSave(user);
            await act(async () => save.resolve(makeRecipe({ is_published: false })));
            await act(async () => publish.resolve(true));
            await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
            await expectItem(user, block, 'Скрыть');
        });
        it('keeps the publish result when the stale save resolves after it', async () => {
            open(`/recipes/${recipeId}`); const user = userEvent.setup();
            const { block, publish, save } = await publishThenSave(user);
            await act(async () => publish.resolve(true));
            await act(async () => save.resolve(makeRecipe({ is_published: false })));
            await waitFor(() => expect(statusTexts()).toContain('Изменения сохранены'));
            await expectItem(user, block, 'Скрыть');
        });
    });
    it('UI-026 shows no failure message after leaving the page', async () => {
        const pending = deferred<boolean>();
        service.setRecipePublished.mockReturnValue(pending.promise);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Опубликовать');
        await user.click(backLink(block));
        await screen.findByRole('heading', { level: 1, name: 'Все рецепты' });
        await act(async () => pending.reject(new Error('late')));
        expect(screen.queryByRole('alert')).toBeNull();
        expect(document.body.textContent).not.toContain(publishFailed);
    });
});

describe('pending and failure (UI-023, UI-025, UI-029)', () => {
    it('UI-023 disables only the publication item while the request runs and sends no second request', async () => {
        const pending = deferred<boolean>();
        service.setRecipePublished.mockReturnValue(pending.promise);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Опубликовать');
        const menu = await openMenu(user, block);
        const item = within(menu).getByRole('menuitem', { name: 'Опубликовать' });
        expect(item.getAttribute('aria-disabled')).toBe('true');
        expect(item.hasAttribute('data-disabled')).toBe(true);
        expect(iconOf(item)).toBe('lucide-eye');
        for (const name of ['Изменить', 'Удалить']) expect(within(menu).getByRole('menuitem', { name }).getAttribute('aria-disabled')).toBeNull();
        await user.click(item);
        item.focus();
        await user.keyboard('{Enter}');
        expect(service.setRecipePublished).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve(true));
        await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
    });
    it('UI-025 shows the publish failure above the title, keeps the item and clears the alert on the next attempt', async () => {
        service.setRecipePublished.mockRejectedValueOnce(new Error('private 42501'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Опубликовать');
        const alert = await within(block).findByRole('alert');
        expect(alert.textContent).toBe(publishFailed);
        expect(document.body.textContent).not.toContain('private 42501');
        // recipe-page-0-5-0 UI-055: the notice sits between the back link and the photo, above the title.
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-destructive-soft']));
        expect(classes(alert).some(name => /#|\[rgb/.test(name))).toBe(false);
        const heading = within(block).getByRole('heading', { level: 1 });
        expect(backLink(block).compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(alert.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(statusTexts().some(text => /Рецепт (опубликован|скрыт)/.test(text))).toBe(false);
        const pending = deferred<boolean>();
        service.setRecipePublished.mockReturnValueOnce(pending.promise);
        const menu = await openMenu(user, block);
        const item = within(menu).getByRole('menuitem', { name: 'Опубликовать' });
        expect(item.getAttribute('aria-disabled')).toBeNull();
        await user.click(item);
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
        await act(async () => pending.resolve(true));
        await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
        expect(service.setRecipePublished).toHaveBeenCalledTimes(2);
    });
    it('UI-025 shows the withdraw failure copy and keeps Отозвать', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ is_published: true }));
        service.setRecipePublished.mockRejectedValue(new Error('x'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Скрыть');
        expect((await within(block).findByRole('alert')).textContent).toBe(withdrawFailed);
        const menu = await openMenu(user, block);
        expect(within(menu).getByRole('menuitem', { name: 'Скрыть' }).getAttribute('aria-disabled')).toBeNull();
    });
    // The edit wizard hides the page (create-recipe-wizard-edit UI-001); the message is still there when it closes.
    it('UI-025 keeps the failure message when the edit wizard is opened and closed', async () => {
        service.setRecipePublished.mockRejectedValue(new Error('x'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const block = await page();
        await choose(user, block, 'Опубликовать');
        await within(block).findByRole('alert');
        const menu = await openMenu(user, block);
        await user.click(within(menu).getByRole('menuitem', { name: 'Изменить' }));
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        expect(screen.getByText(publishFailed)).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'К рецепту' }));
        await waitFor(() => expect(location()).toBe(`/recipes/${recipeId}`));
        expect((await within(await page()).findByRole('alert')).textContent).toBe(publishFailed);
    });
});
