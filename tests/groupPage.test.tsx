import { act, screen, waitFor, within } from '@testing-library/react';
import { filterChipLabels, filterChips, filterSectionHeaders, filtersButton, queryFiltersButton, tickFilters, toggleFilters } from './listFiltersTestUtils';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { groupRenameState } from '@/components/groups/group-navigation';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroupSummary, RecipeReactionSummary } from '../src/types/recipes';
import { deferred } from './authFixtures';
import {
    availableGroupEntries, categories, makeGroupGhost, makeRecipe, MockRecipeGroupNameTakenError, MockRecipeGroupNotFoundError
} from './recipeFixtures';
import { chooseRecipeAction, recipeActionsTrigger } from './recipeActions';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/groups-page.md UI-001, UI-039..UI-058, UI-064..UI-068 and groups-page-v2.md UI-055, UI-064, UI-071, with
// the owner decisions of 2026-12-27 (issue #173): recipes open inside the group, the «Тип блюда» filter is not stored.
// Flows run through the real application routes; the recipe service is the mocked boundary. jsdom has no layout, so
// sizes are class contracts.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeSavedReadError: fixtures.MockRecipeSavedReadError, RecipePhotoSaveError: fixtures.MockRecipePhotoSaveError,
        RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError, RecipeGroupLimitError: fixtures.MockRecipeGroupLimitError,
        RecipeGroupNotFoundError: fixtures.MockRecipeGroupNotFoundError, RecipeGroupNameInvalidError: fixtures.MockRecipeGroupNameInvalidError,
        RecipeGroupUnavailableError: fixtures.MockRecipeGroupUnavailableError, RecipeGroupColorInvalidError: class extends Error {},
        recipeService: {
            listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
            updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(),
            listGroupSummaries: vi.fn(), createGroup: vi.fn(), setGroupColor: vi.fn(), getGroup: vi.fn(), listGroupEntries: vi.fn(), removeUnavailableGroupRecipe: vi.fn(),
            renameGroup: vi.fn(), deleteGroup: vi.fn(), setRecipeReaction: vi.fn()
        }
    };
});
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const groupId = 'group-dacha';
const dacha: RecipeGroupSummary = { id: groupId, name: 'Дачное', recipe_count: 2, color: 2 };
const [soup, dessert] = [categories[1], categories[5]];
const borscht = makeRecipe({ id: 'recipe-borscht', title: 'Борщ', categories: [soup] });
const pie = makeRecipe({ id: 'recipe-pie', title: 'Пирог', categories: [dessert] });
const groupPagePath = `/groups/${groupId}`;

const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const successToast = () => document.querySelector('[data-slot="success-toast"]')?.textContent ?? null;
const errorToast = () => document.querySelector('[data-slot="error-toast"]')?.textContent ?? null;
const title = () => main().findByRole('heading', { level: 1, name: 'Дачное' });
const cardTitles = () => main().queryAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
const backLink = () => main().getByRole('link', { name: 'Группы' });
const renameButton = () => main().getByRole('button', { name: 'Переименовать группу' });
const pageActions = () => main().getByRole('button', { name: 'Действия с группой' });
const field = () => main().getByRole<HTMLInputElement>('textbox', { name: 'Название группы' });
const saveButton = () => main().getByRole<HTMLButtonElement>('button', { name: 'Сохранить название' });
const cancelButton = () => main().getByRole<HTMLButtonElement>('button', { name: 'Отменить переименование' });
const categoryFilter = filtersButton;
const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(id => document.getElementById(id)?.textContent);

// The browser Back button, outside the application.
function HistoryBack() {
    const navigate = useNavigate();
    return <button type="button" onClick={() => void navigate(-1)}>История назад</button>;
}
function open(entry: string | { pathname: string; state: unknown } = groupPagePath) {
    const user = userEvent.setup();
    const rendered = renderWithAuth(<AppRoutes />, memberAuth(), entry);
    return { user, ...rendered };
}
async function chooseCategory(user: User, name: string) {
    await toggleFilters(user, 'Тип блюда', name);
}
async function choosePageAction(user: User, item: 'Переименовать' | 'Удалить') {
    await user.click(pageActions());
    await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: item }));
}
async function enterEditMode(user: User) {
    await title();
    await user.click(renameButton());
    return field();
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.getGroup.mockResolvedValue(dacha);
    service.listGroupEntries.mockResolvedValue(availableGroupEntries([borscht, pie]));
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listRecipesByCreator.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([]);
    service.getRecipe.mockImplementation(async id => id === pie.id ? pie : borscht);
    service.renameGroup.mockResolvedValue(undefined);
    service.deleteGroup.mockResolvedValue(undefined);
    service.deleteRecipe.mockResolvedValue(undefined);
    service.updateFullRecipe.mockImplementation(async id => id === pie.id ? pie : borscht);
});

