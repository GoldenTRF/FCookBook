import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroupSummary } from '../src/types/recipes';
import { deferred, makeProfile } from './authFixtures';
import { availableGroupEntries, categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// Spec: docs/ui-specs/recipe-action-menu.md UI-001..UI-021, UI-023, UI-024 and recipe-action-menu-v2.md UI-025, UI-026
// (frozen, issue #203): one recipe ⋯ menu on the card and the recipe page, items by role and publication state only.
// Flows run through the real application routes; the recipe service is the mocked boundary. jsdom has no layout, so sizes,
// colours and weights are class contracts; pixels, stacking and the dark theme need a browser check.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn().mockResolvedValue(null) }));
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeSavedReadError: fixtures.MockRecipeSavedReadError, RecipePhotoSaveError: fixtures.MockRecipePhotoSaveError,
        RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError, RecipeGroupUnavailableError: fixtures.MockRecipeGroupUnavailableError,
        RecipeGroupFullError: fixtures.MockRecipeGroupFullError, RecipeUnavailableError: fixtures.MockRecipeUnavailableError,
        RecipeGroupLimitError: fixtures.MockRecipeGroupLimitError,
        recipeService: {
            listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
            updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), setRecipeReaction: vi.fn(),
            getGroup: vi.fn(), listGroupEntries: vi.fn(), removeUnavailableGroupRecipe: vi.fn(), renameGroup: vi.fn(), deleteGroup: vi.fn(),
            listGroupSummaries: vi.fn(), listRecipeGroupIds: vi.fn(), setRecipeGroups: vi.fn(), createGroup: vi.fn()
        }
    };
});
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const groupId = 'group-dacha';
const dacha: RecipeGroupSummary = { id: groupId, name: 'Дачное', recipe_count: 1, color: 2 };
const creatorHint = 'Рецепт скрыт — ссылка откроется только у вас';
const adminHint = 'Рецепт скрыт — ссылка откроется только у автора и администраторов';

const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const iconOf = (item: Element) => [...item.querySelector('svg')?.classList ?? []].filter(name => name.startsWith('lucide-')).at(-1);
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const as = (id: string, role: 'member' | 'admin') => memberAuth({ profile: makeProfile({ id, role }), isAdmin: role === 'admin' });
const cardActions = (title = 'Пирог') => screen.getByRole('button', { name: `Действия: ${title}`, hidden: true });
const statusTexts = () => screen.queryAllByRole('status').map(region => region.textContent ?? '');
async function openCardMenu(user: User, title = 'Пирог') {
    await main().findByRole('link', { name: title });
    await user.click(cardActions(title));
    return screen.findByRole('menu');
}
async function chooseCardAction(user: User, item: string, title = 'Пирог') {
    await user.click(within(await openCardMenu(user, title)).getByRole('menuitem', { name: item }));
}

/** The observable content of an open recipe menu: item names, separators and the «Поделиться» description. */
function menuContent(menu: HTMLElement) {
    const share = within(menu).getByRole('menuitem', { name: 'Поделиться' });
    const hintId = share.getAttribute('aria-describedby');
    return {
        items: within(menu).getAllByRole('menuitem').map(item => item.textContent),
        separators: within(menu).queryAllByRole('separator').length,
        hint: hintId ? document.getElementById(hintId)?.textContent ?? null : null
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.getGroup.mockResolvedValue(dacha);
    service.listGroupEntries.mockResolvedValue(availableGroupEntries([makeRecipe()]));
    service.deleteRecipe.mockResolvedValue(undefined);
    service.setRecipePublished.mockImplementation(async (_id, published) => published);
    service.listGroupSummaries.mockResolvedValue([dacha]);
    service.listRecipeGroupIds.mockResolvedValue([]);
    service.setRecipeGroups.mockResolvedValue(undefined);
});

