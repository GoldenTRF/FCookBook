import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { getThumbUrl } from '../src/services/recipe-images';
import type { RecipeReactionSummary } from '../src/types/recipes';
import { categories, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { recipeActionsLabel } from './recipeActions';
import { setViewport } from './viewport';

// docs/ui-specs/recipe-reactions.md UI-016..UI-029: the «Поставить реакцию» menu item, the picker popover (from 1024px)
// and bottom sheet (below 1024px), and choosing in it, through the real routes with the recipe service as the mocked
// boundary. jsdom has no layout or computed theme: position, sizes and colours are attribute and class contracts.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), setRecipeReaction: vi.fn()
} }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const summary = (counts: Partial<RecipeReactionSummary['counts']>, own: RecipeReactionSummary['own'] = null): RecipeReactionSummary =>
    ({ counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0, ...counts }, own });
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const follows = (first: Node, second: Node) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const as = (id: string, role: 'member' | 'admin' = 'member') => memberAuth({ profile: makeProfile({ id, role }), isAdmin: role === 'admin' });
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const reactName = 'Поставить реакцию';
const optionNames = ['Нравится', 'Не нравится', 'Люблю', 'Жуть', 'Звезда'];
// The open menu and picker are modal: the page, ⋯ included, is aria-hidden meanwhile.
const pageTrigger = () => screen.getByRole('button', { name: recipeActionsLabel, hidden: true });
const menuItems = async () => within(await screen.findByRole('menu')).getAllByRole('menuitem');
const picker = () => screen.getByRole('radiogroup', { name: 'Реакция' });
const radio = (name: string) => within(picker()).getByRole('radio', { name });
const checked = () => within(picker()).getAllByRole('radio').filter(option => option.getAttribute('aria-checked') === 'true')
    .map(option => option.getAttribute('aria-label') ?? option.textContent);
const sectionBar = () => document.querySelector('nav[aria-label="Разделы рецепта"]');

/** Opens the page of a published recipe of another user with the given summary at the given viewport width. */
async function openPage(reactions: RecipeReactionSummary, width = 1440, overrides: Parameters<typeof makeRecipe>[0] = {}) {
    setViewport(width);
    service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'other', reactions, ...overrides }));
    open(`/recipes/${recipeId}`);
    return screen.findByRole('article', { name: 'Пирог' });
}
async function openPicker(user: User, trigger = pageTrigger) {
    await user.click(trigger());
    await user.click(await screen.findByRole('menuitem', { name: reactName }));
    return picker();
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([makeRecipe({ created_by: 'other' })]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    vi.mocked(getThumbUrl).mockResolvedValue(null);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

// recipe-action-menu UI-004 and UI-015 supersede the card item lists of UI-018 and the own-only ⋯ of UI-017.
describe('card menu item (UI-016, recipe-action-menu UI-004, UI-015)', () => {
    const cardTrigger = () => screen.getByRole('button', { name: 'Действия: Пирог', hidden: true });
    async function openCardMenu(published: boolean) {
        service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ is_published: published })]);
        open('/my-recipes');
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Действия: Пирог' }));
        return menuItems();
    }
    it('UI-016 recipe-action-menu UI-004 lists «Поставить реакцию» first in an own published card menu, enabled, with an aria-hidden icon', async () => {
        const items = await openCardMenu(true);
        expect(items.map(item => item.textContent)).toEqual([reactName, 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить']);
        expect(items[0].hasAttribute('data-disabled')).toBe(false);
        expect(items[0].querySelector('svg.lucide-smile-plus')?.getAttribute('aria-hidden')).toBe('true');
        expect(cardTrigger()).toBeTruthy();
    });
    it('recipe-action-menu UI-004 has «Опубликовать» in an own unpublished card menu', async () => {
        const items = await openCardMenu(false);
        expect(items.map(item => item.textContent)).toEqual([reactName, 'Поделиться', 'Изменить', 'Группы…', 'Опубликовать', 'Удалить']);
    });
    it('recipe-action-menu UI-015 gives another user\'s card ⋯ with «Поставить реакцию» enabled', async () => {
        // The All Recipes fixture is created by 'other'; the default profile is another user.
        open('/recipes');
        await screen.findByRole('link', { name: 'Пирог' });
        await userEvent.setup().click(cardTrigger());
        const items = await menuItems();
        expect(items.map(item => item.textContent)).toEqual([reactName, 'Поделиться', 'Группы…']);
        expect(items[0].hasAttribute('data-disabled')).toBe(false);
    });
});