describe('group page header (groups-page UI-039..UI-043, UI-058)', () => {
    it('recipe-filters-panel UI-002 stacks the page blocks 16 px apart, 24 px from 1024 px', async () => {
        open();
        const section = (await title()).closest('section');
        expect(classes(section)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-4', 'lg:gap-6']));
    });
    it('UI-001 UI-039 renders the page in the shell with the back link «Группы» to /groups', async () => {
        open();
        await title();
        expect(backLink().getAttribute('href')).toBe('/groups');
        expect(backLink().querySelector('svg.lucide-arrow-left')?.getAttribute('aria-hidden')).toBe('true');
        expect(service.getGroup).toHaveBeenCalledExactlyOnceWith(groupId);
        expect(service.listGroupEntries).toHaveBeenCalledExactlyOnceWith(groupId);
    });
    it('UI-040 UI-058 shows the group name as the h1 after a dot in the group colour', async () => {
        open();
        const heading = await title();
        const dot = heading.parentElement?.querySelector('[data-slot="group-color-dot"]');
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toContain('bg-group-2');
    });
    it('UI-058 shows yellow --group-7 for a group with the default colour', async () => {
        service.getGroup.mockResolvedValue({ ...dacha, color: 7 });
        open();
        const heading = await title();
        expect(classes(heading.parentElement?.querySelector('[data-slot="group-color-dot"]'))).toContain('bg-group-7');
    });
    it('UI-041 UI-042 UI-068 offers the rename button and the page ⋯ with 44px targets below 1024px', async () => {
        open();
        await title();
        expect(classes(renameButton())).toEqual(expect.arrayContaining(['size-11', 'lg:size-8']));
        expect(renameButton().querySelector('svg.lucide-pencil')).not.toBeNull();
        expect(classes(pageActions())).toEqual(expect.arrayContaining(['size-11', 'lg:size-10']));
        expect(classes(backLink())).toEqual(expect.arrayContaining(['h-11', 'lg:h-6']));
    });
    it('UI-042 UI-067 opens the page menu with exactly «Переименовать» and «Удалить»; Esc returns focus to ⋯', async () => {
        const { user } = open();
        await title();
        await user.click(pageActions());
        const menu = await screen.findByRole('menu');
        expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Переименовать', 'Удалить']);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(pageActions()));
    });
    it.each([[0, '0 рецептов'], [1, '1 рецепт'], [6, '6 рецептов']])('UI-043 describes %s recipes as «%s»', async (count, text) => {
        service.listGroupEntries.mockResolvedValue(availableGroupEntries(Array.from({ length: count }, (_, index) => makeRecipe({ id: `r${index}`, title: `Рецепт ${index}` }))));
        open();
        await title();
        expect(main().getByText(text)).toBeTruthy();
    });
});

describe('group page content and states (groups-page UI-051..UI-057, v2 UI-055)', () => {
    it('UI-051 shows the «Тип блюда» filter without a «Группы» filter and narrows the group recipes', async () => {
        const { user } = open();
        await title();
        // recipe-filters-panel UI-001, UI-016: one «Фильтры» button; its panel has only «Тип блюда».
        expect(categoryFilter().textContent).toBe('Фильтры');
        await user.click(categoryFilter());
        expect(within(screen.getByRole('dialog', { name: 'Фильтры' })).queryByRole('button', { name: /^Группы/ })).toBeNull();
        await user.keyboard('{Escape}');
        await chooseCategory(user, 'Суп');
        expect(cardTitles()).toEqual(['Борщ']);
        expect(service.listGroupEntries).toHaveBeenCalledTimes(1);
    });
    it('owner decision 2: the «Тип блюда» selection is not stored, so a new visit starts unfiltered', async () => {
        const first = open();
        await title();
        await chooseCategory(first.user, 'Суп');
        expect(cardTitles()).toEqual(['Борщ']);
        expect(localStorage.length).toBe(0);
        first.unmount();
        open();
        await title();
        expect(cardTitles()).toEqual(['Борщ', 'Пирог']);
        expect(filterChips('Тип блюда')).toHaveLength(0);
    });
    it('UI-052 shows the recipe cards in the «Мои рецепты» grid, linked inside the group', async () => {
        open();
        await title();
        const card = main().getByRole('link', { name: 'Борщ' });
        expect(card.getAttribute('href')).toBe(`${groupPagePath}/${borscht.id}`);
        expect(classes(card.parentElement?.parentElement)).toEqual(expect.arrayContaining(['grid', 'grid-cols-1', 'md:grid-cols-2', 'xl:grid-cols-3',
            'min-[100rem]:grid-cols-4']));
        expect(main().getByRole('button', { name: 'Действия: Борщ' })).toBeTruthy();
    });
    it('UI-053 keeps the back link and the toolbar while loading, with skeletons instead of the title', async () => {
        const pending = deferred<RecipeGroupSummary | null>();
        service.getGroup.mockReturnValue(pending.promise);
        open();
        expect(backLink()).toBeTruthy();
        expect(main().queryByRole('heading', { level: 1 })?.textContent ?? '').not.toContain('Дачное');
        const busy = main().getAllByRole('status').find(region => region.getAttribute('aria-busy') === 'true');
        expect(busy?.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
        expect(categoryFilter()).toBeTruthy();
        expect(main().queryByRole('link', { name: 'Борщ' })).toBeNull();
        await act(async () => pending.resolve(dacha));
        expect(await title()).toBeTruthy();
    });
    it('UI-054 shows the empty block without the toolbar and links to «Мои рецепты»', async () => {
        service.listGroupEntries.mockResolvedValue([]);
        const { user } = open();
        await title();
        expect(main().getByText('0 рецептов')).toBeTruthy();
        expect(renameButton()).toBeTruthy();
        expect(pageActions()).toBeTruthy();
        expect(main().getByRole('heading', { level: 2, name: 'В группе пока нет рецептов' })).toBeTruthy();
        expect(main().getByText('Откройте рецепт, нажмите ⋯ и выберите «Группы…», чтобы добавить его сюда.')).toBeTruthy();
        expect(queryFiltersButton()).toBeNull();
        const link = main().getByRole('link', { name: 'Перейти в Мои рецепты' });
        expect(link.querySelector('svg.lucide-arrow-right')).not.toBeNull();
        await user.click(link);
        await waitFor(() => expect(location()).toBe('/my-recipes'));
    });
    // v2 UI-055 as superseded by recipe-list-states UI-001, UI-003..UI-006 (issue #206).
    it('recipe-list-states UI-003..UI-006 shows the shared No results block with the full count; «Сбросить фильтры» restores the list', async () => {
        const { user } = open();
        await title();
        expect(main().getByText('2 рецепта')).toBeTruthy();
        await chooseCategory(user, 'Салат');
        const heading = main().getByRole('heading', { level: 2, name: 'Ничего не найдено' });
        const block = heading.parentElement;
        expect(block?.querySelector('svg.lucide-search-x')?.getAttribute('aria-hidden')).toBe('true');
        expect(main().getByText('Нет рецептов по выбранным фильтрам.')).toBeTruthy();
        expect(block?.textContent).not.toContain('Дачное');
        expect(main().queryByText('В группе пока нет рецептов')).toBeNull();
        expect(main().getByText('2 рецепта')).toBeTruthy();
        expect(filterChips('Тип блюда')).toHaveLength(1);
        const reset = main().getByRole('button', { name: 'Сбросить фильтры' });
        expect(block?.contains(reset)).toBe(true);
        await user.click(reset);
        expect(cardTitles()).toEqual(['Борщ', 'Пирог']);
        expect(filterChips('Тип блюда')).toHaveLength(0);
        expect(main().getByText('2 рецепта')).toBeTruthy();
    });
    it('UI-056 shows «Группа не найдена» without the back link and header, with a button to /groups', async () => {
        service.getGroup.mockResolvedValue(null);
        const { user } = open();
        expect(await main().findByText('Группа не найдена')).toBeTruthy();
        expect(main().getByText('Возможно, её удалили или ссылка устарела.')).toBeTruthy();
        expect(main().queryByRole('link', { name: 'Группы' })).toBeNull();
        expect(main().queryByRole('button', { name: 'Переименовать группу' })).toBeNull();
        expect(main().queryByRole('heading', { level: 1, name: 'Дачное' })).toBeNull();
        await user.click(main().getByRole('link', { name: 'Ко всем группам' }));
        await waitFor(() => expect(location()).toBe('/groups'));
    });
    it.each(['group', 'recipes'] as const)('UI-057 shows the load error when the %s read fails and «Повторить» reads the group again', async failing => {
        if (failing === 'group') service.getGroup.mockRejectedValueOnce(new Error('offline'));
        else service.listGroupEntries.mockRejectedValueOnce(new Error('offline'));
        const { user } = open();
        expect(await main().findByText('Не удалось загрузить группу')).toBeTruthy();
        expect(main().getByText('Проверьте подключение к интернету и попробуйте ещё раз.')).toBeTruthy();
        expect(backLink()).toBeTruthy();
        await user.click(main().getByRole('button', { name: 'Повторить' }));
        expect(await title()).toBeTruthy();
        expect(service.getGroup).toHaveBeenCalledTimes(2);
        expect(cardTitles()).toEqual(['Борщ', 'Пирог']);
    });
});

describe('deleting the group from its page (groups-page UI-031..UI-034, UI-042)', () => {
    it('UI-033 deletes from the page menu, replaces the entry with /groups and shows the delete toast there', async () => {
        service.listGroupSummaries.mockResolvedValue([dacha]);
        const user = userEvent.setup();
        renderWithAuth(<><AppRoutes /><HistoryBack /></>, memberAuth(), '/groups');
        await user.click(await main().findByRole('link', { name: /^Дачное/ }));
        await title();
        await choosePageAction(user, 'Удалить');
        const dialog = await screen.findByRole('alertdialog', { name: 'Удалить группу «Дачное»?' });
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(location()).toBe('/groups'));
        expect(service.deleteGroup).toHaveBeenCalledExactlyOnceWith(groupId);
        await waitFor(() => expect(successToast()).toBe('Группа «Дачное» удалена'));
        // Back skips the deleted group: its entry was replaced, so the entry before it is the list.
        service.getGroup.mockClear();
        await user.click(screen.getByRole('button', { name: 'История назад' }));
        expect(location()).toBe('/groups');
        expect(service.getGroup).not.toHaveBeenCalled();
        expect(main().queryByText('Группа не найдена')).toBeNull();
    });
    it('UI-034 UI-064 keeps the page and shows the delete error toast on failure', async () => {
        service.deleteGroup.mockRejectedValue(new Error('offline'));
        const { user } = open();
        await title();
        await choosePageAction(user, 'Удалить');
        const dialog = await screen.findByRole('alertdialog', { name: 'Удалить группу «Дачное»?' });
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(errorToast()).toBe('Не удалось удалить группу. Попробуйте ещё раз.'));
        expect(location()).toBe(groupPagePath);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(await title()).toBeTruthy();
    });
});

