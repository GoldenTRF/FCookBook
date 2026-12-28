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

// docs/ui-specs/recipe-reactions.md: the recipe page row (UI-004, UI-007, UI-009, UI-013..UI-015, UI-036) and choosing,
// saving and failure (UI-030..UI-033) through the real routes, with the recipe service as the mocked boundary. jsdom has
// no layout or computed theme: sizes, colours, hover and wrapping are class contracts; pixels need a browser check.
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

const summary = (counts: Partial<RecipeReactionSummary['counts']>, own: RecipeReactionSummary['own'] = null): RecipeReactionSummary =>
    ({ counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0, ...counts }, own });
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const follows = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const page = () => screen.findByRole('article', { name: 'Пирог' });
const group = () => screen.getByRole('group', { name: 'Реакции' });
const chipButton = (name: string) => within(group()).getByRole('button', { name });
const chipNames = () => within(group()).getAllByRole('button').map(button => button.getAttribute('aria-label'));
const pressed = (name: string) => chipButton(name).getAttribute('aria-pressed');
const menuTrigger = () => screen.getByRole('button', { name: recipeActionsLabel });
const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
/** Opens the recipe page of a published recipe of another user with the given summary. */
async function openPage(reactions: RecipeReactionSummary, overrides: Parameters<typeof makeRecipe>[0] = {}) {
    service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'other', reactions, ...overrides }));
    open(`/recipes/${recipeId}`);
    return page();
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