describe('page menu item (UI-016, UI-017, UI-019)', () => {
    async function openPageMenu(auth: ReturnType<typeof as>, published: boolean) {
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'member-1', is_published: published }));
        open(`/recipes/${recipeId}`, auth);
        await screen.findByRole('article', { name: 'Пирог' });
        await userEvent.setup().click(pageTrigger());
        return menuItems();
    }
    // recipe-action-menu UI-003, UI-007 supersede UI-017, UI-019: «Поставить реакцию» first, then «Поделиться» and «Группы…».
    it('recipe-action-menu UI-003 UI-007 lists «Поставить реакцию», «Поделиться», «Группы…» for another user', async () => {
        const items = await openPageMenu(as('other'), true);
        expect(items.map(item => item.textContent)).toEqual([reactName, 'Поделиться', 'Группы…']);
        expect(items[0].hasAttribute('data-disabled')).toBe(false);
        expect(items[0].querySelector('svg.lucide-smile-plus')?.getAttribute('aria-hidden')).toBe('true');
    });
    it.each([['creator', as('member-1'), 'Рецепт скрыт — ссылка откроется только у вас'],
        ['approved administrator', as('other', 'admin'), 'Рецепт скрыт — ссылка откроется только у автора и администраторов']] as const)(
        'recipe-action-menu UI-004 UI-006 puts the hint between «Поделиться» and «Изменить» on an unpublished recipe for the %s', async (_label, auth, text) => {
            const items = await openPageMenu(auth, false);
            expect(items.map(item => item.textContent)).toEqual([reactName, 'Поделиться', 'Изменить', 'Группы…', 'Опубликовать', 'Удалить']);
            const hint = within(screen.getByRole('menu')).getByText(text);
            expect(follows(items[1], hint) && follows(hint, items[2])).toBe(true);
            const separator = within(screen.getByRole('menu')).getByRole('separator');
            expect(follows(items[4], separator) && follows(separator, items[5])).toBe(true);
        });
    it('recipe-action-menu UI-004 lists «Скрыть» for the creator of a published recipe', async () => {
        const items = await openPageMenu(as('member-1'), true);
        expect(items.map(item => item.textContent)).toEqual([reactName, 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить']);
    });
});