describe('recipes opened inside the group (owner decision 1, 2026-12-27)', () => {
    it('opens a card at /groups/:groupId/:recipeId and «Назад» returns to the group with focus on the card', async () => {
        const { user } = open();
        await title();
        await user.click(main().getByRole('link', { name: 'Борщ' }));
        const article = await screen.findByRole('article', { name: 'Борщ' });
        expect(location()).toBe(`${groupPagePath}/${borscht.id}`);
        const back = within(article).getByRole('link', { name: 'Дачное' });
        expect(back.getAttribute('href')).toBe(groupPagePath);
        await user.click(back);
        await waitFor(() => expect(location()).toBe(groupPagePath));
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: 'Борщ' })));
        expect(service.getGroup).toHaveBeenCalledTimes(1);
    });
    it('opens the card ⋯ «Изменить» at /groups/:groupId/:recipeId/edit and closing returns focus to that ⋯', async () => {
        const { user } = open();
        await title();
        await user.click(main().getByRole('button', { name: 'Действия: Борщ' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Изменить' }));
        // create-recipe-wizard-edit UI-001, UI-020: the edit wizard; its back link «К рецепту» replaces Отмена.
        expect(await screen.findByRole('heading', { level: 1, name: 'Редактирование рецепта' })).toBeTruthy();
        expect(location()).toBe(`${groupPagePath}/${borscht.id}/edit`);
        await user.click(screen.getByRole('button', { name: 'К рецепту' }));
        await waitFor(() => expect(location()).toBe(groupPagePath));
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('button', { name: 'Действия: Борщ' })));
    });
    it('re-reads the group recipes once after a delete on the recipe page; the list and the count follow', async () => {
        const { user } = open(`${groupPagePath}/${borscht.id}`);
        const article = await screen.findByRole('article', { name: 'Борщ' });
        service.listGroupEntries.mockResolvedValue(availableGroupEntries([pie]));
        await chooseRecipeAction(user, article, 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Удалить/ }));
        await waitFor(() => expect(location()).toBe(groupPagePath));
        await waitFor(() => expect(cardTitles()).toEqual(['Пирог']));
        expect(main().getByText('1 рецепт')).toBeTruthy();
        expect(successToast()).toBe('Успешно удалено');
        expect(service.listGroupEntries).toHaveBeenCalledTimes(2);
    });
    it.each(['', '/edit'])('UI-056 shows «Группа не найдена» instead of the recipe at a missing group\'s recipe path%s', async suffix => {
        service.getGroup.mockResolvedValue(null);
        open(`${groupPagePath}/${borscht.id}${suffix}`);
        expect(await main().findByRole('heading', { level: 1, name: 'Группа не найдена' })).toBeTruthy();
        expect(main().getByRole('link', { name: 'Ко всем группам' }).getAttribute('href')).toBe('/groups');
        await act(async () => {});
        expect(screen.queryByRole('article', { hidden: true })).toBeNull();
        expect(screen.queryByRole('dialog', { name: 'Редактировать блюдо' })).toBeNull();
    });
    it('UI-053 shows the group loading state on a recipe path until the group is read, then the recipe with its name as «Назад»', async () => {
        const read = deferred<RecipeGroupSummary | null>();
        service.getGroup.mockReturnValue(read.promise);
        open(`${groupPagePath}/${borscht.id}`);
        expect(await main().findByText('Загрузка группы…')).toBeTruthy();
        await act(async () => {});
        expect(screen.queryByRole('article', { hidden: true })).toBeNull();
        expect(main().queryByRole('link', { name: 'Группа' })).toBeNull();
        await act(async () => read.resolve(dacha));
        const article = await screen.findByRole('article', { name: 'Борщ' });
        expect(within(article).getByRole('link', { name: 'Дачное' }).getAttribute('href')).toBe(groupPagePath);
    });
    it('UI-057 shows the group load error on a recipe path and «Повторить» then opens the recipe', async () => {
        service.getGroup.mockRejectedValueOnce(new Error('offline'));
        const { user } = open(`${groupPagePath}/${borscht.id}`);
        expect(await main().findByText('Не удалось загрузить группу')).toBeTruthy();
        expect(screen.queryByRole('article', { hidden: true })).toBeNull();
        await user.click(main().getByRole('button', { name: 'Повторить' }));
        expect(await screen.findByRole('article', { name: 'Борщ' })).toBeTruthy();
        expect(service.getGroup).toHaveBeenCalledTimes(2);
    });
    it('keeps «Группы» the current navigation item on a recipe inside the group', async () => {
        open(`${groupPagePath}/${borscht.id}`);
        await screen.findByRole('article', { name: 'Борщ' });
        expect(screen.getAllByRole('link', { name: 'Группы', current: 'page' }).length).toBeGreaterThan(0);
    });
});