// Viewer = another approved user; Manager = the creator or an approved administrator (UI-002).
const viewerItems = ['Поставить реакцию', 'Поделиться', 'Группы…'];
const managerItems = (publication: 'Скрыть' | 'Опубликовать') => ['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', publication, 'Удалить'];
const roleCases = [
    { name: 'a Viewer on a published recipe', profile: ['member-2', 'member'], published: true,
        expected: { items: viewerItems, separators: 0, hint: null } },
    { name: 'the creator on a published recipe', profile: ['member-1', 'member'], published: true,
        expected: { items: managerItems('Скрыть'), separators: 1, hint: null } },
    { name: 'the creator on a hidden recipe', profile: ['member-1', 'member'], published: false,
        expected: { items: managerItems('Опубликовать'), separators: 1, hint: creatorHint } },
    { name: 'an administrator on another user\'s published recipe', profile: ['admin-1', 'admin'], published: true,
        expected: { items: managerItems('Скрыть'), separators: 1, hint: null } },
    { name: 'an administrator on another user\'s hidden recipe', profile: ['admin-1', 'admin'], published: false,
        expected: { items: managerItems('Опубликовать'), separators: 1, hint: adminHint } },
    { name: 'a creator who is an administrator on a hidden recipe', profile: ['member-1', 'admin'], published: false,
        expected: { items: managerItems('Опубликовать'), separators: 1, hint: creatorHint } }
] as const;
const places = ['card on «Все рецепты»', 'card on «Мои рецепты»', 'card on the group page', 'recipe page'] as const;
type Place = typeof places[number];

async function openMenuAt(user: User, place: Place, published: boolean, auth: ReturnType<typeof memberAuth>) {
    const recipe = makeRecipe({ is_published: published });
    service.listRecipes.mockResolvedValue([recipe]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ is_published: published })]);
    service.listGroupEntries.mockResolvedValue(availableGroupEntries([recipe]));
    service.getRecipe.mockResolvedValue(recipe);
    if (place === 'recipe page') {
        open(`/recipes/${recipeId}`, auth);
        await user.click(within(await screen.findByRole('article', { name: 'Пирог' })).getByRole('button', { name: 'Действия с рецептом' }));
        return screen.findByRole('menu');
    }
    open(place === 'card on «Все рецепты»' ? '/recipes' : place === 'card on «Мои рецепты»' ? '/my-recipes' : `/groups/${groupId}`, auth);
    return openCardMenu(user);
}

describe('menu content by role and state (UI-001..UI-006, UI-008, UI-009, UI-016, UI-024)', () => {
    it.each(places.flatMap(place => roleCases.map(roleCase => [place, roleCase.name, roleCase] as const)))(
        'UI-001 UI-003 UI-004 UI-006 UI-024 the %s shows %s its items, separator and hint', async (place, _name, roleCase) => {
            const user = userEvent.setup();
            const menu = await openMenuAt(user, place, roleCase.published, as(roleCase.profile[0], roleCase.profile[1]));
            expect(menuContent(menu)).toEqual(roleCase.expected);
            // UI-008: «Поделиться» disabled for every role (#154). recipe-groups-dialog UI-001: «Группы…» enabled for every role
            // that sees it, including an administrator on another user's unpublished recipe (owner decision 2026-12-27, #199).
            expect(within(menu).getByRole('menuitem', { name: 'Поделиться' }).getAttribute('aria-disabled')).toBe('true');
            expect(within(menu).getByRole('menuitem', { name: 'Группы…' }).getAttribute('aria-disabled')).toBeNull();
        });
    it.each(['card on «Все рецепты»', 'recipe page'] as const)('UI-004 UI-005 the %s puts the separator directly before «Удалить» and uses the listed icons', async place => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, place, true, memberAuth());
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map(iconOf)).toEqual(['lucide-smile-plus', 'lucide-link', 'lucide-pencil', 'lucide-folder', 'lucide-eye-off', 'lucide-trash-2']);
        for (const item of items) expect(item.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(within(menu).getByRole('menuitem', { name: 'Удалить' }).previousElementSibling).toBe(within(menu).getByRole('separator'));
        expect(classes(items.at(-1))).toContain('text-destructive');
    });
    it('UI-006 the hint is not a menu item', async () => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'card on «Все рецепты»', false, as('admin-1', 'admin'));
        expect(within(menu).getByText(adminHint).closest('[role="menuitem"]')).toBeNull();
    });
});