describe('picker popover from 1024px (UI-020..UI-025)', () => {
    it('UI-020 UI-022 opens a «Реакция» radiogroup popover and no dialog at 1440px', async () => {
        const user = userEvent.setup();
        await openPage(summary({ like: 2 }));
        const group = await openPicker(user);
        expect(screen.queryByRole('menu')).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(within(group).getAllByRole('radio').map(option => option.getAttribute('aria-label'))).toEqual(optionNames);
        expect(classes(group)).toEqual(expect.arrayContaining(['bg-popover', 'p-1', 'gap-0.5', 'rounded-(--radius-control)', 'shadow-(--shadow-menu)']));
        expect(screen.queryByRole('heading', { name: 'Реакция' })).toBeNull();
    });
    it('UI-020 opens the popover from the keyboard', async () => {
        const user = userEvent.setup();
        await openPage(summary({}));
        pageTrigger().focus();
        await user.keyboard('{Enter}');
        await screen.findByRole('menu');
        await user.keyboard('{Enter}');
        expect(picker()).toBeTruthy();
    });
    it('UI-021 opens below ⋯ with right edges aligned, 4px apart, as the ⋯ menu', async () => {
        const user = userEvent.setup();
        await openPage(summary({}));
        const group = await openPicker(user);
        expect(group.getAttribute('data-side')).toBe('bottom');
        expect(group.getAttribute('data-align')).toBe('end');
    });
    it('UI-023 UI-005 draws 40px options, the own one filled with the --primary bar, emoji hidden from assistive technology', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }, 'love'));
        await openPicker(user);
        const love = radio('Люблю');
        const like = radio('Нравится');
        expect(classes(love)).toEqual(expect.arrayContaining(['size-10', 'rounded-(--radius-control)', 'bg-sidebar-active-item']));
        expect(love.querySelector('[data-slot="reaction-own-bar"]')).not.toBeNull();
        expect(classes(like)).toEqual(expect.arrayContaining(['hover:bg-accent', 'active:bg-accent-pressed']));
        expect(classes(like)).not.toContain('bg-sidebar-active-item');
        expect(like.querySelector('[data-slot="reaction-own-bar"]')).toBeNull();
        expect(classes(like)).toEqual(expect.arrayContaining(['focus-visible:outline-2', 'focus-visible:outline-solid', 'focus-visible:outline-ring']));
        expect(within(like).getByText('👍').getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-024 focuses the own option and marks only it checked', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }, 'love'));
        await openPicker(user);
        expect(document.activeElement).toBe(radio('Люблю'));
        expect(checked()).toEqual(['Люблю']);
        expect(within(picker()).getAllByRole('radio').filter(option => option.tabIndex === 0)).toEqual([radio('Люблю')]);
    });
    it('UI-024 focuses 👍 without an own reaction', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }));
        await openPicker(user);
        expect(document.activeElement).toBe(radio('Нравится'));
        expect(checked()).toEqual([]);
    });
    it('UI-024 moves focus with the arrows, wrapping at both ends, without choosing', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }, 'love'));
        await openPicker(user);
        await user.keyboard('{ArrowRight}');
        expect(document.activeElement).toBe(radio('Жуть'));
        expect(checked()).toEqual(['Люблю']);
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(radio('Звезда'));
        await user.keyboard('{ArrowRight}');
        expect(document.activeElement).toBe(radio('Нравится'));
        await user.keyboard('{ArrowLeft}');
        expect(document.activeElement).toBe(radio('Звезда'));
        await user.keyboard('{ArrowUp}');
        expect(document.activeElement).toBe(radio('Жуть'));
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-025 Escape closes without a request and returns focus to ⋯', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }, 'love'));
        await openPicker(user);
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(document.activeElement).toBe(pageTrigger());
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-025 a click outside closes without a request and returns focus to ⋯', async () => {
        const user = userEvent.setup({ pointerEventsCheck: 0 });
        await openPage(summary({ love: 3 }, 'love'));
        await openPicker(user);
        await user.click(document.body);
        await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull());
        expect(document.activeElement).toBe(pageTrigger());
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-025 Tab out of the popover closes it without a request', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }, 'love'));
        await openPicker(user);
        await user.tab();
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-025 hides the recipe page bottom bar while the popover is open', async () => {
        const user = userEvent.setup();
        await openPage(summary({}), 1100);
        expect(sectionBar()).not.toBeNull();
        await openPicker(user);
        await waitFor(() => expect(sectionBar()).toBeNull());
        await user.keyboard('{Escape}');
        await waitFor(() => expect(sectionBar()).not.toBeNull());
    });
});

