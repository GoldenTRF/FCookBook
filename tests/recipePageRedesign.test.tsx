import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { recipeService } from '../src/services/recipes';
import { getThumbUrl } from '../src/services/recipe-images';
import type { Recipe } from '../src/types/recipes';
import { categories, makeIngredient, makeMyRecipe, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { recipeActionsLabel } from './recipeActions';

// docs/ui-specs/recipe-page-0-5-0.md: the page content, header, menu and states (UI-001..UI-019, UI-043..UI-057,
// UI-068..UI-072, UI-077). Flows run through the real routes and shell with the recipe service as the mocked boundary.
// jsdom has no layout or computed theme: geometry and colours are class contracts; pixels need a browser check.
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), setRecipePublished: vi.fn()
} }));
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
const service = vi.mocked(recipeService);
const signUrl = vi.mocked(getThumbUrl);
type User = ReturnType<typeof userEvent.setup>;

const fullRecipe = (overrides: Partial<Recipe> = {}) => makeMyRecipe({
    title: 'Пирог', description: 'Семейный рецепт', cooking_time_minutes: 70, servings: 6, difficulty: 'medium',
    author_username: 'marina', is_published: false,
    categories: [categories[6], categories[5]],
    ingredient_groups: [{ id: 'g1', name: 'Для теста' }],
    ingredients: [makeIngredient({ id: 'i1', name: 'Мука пшеничная', quantity: 300, unit: 'г', group_id: 'g1' }),
        makeIngredient({ id: 'i2', name: 'Яйцо', quantity: 1, unit: 'шт.', group_id: 'g1' })],
    steps: [{ id: 's1', title: 'Тесто', body: 'Смешайте.' }, { id: 's2', title: 'Выпекание', body: 'Выпекайте.' }],
    groups: [{ id: 'gr1', name: 'Для дачи' }, { id: 'gr2', name: 'Выходные' }],
    links: [{ url: 'https://eda.ru/recepty/pirog', label: 'Песочное тесто' }],
    ...overrides
});
const location = () => screen.getByTestId('location').textContent;
const main = () => within(screen.getByRole('main', { hidden: true }));
const page = () => screen.findByRole('article', { name: 'Пирог' });
const open = (path: string, auth = memberAuth()) => renderWithAuth(<AppRoutes />, auth, path);
const otherUser = () => memberAuth({ profile: makeProfile({ id: 'other' }) });
const admin = () => memberAuth({ profile: makeProfile({ id: 'other', role: 'admin' }), isAdmin: true });
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
// Lucide gives an icon its own name and, for renamed icons, the old one as classes; the spec uses the current names.
const iconOf = (element: Element) => classes(element.querySelector('svg')).filter(name => name.startsWith('lucide-') && name !== 'lucide-icon').at(-1);
const follows = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
function slot(name: string) {
    const element = document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
    if (!element) throw new Error(`No element with data-slot ${name}`);
    return element;
}
const authorRow = () => slot('recipe-author-row');
const menuTrigger = () => screen.getByRole('button', { name: recipeActionsLabel });
async function openMenu(user: User) {
    await user.click(menuTrigger());
    return screen.findByRole('menu');
}
// jsdom has no Web Share API; user-event installs a clipboard stub on navigator for each `userEvent.setup()`.
const setShare = (share: ((data: ShareData) => Promise<void>) | undefined) => Object.defineProperty(navigator, 'share', { value: share, configurable: true });
const statusTexts = () => screen.queryAllByRole('status').map(region => region.textContent ?? '');

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.getRecipe.mockResolvedValue(fullRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue([]);
    service.setRecipePublished.mockImplementation(async (_id, published) => published);
    signUrl.mockResolvedValue(null);
});
afterEach(() => { setShare(undefined); vi.restoreAllMocks(); localStorage.clear(); });