describe('disabled items (UI-008)', () => {
    it.each([['Поделиться', true, 'member-2', 'member']] as const)(
        'UI-008 clicking «%s» on a card leaves the menu open with the half-opacity disabled look', async (name, published, id, role) => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'card on «Все рецепты»', published, as(id, role));
        const item = within(menu).getByRole('menuitem', { name });
        expect(classes(item)).toContain('data-disabled:opacity-50');
        expect(item.hasAttribute('data-disabled')).toBe(true);
        await user.click(item);
        expect(screen.getByRole('menu')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});

describe('look (UI-010, UI-011, UI-013, UI-025)', () => {
    it.each(['card on «Все рецепты»', 'recipe page'] as const)('UI-010 UI-011 the %s menu is 288 wide with 44/32px items', async place => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, place, true, memberAuth());
        expect(classes(menu)).toEqual(expect.arrayContaining(['w-[288px]', 'bg-popover', 'rounded-(--radius-control)', 'p-1', 'shadow-(--shadow-menu)']));
        for (const item of within(menu).getAllByRole('menuitem')) expect(classes(item)).toEqual(expect.arrayContaining(['h-11', 'lg:h-8', 'px-2', 'gap-2', 'text-sm', 'focus:bg-accent']));
    });
    it.each(['card on «Все рецепты»', 'recipe page'] as const)('v2 UI-025 the %s menu labels are weight 500 and the hint stays 400', async place => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, place, false, memberAuth());
        for (const item of within(menu).getAllByRole('menuitem')) expect(classes(item)).toContain('font-medium');
        const hint = within(menu).getByText(creatorHint);
        expect(classes(hint).some(name => name.startsWith('font-'))).toBe(false);
        expect(classes(menu).some(name => name.startsWith('font-'))).toBe(false);
    });
    it('v2 UI-025 the group menu labels keep weight 400', async () => {
        const user = userEvent.setup();
        open(`/groups/${groupId}`);
        await main().findByRole('heading', { level: 1, name: 'Дачное' });
        await user.click(main().getByRole('button', { name: 'Действия с группой' }));
        for (const item of within(await screen.findByRole('menu')).getAllByRole('menuitem')) expect(classes(item)).not.toContain('font-medium');
    });
    it('UI-013 draws the card menu outside the card, above following content', async () => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'card on «Все рецепты»', true, memberAuth());
        const card = main().getByRole('link', { name: 'Пирог', hidden: true }).parentElement as HTMLElement;
        expect(card.contains(menu)).toBe(false);
        expect(classes(menu)).toContain('z-50');
    });
});

describe('position (UI-012)', () => {
    // floating-ui measures with getBoundingClientRect and offset sizes; jsdom has neither, so the boundary values are stubbed.
    function stubLayout(triggerBottom: number) {
        const rect = (top: number, height: number, left = 0, width = 375) => ({ top, bottom: top + height, left, right: left + width, width, height,
            x: left, y: top, toJSON: () => ({}) }) as DOMRect;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            if (this.getAttribute('aria-haspopup') === 'menu') return rect(triggerBottom - 28, 28, 331, 28);
            if (this.getAttribute('aria-label') === 'Нижняя навигация') return rect(756, 56);
            if (this.hasAttribute('data-radix-popper-content-wrapper') || this.getAttribute('role') === 'menu') return rect(0, 281, 0, 288);
            return rect(0, 0);
        });
        for (const key of ['offsetHeight', 'offsetWidth'] as const) {
            vi.spyOn(HTMLElement.prototype, key, 'get').mockImplementation(function (this: HTMLElement) {
                const sized = this.hasAttribute('data-radix-popper-content-wrapper') || this.getAttribute('role') === 'menu';
                return sized ? (key === 'offsetHeight' ? 281 : 288) : 0;
            });
        }
        // The viewport floating-ui clips to is the root element's client box.
        for (const [key, value] of [['clientHeight', 812], ['clientWidth', 375]] as const) {
            vi.spyOn(Element.prototype, key, 'get').mockImplementation(function (this: Element) {
                return this === document.documentElement ? value : 0;
            });
        }
    }
    afterEach(() => { vi.restoreAllMocks(); });
    it('UI-012 opens the card menu above ⋯ when it fits the viewport but not above the phone bottom bar', async () => {
        setViewport(375);
        vi.stubGlobal('innerHeight', 812);
        stubLayout(500);
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'card on «Все рецепты»', true, memberAuth());
        await waitFor(() => expect(menu.getAttribute('data-side')).toBe('top'));
    });
    it('UI-012 opens the card menu below ⋯ when it fits above the bottom bar', async () => {
        setViewport(375);
        vi.stubGlobal('innerHeight', 812);
        stubLayout(200);
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'card on «Все рецепты»', true, memberAuth());
        await waitFor(() => expect(menu.getAttribute('data-side')).toBe('bottom'));
    });
});