describe('page reactions row (UI-004, UI-007, UI-009, UI-013, UI-014, UI-036)', () => {
    it('UI-001 UI-002 UI-014 renders one toggle chip per reaction above 0 in order, the own one pressed', async () => {
        await openPage(summary({ like: 12, love: 3, star: 1 }, 'love'));
        expect(chipNames()).toEqual(['Нравится: 12', 'Люблю: 3', 'Звезда: 1']);
        expect(pressed('Люблю: 3')).toBe('true');
        expect(pressed('Нравится: 12')).toBe('false');
        expect(pressed('Звезда: 1')).toBe('false');
    });
    it('UI-003 UI-014 names a chip by the exact number and shows the short count', async () => {
        await openPage(summary({ like: 1250 }));
        expect(within(chipButton('Нравится: 1250')).getByText('1.2K')).toBeTruthy();
    });
    it('UI-002 UI-013 renders no group and keeps the facts → author row gap without reactions', async () => {
        await openPage(summary({}));
        expect(screen.queryByRole('group', { name: 'Реакции' })).toBeNull();
        const facts = slot('recipe-facts');
        expect(classes(slot('recipe-author-row')?.parentElement)).toContain('mt-4');
        expect(facts?.parentElement?.nextElementSibling).toBe(slot('recipe-author-row')?.parentElement);
    });
    it('UI-013 places the row 16px after the facts line and 16px before the author row, centred and wrapping', async () => {
        await openPage(summary({ like: 2, skull: 1 }));
        const row = group();
        const facts = slot('recipe-facts');
        const author = slot('recipe-author-row');
        if (!facts || !author) throw new Error('The page header is missing');
        expect(follows(facts, row) && follows(row, author)).toBe(true);
        expect(classes(row.parentElement)).toContain('mt-4');
        expect(classes(author.parentElement)).toContain('mt-4');
        expect(classes(row)).toEqual(expect.arrayContaining(['flex', 'flex-wrap', 'justify-center', 'gap-x-1.5', 'gap-y-3', 'lg:gap-y-1.5']));
    });
    it('UI-007 UI-013 makes Touch chips below 1024px with a 44px hit area and Compact chips from 1024px', async () => {
        await openPage(summary({ like: 2 }));
        expect(classes(chipButton('Нравится: 2'))).toEqual(expect.arrayContaining(['h-8', 'px-2.5', 'py-1.5', 'relative',
            'before:absolute', 'before:-inset-y-1.5', 'before:inset-x-0', 'lg:h-7', 'lg:px-2', 'lg:py-1', 'lg:before:hidden', 'shrink-0']));
    });
    it('UI-008 UI-009 gives page chips their hover, pressed and keyboard-only focus states', async () => {
        await openPage(summary({ like: 2, love: 1 }, 'love'));
        const other = chipButton('Нравится: 2');
        expect(classes(other)).toEqual(expect.arrayContaining(['bg-muted', 'hover:bg-secondary', 'active:bg-accent-pressed',
            'outline-none', 'focus-visible:outline-2', 'focus-visible:outline-solid', 'focus-visible:outline-offset-2', 'focus-visible:outline-ring']));
        expect(classes(within(other).getByText('2'))).toContain('group-active/chip:text-foreground');
        const own = chipButton('Люблю: 1');
        expect(classes(own)).toEqual(expect.arrayContaining(['bg-sidebar-active-item',
            'hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--sidebar-active-item))]',
            'active:bg-[color-mix(in_srgb,var(--primary)_16%,var(--sidebar-active-item))]', 'focus-visible:outline-ring']));
        expect(own.querySelector('svg.lucide-check')?.getAttribute('aria-hidden')).toBe('true');
        for (const emoji of within(group()).getAllByText(/👍|❤️/)) expect(emoji.getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-004 shows the summary of an unpublished recipe to its creator next to the «Скрыт» badge', async () => {
        service.getRecipe.mockResolvedValue(makeMyRecipe({ is_published: false, reactions: summary({ love: 1 }, 'love') }));
        open(`/my-recipes/${recipeId}`);
        await page();
        expect(pressed('Люблю: 1')).toBe('true');
        expect(within(slot('recipe-author-row') as HTMLElement).getByText('Скрыт')).toBeTruthy();
    });
    it('UI-036 tabs from the focused h1 through the chips in row order, then ♥ and ⋯; Shift+Tab reaches the back link', async () => {
        const user = userEvent.setup();
        const article = await openPage(summary({ like: 2, love: 1 }));
        const heading = screen.getByRole('heading', { level: 1, name: 'Пирог' });
        await waitFor(() => expect(document.activeElement).toBe(heading));
        const name = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim();
        const names: (string | undefined)[] = [];
        for (let press = 0; press < 4; press++) { await user.tab(); names.push(name()); }
        expect(names).toEqual(['Нравится: 2', 'Люблю: 1', 'Добавить в избранное', recipeActionsLabel]);
        act(() => heading.focus());
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(within(article).getByRole('link', { name: 'Все рецепты' }));
    });
});

describe('choosing on the page, saving and failure (UI-015, UI-030..UI-033)', () => {
    it('UI-015 UI-030 UI-031 UI-032 sets a reaction optimistically, marks it saving, then shows the server summary', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        await openPage(summary({ like: 12, love: 3 }));
        await user.click(chipButton('Люблю: 3'));
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, 'love');
        const own = chipButton('Люблю: 4');
        expect(own.getAttribute('aria-pressed')).toBe('true');
        expect(own.getAttribute('aria-busy')).toBe('true');
        expect(own.querySelector('svg.lucide-loader-circle')).toBeTruthy();
        expect(own.querySelector('svg.lucide-check')).toBeNull();
        expect(document.activeElement).toBe(own);
        // The server also counts a like given meanwhile: its summary wins over the optimistic one.
        await act(async () => save.resolve(summary({ like: 13, love: 4 }, 'love')));
        expect(chipNames()).toEqual(['Нравится: 13', 'Люблю: 4']);
        expect(chipButton('Люблю: 4').querySelector('svg.lucide-check')).toBeTruthy();
        expect(document.querySelector('[aria-busy="true"]')).toBeNull();
        expect(screen.queryAllByRole('status').map(region => region.textContent)).not.toContain(expect.stringContaining('реакц'));
        expect(document.activeElement).toBe(chipButton('Люблю: 4'));
    });
    it('UI-015 UI-030 replaces the own reaction: old −1, new +1 and pressed, focus stays; the server summary is applied', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        await openPage(summary({ like: 12, love: 3 }, 'love'));
        await user.click(chipButton('Нравится: 12'));
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, 'like');
        expect(pressed('Нравится: 13')).toBe('true');
        expect(pressed('Люблю: 2')).toBe('false');
        expect(document.activeElement).toBe(chipButton('Нравится: 13'));
        await act(async () => save.resolve(summary({ like: 13, love: 2, skull: 1 }, 'like')));
        expect(chipNames()).toEqual(['Нравится: 13', 'Люблю: 2', 'Жуть: 1']);
        expect(document.activeElement).toBe(chipButton('Нравится: 13'));
    });
    it('UI-015 UI-031 removes the own reaction by its chip: the vanished chip moves focus to ⋯ and the group is busy', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        await openPage(summary({ like: 2, star: 1 }, 'star'));
        await user.click(chipButton('Звезда: 1'));
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, null);
        expect(chipNames()).toEqual(['Нравится: 2']);
        expect(group().getAttribute('aria-busy')).toBe('true');
        expect(document.activeElement).toBe(menuTrigger());
        await act(async () => save.resolve(summary({ like: 5 })));
        expect(chipNames()).toEqual(['Нравится: 5']);
        expect(group().hasAttribute('aria-busy')).toBe(false);
    });
    it('UI-015 removes the own reaction with Enter and keeps focus on a chip that stays', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockResolvedValue(summary({ like: 2 }));
        await openPage(summary({ like: 3 }, 'like'));
        act(() => chipButton('Нравится: 3').focus());
        await user.keyboard('{Enter}');
        expect(service.setRecipeReaction).toHaveBeenCalledExactlyOnceWith(recipeId, null);
        await waitFor(() => expect(pressed('Нравится: 2')).toBe('false'));
        expect(document.activeElement).toBe(chipButton('Нравится: 2'));
    });
    it('UI-030 UI-002 removes the whole row when the last count reaches 0', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockReturnValue(new Promise(() => undefined));
        await openPage(summary({ star: 1 }, 'star'));
        await user.click(chipButton('Звезда: 1'));
        expect(screen.queryByRole('group', { name: 'Реакции' })).toBeNull();
        expect(document.activeElement).toBe(menuTrigger());
    });
    it('UI-031 ignores further choices while saving: no second request, no disabled look', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockReturnValue(new Promise(() => undefined));
        await openPage(summary({ like: 12, love: 3 }, 'love'));
        await user.click(chipButton('Нравится: 12'));
        await user.click(chipButton('Люблю: 2'));
        await user.keyboard(' ');
        expect(service.setRecipeReaction).toHaveBeenCalledTimes(1);
        expect(chipNames()).toEqual(['Нравится: 13', 'Люблю: 2']);
        expect(pressed('Нравится: 13')).toBe('true');
        expect(chipButton('Нравится: 13').getAttribute('aria-busy')).toBe('true');
        for (const button of within(group()).getAllByRole('button')) {
            expect(button.hasAttribute('disabled')).toBe(false);
            expect(button.hasAttribute('aria-disabled')).toBe(false);
            expect(classes(button).filter(name => name.startsWith('opacity-'))).toEqual([]);
        }
    });
    it('UI-033 restores the summary on failure and shows the error toast; choosing again retries', async () => {
        const user = userEvent.setup();
        service.setRecipeReaction.mockRejectedValueOnce(new Error('network'));
        await openPage(summary({ like: 12, love: 3 }, 'love'));
        await user.click(chipButton('Нравится: 12'));
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toContain('Не удалось сохранить реакцию');
        // toasts.md UI-005, UI-006: the close button is the toast's only control.
        expect(within(alert).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Закрыть уведомление']);
        expect(alert.closest('[data-slot="error-toast"]') ?? alert.getAttribute('data-slot')).toBeTruthy();
        expect(chipNames()).toEqual(['Нравится: 12', 'Люблю: 3']);
        expect(pressed('Люблю: 3')).toBe('true');
        expect(chipButton('Люблю: 3').querySelector('svg.lucide-check')).toBeTruthy();
        expect(document.querySelector('[aria-busy="true"]')).toBeNull();
        service.setRecipeReaction.mockResolvedValueOnce(summary({ like: 13, love: 2 }, 'like'));
        await user.click(chipButton('Нравится: 12'));
        expect(service.setRecipeReaction).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(pressed('Нравится: 13')).toBe('true'));
    });
});