describe('picker bottom sheet below 1024px (UI-020, UI-026..UI-028)', () => {
    it.each([834, 375])('UI-020 UI-026 UI-028 opens a «Реакция» dialog with the recipe title, five radios and «Отмена» at %ipx', async width => {
        const user = userEvent.setup();
        await openPage(summary({ like: 2 }), width);
        await openPicker(user);
        const dialog = screen.getByRole('dialog', { name: 'Реакция' });
        expect(within(dialog).getByRole('heading', { name: 'Реакция' })).toBeTruthy();
        expect(dialog.getAttribute('aria-describedby')).toBeTruthy();
        expect(document.getElementById(dialog.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Пирог');
        expect(within(dialog).getAllByRole('radio').map(option => option.getAttribute('aria-label'))).toEqual(optionNames);
        expect(within(dialog).getByRole('radiogroup', { name: 'Реакция' })).toBeTruthy();
        const cancel = within(dialog).getByRole('button', { name: 'Отмена' });
        expect(classes(cancel)).toEqual(expect.arrayContaining(['h-11', 'w-full', 'bg-card', 'border-input', 'rounded-(--radius-control)']));
        expect(screen.queryByRole('menu')).toBeNull();
    });
    it('UI-026 is a bottom sheet with a 14px top radius, the up shadow, a hidden handle and the --overlay scrim', async () => {
        const user = userEvent.setup();
        await openPage(summary({}), 375);
        await openPicker(user);
        const dialog = screen.getByRole('dialog', { name: 'Реакция' });
        expect(dialog.getAttribute('data-side')).toBe('bottom');
        expect(classes(dialog)).toEqual(expect.arrayContaining(['bg-popover', 'rounded-t-[14px]', 'shadow-(--shadow-bar-up)', 'pt-2']));
        expect(dialog.querySelector('[data-slot="reaction-sheet-handle"]')?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(document.querySelector('[data-slot="sheet-overlay"]'))).toContain('bg-overlay');
        expect(within(dialog).queryByRole('button', { name: 'Закрыть' })).toBeNull();
    });
    it('UI-027 shares the row equally with 80px options, captions and the own caption in bold with the bar', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }, 'love'), 375);
        await openPicker(user);
        const love = radio('Люблю');
        const like = radio('Нравится');
        for (const option of [love, like]) expect(classes(option)).toEqual(expect.arrayContaining(['flex-1', 'basis-0', 'h-20', 'flex-col']));
        expect(classes(within(love).getByText('Люблю'))).toContain('font-semibold');
        expect(classes(within(like).getByText('Нравится'))).toContain('text-muted-foreground');
        expect(classes(love)).toContain('bg-sidebar-active-item');
        expect(love.querySelector('[data-slot="reaction-own-bar"]')).not.toBeNull();
        expect(like.querySelector('[data-slot="reaction-own-bar"]')).toBeNull();
        expect(within(like).getByText('👍').getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-028 focuses 👍 without an own reaction; Tab moves to «Отмена»; «Отмена» closes without a request, focus on ⋯', async () => {
        const user = userEvent.setup();
        await openPage(summary({ love: 3 }), 375);
        await openPicker(user);
        expect(document.activeElement).toBe(radio('Нравится'));
        await user.tab();
        const cancel = screen.getByRole('button', { name: 'Отмена' });
        expect(document.activeElement).toBe(cancel);
        await user.click(cancel);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(pageTrigger());
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-028 focuses the own option and moves with the arrows without choosing', async () => {
        const user = userEvent.setup();
        await openPage(summary({ star: 1 }, 'star'), 834);
        await openPicker(user);
        expect(document.activeElement).toBe(radio('Звезда'));
        await user.keyboard('{ArrowRight}');
        expect(document.activeElement).toBe(radio('Нравится'));
        expect(checked()).toEqual(['Звезда']);
    });
    it('UI-028 Escape closes without a request, focus on ⋯', async () => {
        const user = userEvent.setup();
        await openPage(summary({}), 375);
        await openPicker(user);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(pageTrigger());
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-028 a tap on the overlay closes without a request, focus on ⋯', async () => {
        const user = userEvent.setup();
        await openPage(summary({}), 375);
        await openPicker(user);
        const overlay = document.querySelector('[data-slot="sheet-overlay"]');
        await user.click(overlay as Element);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(pageTrigger());
        expect(service.setRecipeReaction).not.toHaveBeenCalled();
    });
    it('UI-026 hides the recipe page bottom bar while the sheet is open', async () => {
        const user = userEvent.setup();
        await openPage(summary({}), 375);
        expect(sectionBar()).not.toBeNull();
        await openPicker(user);
        await waitFor(() => expect(sectionBar()).toBeNull());
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(sectionBar()).not.toBeNull());
    });
});