describe('facts line (UI-013)', () => {
    it('UI-013 shows time, recipe servings and difficulty with its visible word, centred', async () => {
        open(`/my-recipes/${recipeId}`);
        await page();
        const facts = slot('recipe-facts');
        expect(facts.textContent).toContain('1 ч 10 мин');
        expect(facts.textContent).toContain('6 порций');
        expect(within(facts).getByText('Средне')).toBeTruthy();
        const dots = facts.querySelector('[data-slot="recipe-card-difficulty-dots"]');
        expect(dots?.getAttribute('aria-hidden')).toBe('true');
        expect([...dots?.children ?? []].map(dot => classes(dot).find(name => name.startsWith('bg-')))).toEqual(['bg-warning', 'bg-warning', 'bg-accent-pressed']);
        expect(classes(facts)).toEqual(expect.arrayContaining(['flex-wrap', 'justify-center', 'text-sm', 'text-muted-foreground', 'gap-x-4']));
        for (const icon of facts.querySelectorAll('svg')) expect(classes(icon)).toEqual(expect.arrayContaining(['size-4', 'text-icon']));
    });
    it('UI-013 shows «--:--» hidden from assistive technology for a missing time', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ cooking_time_minutes: null }));
        open(`/my-recipes/${recipeId}`);
        await page();
        const facts = slot('recipe-facts');
        expect(within(facts).getByText('--:--').getAttribute('aria-hidden')).toBe('true');
        expect(within(facts).getByText('Время приготовления не указано')).toBeTruthy();
    });
    it('UI-013 keeps the recipe servings when the stepper changes', async () => {
        const user = userEvent.setup();
        open(`/my-recipes/${recipeId}`);
        await page();
        for (let step = 0; step < 3; step++) await user.click(screen.getByRole('button', { name: 'Увеличить порции' }));
        expect(slot('recipe-facts').textContent).toContain('6 порций');
    });
});

describe('author row (UI-014..UI-018)', () => {
    it('UI-014 UI-015 shows the avatar letter and «Автор <username>», then «Скрыт», ♥ and ⋯ in one row', async () => {
        open(`/my-recipes/${recipeId}`);
        await page();
        const row = authorRow();
        const avatar = within(row).getByText('M');
        expect(avatar.getAttribute('aria-hidden')).toBe('true');
        expect(classes(avatar)).toEqual(expect.arrayContaining(['size-8', 'rounded-[10px]', 'bg-sidebar-active-item', 'text-foreground']));
        expect(classes(within(row).getByText('Автор'))).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        const name = within(row).getByText('marina');
        expect(classes(name)).toEqual(expect.arrayContaining(['truncate', 'text-sm', 'font-medium', 'text-foreground']));
        const badge = within(row).getByText('Скрыт');
        const favourite = within(row).getByRole('button', { name: 'Добавить в избранное' });
        const actions = within(row).getByRole('button', { name: recipeActionsLabel });
        expect(follows(name, badge) && follows(badge, favourite) && follows(favourite, actions)).toBe(true);
        expect(classes(row)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-4']));
    });
    it('UI-015 renders no author block for a deleted author and keeps «Скрыт», ♥ and ⋯ right-aligned', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ author_username: null, created_by: null }));
        open(`/recipes/${recipeId}`, admin());
        await page();
        const row = authorRow();
        expect(within(row).queryByText('Автор')).toBeNull();
        expect(within(row).getByText('Скрыт')).toBeTruthy();
        expect(within(row).getByRole('button', { name: 'Добавить в избранное' })).toBeTruthy();
        expect(within(row).getByRole('button', { name: recipeActionsLabel })).toBeTruthy();
        expect(classes(within(row).getByText('Скрыт').parentElement)).toContain('ml-auto');
    });
    it('UI-016 makes ♥ and ⋯ outline icon buttons, 44px on mobile and 36px from 1024px, with the keyboard ring', async () => {
        open(`/my-recipes/${recipeId}`);
        await page();
        for (const button of [screen.getByRole('button', { name: 'Добавить в избранное' }), menuTrigger()]) {
            expect(classes(button)).toEqual(expect.arrayContaining(['size-11', 'lg:size-9', 'border', 'border-input', 'bg-card', 'rounded-(--radius-control)',
                'text-foreground', 'hover:bg-sidebar-hover', 'active:bg-accent-pressed', 'focus-visible:ring-2', 'focus-visible:ring-ring', 'focus-visible:ring-offset-2']));
            expect(classes(button.querySelector('svg'))).toEqual(expect.arrayContaining(['size-5', 'lg:size-4']));
        }
        expect(classes(menuTrigger())).toContain('aria-expanded:bg-accent-pressed');
    });
    it('UI-017 shows the muted «Скрыт» badge only for an unpublished recipe', async () => {
        const first = open(`/my-recipes/${recipeId}`);
        await page();
        const badge = within(authorRow()).getByText('Скрыт');
        expect(classes(badge)).toEqual(expect.arrayContaining(['h-5', 'rounded-(--radius-control)', 'bg-muted', 'text-xs', 'font-medium', 'text-muted-foreground']));
        expect(classes(badge.querySelector('svg'))).toEqual(expect.arrayContaining(['size-3.5', 'text-icon']));
        first.unmount();
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/my-recipes/${recipeId}`);
        await page();
        expect(within(authorRow()).queryByText('Скрыт')).toBeNull();
    });
    it('UI-018 toggles the mock ♥ locally without requests or navigation and starts off on every open', async () => {
        const user = userEvent.setup();
        const first = open(`/recipes/${recipeId}`, otherUser());
        await page();
        const calls = service.getRecipe.mock.calls.length;
        const off = screen.getByRole('button', { name: 'Добавить в избранное' });
        expect(off.getAttribute('aria-pressed')).toBe('false');
        await user.click(off);
        const on = screen.getByRole('button', { name: 'Убрать из избранного' });
        expect(on.getAttribute('aria-pressed')).toBe('true');
        expect(classes(on.querySelector('svg'))).toEqual(expect.arrayContaining(['fill-destructive', 'text-destructive']));
        await user.click(on);
        expect(screen.getByRole('button', { name: 'Добавить в избранное' }).getAttribute('aria-pressed')).toBe('false');
        await user.click(screen.getByRole('button', { name: 'Добавить в избранное' }));
        expect(service.getRecipe.mock.calls.length).toBe(calls);
        expect(location()).toBe(`/recipes/${recipeId}`);
        expect(localStorage.length).toBe(0);
        first.unmount();
        open(`/recipes/${recipeId}`, otherUser());
        await page();
        expect(screen.getByRole('button', { name: 'Добавить в избранное' }).getAttribute('aria-pressed')).toBe('false');
    });
    it('UI-018 shows ⋯ with menu semantics to another user on a published recipe', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/recipes/${recipeId}`, otherUser());
        await page();
        expect(menuTrigger().getAttribute('aria-haspopup')).toBe('menu');
        expect(menuTrigger().getAttribute('aria-expanded')).toBe('false');
    });
});