describe('keyboard and closing on a card (UI-014)', () => {
    it('UI-014 Enter opens with «Поставить реакцию» focused, arrows reach and pass the disabled «Поделиться», Escape returns to ⋯', async () => {
        open('/recipes', as('member-2', 'member')); const user = userEvent.setup();
        await main().findByRole('link', { name: 'Пирог' });
        const trigger = cardActions();
        trigger.focus();
        await user.keyboard('{Enter}');
        const menu = await screen.findByRole('menu');
        await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Поставить реакцию' })));
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Поделиться' }));
        await user.keyboard('{Enter}');
        await user.keyboard(' ');
        expect(screen.getByRole('menu')).toBeTruthy();
        expect(screen.queryByRole('dialog')).toBeNull();
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Группы…' }));
        await user.keyboard('{ArrowUp}');
        expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Поделиться' }));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(trigger);
    });
    it('UI-014 ArrowDown on ⋯ opens the menu and Tab closes it', async () => {
        open('/recipes', as('member-2', 'member')); const user = userEvent.setup();
        await main().findByRole('link', { name: 'Пирог' });
        cardActions().focus();
        await user.keyboard('{ArrowDown}');
        await screen.findByRole('menu');
        await user.tab();
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    });
});

describe('⋯ on every card (UI-015)', () => {
    it.each([['another user', as('member-2', 'member')], ['an administrator', as('admin-1', 'admin')]] as const)(
        'UI-015 shows ⋯ on someone else\'s card to %s', async (_name, auth) => {
            service.listRecipes.mockResolvedValue([makeRecipe(), makeRecipe({ id: 'orphan', title: 'Сирота', created_by: null })]);
            open('/recipes', auth);
            await main().findByRole('link', { name: 'Сирота' });
            for (const title of ['Пирог', 'Сирота']) expect(cardActions(title).getAttribute('aria-haspopup')).toBe('menu');
        });
});

describe('actions from another user\'s card (UI-007, UI-017, UI-018, v2 UI-026)', () => {
    it('UI-007 «Поставить реакцию» on another user\'s card opens the «Реакция» picker', async () => {
        open('/recipes', as('member-2', 'member')); const user = userEvent.setup();
        await chooseCardAction(user, 'Поставить реакцию');
        expect(await screen.findByRole('radiogroup', { name: 'Реакция' })).toBeTruthy();
    });
    it('UI-017 an administrator edits another user\'s recipe from its card and closing returns focus to that ⋯', async () => {
        open('/recipes', as('admin-1', 'admin')); const user = userEvent.setup();
        await chooseCardAction(user, 'Изменить');
        expect(location()).toBe(`/recipes/${recipeId}/edit`);
        // create-recipe-wizard-edit UI-001, UI-020: the edit wizard; its back link «К рецепту» replaces Отмена.
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'К рецепту' }));
        await waitFor(() => expect(location()).toBe('/recipes'));
        await waitFor(() => expect(document.activeElement).toBe(cardActions()));
    });
    it('UI-018 v2 UI-026 an administrator hides another user\'s card with the author-and-administrators text', async () => {
        open('/recipes', as('admin-1', 'admin')); const user = userEvent.setup();
        await chooseCardAction(user, 'Скрыть');
        const dialog = await screen.findByRole('alertdialog', { name: 'Скрыть рецепт?' });
        expect(within(dialog).getByText('Рецепт станет доступен только автору и администраторам.')).toBeTruthy();
        await user.click(within(dialog).getByRole('button', { name: 'Скрыть' }));
        await waitFor(() => expect(statusTexts()).toContain('Рецепт скрыт'));
        expect(within(main().getByRole('link', { name: 'Пирог' })).getByText('Скрыт')).toBeTruthy();
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, false);
    });
    it.each([['the creator', as('member-1', 'member')], ['a creator who is an administrator', as('member-1', 'admin')]] as const)(
        'v2 UI-026 %s keeps «Рецепт станет доступен только вам.»', async (_name, auth) => {
            open('/recipes', auth); const user = userEvent.setup();
            await chooseCardAction(user, 'Скрыть');
            const dialog = await screen.findByRole('alertdialog', { name: 'Скрыть рецепт?' });
            expect(within(dialog).getByText('Рецепт станет доступен только вам.')).toBeTruthy();
        });
    it('UI-018 an administrator publishes another user\'s hidden card through the confirmation', async () => {
        service.listRecipes.mockResolvedValue([makeRecipe({ is_published: false })]);
        open('/recipes', as('admin-1', 'admin')); const user = userEvent.setup();
        await chooseCardAction(user, 'Опубликовать');
        const dialog = await screen.findByRole('alertdialog', { name: 'Опубликовать рецепт?' });
        expect(within(dialog).getByText('Рецепт будет доступен всем.')).toBeTruthy();
        await user.click(within(dialog).getByRole('button', { name: 'Опубликовать' }));
        await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
    });
});