describe('choosing in the picker (UI-029, UI-031)', () => {
    const chipNames = () => within(screen.getByRole('group', { name: 'Реакции' })).getAllByRole('button').map(button => button.getAttribute('aria-label'));

    it('UI-029 UI-030 clicking another option replaces the own reaction, closes the picker and focuses ⋯', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockResolvedValue(summary({ like: 13, love: 2 }, 'like'));
        await openPage(summary({ like: 12, love: 3 }, 'love'));
        await openPicker(user);
        await user.click(radio('Нравится'));
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, 'like');
        expect(chipNames()).toEqual(['Нравится: 13', 'Люблю: 2']);
        await waitFor(() => expect(document.activeElement).toBe(pageTrigger()));
        expect(screen.queryByRole('button', { name: 'Убрать реакцию' })).toBeNull();
    });
    it('UI-029 Enter on the own option removes it', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockResolvedValue(summary({ like: 12, love: 2 }));
        await openPage(summary({ like: 12, love: 3 }, 'love'));
        await openPicker(user);
        await user.keyboard('{Enter}');
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, null);
        expect(chipNames()).toEqual(['Нравится: 12', 'Люблю: 2']);
    });
    it('UI-029 Space sets a reaction without an own one, in the sheet', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockResolvedValue(summary({ skull: 1 }, 'skull'));
        await openPage(summary({}), 375);
        await openPicker(user);
        await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
        expect(document.activeElement).toBe(radio('Жуть'));
        await user.keyboard(' ');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, 'skull');
        expect(chipNames()).toEqual(['Жуть: 1']);
        expect(document.activeElement).toBe(pageTrigger());
    });
    it('UI-031 still opens the picker while a save is pending, shows the pending choice and ignores a choice', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        await openPage(summary({ like: 12, love: 3 }, 'love'));
        await openPicker(user);
        await user.click(radio('Нравится'));
        await waitFor(() => expect(document.activeElement).toBe(pageTrigger()));
        await openPicker(user);
        expect(checked()).toEqual(['Нравится']);
        await user.click(radio('Звезда'));
        expect(service.setRecipeReaction).toHaveBeenCalledTimes(1);
        expect(chipNames()).toEqual(['Нравится: 13', 'Люблю: 2']);
        await act(async () => save.resolve(summary({ like: 13, love: 2 }, 'like')));
    });
});

describe('the card picker (UI-018, UI-029, UI-030)', () => {
    const cardTrigger = () => screen.getByRole('button', { name: 'Действия: Пирог', hidden: true });
    const cardGroup = () => within(screen.getByRole('link', { name: 'Пирог' })).getByRole('group', { name: 'Реакции' });

    it('UI-029 UI-030 sets a reaction from the own card and shows it on the card at once', async () => {
        const user = userEvent.setup();
        setViewport(1440);
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ reactions: summary({ like: 2 }) })]);
        open('/my-recipes');
        await screen.findByRole('button', { name: 'Действия: Пирог' });
        await openPicker(user, cardTrigger);
        expect(document.activeElement).toBe(radio('Нравится'));
        await user.click(radio('Люблю'));
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, 'love');
        expect(within(cardGroup()).getByText('Люблю: 1, ваша реакция')).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(cardTrigger()));
        await act(async () => save.resolve(summary({ like: 2, love: 1 }, 'love')));
        expect(within(cardGroup()).getByText('Нравится: 2')).toBeTruthy();
    });
    it('UI-029 removes the own reaction from the card in the sheet', async () => {
        const user = userEvent.setup();
        setViewport(375);
        service.setRecipeReaction.mockResolvedValue(summary({ like: 2 }));
        service.listRecipesByCreator.mockResolvedValue([makeMyRecipe({ reactions: summary({ like: 2, star: 1 }, 'star') })]);
        open('/my-recipes');
        await screen.findByRole('button', { name: 'Действия: Пирог' });
        await openPicker(user, cardTrigger);
        expect(screen.getByRole('dialog', { name: 'Реакция' })).toBeTruthy();
        await user.click(radio('Звезда'));
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, null);
        expect(within(cardGroup()).queryByText(/Звезда/)).toBeNull();
    });
});
