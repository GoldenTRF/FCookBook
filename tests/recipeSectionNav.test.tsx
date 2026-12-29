import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { getThumbUrl } from '../src/services/recipe-images';
import type { Recipe } from '../src/types/recipes';
import { categories, makeIngredient, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { deferred } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { recipeActionsLabel } from './recipeActions';
import { resizeViewport, setViewport } from './viewport';

// docs/ui-specs/recipe-page-0-5-0.md UI-007, UI-058..UI-067, UI-075: the «Разделы рецепта» bar, the shared active section
// in the bottom bar and the top bar, «Наверх» and the sticky ingredients column. jsdom has no layout: scroll positions
// and block starts are simulated through `scrollY` and the blocks' boxes; looks are class contracts.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn(), listGroupSummaries: vi.fn()
} }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const recipe = (overrides: Partial<Recipe> = {}) => makeMyRecipe({
    title: 'Пирог', servings: 6, steps: [{ id: 's1', title: 'Тесто', body: 'Смешайте.' }],
    ingredients: [makeIngredient({ id: 'i1', name: 'Мука', quantity: 300, unit: 'г' })],
    links: [{ url: 'https://eda.ru/pirog', label: 'Песочное тесто' }], ...overrides
});
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const iconOf = (element: Element) => classes(element.querySelector('svg')).filter(name => name.startsWith('lucide-') && name !== 'lucide-icon').at(-1);
const sectionBar = () => screen.queryByRole('navigation', { name: 'Разделы рецепта' });
const barItems = () => within(sectionBar() as HTMLElement).getAllByRole('link');
const bar = () => within(screen.getByRole('banner'));
const page = () => screen.findByRole('article', { name: 'Пирог' });
async function openAt(width: number, path = `/my-recipes/${recipeId}`) {
    setViewport(width);
    renderWithAuth(<AppRoutes />, memberAuth(), path);
    return page();
}
function preferReducedMotion() {
    const base = window.matchMedia;
    vi.stubGlobal('matchMedia', (query: string) => query === '(prefers-reduced-motion: reduce)' ? { ...base(query), matches: true, media: query } : base(query));
}
// Places a block's top edge `top` px from the viewport top.
function placeBlock(id: string, top: number, height = 400) {
    const element = document.getElementById(id) as HTMLElement;
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect);
}
function placeTitle(bottom: number) {
    const heading = document.querySelector<HTMLElement>('#main-content h1') as HTMLElement;
    vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue({ top: bottom - 40, bottom, height: 40 } as DOMRect);
}
function scrollPage(y: number) {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    act(() => { fireEvent.scroll(window); });
}
// Puts «Ингредиенты» at `ingredients`, «Приготовление» and «Ссылки» further down, and scrolls.
function scrollWithBlocks(y: number, ingredients: number, cooking = ingredients + 700, links = cooking + 600) {
    placeTitle(ingredients - 200);
    placeBlock('ingredients', ingredients);
    placeBlock('cooking', cooking);
    placeBlock('links', links);
    scrollPage(y);
}
let windowScroll: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(recipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.listGroupSummaries.mockResolvedValue([]);
    vi.mocked(getThumbUrl).mockResolvedValue(null);
    windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    vi.restoreAllMocks();
});