describe('«Удалить» from a card (UI-019, UI-020)', () => {
    const borscht = makeRecipe({ id: 'recipe-a', title: 'Борщ' });
    const pie = makeRecipe({ id: 'recipe-b', title: 'Пирог', image_thumb_path: 'thumb/b.webp', image_full_path: 'full/b.webp' });
    const soup = makeRecipe({ id: 'recipe-c', title: 'Суп' });

    it.each(['Отмена', 'Escape'])('UI-019 opens the page\'s confirmation and %s returns focus to the card ⋯ without deleting', async method => {
        open('/recipes'); const user = userEvent.setup();
        await chooseCardAction(user, 'Удалить');
        expect(screen.queryByRole('menu')).toBeNull();
        const dialog = await screen.findByRole('alertdialog', { name: 'Удалить «Пирог»?' });
        expect(within(dialog).getByText('Рецепт будет удалён, вы уверены?')).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Отмена' })));
        if (method === 'Отмена') await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
        else await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(cardActions()));
        expect(service.deleteRecipe).not.toHaveBeenCalled();
        expect(location()).toBe('/recipes');
    });
    it('UI-019 shows «Удаление…» and blocks closing while busy, then the failure text with the card kept', async () => {
        const pending = deferred<void>();
        service.deleteRecipe.mockReturnValue(pending.promise);
        open('/recipes'); const user = userEvent.setup();
        await chooseCardAction(user, 'Удалить');
        const dialog = await screen.findByRole('alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        expect(within(dialog).getByRole('status').textContent).toBe('Удаление…');
        await user.keyboard('{Escape}');
        expect(screen.getByRole('alertdialog')).toBe(dialog);
        await act(async () => pending.reject(new Error('rpc')));
        expect(within(dialog).getByRole('alert').textContent).toBe('Не удалось удалить рецепт. Попробуйте ещё раз.');
        expect(main().getByRole('link', { name: 'Пирог', hidden: true })).toBeTruthy();
        expect(statusTexts()).not.toContain('Успешно удалено');
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
    });
    it('UI-020 deleting the middle card stays on the list, re-reads it once, notifies and focuses the next card ⋯; then the previous; then h1', async () => {
        service.listRecipes.mockResolvedValueOnce([borscht, pie, soup]).mockResolvedValueOnce([borscht, soup]).mockResolvedValueOnce([borscht])
            .mockResolvedValueOnce([]);
        open('/recipes'); const user = userEvent.setup();
        await chooseCardAction(user, 'Удалить', 'Пирог');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(document.activeElement).toBe(cardActions('Суп')));
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith('recipe-b', expect.objectContaining({ image_thumb_path: 'thumb/b.webp', image_full_path: 'full/b.webp' }));
        expect(main().queryByRole('link', { name: 'Пирог' })).toBeNull();
        expect(statusTexts()).toContain('Успешно удалено');
        expect(location()).toBe('/recipes');
        expect(service.listRecipes).toHaveBeenCalledTimes(2);

        await chooseCardAction(user, 'Удалить', 'Суп');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(document.activeElement).toBe(cardActions('Борщ')));

        await chooseCardAction(user, 'Удалить', 'Борщ');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('heading', { level: 1, name: 'Все рецепты' })));
        expect(service.listRecipes).toHaveBeenCalledTimes(4);
    });
    it('UI-020 an administrator deletes another user\'s only card on the group page and focus goes to the group h1', async () => {
        service.listGroupEntries.mockResolvedValueOnce(availableGroupEntries([pie])).mockResolvedValueOnce([]);
        open(`/groups/${groupId}`, as('admin-1', 'admin')); const user = userEvent.setup();
        await chooseCardAction(user, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('heading', { level: 1, name: 'Дачное' })));
        expect(location()).toBe(`/groups/${groupId}`);
        expect(statusTexts()).toContain('Успешно удалено');
        expect(service.listGroupEntries).toHaveBeenCalledTimes(2);
    });
    it('UI-020 deleting the first card on «Мои рецепты» focuses the next one', async () => {
        service.listRecipesByCreator.mockResolvedValueOnce([borscht, pie].map(recipe => ({ ...recipe, group_ids: [] })))
            .mockResolvedValueOnce([{ ...pie, group_ids: [] }]);
        open('/my-recipes'); const user = userEvent.setup();
        await chooseCardAction(user, 'Удалить', 'Борщ');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(document.activeElement).toBe(cardActions('Пирог')));
        expect(location()).toBe('/my-recipes');
    });
});