// docs/ui-specs/recipe-reactions.md UI-029..UI-033 inside a group: the group page owns the reactions of its list like «Мои
// рецепты», so the card picker and the recipe page inside the group save them and the card shows the change.
describe('reactions on the group page (recipe-reactions UI-029..UI-033, issue #173 with #179)', () => {
    const summary = (counts: Partial<RecipeReactionSummary['counts']>, own: RecipeReactionSummary['own'] = null): RecipeReactionSummary =>
        ({ counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0, ...counts }, own });
    const cardGroup = () => within(main().getByRole('link', { name: 'Борщ' })).getByRole('group', { name: 'Реакции' });
    const cardTrigger = () => main().getByRole('button', { name: 'Действия: Борщ' });

    it('UI-029 UI-030 UI-032 sets a reaction from the card ⋯ picker and shows it on the card, then the server summary', async () => {
        setViewport(1440);
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        service.listGroupEntries.mockResolvedValue(availableGroupEntries([{ ...borscht, reactions: summary({ like: 2 }) }, pie]));
        const { user } = open();
        await title();
        await user.click(cardTrigger());
        await user.click(await screen.findByRole('menuitem', { name: 'Поставить реакцию' }));
        await user.click(within(screen.getByRole('radiogroup', { name: 'Реакция' })).getByRole('radio', { name: 'Люблю' }));
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(borscht.id, 'love');
        expect(within(cardGroup()).getByText('Люблю: 1, ваша реакция')).toBeTruthy();
        await act(async () => save.resolve(summary({ like: 3, love: 1 }, 'love')));
        expect(within(cardGroup()).getByText('Нравится: 3')).toBeTruthy();
    });
    it('UI-030 shows a change made on the recipe page inside the group on its card after «Назад»', async () => {
        setViewport(1440);
        service.setRecipeReaction.mockResolvedValue(summary({ like: 12, love: 1 }, 'love'));
        service.listGroupEntries.mockResolvedValue(availableGroupEntries([{ ...borscht, reactions: summary({ like: 12 }) }, pie]));
        service.getRecipe.mockResolvedValue({ ...borscht, reactions: summary({ like: 12 }) });
        const { user } = open(`${groupPagePath}/${borscht.id}`);
        const article = await screen.findByRole('article', { name: 'Борщ' });
        const chip = within(within(article).getByRole('group', { name: 'Реакции' })).getByRole('button', { name: 'Нравится: 12' });
        expect(chip.getAttribute('aria-pressed')).toBe('false');
        await user.click(recipeActionsTrigger(article));
        await user.click(await screen.findByRole('menuitem', { name: 'Поставить реакцию' }));
        await user.click(within(screen.getByRole('radiogroup', { name: 'Реакция' })).getByRole('radio', { name: 'Люблю' }));
        await waitFor(() => expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(borscht.id, 'love'));
        await user.click(within(article).getByRole('link', { name: 'Дачное' }));
        await waitFor(() => expect(within(cardGroup()).getByText('Люблю: 1, ваша реакция')).toBeTruthy());
    });
    it('UI-033 restores the card summary and shows the reaction error toast when the save fails', async () => {
        setViewport(1440);
        service.setRecipeReaction.mockRejectedValue(new Error('network'));
        service.listGroupEntries.mockResolvedValue(availableGroupEntries([{ ...borscht, reactions: summary({ like: 2 }) }, pie]));
        const { user } = open();
        await title();
        await user.click(cardTrigger());
        await user.click(await screen.findByRole('menuitem', { name: 'Поставить реакцию' }));
        await user.click(within(screen.getByRole('radiogroup', { name: 'Реакция' })).getByRole('radio', { name: 'Люблю' }));
        await waitFor(() => expect(errorToast()).toBe('Не удалось сохранить реакцию'));
        expect(within(cardGroup()).queryByText(/Люблю/)).toBeNull();
        expect(within(cardGroup()).getByText('Нравится: 2')).toBeTruthy();
    });
});