describe('the card follows page changes (UI-030, data flow)', () => {
    const backToList = async (user: ReturnType<typeof userEvent.setup>, article: HTMLElement) =>
        user.click(within(article).getByRole('link', { name: 'Все рецепты' }));
    const cardGroup = () => within(screen.getByRole('link', { name: 'Пирог' })).getByRole('group', { name: 'Реакции' });

    it('shows the saved page change on the card after going back', async () => {
        const user = userEvent.setup();
        service.listRecipes.mockResolvedValue([makeRecipe({ created_by: 'other', reactions: summary({ like: 12 }) })]);
        service.setRecipeReaction.mockResolvedValue(summary({ like: 12, love: 1 }, 'love'));
        const article = await openPage(summary({ like: 12, love: 0 }));
        await user.click(chipButton('Нравится: 12'));
        await waitFor(() => expect(service.setRecipeReaction).toHaveBeenCalledOnce());
        service.setRecipeReaction.mockClear();
        await backToList(user, article);
        await waitFor(() => expect(within(cardGroup()).getByText('Люблю: 1, ваша реакция')).toBeTruthy());
        expect(within(cardGroup()).getByText('Нравится: 12')).toBeTruthy();
    });
    it('ADR 0022 shows a list re-read that arrives after the save settled instead of the saved summary', async () => {
        const user = userEvent.setup();
        service.listRecipes.mockResolvedValueOnce([makeRecipe({ reactions: summary({ like: 12 }) })])
            .mockResolvedValue([makeRecipe({ reactions: summary({ like: 30, star: 2 }, 'star') })]);
        service.getRecipe.mockResolvedValue(makeRecipe({ reactions: summary({ like: 12 }) }));
        service.setRecipeReaction.mockResolvedValue(summary({ like: 12, love: 1 }, 'love'));
        service.setRecipePublished.mockResolvedValue(false);
        open(`/recipes/${recipeId}`);
        const article = await page();
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(1));
        await user.click(chipButton('Нравится: 12'));
        await waitFor(() => expect(pressed('Нравится: 12')).toBe('false'));
        await waitFor(() => expect(chipNames()).toEqual(['Нравится: 12', 'Люблю: 1']));
        // A page publication change re-reads the list (ADR 0016), after the reaction save settled.
        await user.click(menuTrigger());
        await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Скрыть' }));
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(2));
        await backToList(user, article);
        await waitFor(() => expect(within(cardGroup()).getByText('Звезда: 2, ваша реакция')).toBeTruthy());
        expect(within(cardGroup()).getByText('Нравится: 30')).toBeTruthy();
        expect(within(cardGroup()).queryByText(/Люблю/)).toBeNull();
    });
    it('ADR 0022 shows a fresh recipe read after reopening the page instead of the saved summary', async () => {
        const user = userEvent.setup();
        service.listRecipes.mockResolvedValue([makeRecipe({ created_by: 'other', reactions: summary({ like: 12 }) })]);
        service.setRecipeReaction.mockResolvedValue(summary({ like: 12, love: 1 }, 'love'));
        const article = await openPage(summary({ like: 12 }));
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(1));
        await user.click(chipButton('Нравится: 12'));
        await waitFor(() => expect(chipNames()).toEqual(['Нравится: 12', 'Люблю: 1']));
        await backToList(user, article);
        await waitFor(() => expect(within(cardGroup()).getByText('Люблю: 1, ваша реакция')).toBeTruthy());
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'other', reactions: summary({ like: 13, love: 4 }, 'love') }));
        await user.click(screen.getByRole('link', { name: 'Пирог' }));
        await page();
        await waitFor(() => expect(chipNames()).toEqual(['Нравится: 13', 'Люблю: 4']));
        expect(pressed('Люблю: 4')).toBe('true');
    });
    it('applies a save that settles after leaving the page to the card', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        service.listRecipes.mockResolvedValue([makeRecipe({ created_by: 'other', reactions: summary({ like: 12 }) })]);
        const article = await openPage(summary({ like: 12 }));
        await user.click(chipButton('Нравится: 12'));
        await backToList(user, article);
        await waitFor(() => expect(within(cardGroup()).getByText('Нравится: 13, ваша реакция').parentElement?.getAttribute('aria-busy')).toBe('true'));
        await act(async () => save.resolve(summary({ like: 20 }, 'like')));
        expect(within(cardGroup()).getByText('Нравится: 20, ваша реакция').parentElement?.hasAttribute('aria-busy')).toBe(false);
    });
    it('restores the card and shows the error toast when a save fails after leaving the page', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        service.listRecipes.mockResolvedValue([makeRecipe({ created_by: 'other', reactions: summary({ like: 12 }) })]);
        const article = await openPage(summary({ like: 12 }));
        await user.click(chipButton('Нравится: 12'));
        await backToList(user, article);
        await waitFor(() => expect(within(cardGroup()).getByText('Нравится: 13, ваша реакция')).toBeTruthy());
        await act(async () => save.reject(new Error('network')));
        expect(within(cardGroup()).getByText('Нравится: 12')).toBeTruthy();
        expect((await screen.findByRole('alert')).textContent).toContain('Не удалось сохранить реакцию');
    });
    it('ignores a save that settles after an account change remounted the list', async () => {
        const user = userEvent.setup();
        const save = deferred<RecipeReactionSummary>();
        service.setRecipeReaction.mockReturnValue(save.promise);
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'other', reactions: summary({ like: 12 }) }));
        const { rerenderAuth } = open(`/recipes/${recipeId}`);
        await page();
        await user.click(chipButton('Нравится: 12'));
        rerenderAuth(memberAuth({ profile: makeProfile({ id: 'another' }) }));
        await waitFor(() => expect(chipButton('Нравится: 12').getAttribute('aria-pressed')).toBe('false'));
        await act(async () => save.reject(new Error('late')));
        expect(screen.queryByRole('alert')).toBeNull();
        expect(chipNames()).toEqual(['Нравится: 12']);
    });
});