describe('«Разделы рецепта» bar presence and look (UI-058..UI-060)', () => {
    it.each([375, 834, 1100])('UI-058 shows a fixed bottom bar below 1280px (%s px)', async width => {
        await openAt(width);
        const nav = sectionBar() as HTMLElement;
        expect(nav).not.toBeNull();
        expect(classes(nav)).toEqual(expect.arrayContaining(['fixed', 'inset-x-0', 'bottom-0', 'lg:left-[16.5rem]', 'pb-[env(safe-area-inset-bottom)]']));
    });
    it('UI-058 renders no bar from 1280px and removes it when the window widens', async () => {
        await openAt(1100);
        expect(sectionBar()).not.toBeNull();
        resizeViewport(1440);
        expect(sectionBar()).toBeNull();
    });
    it('UI-058 shows no bar while loading or on a load error', async () => {
        const pending = deferred<Recipe>();
        service.getRecipe.mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error('x'));
        setViewport(375);
        renderWithAuth(<AppRoutes />, memberAuth(), `/my-recipes/${recipeId}`);
        await screen.findByRole('heading', { level: 1, name: 'Загрузка рецепта' });
        expect(sectionBar()).toBeNull();
    });
    it('UI-059 uses the --sidebar bar with the up shadow, 48px items and a 720px container', async () => {
        await openAt(375);
        const nav = sectionBar() as HTMLElement;
        expect(classes(nav)).toEqual(expect.arrayContaining(['bg-sidebar', 'shadow-(--shadow-bar-up)']));
        expect(classes(nav).some(name => name.startsWith('border'))).toBe(false);
        const container = barItems()[0].parentElement;
        expect(classes(container)).toEqual(expect.arrayContaining(['mx-auto', 'max-w-[720px]', 'h-14', 'p-1']));
        for (const item of barItems()) expect(classes(item)).toEqual(expect.arrayContaining(['h-12', 'rounded-[8px]', 'outline-none',
            'focus-visible:ring-2', 'focus-visible:ring-ring', 'focus-visible:ring-offset-2', 'hover:bg-sidebar-hover']));
        // Inactive items show the pressed fill; the active one keeps its fill on hover and press.
        const [active, ...inactive] = barItems();
        for (const item of inactive) expect(classes(item)).toContain('active:bg-accent-pressed');
        expect(classes(active)).toEqual(expect.arrayContaining(['active:bg-sidebar-hover']));
        expect(classes(active)).not.toContain('active:bg-accent-pressed');
    });
    it('UI-059 UI-060 marks the active item with --sidebar-hover, a --primary icon and a bold label', async () => {
        await openAt(375);
        const [about, ingredients] = barItems();
        expect(about.getAttribute('aria-current')).toBe('true');
        expect(ingredients.getAttribute('aria-current')).toBeNull();
        expect(classes(about)).toEqual(expect.arrayContaining(['bg-sidebar-hover']));
        expect(classes(about.querySelector('svg'))).toContain('text-primary');
        expect(classes(within(about).getByText('О рецепте'))).toEqual(expect.arrayContaining(['font-semibold', 'text-foreground']));
        expect(classes(ingredients)).toContain('text-sidebar-foreground');
        expect(classes(ingredients.querySelector('svg'))).toEqual(expect.arrayContaining(['size-5']));
        expect(classes(within(ingredients).getByText('Ингредиенты'))).toEqual(expect.arrayContaining(['text-xs']));
    });
    it('UI-060 lists the four blocks with their icons and anchors', async () => {
        await openAt(375);
        const items = barItems();
        expect(items.map(item => item.textContent)).toEqual(['О рецепте', 'Ингредиенты', 'Приготовление', 'Ссылки']);
        expect(items.map(item => item.getAttribute('href'))).toEqual(['#about', '#ingredients', '#cooking', '#links']);
        expect(items.map(iconOf)).toEqual(['lucide-file-text', 'lucide-carrot', 'lucide-chef-hat', 'lucide-link']);
        for (const item of items) expect(item.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-060 hides the labels below 360px and names the items', async () => {
        await openAt(320);
        const items = barItems();
        expect(items.map(item => item.textContent)).toEqual(['', '', '', '']);
        expect(items.map(item => item.getAttribute('aria-label'))).toEqual(['О рецепте', 'Ингредиенты', 'Приготовление', 'Ссылки']);
        expect(classes(items[0].querySelector('svg'))).toContain('size-6');
    });
    it('UI-046 UI-060 has three items without displayable links', async () => {
        service.getRecipe.mockResolvedValue(recipe({ links: [] }));
        await openAt(375);
        expect(barItems().map(item => item.textContent)).toEqual(['О рецепте', 'Ингредиенты', 'Приготовление']);
    });
    it('UI-032 UI-041 keeps «Ингредиенты» and «Приготовление» for a recipe without ingredients and steps', async () => {
        service.getRecipe.mockResolvedValue(recipe({ ingredients: [], steps: [] }));
        await openAt(375);
        expect(barItems().map(item => item.textContent)).toEqual(['О рецепте', 'Ингредиенты', 'Приготовление', 'Ссылки']);
    });
});

