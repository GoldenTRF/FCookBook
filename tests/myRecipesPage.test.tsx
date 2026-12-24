import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import type { RecipeGroup } from '../src/types/recipes';
import { listFilterKey } from '../src/lib/recipe-list-filter-storage';
import type { ListFilterName } from '../src/lib/recipe-list-filter-storage';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction } from './recipeActions';

// Issue #48: My Recipes page (owner requirements AC-1..AC-8, no Figma spec). Flows run through the real
// application routes so the registered /my-recipes URLs, the shell and the success toast are covered together.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupNameTakenError: (await import('./recipeFixtures')).MockRecipeGroupNameTakenError,
    RecipeGroupLimitError: (await import('./recipeFixtures')).MockRecipeGroupLimitError,
    RecipeGroupNotFoundError: (await import('./recipeFixtures')).MockRecipeGroupNotFoundError,
    RecipeGroupNameInvalidError: (await import('./recipeFixtures')).MockRecipeGroupNameInvalidError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(),
    listGroupSummaries: vi.fn(), createGroup: vi.fn(), renameGroup: vi.fn(), deleteGroup: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const creatorId = 'creator-7';
const creatorAuth = (isAdmin = false) => memberAuth({
    session: makeSession(creatorId), isAdmin,
    profile: makeProfile({ id: creatorId, role: isAdmin ? 'admin' : 'member' })
});
const mine = makeMyRecipe({ created_by: creatorId });
const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const toast = (message: string) => waitFor(() => expect(screen.getAllByRole('status').some(region => region.textContent === message)).toBe(true));
function open(path = '/my-recipes', auth = creatorAuth()) {
    return renderWithAuth(<AppRoutes />, auth, path);
}
async function fillRequired(user: User) {
    await screen.findByRole('dialog', { name: 'Создать блюдо' });
    await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), 'Паста с томатами');
    await user.click(screen.getByRole('button', { name: /^Тип блюда, выбрано: \d+$/ }));
    await user.click(await screen.findByRole('option', { name: 'Суп' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Типы блюд' })).toBeNull());
    await user.type(screen.getByRole('textbox', { name: 'Название ингредиента 1' }), 'Томаты');
    await user.type(screen.getByRole('textbox', { name: 'Количество 1' }), '2');
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([makeRecipe({ id: 'foreign', title: 'Чужой суп', created_by: 'other' })]);
    service.listRecipesByCreator.mockResolvedValue([mine]);
    service.getRecipe.mockResolvedValue(mine);
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.createRecipe.mockResolvedValue(mine);
    service.updateRecipe.mockResolvedValue(mine);
    service.deleteRecipe.mockResolvedValue(undefined);
});

describe('My Recipes list (issue #48)', () => {
    it('AC-3 lists only the current profile recipes through listRecipesByCreator', async () => {
        open();
        expect(main().getByRole('heading', { level: 1, name: 'Мои рецепты' })).toBeTruthy();
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId);
        expect(service.listRecipes).not.toHaveBeenCalled();
        expect(screen.queryByText('Чужой суп')).toBeNull();
    });
    it('AC-3 shows loading while the list is pending', async () => {
        const pending = deferred<ReturnType<typeof makeMyRecipe>[]>();
        service.listRecipesByCreator.mockReturnValue(pending.promise);
        open();
        expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        await act(async () => pending.resolve([mine]));
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(screen.queryByText('Загрузка рецептов…')).toBeNull();
    });
    it('AC-3 shows a safe error and retries the filtered request', async () => {
        service.listRecipesByCreator.mockRejectedValueOnce(new Error('private backend'));
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private backend');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
        expect(service.listRecipesByCreator).toHaveBeenLastCalledWith(creatorId);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    it('AC-3 reloads for the new profile after an account change and ignores the old response', async () => {
        const old = deferred<ReturnType<typeof makeMyRecipe>[]>();
        service.listRecipesByCreator.mockReturnValueOnce(old.promise).mockResolvedValue([]);
        const { rerenderAuth } = open();
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId));
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        expect(await screen.findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenLastCalledWith('next-user');
        await act(async () => old.resolve([mine]));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
    // Owner decisions 2026-12-10 AC-4: the empty state opens the shell's shared create dialog instead of linking to /new.
    it('AC-4 offers members an add button for the create dialog in the empty state', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(main().getByRole('button', { name: 'Добавить рецепт' }).getAttribute('aria-haspopup')).toBe('dialog');
        expect(screen.queryByText('Пока нет рецептов')).toBeNull();
    });
    it('AC-4 offers approved admins an add button that opens the create dialog over the empty state', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open('/my-recipes', creatorAuth(true)); const user = userEvent.setup();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        const add = main().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.getAttribute('aria-haspopup')).toBe('dialog');
        add.focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
        expect(location()).toBe('/my-recipes');
    });
});