describe('page structure (UI-001..UI-012, UI-019, UI-071, UI-077)', () => {
    it('UI-001 lays the content on the page background without a surrounding block or dialog', async () => {
        open(`/recipes/${recipeId}`);
        const article = await page();
        const heading = screen.getByRole('heading', { level: 1, name: 'Пирог' });
        const mainElement = screen.getByRole('main');
        for (let element = heading.parentElement; element && element !== mainElement; element = element.parentElement)
            expect(classes(element).filter(name => /^(sm:|md:|lg:|xl:)?(border|rounded|bg-|shadow)/.test(name))).toEqual([]);
        expect(mainElement.contains(article)).toBe(true);
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    it('UI-002 UI-071 orders back link, photo, title, facts, author row, description, then the three sections', async () => {
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        const back = within(article).getByRole('link', { name: 'Мои рецепты' });
        const placeholder = article.querySelector('[data-slot="recipe-photo-placeholder"]');
        const title = within(article).getByRole('heading', { level: 1 });
        const facts = slot('recipe-facts');
        const description = within(article).getByText('Семейный рецепт');
        const order = [back, placeholder, title, facts, authorRow(), description,
            within(article).getByRole('region', { name: 'Ингредиенты' }), within(article).getByRole('region', { name: 'Приготовление' }),
            within(article).getByRole('region', { name: 'Ссылки' })];
        for (let index = 1; index < order.length; index++) expect(follows(order[index - 1] as Element, order[index] as Element)).toBe(true);
        expect([...article.querySelectorAll('h1, h2, h3')].map(element => element.tagName)).toEqual(['H1', 'H2', 'H3', 'H2', 'H2']);
        expect(article.querySelector('#about')?.contains(description)).toBe(true);
        expect(article.querySelector('#about')?.contains(title)).toBe(true);
        expect(within(article).getByRole('region', { name: 'Приготовление' }).id).toBe('cooking');
        expect(within(article).getByRole('region', { name: 'Ссылки' }).id).toBe('links');
    });
    it('UI-003..UI-006 keeps one 720px column below 1280px and a 1040px container with 400px + 48px gap columns from 1280px', async () => {
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        expect(classes(article)).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[720px]', 'xl:max-w-[1040px]']));
        const columns = within(article).getByRole('region', { name: 'Ингредиенты' }).parentElement;
        expect(classes(columns)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-8', 'xl:grid', 'xl:grid-cols-[400px_minmax(0,1fr)]', 'xl:gap-12', 'xl:items-start']));
        expect(classes(columns)).toEqual(expect.arrayContaining(['mt-8', 'lg:mt-10']));
    });
    it.each([['/my-recipes', 'Мои рецепты'], ['/recipes', 'Все рецепты']] as const)('UI-008 UI-009 starts %s/:id with the ghost back link «%s»', async (list, label) => {
        const user = userEvent.setup();
        open(`${list}/${recipeId}`);
        const article = await page();
        const back = within(article).getByRole('link', { name: label });
        expect(back.textContent).toBe(label);
        expect(iconOf(back)).toBe('lucide-arrow-left');
        expect(back.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(back)).toEqual(expect.arrayContaining(['h-11', 'lg:h-9', 'gap-2', 'px-2', 'text-sm', 'text-muted-foreground', 'rounded-(--radius-control)',
            'hover:bg-sidebar-hover', 'active:bg-accent-pressed', 'focus-visible:ring-2', 'focus-visible:ring-ring']));
        expect(within(article).queryByRole('button', { name: 'Назад' })).toBeNull();
        await user.click(back);
        await waitFor(() => expect(location()).toBe(list));
    });
    it('UI-010 shows the signed photo in a 4:3 frame with the title as its alternative text', async () => {
        signUrl.mockResolvedValue('https://storage.test/full.webp');
        service.getRecipe.mockResolvedValue(fullRecipe({ image_full_path: 'member-1/x/full.webp', image_thumb_path: 'member-1/x/thumb.webp' }));
        open(`/my-recipes/${recipeId}`);
        await page();
        const image = await screen.findByRole('img', { name: 'Пирог' });
        expect(classes(image)).toEqual(expect.arrayContaining(['object-contain', 'size-full']));
        expect(image.getAttribute('loading')).toBeNull();
        expect(classes(image.parentElement)).toEqual(expect.arrayContaining(['aspect-[4/3]', 'w-full', 'lg:w-[720px]', 'mx-auto', 'rounded-lg', 'overflow-hidden', 'bg-muted']));
    });
    it('UI-011 shows the placeholder frame with a hidden icon and no image without a photo', async () => {
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        const placeholder = article.querySelector('[data-slot="recipe-photo-placeholder"]');
        expect(classes(placeholder)).toEqual(expect.arrayContaining(['aspect-[4/3]', 'w-full', 'lg:w-[720px]', 'mx-auto', 'rounded-lg', 'bg-muted']));
        expect(placeholder?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(placeholder?.querySelector('svg'))).toEqual(expect.arrayContaining(['size-8', 'text-icon']));
        expect(within(article).queryByRole('img')).toBeNull();
    });
    it('UI-012 makes the name a centred serif h1 that takes focus on opening', async () => {
        open(`/my-recipes/${recipeId}`);
        await page();
        const heading = screen.getByRole('heading', { level: 1, name: 'Пирог' });
        expect(classes(heading)).toEqual(expect.arrayContaining(['text-center', 'font-serif', 'font-semibold', 'text-2xl/8', 'lg:text-3xl/[37.5px]',
            'lg:tracking-[-0.75px]', 'text-foreground', 'outline-none', 'wrap-anywhere']));
        await waitFor(() => expect(document.activeElement).toBe(heading));
    });
    it('UI-019 renders the description as checkable Markdown at the mobile and desktop sizes without a heading', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ description: 'Перед началом:\n\n- [ ] духовка' }));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        const markdown = article.querySelector('[data-slot="recipe-markdown"]');
        expect(classes(markdown)).toEqual(expect.arrayContaining(['text-base/[26px]', 'lg:text-sm/[22.75px]']));
        await user.click(within(article).getByRole('checkbox', { name: 'духовка' }));
        expect(localStorage.getItem(`fcookbook:recipe-tasks:${recipeId}`)).not.toBeNull();
        expect(within(article).queryByRole('heading', { name: 'Описание' })).toBeNull();
    });
    it.each(['', '  \n '])('UI-019 shows no description block for the description %j', async description => {
        service.getRecipe.mockResolvedValue(fullRecipe({ description }));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        expect(article.querySelector('[data-slot="recipe-markdown"]')).toBeNull();
        expect(within(article).queryByText('Описание не добавлено')).toBeNull();
    });
    it('UI-077 has no cooking mode, current-step return, «Перейти к приготовлению» or timer', async () => {
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        for (const text of [/режим готовки/i, /вернуться к текущему шагу/i, /Перейти к приготовлению/, /таймер/i]) expect(within(article).queryByText(text)).toBeNull();
    });
});