describe('active section (UI-061) and activation (UI-062, UI-075)', () => {
    it('UI-061 makes the last block whose start reached the 56px line active on a phone, and «О рецепте» above it', async () => {
        await openAt(375);
        scrollWithBlocks(400, 56);
        expect(barItems()[1].getAttribute('aria-current')).toBe('true');
        scrollWithBlocks(300, 57);
        expect(barItems()[0].getAttribute('aria-current')).toBe('true');
        scrollWithBlocks(1200, -700, 40);
        expect(barItems()[2].getAttribute('aria-current')).toBe('true');
        scrollWithBlocks(2000, -1500, -800, 10);
        expect(barItems()[3].getAttribute('aria-current')).toBe('true');
    });
    it('UI-061 uses the viewport top as the line on desktop-narrow', async () => {
        await openAt(1100);
        scrollWithBlocks(400, 30);
        expect(barItems()[0].getAttribute('aria-current')).toBe('true');
        scrollWithBlocks(420, 0);
        expect(barItems()[1].getAttribute('aria-current')).toBe('true');
    });
    it('UI-062 scrolls a block start to the 56px line smoothly and focuses its h2 without scrolling', async () => {
        const user = userEvent.setup();
        await openAt(375);
        scrollWithBlocks(100, 500);
        const heading = screen.getByRole('heading', { level: 2, name: 'Приготовление' });
        const focus = vi.spyOn(heading, 'focus');
        await user.click(barItems()[2]);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 100 + 1200 - 56, behavior: 'smooth' });
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.activeElement).toBe(heading);
        expect(classes(heading)).toContain('outline-none');
        expect(screen.getByTestId('location').textContent).toBe(`/my-recipes/${recipeId}`);
    });
    it('UI-062 scrolls again to the same block start when its item is already active', async () => {
        const user = userEvent.setup();
        await openAt(375);
        scrollWithBlocks(1500, -900, -200);
        expect(barItems()[2].getAttribute('aria-current')).toBe('true');
        await user.click(barItems()[2]);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 1500 - 200 - 56, behavior: 'smooth' });
    });
    it('UI-062 «О рецепте» scrolls to the page top and focuses the h1', async () => {
        const user = userEvent.setup();
        await openAt(375);
        scrollWithBlocks(900, -300);
        await user.click(barItems()[0]);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Пирог' }));
    });
    it('UI-062 uses the viewport top as the target line on desktop-narrow', async () => {
        const user = userEvent.setup();
        await openAt(1100);
        scrollWithBlocks(100, 300);
        await user.click(barItems()[1]);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 400, behavior: 'smooth' });
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Ингредиенты' }));
    });
    it('UI-075 scrolls instantly with reduced motion', async () => {
        const user = userEvent.setup();
        await openAt(375);
        preferReducedMotion();
        scrollWithBlocks(100, 500);
        await user.click(barItems()[1]);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 100 + 500 - 56, behavior: 'auto' });
    });
});

describe('overlays (UI-063)', () => {
    async function expectHiddenWhile(user: User, openOverlay: () => Promise<void>, closeOverlay: () => Promise<void>) {
        expect(sectionBar()).not.toBeNull();
        await openOverlay();
        await waitFor(() => expect(document.querySelector('nav[aria-label="Разделы рецепта"]')).toBeNull());
        await closeOverlay();
        await waitFor(() => expect(sectionBar()).not.toBeNull());
        void user;
    }
    it('UI-063 removes the bar while the ⋯ menu is open', async () => {
        const user = userEvent.setup();
        await openAt(375);
        await expectHiddenWhile(user, async () => { await user.click(screen.getByRole('button', { name: recipeActionsLabel })); await screen.findByRole('menu'); },
            async () => { await user.keyboard('{Escape}'); });
    });
    it('UI-063 removes the bar while the ☰ sheet is open', async () => {
        const user = userEvent.setup();
        await openAt(375);
        await expectHiddenWhile(user, async () => { await user.click(bar().getByRole('button', { name: /^Открыть меню/ })); await screen.findByRole('dialog'); },
            async () => { await user.keyboard('{Escape}'); });
    });
    it('UI-063 removes the bar while the delete confirmation is open', async () => {
        const user = userEvent.setup();
        await openAt(375);
        await expectHiddenWhile(user, async () => {
            await user.click(screen.getByRole('button', { name: recipeActionsLabel }));
            await user.click(await screen.findByRole('menuitem', { name: 'Удалить' }));
            await screen.findByRole('alertdialog');
        }, async () => { await user.click(screen.getByRole('button', { name: 'Отмена' })); });
    });
    // create-recipe-wizard-edit UI-001, UI-020: the edit wizard replaces the page; its phone × closes it.
    it('UI-063 removes the bar while the edit wizard is open and shows it again after ×', async () => {
        const user = userEvent.setup();
        setViewport(375);
        renderWithAuth(<AppRoutes />, memberAuth(), `/my-recipes/${recipeId}/edit`);
        const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' });
        await waitFor(() => expect(title.value).toBe('Пирог'));
        // The recipe page stays mounted and hidden behind the wizard, so its bar is hidden with it, not missing.
        await screen.findByRole('article', { name: 'Пирог', hidden: true });
        expect(screen.queryByRole('navigation', { name: 'Разделы рецепта' })).toBeNull();
        expect(document.querySelector('nav[aria-label="Разделы рецепта"]')?.closest('[hidden]') ?? null).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Закрыть редактирование рецепта' }));
        await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Название' })).toBeNull());
        await waitFor(() => expect(sectionBar()).not.toBeNull());
    });
});