// docs/ui-specs/recipe-groups-dialog.md UI-001 … UI-003 (supersede recipe-action-menu UI-009): «Группы…» opens the dialog.
describe('«Группы…» opens the «Группы рецепта» dialog (recipe-groups-dialog UI-001 … UI-003)', () => {
    it.each([
        ['another user on a published recipe', true, 'member-2', 'member'],
        ['the creator on a hidden recipe', false, 'member-1', 'member'],
        ['an administrator who is the creator on a hidden recipe', false, 'member-1', 'admin'],
        ['an administrator on another user\'s published recipe', true, 'admin-1', 'admin'],
        // Owner decision 2026-12-27 (#199): the administrator adds another user's hidden recipe to own groups.
        ['an administrator on another user\'s hidden recipe', false, 'admin-1', 'admin']
    ] as const)('UI-001 UI-002 is enabled for %s and opens the dialog for that recipe', async (_name, published, id, role) => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'card on «Все рецепты»', published, as(id, role));
        const item = within(menu).getByRole('menuitem', { name: 'Группы…' });
        expect(item.hasAttribute('aria-disabled')).toBe(false);
        await user.click(item);
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
        expect(await within(dialog).findByRole('checkbox', { name: 'Дачное 1/50' })).toBeTruthy();
        expect(service.listRecipeGroupIds).toHaveBeenCalledExactlyOnceWith(recipeId);
    });
    it('UI-001 an administrator on another user\'s hidden recipe opens the dialog from the recipe page (#199)', async () => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'recipe page', false, as('admin-1', 'admin'));
        await user.click(within(menu).getByRole('menuitem', { name: 'Группы…' }));
        const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
        expect(await within(dialog).findByRole('checkbox', { name: 'Дачное 1/50' })).toBeTruthy();
        expect(service.listRecipeGroupIds).toHaveBeenCalledExactlyOnceWith(recipeId);
    });
    it.each(['{Enter}', ' '])('UI-002 the keyboard (%s) opens it from the recipe page', async key => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'recipe page', true, as('member-2', 'member'));
        within(menu).getByRole('menuitem', { name: 'Группы…' }).focus();
        await user.keyboard(key);
        expect(await screen.findByRole('dialog', { name: 'Группы рецепта' })).toBeTruthy();
    });
    it('UI-003 Escape closes the dialog and returns focus to the card ⋯', async () => {
        open('/recipes', as('member-2', 'member')); const user = userEvent.setup();
        await chooseCardAction(user, 'Группы…');
        const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
        await within(dialog).findByRole('checkbox', { name: 'Дачное 1/50' });
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(cardActions()));
    });
    it('UI-003 «Отмена» returns focus to the recipe page ⋯', async () => {
        const user = userEvent.setup();
        const menu = await openMenuAt(user, 'recipe page', true, as('member-2', 'member'));
        await user.click(within(menu).getByRole('menuitem', { name: 'Группы…' }));
        const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
        await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Действия с рецептом' })));
    });
});