describe('dish types, groups and links (UI-043..UI-046)', () => {
    it('UI-043 shows «Тип блюда» with every category as a static chip after the steps', async () => {
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        const cooking = within(article).getByRole('region', { name: 'Приготовление' });
        const label = within(cooking).getByText('Тип блюда');
        expect(classes(label)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        expect(label.tagName).not.toMatch(/^H\d$/);
        const chips = within(cooking).getByRole('list', { name: 'Тип блюда' });
        expect(within(chips).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Выпечка', 'Десерт']);
        expect(classes(within(chips).getAllByRole('listitem')[0])).toEqual(expect.arrayContaining(['rounded-(--radius-control)', 'bg-muted', 'px-2', 'py-0.5',
            'text-xs', 'font-medium', 'text-muted-foreground']));
        expect(follows(within(cooking).getAllByRole('checkbox').at(-1) as Element, label)).toBe(true);
    });
    it('UI-043 shows no «Тип блюда» without categories', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ categories: [] }));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        expect(within(article).queryByText('Тип блюда')).toBeNull();
    });
    it('UI-044 shows the creator their groups with folder icons under «Группы · видны только вам»', async () => {
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        const chips = within(article).getByRole('list', { name: 'Группы · видны только вам' });
        expect(within(chips).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Для дачи', 'Выходные']);
        expect(iconOf(within(chips).getAllByRole('listitem')[0])).toBe('lucide-folder');
        expect(within(article).getByText('Группы · видны только вам')).toBeTruthy();
    });
    it.each([['another user', otherUser], ['an administrator', admin]])('UI-044 shows no groups to %s', async (_name, auth) => {
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/recipes/${recipeId}`, auth());
        const article = await page();
        expect(within(article).queryByText('Группы · видны только вам')).toBeNull();
    });
    it('UI-044 shows no groups line to the creator without groups', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ groups: [] }));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        expect(within(article).queryByText('Группы · видны только вам')).toBeNull();
    });
    it('UI-045 renders each safe link as an external item with title, host and new-tab name', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ links: [{ url: 'https://eda.ru/recepty/pirog', label: 'Песочное тесто' },
            { url: 'https://www.povar.ru/x', label: '' }, { url: 'javascript:alert(1)', label: 'Опасная' }] }));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        const links = within(article).getByRole('region', { name: 'Ссылки' });
        const items = within(links).getAllByRole('link');
        expect(items.map(item => item.getAttribute('aria-label'))).toEqual(['Песочное тесто, откроется в новой вкладке', 'https://www.povar.ru/x, откроется в новой вкладке']);
        expect(items[0].getAttribute('target')).toBe('_blank');
        expect(items[0].getAttribute('rel')).toBe('noopener noreferrer');
        expect(within(items[0]).getByText('eda.ru')).toBeTruthy();
        expect(classes(within(items[0]).getByText('Песочное тесто'))).toEqual(expect.arrayContaining(['underline', 'text-sm', 'text-foreground', 'wrap-anywhere']));
        expect(within(items[1]).getByText('www.povar.ru')).toBeTruthy();
        expect([...items[0].querySelectorAll('svg')].map(icon => classes(icon).find(name => name.startsWith('lucide-') && name !== 'lucide-icon'))).toEqual(['lucide-link', 'lucide-external-link']);
        expect(classes(items[0])).toEqual(expect.arrayContaining(['min-h-11']));
        expect(within(links).queryByText('Опасная')).toBeNull();
    });
    it('UI-046 renders no «Ссылки» block without displayable links', async () => {
        service.getRecipe.mockResolvedValue(fullRecipe({ links: [{ url: 'ftp://x.test', label: 'Нет' }] }));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        expect(within(article).queryByRole('heading', { name: 'Ссылки' })).toBeNull();
        expect(within(article).queryByText('Ссылки не добавлены')).toBeNull();
    });
});

describe('⋯ menu (UI-047..UI-055)', () => {
    // recipe-action-menu UI-004 supersedes the UI-047 item lists.
    it('UI-048 recipe-action-menu UI-004 lists Поставить реакцию, Поделиться, Изменить, Группы…, Опубликовать, separator, Удалить for the creator of a hidden recipe', async () => {
        const user = userEvent.setup();
        open(`/my-recipes/${recipeId}`);
        await page();
        const menu = await openMenu(user);
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Опубликовать', 'Удалить']);
        expect(items.map(iconOf)).toEqual(['lucide-smile-plus', 'lucide-link', 'lucide-pencil', 'lucide-folder', 'lucide-eye', 'lucide-trash-2']);
        const separator = within(menu).getByRole('separator');
        expect(follows(items[4], separator) && follows(separator, items[5])).toBe(true);
        expect(classes(separator)).toEqual(expect.arrayContaining(['bg-border', 'my-1']));
        expect(classes(menu)).toEqual(expect.arrayContaining(['w-[288px]', 'bg-popover', 'rounded-(--radius-control)', 'p-1', 'shadow-(--shadow-menu)']));
        expect(classes(menu).some(name => name === 'border')).toBe(false);
        for (const item of items) expect(classes(item)).toEqual(expect.arrayContaining(['h-11', 'lg:h-8', 'px-2', 'gap-2', 'text-sm', 'focus:bg-accent']));
        expect(classes(items[0])).toContain('text-popover-foreground');
        expect(classes(items[5])).toContain('text-destructive');
        expect(menu.getAttribute('data-align') ?? menu.closest('[data-align]')?.getAttribute('data-align')).toBe('end');
    });
    it.each([['another user', otherUser]])('recipe-action-menu UI-003 lists Поставить реакцию, Поделиться, Группы… for %s', async (_name, auth) => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/recipes/${recipeId}`, auth());
        await page();
        const menu = await openMenu(user);
        expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Группы…']);
        expect(within(menu).queryByRole('separator')).toBeNull();
    });
    it('UI-047 gives an approved administrator the full menu', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/recipes/${recipeId}`, admin());
        await page();
        const menu = await openMenu(user);
        expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить']);
    });
    it('UI-051 describes Поделиться with the hidden-recipe hint, not as a menu item', async () => {
        const user = userEvent.setup();
        open(`/my-recipes/${recipeId}`);
        await page();
        const menu = await openMenu(user);
        const share = within(menu).getByRole('menuitem', { name: 'Поделиться' });
        const hint = document.getElementById(share.getAttribute('aria-describedby') ?? '');
        expect(hint?.textContent).toBe('Рецепт скрыт — ссылка откроется только у вас');
        expect(classes(hint)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        expect(hint?.closest('[role="menuitem"]')).toBeNull();
    });
    it('UI-051 shows no hint for a published recipe', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/my-recipes/${recipeId}`);
        await page();
        const menu = await openMenu(user);
        expect(within(menu).getByRole('menuitem', { name: 'Поделиться' }).getAttribute('aria-describedby')).toBeNull();
        expect(within(menu).queryByText(/Рецепт скрыт/)).toBeNull();
    });
    // Owner, 2026-12-24: «Поделиться» stays in the menu but is disabled, as on the card (recipe-card-0-5-0 UI-025), until
    // issue #154; the behaviour lives in recipe-share.ts (tests/recipeShare.test.ts).
    it.each([['the creator', `/my-recipes/${recipeId}`, undefined], ['another user', `/recipes/${recipeId}`, otherUser]] as const)(
        'shows Поделиться disabled for %s; activating it keeps the menu open and shares nothing', async (_name, path, auth) => {
            const user = userEvent.setup();
            const share = vi.fn().mockResolvedValue(undefined);
            setShare(share);
            const writeText = vi.spyOn(navigator.clipboard, 'writeText');
            if (auth) service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
            open(path, auth?.());
            await page();
            const menu = await openMenu(user);
            const item = within(menu).getByRole('menuitem', { name: 'Поделиться' });
            expect(item.getAttribute('aria-disabled')).toBe('true');
            expect(classes(item)).toContain('data-disabled:opacity-50');
            await user.click(item);
            expect(screen.getByRole('menu')).toBe(menu);
            expect(share).not.toHaveBeenCalled();
            expect(writeText).not.toHaveBeenCalled();
            expect(statusTexts()).not.toContain('Ссылка скопирована');
        });
    it('UI-054 reads «Скрыть» with eye-off for a published recipe; success shows «Рецепт скрыт», the badge and «Опубликовать»', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        open(`/my-recipes/${recipeId}`);
        await page();
        const hide = within(await openMenu(user)).getByRole('menuitem', { name: 'Скрыть' });
        expect(iconOf(hide)).toBe('lucide-eye-off');
        await user.click(hide);
        await waitFor(() => expect(statusTexts()).toContain('Рецепт скрыт'));
        expect(service.setRecipePublished).toHaveBeenCalledWith(recipeId, false);
        expect(within(authorRow()).getByText('Скрыт')).toBeTruthy();
        expect(within(await openMenu(user)).getByRole('menuitem', { name: 'Опубликовать' })).toBeTruthy();
    });
    it('UI-054 UI-055 shows the hide failure as an alert notice between the back link and the photo', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ is_published: true }));
        service.setRecipePublished.mockRejectedValue(new Error('denied'));
        open(`/my-recipes/${recipeId}`);
        const article = await page();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Скрыть' }));
        const alert = await within(article).findByRole('alert');
        expect(alert.textContent).toBe('Не удалось скрыть рецепт. Попробуйте ещё раз.');
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-destructive-soft', 'rounded-[12px]', 'p-4', 'gap-3']));
        expect(iconOf(alert)).toBe('lucide-circle-alert');
        expect(classes(alert.querySelector('svg'))).toEqual(expect.arrayContaining(['size-5', 'text-destructive']));
        expect(classes(within(alert).getByText(/Не удалось/))).toEqual(expect.arrayContaining(['text-sm', 'font-semibold', 'text-foreground']));
        const back = within(article).getByRole('link', { name: 'Мои рецепты' });
        expect(follows(back, alert)).toBe(true);
        expect(follows(alert, article.querySelector('[data-slot="recipe-photo-placeholder"]') as Element)).toBe(true);
    });
    it('UI-054 shows the publish failure text', async () => {
        const user = userEvent.setup();
        service.setRecipePublished.mockRejectedValue(new Error('denied'));
        open(`/my-recipes/${recipeId}`);
        await page();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Опубликовать' }));
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось опубликовать рецепт. Попробуйте ещё раз.');
    });
    it('UI-054 announces «Рецепт опубликован» after publishing', async () => {
        const user = userEvent.setup();
        open(`/my-recipes/${recipeId}`);
        await page();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Опубликовать' }));
        await waitFor(() => expect(statusTexts()).toContain('Рецепт опубликован'));
        expect(within(authorRow()).queryByText('Скрыт')).toBeNull();
    });
});