describe('My Recipes detail (issue #48)', () => {
    it('AC-5 links cards to /my-recipes/:id and opens the recipe page', async () => {
        open(); const user = userEvent.setup();
        const card = await main().findByRole('link', { name: /Пирог/ });
        expect(card.getAttribute('href')).toBe(`/my-recipes/${recipeId}`);
        card.focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(location()).toBe(`/my-recipes/${recipeId}`);
    });
    // recipe-page-v2 UI-017, recipe-page UI-012: only Назад leaves the recipe page; Escape does nothing.
    it('AC-5 AC-8 returns via Назад to /my-recipes and restores card focus', async () => {
        open(); const user = userEvent.setup();
        await user.click(await main().findByRole('link', { name: /Пирог/ }));
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await user.click(within(dialog).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('article')).toBeNull();
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: /Пирог/ })));
    });
    it('AC-5 opens the editor at /my-recipes/:id/edit', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, dialog, 'Изменить');
        expect(await screen.findByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
        expect(location()).toBe(`/my-recipes/${recipeId}/edit`);
    });
    it('AC-5 refreshes the list, shows "Успешно удалено" and returns to /my-recipes after deletion', async () => {
        open(`/my-recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('article', { name: 'Пирог' });
        service.listRecipesByCreator.mockResolvedValue([]);
        await chooseRecipeAction(user, detail, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await toast('Успешно удалено');
        expect(location()).toBe('/my-recipes');
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({ id: recipeId }));
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
});

describe('My Recipes editor (issue #48)', () => {
    it('AC-6 creates from /my-recipes/new, refreshes the list, shows "Успешно создано" and returns to /my-recipes', async () => {
        open('/my-recipes/new'); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await toast('Успешно создано');
        expect(location()).toBe('/my-recipes');
        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        expect(service.listRecipes).not.toHaveBeenCalled();
    });
    // recipe-page-v2 UI-019, recipe-page UI-010: a saved edit returns to the recipe page, not the list.
    it('AC-6 saves an edit, shows "Успешно сохранено" and returns to /my-recipes/:id', async () => {
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        await user.type(screen.getByRole('textbox', { name: 'Название блюда' }), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        expect(location()).toBe(`/my-recipes/${recipeId}`);
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
    });
    it('AC-6 cancels creation back to /my-recipes', async () => {
        open('/my-recipes/new'); const user = userEvent.setup();
        await screen.findByRole('dialog', { name: 'Создать блюдо' });
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it.each(['cancel', 'escape'])('AC-6 closes the edit form via %s back to /my-recipes/:id', async method => {
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await screen.findByRole('textbox', { name: 'Название блюда' });
        if (method === 'cancel') await user.click(screen.getByRole('button', { name: 'Отмена' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(location()).toBe(`/my-recipes/${recipeId}`));
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    // The edit dialog opens only for a loaded recipe (owner, 2026-12-10); a missing one is the page's not-found state.
    it('AC-6 shows a missing recipe at /my-recipes/:id/edit as the page not-found state with Назад to My Recipes', async () => {
        service.getRecipe.mockResolvedValue(null);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        const missing = await screen.findByRole('article', { name: 'Рецепт не найден' });
        expect(within(missing).getByText('Рецепт не найден')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
    });
});

describe('switching between recipe scopes through the sidebar (issue #48 review)', () => {
    const sidebar = () => within(screen.getByRole('navigation', { name: 'Основная навигация' }));
    it('AC-3 replaces the All Recipes list with the own list after clicking «Мои рецепты»', async () => {
        open('/recipes'); const user = userEvent.setup();
        expect(await main().findByRole('link', { name: /Чужой суп/ })).toBeTruthy();
        await user.click(sidebar().getByRole('link', { name: 'Мои рецепты' }));
        expect(location()).toBe('/my-recipes');
        const own = await main().findByRole('link', { name: /Пирог/ });
        expect(own.getAttribute('href')).toBe(`/my-recipes/${recipeId}`);
        expect(service.listRecipesByCreator).toHaveBeenCalledWith(creatorId);
        expect(main().queryByRole('link', { name: /Чужой суп/ })).toBeNull();
    });
    it('AC-7 replaces the own list with All Recipes after clicking «Все рецепты»', async () => {
        open('/my-recipes'); const user = userEvent.setup();
        expect(await main().findByRole('link', { name: /Пирог/ })).toBeTruthy();
        await user.click(sidebar().getByRole('link', { name: 'Все рецепты' }));
        expect(location()).toBe('/recipes');
        const foreign = await main().findByRole('link', { name: /Чужой суп/ });
        expect(foreign.getAttribute('href')).toBe('/recipes/foreign');
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
        expect(main().queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
});

describe('All Recipes stays unscoped (issue #48 AC-7)', () => {
    it('AC-7 loads /recipes through listRecipes with /recipes card links', async () => {
        open('/recipes');
        const card = await main().findByRole('link', { name: /Чужой суп/ });
        expect(card.getAttribute('href')).toBe('/recipes/foreign');
        expect(main().getByRole('heading', { level: 1, name: 'Все рецепты' })).toBeTruthy();
        expect(service.listRecipesByCreator).not.toHaveBeenCalled();
    });
    it('AC-7 shows a missing recipe at /recipes/:id/edit as the page not-found state with Назад to All Recipes', async () => {
        service.getRecipe.mockResolvedValue(null);
        open(`/recipes/${recipeId}/edit`); const user = userEvent.setup();
        const missing = await screen.findByRole('article', { name: 'Рецепт не найден' });
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.click(within(missing).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/recipes'));
        expect(service.listRecipesByCreator).not.toHaveBeenCalled();
    });
});

// Spec: docs/ui-specs/my-recipes-groups-filter.md (frozen, issue #91). jsdom has no layout, so spacing and widths
// (UI-001, UI-002), states and colours (UI-004, UI-015) are asserted as class contracts; pixels need a browser check.
describe('My Recipes groups filter (issue #91)', () => {
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const later: RecipeGroup = { id: 'group-later', name: 'Попробую' };
    const alpha = makeMyRecipe({ id: 'alpha', title: 'Альфа', created_by: creatorId, group_ids: [favourite.id] });
    const beta = makeMyRecipe({ id: 'beta', title: 'Бета', created_by: creatorId, group_ids: [later.id, favourite.id] });
    const gamma = makeMyRecipe({ id: 'gamma', title: 'Гамма', created_by: creatorId, group_ids: [] });
    const triggerName = /^Группы, выбрано: \d+$/;
    const store = (ids: string[], profileId = creatorId) => localStorage.setItem(listFilterKey('my-recipes-groups', profileId), JSON.stringify(ids));
    const stored = (profileId = creatorId): unknown => JSON.parse(localStorage.getItem(listFilterKey('my-recipes-groups', profileId)) ?? 'null');
    const trigger = () => main().getByRole('button', { name: triggerName });
    const queryTrigger = () => main().queryByRole('button', { name: triggerName });
    const findTrigger = () => main().findByRole('button', { name: triggerName });
    const titles = () => main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const option = (name: string) => screen.findByRole('option', { name });
    async function toggle(user: User, ...names: string[]) {
        if (!screen.queryByRole('listbox', { name: 'Группы' })) await user.click(await findTrigger());
        for (const name of names) await user.click(await option(name));
    }
    beforeEach(() => {
        service.listRecipesByCreator.mockResolvedValue([alpha, beta, gamma]);
        service.listGroups.mockResolvedValue([favourite, later]);
    });

    it('UI-001 UI-003 UI-010 shows all recipes with no selection, the trigger between h1 and grid, count 0', async () => {
        open();
        const button = await findTrigger();
        expect(button.getAttribute('aria-label')).toBe('Группы, выбрано: 0');
        expect(button.textContent).toBe('Группы0');
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        const heading = main().getByRole('heading', { level: 1, name: 'Мои рецепты' });
        const firstCard = main().getByRole('link', { name: 'Альфа' });
        expect(precedes(heading, button) && precedes(button, firstCard)).toBe(true);
        expect(classes(heading.closest('section'))).toContain('space-y-8');
        // One read each on mount, in parallel (architect data flow).
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
    });
    it('UI-003 UI-005 shows the decorative 14px folder icon before the label and the count at the right', async () => {
        open();
        const button = await findTrigger();
        const icon = button.querySelector('svg');
        expect(icon).not.toBeNull();
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(icon)).toEqual(expect.arrayContaining(['lucide-folder', 'size-3.5', 'shrink-0']));
        const label = within(button).getByText('Группы');
        expect(precedes(icon as Element, label)).toBe(true);
        expect(classes(label.parentElement)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-1']));
        expect(classes(button)).toEqual(expect.arrayContaining(['justify-between', 'px-4', 'min-h-11', 'text-muted-foreground', 'focus-visible:text-foreground']));
        expect(button.lastElementChild?.textContent).toBe('0');
    });
    it('UI-002 makes the trigger full width below sm and 25% of the list block from sm, the menu as wide as the trigger', async () => {
        open(); const user = userEvent.setup();
        const button = await findTrigger();
        expect(classes(button)).toContain('w-full');
        // The field fills its group with «Настроить группы»; the group is full width below sm and, from sm, a quarter of
        // the list block plus the 4px gap and the 44px settings button, so the field itself stays a quarter wide.
        expect(classes(button.parentElement)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1']));
        expect(classes(button.parentElement?.parentElement ?? null)).toEqual(expect.arrayContaining(['w-full', 'sm:w-[calc(25%+3rem)]']));
        // Issue #93 AC-3: the groups field sits in the filter row after "Тип блюда", directly under the section.
        expect(button.parentElement?.parentElement?.parentElement?.parentElement?.tagName).toBe('SECTION');
        await user.click(button);
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        expect(classes(listbox.parentElement)).toContain('w-(--radix-popover-trigger-width)');
    });
    it('UI-008 UI-010 filters by one or more groups (OR, each once, list order), keeping the menu open', async () => {
        open(); const user = userEvent.setup();
        await user.click(await findTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        // Issue #89 GC-02: the accessible names stay the group names; the counts are descriptions.
        expect(within(listbox).getAllByRole('option')).toEqual(['Любимые', 'Попробую'].map(name => within(listbox).getByRole('option', { name })));
        await user.click(within(listbox).getByRole('option', { name: 'Любимые' }));
        expect(titles()).toEqual(['Альфа', 'Бета']);
        await user.click(within(listbox).getByRole('option', { name: 'Попробую' }));
        expect(titles()).toEqual(['Альфа', 'Бета']);
        expect(listbox.isConnected).toBe(true);
        expect(trigger().getAttribute('aria-label')).toBe('Группы, выбрано: 2');
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(within(listbox).getByRole('option', { name: 'Любимые' }).getAttribute('aria-selected')).toBe('true');
        await user.click(within(listbox).getByRole('option', { name: 'Любимые' }));
        expect(titles()).toEqual(['Бета']);
        expect(trigger().textContent).toBe('Группы1');
        expect(within(listbox).getByRole('option', { name: 'Любимые' }).getAttribute('aria-selected')).toBe('false');
        await user.click(within(listbox).getByRole('option', { name: 'Попробую' }));
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
    });
    it('UI-011 shows the empty block with "Добавить рецепт" under the visible dropdown when nothing matches', async () => {
        service.listRecipesByCreator.mockResolvedValue([gamma]);
        open(); const user = userEvent.setup();
        await toggle(user, 'Любимые');
        expect(main().getByText('У вас пока нет рецептов')).toBeTruthy();
        const add = main().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.getAttribute('aria-haspopup')).toBe('dialog');
        expect(precedes(trigger(), add)).toBe(true);
        await user.click(await option('Любимые'));
        expect(titles()).toEqual(['Гамма']);
        expect(main().queryByText('У вас пока нет рецептов')).toBeNull();
    });
    it('UI-012 shows the dropdown with the empty block for an empty list', async () => {
        service.listRecipesByCreator.mockResolvedValue([]);
        open();
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(precedes(trigger(), main().getByRole('button', { name: 'Добавить рецепт' }))).toBe(true);
    });
    it('UI-012 renders no dropdown while the list loads and shows loading until the groups read settles too', async () => {
        const recipes = deferred<ReturnType<typeof makeMyRecipe>[]>();
        const groups = deferred<RecipeGroup[]>();
        service.listRecipesByCreator.mockReturnValue(recipes.promise);
        service.listGroups.mockReturnValue(groups.promise);
        store([favourite.id]);
        open();
        expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(queryTrigger()).toBeNull();
        await act(async () => recipes.resolve([alpha, beta, gamma]));
        expect(screen.getByText('Загрузка рецептов…')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        expect(titles()).toEqual([]);
        await act(async () => groups.resolve([favourite, later]));
        expect(trigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        expect(titles()).toEqual(['Альфа', 'Бета']);
    });
    it('UI-012 renders no dropdown on the list read error and shows it after a successful retry', async () => {
        service.listRecipesByCreator.mockRejectedValueOnce(new Error('private backend'));
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await findTrigger()).toBeTruthy();
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
    });
    it('UI-013 stores each toggle per user and restores the selection on return', async () => {
        const first = open(); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Попробую');
        expect(stored()).toEqual([later.id]);
        await toggle(user, 'Любимые');
        expect(new Set(stored() as string[])).toEqual(new Set([later.id, favourite.id]));
        await toggle(user, 'Попробую');
        expect(stored()).toEqual([favourite.id]);
        first.unmount();
        open(); const again = userEvent.setup();
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        expect(titles()).toEqual(['Альфа', 'Бета']);
        await again.click(trigger());
        expect((await option('Любимые')).getAttribute('aria-selected')).toBe('true');
        expect((await option('Попробую')).getAttribute('aria-selected')).toBe('false');
    });
    it('UI-013 keeps another user\'s selection independent', async () => {
        store([favourite.id]);
        const { rerenderAuth } = open();
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenLastCalledWith('next-user'));
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Группы, выбрано: 0');
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(stored()).toEqual([favourite.id]);
        expect(stored('next-user')).toBeNull();
    });
    it('UI-013 drops stored IDs of deleted groups from the count, the filter and the storage', async () => {
        store(['group-deleted', later.id]);
        open();
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        expect(titles()).toEqual(['Бета']);
        expect(stored()).toEqual([later.id]);
    });
    it('UI-013 treats a selection of only deleted groups as no selection', async () => {
        store(['group-deleted']);
        open();
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Группы, выбрано: 0');
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(stored()).toEqual([]);
    });
    it('UI-009 shows the list unfiltered on a groups read error, keeps the stored selection and applies it after retry', async () => {
        service.listGroups.mockRejectedValueOnce(new Error('private groups'));
        store([favourite.id]);
        open(); const user = userEvent.setup();
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Группы, выбрано: 0');
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        expect(stored()).toEqual([favourite.id]);
        await user.click(trigger());
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private groups');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect((await option('Любимые')).getAttribute('aria-selected')).toBe('true');
        expect(trigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        expect(titles()).toEqual(['Альфа', 'Бета']);
        expect(service.listGroups).toHaveBeenCalledTimes(2);
    });
    it('UI-009 shows "Загрузка групп…" in the menu while a groups retry is pending', async () => {
        const retry = deferred<RecipeGroup[]>();
        service.listGroups.mockRejectedValueOnce(new Error('x')).mockReturnValueOnce(retry.promise);
        open(); const user = userEvent.setup();
        await user.click(await findTrigger());
        await user.click(await screen.findByRole('button', { name: 'Повторить' }));
        expect(await screen.findByText('Загрузка групп…', { selector: '[role="status"]' })).toBeTruthy();
        expect(titles()).toEqual(['Альфа', 'Бета', 'Гамма']);
        await act(async () => retry.resolve([favourite, later]));
        expect(await option('Любимые')).toBeTruthy();
    });
    it('UI-009 shows "Групп пока нет" when the user has no groups', async () => {
        service.listGroups.mockResolvedValue([]);
        open(); const user = userEvent.setup();
        await user.click(await findTrigger());
        expect(await screen.findByText('Групп пока нет')).toBeTruthy();
        expect(screen.queryAllByRole('option')).toHaveLength(0);
    });
    it('UI-008 UI-014 opens the menu from the page read without reading groups again; Escape returns focus', async () => {
        open(); const user = userEvent.setup();
        await user.click(await findTrigger());
        await option('Любимые');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
        expect(document.activeElement).toBe(trigger());
        await user.click(trigger());
        expect(await option('Любимые')).toBeTruthy();
        expect(service.listGroups).toHaveBeenCalledTimes(1);
    });
    it('UI-014 tabs from the h1 to the trigger, opens by keyboard on the first option, and exposes the multiselect list', async () => {
        open(); const user = userEvent.setup();
        await findTrigger();
        main().getByRole('heading', { level: 1, name: 'Мои рецепты' }).focus();
        // Issue #93 AC-3: the "Тип блюда" trigger comes first, between the h1 and the groups trigger.
        await user.tab();
        expect(document.activeElement).toBe(main().getByRole('button', { name: /^Тип блюда, выбрано: \d+$/ }));
        await user.tab();
        expect(document.activeElement).toBe(trigger());
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        await user.keyboard('{Enter}');
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        expect(listbox.getAttribute('aria-multiselectable')).toBe('true');
        await waitFor(() => expect(document.activeElement).toBe(within(listbox).getByRole('option', { name: 'Любимые' })));
        await user.keyboard('{ArrowDown} ');
        expect(within(listbox).getByRole('option', { name: 'Попробую' }).getAttribute('aria-selected')).toBe('true');
        expect(titles()).toEqual(['Бета']);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(trigger()));
        // GM-01 (group management) places «Настроить группы» between the groups trigger and the cards.
        await user.tab();
        expect(document.activeElement).toBe(main().getByRole('button', { name: 'Настроить группы' }));
        await user.tab();
        expect(document.activeElement).toBe(main().getByRole('link', { name: 'Бета' }));
    });
    it('UI-010 drops a recipe from the filtered list after an edit removes it from the selected group', async () => {
        const edited = makeMyRecipe({ created_by: creatorId, group_ids: [favourite.id], groups: [favourite] });
        service.listRecipesByCreator.mockResolvedValue([edited]);
        service.listGroupSummaries.mockResolvedValue([{ ...favourite, recipe_count: 1 }, { ...later, recipe_count: 0 }]);
        service.getRecipe.mockResolvedValue(edited);
        store([favourite.id]);
        open(`/my-recipes/${recipeId}/edit`); const user = userEvent.setup();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Группы, выбрано: 1' })).toBeTruthy());
        await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' }).value).toBe('Пирог'));
        const ungrouped = makeMyRecipe({ created_by: creatorId, group_ids: [], groups: [] });
        service.listRecipesByCreator.mockResolvedValue([ungrouped]);
        service.getRecipe.mockResolvedValue(ungrouped);
        await user.click(screen.getByRole('button', { name: 'Группы, выбрано: 1' }));
        await user.click(await option('Любимые'));
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await toast('Успешно сохранено');
        expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ group_ids: [] }));
        await user.click(within(await screen.findByRole('article', { name: 'Пирог' })).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
        expect(await main().findByText('У вас пока нет рецептов')).toBeTruthy();
        expect(trigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2);
    });
    it('UI-016 renders no groups dropdown and reads no groups on All Recipes', async () => {
        store([favourite.id]);
        open('/recipes');
        expect(await main().findByRole('link', { name: /Чужой суп/ })).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        // The h1-to-grid spacing of All Recipes now follows the category filter (issue #93 AC-3, tested there).
        expect(service.listGroups).not.toHaveBeenCalled();
    });
});

// Issue #93 (owner decisions 2026-12-10, AC-1..AC-6): the "Тип блюда" filter (issue #78 UI-3, formerly "Категории") on All Recipes and My Recipes reuses the
// groups filter (my-recipes-groups-filter UI-003..UI-015). Layout is asserted as class contracts (jsdom has no layout).
describe('Category filter on All Recipes and My Recipes (issue #93)', () => {
    const [salad, sideDish, baking] = [categories[2], categories[3], categories[6]];
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const porridge = makeRecipe({ id: 'porridge', title: 'Каша', categories: [salad] });
    const borscht = makeRecipe({ id: 'borscht', title: 'Борщ', categories: [sideDish, baking] });
    const omelette = makeRecipe({ id: 'omelette', title: 'Омлет', categories: [salad, baking] });
    const minePorridge = makeMyRecipe({ ...porridge, created_by: creatorId, group_ids: [favourite.id] });
    const mineBorscht = makeMyRecipe({ ...borscht, created_by: creatorId, group_ids: [] });
    const mineOmelette = makeMyRecipe({ ...omelette, created_by: creatorId, group_ids: [favourite.id] });
    const triggerName = /^Тип блюда, выбрано: \d+$/;
    const groupsName = /^Группы, выбрано: \d+$/;
    const store = (filter: ListFilterName, ids: string[], profileId = creatorId) => localStorage.setItem(listFilterKey(filter, profileId), JSON.stringify(ids));
    const stored = (filter: ListFilterName, profileId = creatorId): unknown => JSON.parse(localStorage.getItem(listFilterKey(filter, profileId)) ?? 'null');
    const trigger = () => main().getByRole('button', { name: triggerName });
    const queryTrigger = () => main().queryByRole('button', { name: triggerName });
    const findTrigger = () => main().findByRole('button', { name: triggerName });
    const titles = () => main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const option = (name: string) => screen.findByRole('option', { name });
    async function toggle(user: User, list: 'Тип блюда' | 'Группы', ...names: string[]) {
        if (!screen.queryByRole('listbox', { name: list })) {
            await user.keyboard('{Escape}');
            await user.click(await main().findByRole('button', { name: list === 'Тип блюда' ? triggerName : groupsName }));
        }
        for (const name of names) await user.click(await option(name));
    }
    beforeEach(() => {
        service.listRecipes.mockResolvedValue([porridge, borscht, omelette]);
        service.listRecipesByCreator.mockResolvedValue([minePorridge, mineBorscht, mineOmelette]);
        service.listGroups.mockResolvedValue([favourite]);
    });

    it('AC-1 AC-3 #78 UI-3 UI-5 shows only "Тип блюда" on All Recipes with the utensils icon, count 0, between h1 and grid at the groups width', async () => {
        open('/recipes');
        const button = await findTrigger();
        expect(button.getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0');
        expect(button.textContent).toBe('Тип блюда0');
        const icon = button.querySelector('svg');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(icon)).toEqual(expect.arrayContaining(['lucide-utensils', 'size-3.5', 'shrink-0']));
        const label = within(button).getByText('Тип блюда');
        expect(precedes(icon as Element, label)).toBe(true);
        expect(classes(label.parentElement)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-1']));
        expect(classes(button)).toEqual(expect.arrayContaining(['w-full', 'justify-between', 'px-4', 'min-h-11', 'text-muted-foreground']));
        expect(classes(button.parentElement)).toEqual(expect.arrayContaining(['w-full', 'sm:w-1/4']));
        expect(main().queryByRole('button', { name: groupsName })).toBeNull();
        expect(service.listGroups).not.toHaveBeenCalled();
        const heading = main().getByRole('heading', { level: 1, name: 'Все рецепты' });
        expect(precedes(heading, button) && precedes(button, main().getByRole('link', { name: 'Каша' }))).toBe(true);
        expect(classes(heading.closest('section'))).toContain('space-y-8');
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(service.listCategories).toHaveBeenCalledTimes(1);
    });
    it('AC-1 AC-2 lists the categories in order and filters All Recipes on each toggle (OR, each once, list order)', async () => {
        open('/recipes'); const user = userEvent.setup();
        await user.click(await findTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Типы блюд' });
        expect(listbox.getAttribute('aria-multiselectable')).toBe('true');
        expect(within(listbox).getAllByRole('option').map(item => item.textContent)).toEqual(categories.map(({ name }) => name));
        expect(classes(listbox.parentElement)).toContain('w-(--radix-popover-trigger-width)');
        await user.click(within(listbox).getByRole('option', { name: 'Выпечка' }));
        expect(titles()).toEqual(['Борщ', 'Омлет']);
        await user.click(within(listbox).getByRole('option', { name: 'Салат' }));
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(trigger().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 2');
        await user.click(within(listbox).getByRole('option', { name: 'Выпечка' }));
        expect(titles()).toEqual(['Каша', 'Омлет']);
        expect(listbox.isConnected).toBe(true);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(trigger()));
        expect(service.listCategories).toHaveBeenCalledTimes(1);
    });
    it('AC-5 shows "Пока нет рецептов" without an add button under the visible filter when nothing matches', async () => {
        open('/recipes'); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Тип блюда', 'Десерт');
        const empty = main().getByText('Пока нет рецептов');
        expect(precedes(trigger(), empty)).toBe(true);
        expect(main().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        await user.click(await option('Десерт'));
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
    });
    it('AC-4 shows the filter with the empty block for an empty All Recipes list', async () => {
        service.listRecipes.mockResolvedValue([]);
        open('/recipes');
        expect(await main().findByText('Пока нет рецептов')).toBeTruthy();
        expect(precedes(trigger(), main().getByText('Пока нет рецептов'))).toBe(true);
    });
    it('AC-4 renders no filter while the list loads and keeps loading until the categories read settles', async () => {
        const recipes = deferred<ReturnType<typeof makeRecipe>[]>();
        const read = deferred<typeof categories>();
        service.listRecipes.mockReturnValue(recipes.promise);
        service.listCategories.mockReturnValue(read.promise);
        store('all-recipes-categories', [salad.id]);
        open('/recipes');
        expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await act(async () => recipes.resolve([porridge, borscht, omelette]));
        expect(screen.getByText('Загрузка рецептов…')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        expect(titles()).toEqual([]);
        await act(async () => read.resolve(categories));
        expect(trigger().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        expect(titles()).toEqual(['Каша', 'Омлет']);
    });
    it('AC-4 renders no filter on the list read error and shows it after a successful retry', async () => {
        service.listRecipes.mockRejectedValueOnce(new Error('private backend'));
        open('/recipes'); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await findTrigger()).toBeTruthy();
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(service.listCategories).toHaveBeenCalledTimes(1);
    });
    it('AC-1 AC-4 keeps the list unfiltered on a categories read error, shows the menu error and applies the stored selection after retry', async () => {
        const retry = deferred<typeof categories>();
        service.listCategories.mockRejectedValueOnce(new Error('private categories')).mockReturnValueOnce(retry.promise);
        store('all-recipes-categories', [sideDish.id]);
        open('/recipes'); const user = userEvent.setup();
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0');
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
        await user.click(trigger());
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private categories');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await screen.findByText('Загрузка типов блюд…', { selector: '[role="status"]' })).toBeTruthy();
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        await act(async () => retry.resolve(categories));
        expect((await option('Гарнир')).getAttribute('aria-selected')).toBe('true');
        expect(trigger().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        expect(titles()).toEqual(['Борщ']);
        expect(service.listCategories).toHaveBeenCalledTimes(2);
    });
    it('AC-6 stores the All Recipes selection per user and page, restores it and drops unknown IDs', async () => {
        const first = open('/recipes'); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Тип блюда', 'Гарнир');
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
        expect(stored('my-recipes-categories')).toBeNull();
        first.unmount();
        store('all-recipes-categories', ['deleted-category', sideDish.id]);
        open('/recipes');
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        expect(titles()).toEqual(['Борщ']);
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
    });
    it('AC-6 keeps another user\'s and the other page\'s category selection independent', async () => {
        store('all-recipes-categories', [sideDish.id]);
        store('my-recipes-categories', [salad.id, baking.id], 'next-user');
        const { rerenderAuth } = open('/recipes');
        expect((await findTrigger()).getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        rerenderAuth(memberAuth({ session: makeSession('next-user'), profile: makeProfile({ id: 'next-user' }) }));
        await waitFor(() => expect(trigger().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0'));
        expect(titles()).toEqual(['Каша', 'Борщ', 'Омлет']);
        expect(stored('all-recipes-categories')).toEqual([sideDish.id]);
        expect(stored('all-recipes-categories', 'next-user')).toBeNull();
    });
    it('AC-3 shows "Тип блюда" before "Группы" in one row on My Recipes, each a quarter wide from sm', async () => {
        open();
        const categoriesButton = await findTrigger();
        const groupsButton = main().getByRole('button', { name: groupsName });
        expect(precedes(main().getByRole('heading', { level: 1, name: 'Мои рецепты' }), categoriesButton)).toBe(true);
        expect(precedes(categoriesButton, groupsButton)).toBe(true);
        expect(precedes(groupsButton, main().getByRole('link', { name: 'Каша' }))).toBe(true);
        const row = categoriesButton.parentElement?.parentElement;
        expect(groupsButton.parentElement?.parentElement?.parentElement).toBe(row);
        expect(row?.parentElement?.tagName).toBe('SECTION');
        expect(classes(row as Element)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'sm:flex-row']));
        expect(classes(categoriesButton.parentElement)).toEqual(expect.arrayContaining(['w-full', 'sm:w-1/4']));
        expect(classes(groupsButton.parentElement?.parentElement ?? null)).toEqual(expect.arrayContaining(['w-full', 'sm:w-[calc(25%+3rem)]']));
        expect(classes(row?.parentElement as Element)).toContain('space-y-8');
        main().getByRole('heading', { level: 1, name: 'Мои рецепты' }).focus();
        const user = userEvent.setup();
        await user.tab();
        expect(document.activeElement).toBe(categoriesButton);
        await user.tab();
        expect(document.activeElement).toBe(groupsButton);
    });
    it('AC-2 combines categories (OR) and groups with AND on My Recipes', async () => {
        open(); const user = userEvent.setup();
        await findTrigger();
        await toggle(user, 'Тип блюда', 'Выпечка');
        expect(titles()).toEqual(['Борщ', 'Омлет']);
        await toggle(user, 'Группы', 'Любимые');
        expect(titles()).toEqual(['Омлет']);
        await toggle(user, 'Тип блюда', 'Выпечка');
        expect(titles()).toEqual(['Каша', 'Омлет']);
        await toggle(user, 'Тип блюда', 'Гарнир');
        expect(titles()).toEqual([]);
        expect(main().getByText('У вас пока нет рецептов')).toBeTruthy();
        expect(main().getByRole('button', { name: 'Добавить рецепт' })).toBeTruthy();
        expect(stored('my-recipes-categories')).toEqual([sideDish.id]);
        expect(stored('my-recipes-groups')).toEqual([favourite.id]);
        expect(stored('all-recipes-categories')).toBeNull();
    });
    it('AC-4 keeps My Recipes loading until both the categories and the groups reads settle', async () => {
        const read = deferred<typeof categories>();
        service.listCategories.mockReturnValue(read.promise);
        store('my-recipes-categories', [sideDish.id]);
        open();
        await waitFor(() => expect(service.listGroups).toHaveBeenCalledTimes(1));
        await act(async () => { await Promise.resolve(); });
        expect(screen.getByText('Загрузка рецептов…')).toBeTruthy();
        expect(queryTrigger()).toBeNull();
        await act(async () => read.resolve(categories));
        expect(trigger().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        expect(titles()).toEqual(['Борщ']);
    });
});

// docs/requirements.md "Recipe group management": the page side of GM-01 and GM-09 (the dialog itself is covered in
// recipeGroupsDialog.test.tsx).
describe('Recipe group management on My Recipes', () => {
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const later: RecipeGroup = { id: 'group-later', name: 'Попробую' };
    const alpha = makeMyRecipe({ id: 'alpha', title: 'Альфа', created_by: creatorId, group_ids: [favourite.id] });
    const gamma = makeMyRecipe({ id: 'gamma', title: 'Гамма', created_by: creatorId, group_ids: [] });
    const settings = () => main().findByRole('button', { name: 'Настроить группы' });
    const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const groupsTrigger = () => main().getByRole('button', { name: /^Группы, выбрано: \d+$/ });
    const titles = () => main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    async function openDialog(user: User) {
        await user.click(await settings());
        const dialog = await screen.findByRole('dialog', { name: 'Мои группы' });
        await within(dialog).findByRole('list', { name: 'Группы' });
        return dialog;
    }
    async function closeDialog(user: User) {
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    beforeEach(() => {
        service.listRecipesByCreator.mockResolvedValue([alpha, gamma]);
        service.listGroups.mockResolvedValue([favourite, later]);
        service.listGroupSummaries.mockResolvedValue([{ ...favourite, recipe_count: 1 }, { ...later, recipe_count: 0 }]);
        service.deleteGroup.mockResolvedValue(undefined);
    });

    it('GM-01 shows «Настроить группы» after the «Группы» filter in the filter row of My Recipes', async () => {
        open();
        const button = await settings();
        expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(precedes(groupsTrigger(), button)).toBe(true);
        expect(precedes(button, main().getByRole('link', { name: 'Альфа' }))).toBe(true);
        // Owner change 2026-12-10: an icon-only ghost button like «Выйти» and the theme switcher, grouped with «Группы»
        // 4px apart; the groups field keeps a quarter of the list block (the wrapper adds the gap and the 44px button).
        expect(button.getAttribute('data-variant')).toBe('ghost');
        expect(button.getAttribute('data-size')).toBe('icon');
        expect(button.textContent).toBe('');
        const field = groupsTrigger().parentElement as Element;
        expect(classes(field)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1']));
        const group = field.parentElement as Element;
        expect(button.parentElement).toBe(group);
        expect(classes(group)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-1', 'w-full', 'sm:w-[calc(25%+3rem)]']));
        expect(group.parentElement).toBe(main().getByRole('button', { name: /^Тип блюда, выбрано/ }).parentElement?.parentElement);
        const user = userEvent.setup();
        groupsTrigger().focus();
        await user.tab();
        expect(document.activeElement).toBe(button);
    });
    it('GM-01 has no entry point on All Recipes or in the recipe form', async () => {
        open('/recipes');
        expect(await main().findByRole('link', { name: /Чужой суп/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Настроить группы' })).toBeNull();
    });
    it('GM-01 has no entry point in the create form opened over My Recipes', async () => {
        open('/my-recipes/new');
        const dialog = await screen.findByRole('dialog', { name: 'Создать блюдо' });
        expect(within(dialog).queryByRole('button', { name: 'Настроить группы' })).toBeNull();
    });
    it('GM-09 re-reads only the group list once after a change and drops a deleted selected group from the filter', async () => {
        localStorage.setItem(listFilterKey('my-recipes-groups', creatorId), JSON.stringify([favourite.id]));
        open(); const user = userEvent.setup();
        await settings();
        expect(titles()).toEqual(['Альфа']);
        const dialog = await openDialog(user);
        service.listGroups.mockResolvedValue([later]);
        await user.click(within(dialog).getByRole('button', { name: 'Удалить группу «Любимые»' }));
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(within(dialog).queryByText('Любимые')).toBeNull());
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        await closeDialog(user);
        await waitFor(() => expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 0'));
        expect(titles()).toEqual(['Альфа', 'Гамма']);
        expect(service.listGroups).toHaveBeenCalledTimes(2);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(JSON.parse(localStorage.getItem(listFilterKey('my-recipes-groups', creatorId)) ?? 'null')).toEqual([]);
        expect(document.activeElement).toBe(await settings());
    });
    it('GM-09 keeps filtering by the last read groups while the re-read is pending, then drops a missing selected group', async () => {
        localStorage.setItem(listFilterKey('my-recipes-groups', creatorId), JSON.stringify([favourite.id]));
        open(); const user = userEvent.setup();
        await settings();
        const dialog = await openDialog(user);
        const reread = deferred<RecipeGroup[]>();
        service.listGroups.mockReturnValue(reread.promise);
        await user.click(within(dialog).getByRole('button', { name: 'Удалить группу «Попробую»' }));
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(within(dialog).queryByText('Попробую')).toBeNull());
        await closeDialog(user);
        expect(service.listGroups).toHaveBeenCalledTimes(2);
        expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        expect(titles()).toEqual(['Альфа']);
        // «Любимые» was deleted meanwhile elsewhere: the finished re-read drops it.
        await act(async () => reread.resolve([]));
        await waitFor(() => expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 0'));
        expect(titles()).toEqual(['Альфа', 'Гамма']);
    });
    it('GM-09 does not re-read the groups after closing without a change and returns focus to the button', async () => {
        open(); const user = userEvent.setup();
        await openDialog(user);
        await closeDialog(user);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(await settings());
    });
});

// docs/requirements.md "Group recipe counts in group selectors (issue #89)" GC-01, GC-02, GC-04 in the My Recipes filter.
describe('group recipe counts in the My Recipes filter (issue #89)', () => {
    const [salad, sideDish] = [categories[2], categories[3]];
    const favourite: RecipeGroup = { id: 'group-favourite', name: 'Любимые' };
    const later: RecipeGroup = { id: 'group-later', name: 'Попробую' };
    const unused: RecipeGroup = { id: 'group-unused', name: 'Пусто' };
    const alpha = makeMyRecipe({ id: 'alpha', title: 'Альфа', created_by: creatorId, categories: [salad], group_ids: [favourite.id] });
    const beta = makeMyRecipe({ id: 'beta', title: 'Бета', created_by: creatorId, categories: [sideDish], group_ids: [later.id, favourite.id] });
    const gamma = makeMyRecipe({ id: 'gamma', title: 'Гамма', created_by: creatorId, categories: [sideDish], group_ids: [] });
    const groupsName = /^Группы, выбрано: \d+$/;
    const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
        .map(id => document.getElementById(id)?.textContent);
    // The count is the last element of the option, after the selection dot and the name.
    const counts = (listbox: HTMLElement) => within(listbox).getAllByRole('option').map(option => option.lastElementChild?.textContent);
    async function openGroups(user: User) {
        await user.click(await main().findByRole('button', { name: groupsName }));
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        await within(listbox).findAllByRole('option');
        return listbox;
    }
    async function closeMenu(user: User) {
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    }
    beforeEach(() => {
        service.listRecipesByCreator.mockResolvedValue([alpha, beta, gamma]);
        service.listGroups.mockResolvedValue([favourite, later, unused]);
    });

    it('GC-01 GC-02 GC-04 counts the listed recipes of each group, 0 for an empty group, without another request', async () => {
        open(); const user = userEvent.setup();
        const listbox = await openGroups(user);
        const options = [favourite, later, unused].map(({ name }) => within(listbox).getByRole('option', { name }));
        expect(within(listbox).getAllByRole('option')).toEqual(options);
        expect(counts(listbox)).toEqual(['2', '1', '0']);
        expect(options.map(option => describedText(option))).toEqual([['2 рецепта'], ['1 рецепт'], ['0 рецептов']]);
        for (const option of options) {
            const count = option.lastElementChild;
            expect(count?.getAttribute('aria-hidden')).toBe('true');
            expect(count?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['ml-auto', 'shrink-0', 'text-xs', 'font-medium', 'text-muted-foreground']));
        }
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
    });
    it('GC-04 ignores the category filter and the group selection', async () => {
        open(); const user = userEvent.setup();
        await user.click(await main().findByRole('button', { name: /^Тип блюда, выбрано: \d+$/ }));
        await user.click(await screen.findByRole('option', { name: salad.name }));
        await closeMenu(user);
        expect(main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(['Альфа']);
        const listbox = await openGroups(user);
        expect(counts(listbox)).toEqual(['2', '1', '0']);
        await user.click(within(listbox).getByRole('option', { name: 'Попробую' }));
        expect(counts(listbox)).toEqual(['2', '1', '0']);
    });
    it('GC-01 shows no count in the category filter options', async () => {
        open(); const user = userEvent.setup();
        await user.click(await main().findByRole('button', { name: /^Тип блюда, выбрано: \d+$/ }));
        const listbox = await screen.findByRole('listbox', { name: 'Типы блюд' });
        expect(within(listbox).getAllByRole('option').map(option => option.textContent)).toEqual(categories.map(({ name }) => name));
        for (const option of within(listbox).getAllByRole('option')) expect(option.hasAttribute('aria-describedby')).toBe(false);
    });
    it('GC-04 follows the re-read of the listing after a created recipe without reading the groups again', async () => {
        open('/my-recipes/new'); const user = userEvent.setup();
        await fillRequired(user);
        const created = makeMyRecipe({ id: 'created', title: 'Паста с томатами', created_by: creatorId, group_ids: [unused.id, favourite.id] });
        service.listRecipesByCreator.mockResolvedValue([alpha, beta, gamma, created]);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await toast('Успешно создано');
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        expect(await main().findByRole('link', { name: 'Паста с томатами' })).toBeTruthy();
        const listbox = await openGroups(user);
        expect(counts(listbox)).toEqual(['3', '1', '1']);
        expect(describedText(within(listbox).getByRole('option', { name: 'Любимые' }))).toEqual(['3 рецепта']);
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
    });
    it('GC-04 follows the re-read of the listing after a deleted recipe without reading the groups again', async () => {
        service.getRecipe.mockResolvedValue(beta);
        open(); const user = userEvent.setup();
        expect(counts(await openGroups(user))).toEqual(['2', '1', '0']);
        await closeMenu(user);
        await user.click(main().getByRole('link', { name: 'Бета' }));
        const detail = await screen.findByRole('article', { name: 'Бета' });
        service.listRecipesByCreator.mockResolvedValue([alpha, gamma]);
        await chooseRecipeAction(user, detail, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await toast('Успешно удалено');
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(main().queryByRole('link', { name: 'Бета' })).toBeNull());
        const listbox = await openGroups(user);
        expect(counts(listbox)).toEqual(['1', '0', '0']);
        expect(describedText(within(listbox).getByRole('option', { name: 'Любимые' }))).toEqual(['1 рецепт']);
        expect(describedText(within(listbox).getByRole('option', { name: 'Попробую' }))).toEqual(['0 рецептов']);
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith('beta', expect.objectContaining({ id: 'beta' }));
        expect(service.listGroups).toHaveBeenCalledTimes(1);
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
    });
});