describe('renaming on the group page (groups-page UI-044..UI-050, v2 UI-071)', () => {
    it('UI-041 UI-044 UI-045 enters edit mode from the rename button with the whole name selected', async () => {
        const { user } = open();
        const input = await enterEditMode(user);
        expect(document.activeElement).toBe(input);
        expect(input.value).toBe('Дачное');
        expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Дачное'.length]);
        expect(input.maxLength).toBe(30);
        expect(classes(input)).toEqual(expect.arrayContaining(['lg:w-[480px]', 'h-11', 'lg:h-10']));
        expect(main().queryByRole('heading', { level: 1, name: 'Дачное' })).toBeNull();
        expect(main().queryByRole('button', { name: 'Переименовать группу' })).toBeNull();
        expect(main().queryByRole('button', { name: 'Действия с группой' })).toBeNull();
        expect(cancelButton().querySelector('svg.lucide-x')).not.toBeNull();
        expect(saveButton().querySelector('svg.lucide-check')).not.toBeNull();
        expect(classes(saveButton())).toEqual(expect.arrayContaining(['size-11', 'lg:size-10']));
        expect(backLink()).toBeTruthy();
        expect(main().getByText('2 рецепта')).toBeTruthy();
    });
    it('UI-042 UI-045 enters edit mode from the page menu «Переименовать»', async () => {
        const { user } = open();
        await title();
        await choosePageAction(user, 'Переименовать');
        await waitFor(() => expect(document.activeElement).toBe(field()));
        expect([field().selectionStart, field().selectionEnd]).toEqual([0, 'Дачное'.length]);
    });
    it('UI-019 UI-045 arrives from the folder menu in edit mode once', async () => {
        const { user } = open({ pathname: groupPagePath, state: groupRenameState });
        await waitFor(() => expect(document.activeElement).toBe(field()));
        expect([field().selectionStart, field().selectionEnd]).toEqual([0, 'Дачное'.length]);
        await user.keyboard('{Escape}');
        await user.click(main().getByRole('link', { name: 'Борщ' }));
        await user.click(within(await screen.findByRole('article', { name: 'Борщ' })).getByRole('link', { name: 'Дачное' }));
        expect(await title()).toBeTruthy();
        expect(main().queryByRole('textbox', { name: 'Название группы' })).toBeNull();
    });
    it('UI-046 UI-071 cancels with Esc without a request and focuses the rename button', async () => {
        const { user } = open();
        await enterEditMode(user);
        await user.type(field(), 'Новое');
        await user.keyboard('{Escape}');
        expect(await title()).toBeTruthy();
        expect(document.activeElement).toBe(renameButton());
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('UI-046 UI-071 cancels with ✕ without a request and focuses the rename button', async () => {
        const { user } = open();
        await enterEditMode(user);
        await user.type(field(), 'Новое');
        await user.click(cancelButton());
        expect(await title()).toBeTruthy();
        expect(document.activeElement).toBe(renameButton());
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('UI-047 shows «Введите название» for an empty name and sends nothing', async () => {
        const { user } = open();
        await enterEditMode(user);
        await user.clear(field());
        await user.type(field(), '   ');
        await user.click(saveButton());
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(describedText(field())).toContain('Введите название');
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('UI-047 UI-071 closes without a request when the trimmed name is unchanged and focuses the rename button', async () => {
        const { user } = open();
        await enterEditMode(user);
        await user.type(field(), '  ');
        await user.click(saveButton());
        expect(await title()).toBeTruthy();
        expect(document.activeElement).toBe(renameButton());
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('UI-047 shows the duplicate error returned by the server', async () => {
        service.renameGroup.mockRejectedValue(new MockRecipeGroupNameTakenError('taken'));
        const { user } = open();
        await enterEditMode(user);
        await user.clear(field());
        await user.type(field(), 'Любимые{Enter}');
        await waitFor(() => expect(describedText(field())).toContain('Группа с таким названием уже есть'));
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(errorToast()).toBeNull();
    });
    it('UI-048 disables the field and both buttons and shows a spinner while the rename runs', async () => {
        const pending = deferred<void>();
        service.renameGroup.mockReturnValue(pending.promise);
        const { user } = open();
        await enterEditMode(user);
        await user.clear(field());
        await user.type(field(), 'Дача{Enter}');
        expect(field().disabled).toBe(true);
        expect(saveButton().disabled).toBe(true);
        expect(cancelButton().disabled).toBe(true);
        expect(saveButton().querySelector('svg.animate-spin')).not.toBeNull();
        expect(saveButton().querySelector('svg.lucide-check')).toBeNull();
        await act(async () => pending.resolve());
    });
    it('UI-049 UI-071 saves with Enter, shows the new name without a toast and focuses the rename button', async () => {
        const { user } = open();
        await enterEditMode(user);
        await user.clear(field());
        await user.type(field(), '  Дача  {Enter}');
        expect(await main().findByRole('heading', { level: 1, name: 'Дача' })).toBeTruthy();
        expect(service.renameGroup).toHaveBeenCalledExactlyOnceWith(groupId, 'Дача');
        expect(document.activeElement).toBe(renameButton());
        expect(successToast()).toBeNull();
        expect(errorToast()).toBeNull();
    });
    it.each([['a failure', new Error('offline')], ['a missing group', new MockRecipeGroupNotFoundError('gone')]])(
        'UI-050 UI-064 keeps edit mode with the value and shows the rename error toast after %s', async (_name, error) => {
            service.renameGroup.mockRejectedValue(error);
            const { user } = open();
            await enterEditMode(user);
            await user.clear(field());
            await user.type(field(), 'Дача{Enter}');
            await waitFor(() => expect(errorToast()).toBe('Не удалось переименовать группу. Попробуйте ещё раз.'));
            expect(field().value).toBe('Дача');
            expect(field().disabled).toBe(false);
            expect(field().getAttribute('aria-invalid')).toBeNull();
        });
});

// docs/ui-specs/group-ghost-card.md UI-001 … UI-005, UI-011 … UI-014: unreadable entries («призраки») and other users'
// recipes on the group page, merged by the service in their order; the ghost card itself is covered in groupGhostCard.test.tsx.
describe('ghosts and other users\' recipes on the group page (group-ghost-card UI-001 … UI-014)', () => {
    const ghost = makeGroupGhost({ id: 'recipe-pancakes', title: 'Блины на молоке', categories: [categories[6]] });
    const olgaSalad = makeRecipe({ id: 'recipe-salad', title: 'Салат Ольги', created_by: 'member-2', author_username: 'olga', categories: [categories[2]] });
    const ghostCard = () => main().queryByRole('article', { name: 'Блины на молоке' });
    const removeGhostButton = () => main().getByRole('button', { name: 'Убрать из группы: Блины на молоке' });
    function openWith(entries: Parameters<typeof service.listGroupEntries.mockResolvedValue>[0]) {
        service.listGroupEntries.mockResolvedValue(entries);
        return open();
    }
    async function confirmRemoval(user: User) {
        await user.click(removeGhostButton());
        await user.click(within(screen.getByRole('alertdialog', { name: 'Убрать из группы?' })).getByRole('button', { name: 'Убрать' }));
    }

    it('UI-001 UI-002 UI-014 lists readable recipes of any creator as linked cards and the ghost in the service order', async () => {
        openWith([...availableGroupEntries([borscht, olgaSalad]), ghost, ...availableGroupEntries([pie])]);
        await title();
        expect(cardTitles()).toEqual(['Борщ', 'Салат Ольги', 'Блины на молоке', 'Пирог']);
        expect(main().getByRole('link', { name: 'Салат Ольги' }).getAttribute('href')).toBe(`${groupPagePath}/${olgaSalad.id}`);
        expect(main().getByRole('button', { name: 'В избранное: Салат Ольги' })).toBeTruthy();
        expect(main().getByRole('button', { name: 'Действия: Салат Ольги' })).toBeTruthy();
        const card = ghostCard();
        if (!card) throw new Error('No ghost');
        expect(within(card).getByText('Рецепт удалён или скрыт автором')).toBeTruthy();
        expect(within(card).queryAllByRole('link')).toEqual([]);
    });
    it('UI-003 counts only the readable recipes in the description', async () => {
        openWith([...availableGroupEntries([borscht]), ghost, ...availableGroupEntries([pie])]);
        await title();
        expect(main().getByText('2 рецепта')).toBeTruthy();
    });
    it('recipe-filters-panel UI-018 «Показать N рецептов» counts only the readable recipes, like the header (UI-003, decision 2026-12-30)', async () => {
        openWith([...availableGroupEntries([borscht]), ghost, ...availableGroupEntries([pie])]);
        await title();
        await userEvent.setup().click(filtersButton());
        expect(within(screen.getByRole('dialog', { name: 'Фильтры' })).getByRole('button', { name: 'Показать 2 рецепта' })).toBeTruthy();
    });
    it('UI-004 a group with only ghosts shows «0 рецептов», the toolbar and the ghosts, not the empty state', async () => {
        openWith([ghost]);
        await title();
        expect(main().getByText('0 рецептов')).toBeTruthy();
        expect(categoryFilter()).toBeTruthy();
        expect(ghostCard()).toBeTruthy();
        expect(main().queryByText('В группе пока нет рецептов')).toBeNull();
    });
    it('UI-005 the «Тип блюда» filter matches a ghost by its snapshot dish types; no match shows the no-results state', async () => {
        const { user } = openWith([...availableGroupEntries([borscht]), ghost]);
        await title();
        await chooseCategory(user, 'Выпечка');
        expect(cardTitles()).toEqual(['Блины на молоке']);
        await toggleFilters(user, 'Тип блюда', 'Выпечка', 'Салат');
        // recipe-list-states UI-006 replaces the group page's own no-results text (v2 UI-055).
        expect(main().getByRole('heading', { level: 2, name: 'Ничего не найдено' })).toBeTruthy();
    });
    it('UI-011 «Убрать» removes the ghost at once, keeps the count and shows the success toast after the save', async () => {
        const saving = deferred<void>();
        service.removeUnavailableGroupRecipe.mockReturnValue(saving.promise);
        const { user } = openWith([...availableGroupEntries([borscht]), ghost, ...availableGroupEntries([pie])]);
        await title();
        await confirmRemoval(user);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(ghostCard()).toBeNull();
        expect(cardTitles()).toEqual(['Борщ', 'Пирог']);
        expect(main().getByText('2 рецепта')).toBeTruthy();
        expect(service.removeUnavailableGroupRecipe).toHaveBeenCalledExactlyOnceWith(groupId, ghost.id);
        expect(successToast()).toBeNull();
        await act(async () => saving.resolve());
        expect(successToast()).toBe('Рецепт убран из группы «Дачное»');
        expect(service.listGroupEntries).toHaveBeenCalledTimes(1);
    });
    it('UI-012 a failed save returns the ghost to its place with the error toast and no dialog', async () => {
        const saving = deferred<void>();
        service.removeUnavailableGroupRecipe.mockReturnValue(saving.promise);
        const { user } = openWith([...availableGroupEntries([borscht]), ghost, ...availableGroupEntries([pie])]);
        await title();
        await confirmRemoval(user);
        await act(async () => saving.reject(new Error('offline')));
        expect(cardTitles()).toEqual(['Борщ', 'Блины на молоке', 'Пирог']);
        expect(errorToast()).toBe('Не удалось убрать рецепт из группы. Попробуйте ещё раз.');
        expect(successToast()).toBeNull();
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it('UI-013 focuses the first control of the following card after the removal', async () => {
        service.removeUnavailableGroupRecipe.mockResolvedValue(undefined);
        const { user } = openWith([...availableGroupEntries([borscht]), ghost, ...availableGroupEntries([pie])]);
        await title();
        await confirmRemoval(user);
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('link', { name: 'Пирог' })));
    });
    it('UI-013 focuses the first control of the previous card when the ghost was last', async () => {
        const second = makeGroupGhost({ id: 'recipe-kissel', title: 'Кисель' });
        service.removeUnavailableGroupRecipe.mockResolvedValue(undefined);
        const { user } = openWith([second, ghost]);
        await title();
        await confirmRemoval(user);
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('button', { name: 'Убрать из группы: Кисель' })));
    });
    it('UI-013 UI-004 removing the only entry shows the empty group state with focus on the group h1', async () => {
        service.removeUnavailableGroupRecipe.mockResolvedValue(undefined);
        const { user } = openWith([ghost]);
        await title();
        await confirmRemoval(user);
        expect(await main().findByRole('heading', { level: 2, name: 'В группе пока нет рецептов' })).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(main().getByRole('heading', { level: 1, name: 'Дачное' })));
    });
});

// Spec: docs/ui-specs/recipe-filters-difficulty-time.md (frozen, issue #229) on the group page.
describe('group page difficulty and cooking time filters (issue #229)', () => {
    const quickPie = makeRecipe({ id: 'recipe-pie', title: 'Пирог', categories: [dessert], difficulty: 'easy', cooking_time_minutes: 15 });
    const longBorscht = makeRecipe({ id: 'recipe-borscht', title: 'Борщ', categories: [soup], difficulty: 'hard', cooking_time_minutes: 120 });
    const pancakes = makeGroupGhost({ difficulty: 'easy', cooking_time_minutes: 30 });
    const aspic = makeGroupGhost({ id: 'recipe-aspic', title: 'Холодец', difficulty: 'hard', cooking_time_minutes: null });
    const titles = () => main().queryAllByRole('heading', { level: 2, hidden: true }).map(heading => heading.textContent);
    beforeEach(() => service.listGroupEntries.mockResolvedValue([...availableGroupEntries([longBorscht, quickPie]), pancakes, aspic]));

    it('UI-001 lists «Тип блюда», «Сложность», «Время приготовления», only the first expanded', async () => {
        const { user } = open();
        await title();
        await user.click(filtersButton());
        expect(filterSectionHeaders().map(({ title: name, expanded }) => `${name}:${expanded}`)).toEqual(['Тип блюда:true', 'Сложность:false', 'Время приготовления:false']);
    });
    it('UI-006 UI-007 matches ghosts by snapshot facts, counts only readable recipes and the no-results reset clears every section', async () => {
        const { user } = open();
        await title();
        let dialog = await tickFilters(user, 'Сложность', 'Легко');
        expect(titles()).toEqual(['Пирог', 'Блины на молоке']);
        expect(within(dialog).getByRole('button', { name: 'Показать 1 рецепт' })).toBeTruthy();
        dialog = await tickFilters(user, 'Время приготовления', '15–30 мин');
        expect(titles()).toEqual(['Блины на молоке']);
        expect(within(dialog).getByRole('button', { name: 'Показать 0 рецептов' })).toBeTruthy();
        await tickFilters(user, 'Сложность', 'Сложно');
        await toggleFilters(user, 'Время приготовления', 'До 15 мин');
        expect(titles()).toEqual(['Пирог', 'Блины на молоке']);
        expect(filterChipLabels()).toEqual(['Легко', 'Сложно', 'До 15 мин', '15–30 мин']);
        await chooseCategory(user, 'Суп');
        expect(titles()).toEqual(['Ничего не найдено']);
        await user.click(main().getByRole('button', { name: 'Сбросить фильтры' }));
        expect(titles()).toEqual(['Борщ', 'Пирог', 'Блины на молоке', 'Холодец']);
        expect(filtersButton().getAttribute('aria-label')).toBeNull();
    });
    it('UI-008 keeps the selection only while the page is open', async () => {
        const first = open();
        await title();
        await toggleFilters(first.user, 'Сложность', 'Сложно');
        expect(titles()).toEqual(['Борщ', 'Холодец']);
        expect(Object.keys(localStorage).filter(key => /difficulty|time/.test(key))).toEqual([]);
        first.unmount();
        open();
        await title();
        expect(titles()).toEqual(['Борщ', 'Пирог', 'Блины на молоке', 'Холодец']);
    });
});