describe('delete confirmation (UI-056, UI-057)', () => {
    it('UI-056 opens a popover alert dialog: Удалить first on mobile, Отмена then Удалить in a row from 768px, focus on Отмена', async () => {
        const user = userEvent.setup();
        open(`/my-recipes/${recipeId}`);
        await page();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Удалить' }));
        const dialog = await screen.findByRole('alertdialog', { name: 'Удалить «Пирог»?' });
        expect(classes(dialog)).toEqual(expect.arrayContaining(['w-[calc(100vw-2rem)]', 'md:w-[440px]', 'rounded-lg', 'bg-popover', 'p-6', 'shadow-(--shadow-menu)']));
        expect(classes(within(dialog).getByRole('heading', { name: 'Удалить «Пирог»?' }))).toEqual(expect.arrayContaining(['text-lg', 'font-semibold', 'text-popover-foreground']));
        expect(classes(within(dialog).getByText('Рецепт будет удалён, вы уверены?'))).toEqual(expect.arrayContaining(['mt-2', 'text-sm', 'text-muted-foreground']));
        const cancel = within(dialog).getByRole('button', { name: 'Отмена' });
        const confirm = within(dialog).getByRole('button', { name: 'Удалить' });
        expect(follows(cancel, confirm)).toBe(true);
        expect(classes(cancel.parentElement)).toEqual(expect.arrayContaining(['flex-col-reverse', 'gap-2', 'md:flex-row', 'md:justify-end']));
        for (const button of [cancel, confirm]) expect(classes(button)).toEqual(expect.arrayContaining(['w-full', 'md:w-auto']));
        expect(classes(confirm)).toEqual(expect.arrayContaining(['bg-destructive']));
        expect(document.activeElement).toBe(cancel);
        const overlay = document.querySelector('[data-slot="recipe-delete-overlay"]');
        expect(classes(overlay)).toContain('bg-overlay');
        await user.click(overlay as Element);
        expect(screen.getByRole('alertdialog')).toBeTruthy();
    });
    it('UI-057 keeps busy, error and focus-return behaviour', async () => {
        const user = userEvent.setup();
        const removal = deferred<void>();
        service.deleteRecipe.mockReturnValueOnce(removal.promise);
        open(`/my-recipes/${recipeId}`);
        await page();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Удалить' }));
        const dialog = await screen.findByRole('alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        expect(within(dialog).getByRole('status').textContent).toBe('Удаление…');
        expect(within(dialog).getAllByRole('button').every(button => (button as HTMLButtonElement).disabled)).toBe(true);
        removal.reject(new Error('denied'));
        const alert = await within(dialog).findByRole('alert');
        expect(alert.textContent).toBe('Не удалось удалить рецепт. Попробуйте ещё раз.');
        expect(classes(alert)).toEqual(expect.arrayContaining(['text-sm', 'text-destructive']));
        await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(document.activeElement).toBe(menuTrigger()));
    });
});