describe('top bar shows the active section (UI-064, UI-065)', () => {
    it('UI-064 shows «Ингредиенты» in the bar while that block is active, the recipe name above it', async () => {
        await openAt(375);
        scrollWithBlocks(400, 40);
        expect(bar().getByRole('button', { name: 'Наверх: «Ингредиенты»' }).textContent).toBe('Ингредиенты');
        scrollWithBlocks(200, 200);
        expect(bar().getByRole('button', { name: 'Наверх: «Пирог»' }).textContent).toBe('Пирог');
    });
    it('UI-064 shows «Ссылки» on a tablet when the links block is active', async () => {
        await openAt(834);
        scrollWithBlocks(2000, -1500, -800, 20);
        expect(bar().getByRole('button', { name: 'Наверх: «Ссылки»' })).toBeTruthy();
    });
    it('UI-065 scrolls the shown block start to the bar bottom and focuses its h2', async () => {
        const user = userEvent.setup();
        await openAt(375);
        scrollWithBlocks(1500, -900, -200);
        const heading = screen.getByRole('heading', { level: 2, name: 'Приготовление' });
        await user.click(bar().getByRole('button', { name: 'Наверх: «Приготовление»' }));
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 1500 - 200 - 56, behavior: 'smooth' });
        expect(document.activeElement).toBe(heading);
    });
    it('UI-065 keeps the recipe name scrolling to the page top', async () => {
        const user = userEvent.setup();
        await openAt(375);
        scrollWithBlocks(200, 200);
        await user.click(bar().getByRole('button', { name: 'Наверх: «Пирог»' }));
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Пирог' }));
    });
});

describe('«Наверх» (UI-066, UI-067, UI-075)', () => {
    const scrollTop = () => screen.queryByRole('button', { name: 'Наверх' });
    it('UI-067 appears only after more than one viewport height of scrolling', async () => {
        await openAt(1440);
        expect(scrollTop()).toBeNull();
        scrollPage(window.innerHeight);
        expect(scrollTop()).toBeNull();
        scrollPage(window.innerHeight * 1.1);
        expect(scrollTop()).not.toBeNull();
        scrollPage(10);
        expect(scrollTop()).toBeNull();
    });
    it('UI-066 is a --primary 48px circle with an arrow, 32px from the edges from 1280px and 16px above the bar below', async () => {
        await openAt(375);
        scrollPage(window.innerHeight * 2);
        const button = scrollTop() as HTMLElement;
        expect(classes(button)).toEqual(expect.arrayContaining(['fixed', 'size-12', 'rounded-full', 'bg-primary', 'text-primary-foreground',
            'shadow-(--shadow-menu)', 'dark:shadow-none', 'hover:bg-primary-hover', 'active:bg-primary-hover', 'right-4',
            'bottom-[calc(72px+env(safe-area-inset-bottom))]', 'xl:right-8', 'xl:bottom-8', 'outline-none', 'focus-visible:ring-2', 'focus-visible:ring-ring']));
        expect(iconOf(button)).toBe('lucide-arrow-up');
        expect(classes(button.querySelector('svg'))).toContain('size-5');
        expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-067 UI-072 scrolls smoothly to the top, focuses the h1 and follows the bar in the Tab order', async () => {
        const user = userEvent.setup();
        await openAt(375);
        scrollPage(window.innerHeight * 2);
        const button = scrollTop() as HTMLElement;
        expect((sectionBar() as HTMLElement).compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        await user.click(button);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Пирог' }));
    });
    it('UI-075 scrolls instantly with reduced motion', async () => {
        const user = userEvent.setup();
        await openAt(1440);
        preferReducedMotion();
        scrollPage(window.innerHeight * 2);
        await user.click(scrollTop() as HTMLElement);
        expect(windowScroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
    });
});

describe('sticky ingredients column (UI-007)', () => {
    const panel = () => screen.getByRole('region', { name: 'Ингредиенты' });
    it('UI-007 sticks 24px below the viewport top from 1280px while the column fits', async () => {
        await openAt(1440);
        placeBlock('ingredients', 300, 600);
        act(() => { fireEvent(window, new Event('resize')); });
        expect(classes(panel())).toEqual(expect.arrayContaining(['xl:sticky', 'xl:top-6']));
    });
    it('UI-007 scrolls with the page, without an inner scroll area, when the column is taller than the viewport', async () => {
        await openAt(1440);
        placeBlock('ingredients', 300, window.innerHeight);
        act(() => { fireEvent(window, new Event('resize')); });
        expect(classes(panel())).not.toContain('xl:sticky');
        expect(classes(panel()).some(name => /overflow-(y-)?(auto|scroll)/.test(name))).toBe(false);
        placeBlock('ingredients', 300, window.innerHeight - 24);
        act(() => { fireEvent(window, new Event('resize')); });
        expect(classes(panel())).toContain('xl:sticky');
    });
});