describe('states (UI-068..UI-070)', () => {
    it('UI-068 shows the back link and a busy skeleton with a hidden h1 while loading, without ⋯', async () => {
        service.getRecipe.mockReturnValue(new Promise(() => {}));
        open(`/my-recipes/${recipeId}`);
        const heading = await screen.findByRole('heading', { level: 1, name: 'Загрузка рецепта' });
        expect(classes(heading)).toContain('sr-only');
        const status = main().getAllByRole('status').find(region => region.getAttribute('aria-busy') === 'true') as HTMLElement;
        expect(status.getAttribute('aria-busy')).toBe('true');
        expect(status.textContent).toContain('Загрузка…');
        for (const block of status.querySelectorAll('[data-slot="skeleton"]')) {
            expect(block.closest('[aria-hidden="true"]')).not.toBeNull();
            expect(classes(block)).toEqual(expect.arrayContaining(['bg-muted']));
            expect(classes(block).some(name => name.startsWith('animate'))).toBe(false);
        }
        expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(5);
        expect(main().getByRole('link', { name: 'Мои рецепты' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    it('UI-069 shows the load error with an alert, the h1 and «Повторить» that reads again', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockRejectedValueOnce(new Error('offline'));
        open(`/recipes/${recipeId}`);
        const heading = await screen.findByRole('heading', { level: 1, name: 'Не удалось загрузить данные' });
        expect(classes(heading)).toEqual(expect.arrayContaining(['text-base', 'font-semibold', 'text-foreground']));
        const alert = main().getByRole('alert');
        expect(alert.contains(heading)).toBe(true);
        expect(within(alert).getByText('Попробуйте ещё раз.')).toBeTruthy();
        expect(iconOf(alert)).toBe('lucide-circle-alert');
        const retry = within(alert).getByRole('button', { name: 'Повторить' });
        expect(iconOf(retry)).toBe('lucide-refresh-cw');
        expect(main().getByRole('link', { name: 'Все рецепты' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
        await user.click(retry);
        expect(await screen.findByRole('heading', { level: 1, name: 'Пирог' })).toBeTruthy();
        expect(service.getRecipe).toHaveBeenCalledTimes(2);
    });
    it('UI-070 shows «Рецепт не найден» with «К списку рецептов» to the same-scope list', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(null as unknown as Recipe);
        open(`/my-recipes/${recipeId}`);
        expect(await screen.findByRole('heading', { level: 1, name: 'Рецепт не найден' })).toBeTruthy();
        expect(main().getByText('Возможно, его удалили или ссылка устарела.')).toBeTruthy();
        expect(main().getByRole('link', { name: 'Мои рецепты' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
        await user.click(main().getByRole('button', { name: 'К списку рецептов' }));
        await waitFor(() => expect(location()).toBe('/my-recipes'));
    });
});

describe('focus order (UI-072)', () => {
    it('UI-072 tabs back link, ♥, ⋯, description, servings, ingredient rows, steps and links in order', async () => {
        const user = userEvent.setup();
        service.getRecipe.mockResolvedValue(fullRecipe({ description: 'Смотрите [видео](https://video.test)' }));
        open(`/my-recipes/${recipeId}`);
        await page();
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Пирог' })));
        // The back link precedes the h1 in the DOM (UI-002), so it is one Shift+Tab before the focused h1.
        const name = () => { const element = document.activeElement as HTMLElement; return element.getAttribute('aria-label') ?? (element.textContent ?? '').trim(); };
        await user.tab({ shift: true });
        const names = [name()];
        for (let press = 0; press < 11; press++) {
            await user.tab();
            names.push(name());
        }
        expect(names).toEqual(['Мои рецепты', 'Добавить в избранное', recipeActionsLabel, 'видео', 'Уменьшить порции', '6', 'Увеличить порции',
            'Мука пшеничная300 г', 'Яйцо1 шт.', 'Шаг 1: Тесто', 'Шаг 2: Выпекание', 'Песочное тесто, откроется в новой вкладке']);
    });
});
