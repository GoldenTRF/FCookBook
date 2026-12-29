import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeCard } from '../src/components/recipes/RecipeCard';
import { getThumbUrl } from '../src/services/recipe-images';
import { recipeService } from '../src/services/recipes';
import type { RecipeListItem } from '../src/types/recipes';
import { categories, makeRecipe, recipeId } from './recipeFixtures';
import { deferred } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// Spec: docs/ui-specs/recipe-card-0-5-0.md (frozen, issue #138) and recipe-card-0-5-0-v2.md (frozen, issue #146: UI-035..UI-040);
// the ♥ behaviour of UI-016 is superseded by favourites-page.md UI-025..UI-029 (the list owns the stored state). jsdom has no layout, media queries or container queries,
// so sizes, positions, colours, hover and touch rules are asserted as class contracts; pixels need a browser check.
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
const thumbService = vi.mocked(getThumbUrl);
vi.mock('../src/services/recipes', () => ({ recipeService: { setRecipePublished: vi.fn() } }));
const service = vi.mocked(recipeService);

const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const thumbUrl = 'https://storage.test/signed/thumb.webp?token=1';

interface CardActions { onEdit: () => void; onPublished: (published: boolean) => void; onReact: () => void; onDeleted: () => void }
interface CardFavourite { on: boolean; toggle: () => void }
function renderCard(overrides: Partial<RecipeListItem> = {}, actions?: CardActions, favourite: CardFavourite = { on: false, toggle: vi.fn() }) {
    const recipe = makeRecipe(overrides);
    const view = renderWithAuth(<RecipeCard recipe={recipe} onClick={() => undefined} actions={actions} favourite={favourite} />, memberAuth(), '/recipes');
    const link = screen.getByRole('link', { name: recipe.title });
    const card = link.parentElement;
    if (!card) throw new Error('The card link has no container');
    return { ...view, link, card, recipe };
}
const favourite = (name: RegExp | string = /избранно/) => screen.getByRole('button', { name });

beforeEach(() => {
    vi.resetAllMocks();
    thumbService.mockResolvedValue(null);
});

describe('card surface and link (UI-002, UI-003, UI-020, UI-021)', () => {
    it('UI-002 is a borderless card surface with an 8px radius and clipped content', () => {
        const { card } = renderCard();
        expect(classes(card)).toEqual(expect.arrayContaining(['bg-card', 'text-card-foreground', 'rounded-[8px]', 'overflow-hidden']));
        expect(classes(card).filter(name => /^(hover:)?border/.test(name))).toEqual([]);
    });
    it('UI-003 links the whole card to the recipe, named by the title and described by the categories', () => {
        const { link } = renderCard({ categories: [categories[2], categories[5]] });
        expect(link.getAttribute('href')).toBe(`/recipes/${recipeId}`);
        expect(screen.getByRole('link', { name: 'Пирог', description: 'Салат Десерт' })).toBe(link);
        expect(within(link).getByRole('heading', { level: 2, name: 'Пирог' })).toBeTruthy();
    });
    it('UI-003 has no description without categories and keeps ♥ outside the link', () => {
        const { link } = renderCard({ categories: [] });
        expect(link.hasAttribute('aria-describedby')).toBe(false);
        expect(link.querySelector('button')).toBeNull();
        expect(link.contains(favourite())).toBe(false);
    });
    it('UI-003 UI-016 orders the Tab stops link then ♥ and toggling ♥ does not follow the link', async () => {
        const { link } = renderCard(); const user = userEvent.setup();
        await user.tab(); expect(document.activeElement).toBe(link);
        await user.tab(); expect(document.activeElement).toBe(favourite());
        await user.click(favourite());
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });
    it('UI-020 adds the hover shadow token on hover devices only, without lift or colour change', () => {
        const { card } = renderCard();
        expect(classes(card)).toEqual(expect.arrayContaining(['hover:shadow-(--shadow-card-hover)', 'dark:hover:shadow-(--shadow-bar)']));
        expect(classes(card).some(name => /translate|hover:bg-/.test(name))).toBe(false);
    });
    it('UI-021 draws the keyboard ring 2px outside the card while the link has focus-visible', () => {
        const { card, link } = renderCard();
        expect(classes(card)).toEqual(expect.arrayContaining(['has-[>a:focus-visible]:outline-2', 'has-[>a:focus-visible]:outline-solid',
            'has-[>a:focus-visible]:outline-offset-2', 'has-[>a:focus-visible]:outline-ring']));
        expect(classes(link)).toContain('outline-none');
    });
});

describe('photo, placeholder and «Скрыт» badge (UI-004, UI-005, UI-006)', () => {
    it('UI-004 shows the decorative thumbnail at 4:3, cropped to fill', () => {
        const { link } = renderCard({ thumb_url: thumbUrl, image_thumb_path: 'a/b/thumb.webp', image_full_path: 'a/b/full.webp' });
        const image = within(link).getByAltText('');
        expect(image.getAttribute('src')).toBe(thumbUrl);
        expect(classes(image)).toEqual(expect.arrayContaining(['size-full', 'object-cover']));
        expect(classes(image.parentElement)).toContain('aspect-[4/3]');
        expect(link.querySelector('[data-slot="recipe-card-placeholder"]')).toBeNull();
    });
    it('UI-005 shows a muted area with a decorative utensils icon and no «Placeholder» text without a photo', () => {
        const { link } = renderCard();
        const placeholder = link.querySelector('[data-slot="recipe-card-placeholder"]');
        expect(classes(placeholder)).toEqual(expect.arrayContaining(['aspect-[4/3]', 'bg-muted']));
        const icon = placeholder?.querySelector('svg.lucide-utensils');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(icon ?? null)).toEqual(expect.arrayContaining(['size-8', 'text-icon']));
        expect(within(link).queryByText('Placeholder')).toBeNull();
        expect(within(link).queryByAltText('')).toBeNull();
    });
    it('UI-006 shows «Скрыт» at the top left of the photo of an unpublished recipe', () => {
        const { link } = renderCard({ is_published: false });
        const badge = within(link).getByText('Скрыт');
        const box = badge.closest('[data-slot="recipe-card-hidden-badge"]');
        expect(classes(box)).toEqual(expect.arrayContaining(['absolute', 'top-2', 'left-2', 'h-5', 'bg-popover',
            'rounded-(--radius-control)', 'text-xs', 'font-medium', 'text-popover-foreground']));
        expect(box?.querySelector('svg.lucide-eye-off')?.getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-006 shows no badge on a published recipe', () => {
        const { link } = renderCard({ is_published: true });
        expect(within(link).queryByText('Скрыт')).toBeNull();
    });
});

describe('card body (UI-007, UI-008, UI-012, UI-014, UI-035..UI-039)', () => {
    const allFacts = { cooking_time_minutes: 90, servings: 4, ingredient_count: 12, difficulty: 'medium' } as const;
    it('UI-007 stacks title, meta and categories 8px apart with 12/16/16/16 padding', () => {
        const { link } = renderCard({ ...allFacts });
        const body = within(link).getByRole('heading', { level: 2 }).closest('[data-slot="recipe-card-body"]');
        expect(classes(body)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-2', 'pt-3', 'px-4', 'pb-4']));
        expect(body?.querySelector('[data-slot="recipe-card-meta"]')).toBeTruthy();
    });
    it('UI-035 always renders the meta row and omits only the category row without categories', () => {
        const { link } = renderCard({ categories: [], cooking_time_minutes: null, ingredient_count: 0 });
        const meta = link.querySelector('[data-slot="recipe-card-meta"]');
        expect(meta).toBeTruthy();
        expect(meta?.querySelector('svg.lucide-users')).toBeTruthy();
        expect(within(link).getByText('Сложность: средне')).toBeTruthy();
        expect(within(link).queryByRole('list')).toBeNull();
    });
    it('UI-035 renders title, meta and category rows for a recipe with categories', () => {
        const { link } = renderCard({ categories: [categories[2]], cooking_time_minutes: null, ingredient_count: 0 });
        const body = link.querySelector('[data-slot="recipe-card-body"]');
        expect(within(body as HTMLElement).getByRole('heading', { level: 2 })).toBeTruthy();
        expect(body?.querySelector('[data-slot="recipe-card-meta"]')).toBeTruthy();
        expect(within(body as HTMLElement).getByRole('list')).toBeTruthy();
    });
    it('UI-008 clamps the title to two lines in text-lg semibold without a title attribute', () => {
        const title = 'Очень длинное название рецепта, которое не помещается в две строки карточки и обрезается многоточием';
        const { link } = renderCard({ title });
        const heading = within(link).getByRole('heading', { level: 2 });
        expect(heading.textContent).toBe(title);
        expect(heading.hasAttribute('title')).toBe(false);
        expect(classes(heading)).toEqual(expect.arrayContaining(['line-clamp-2', 'text-lg', 'font-semibold', 'leading-6',
            'text-card-foreground', 'wrap-anywhere']));
    });
    it('UI-036 UI-037 UI-038 UI-012 shows time and servings on the left, ingredients and difficulty on the right', () => {
        const { link } = renderCard({ ...allFacts });
        const meta = link.querySelector('[data-slot="recipe-card-meta"]');
        expect(classes(meta)).toEqual(expect.arrayContaining(['flex', 'justify-between', 'text-xs', 'text-muted-foreground']));
        const [start, end] = Array.from(meta?.children ?? []);
        expect(start.textContent).toBe('1 ч 30 мин4 порции');
        expect(start.querySelector('svg.lucide-clock')).toBeTruthy();
        expect(start.querySelector('svg.lucide-users')).toBeTruthy();
        expect(end.querySelector('svg.lucide-carrot')).toBeTruthy();
        expect(end.querySelector('svg.lucide-flame')).toBeTruthy();
        for (const icon of Array.from(meta?.querySelectorAll('svg') ?? [])) {
            expect(icon.getAttribute('aria-hidden')).toBe('true');
            expect(classes(icon)).toEqual(expect.arrayContaining(['size-3.5', 'text-icon']));
        }
    });
    it('UI-036 UI-037 shows the clock with «--:--» for an empty time, servings and difficulty, and no carrot at 0 ingredients', () => {
        const { link } = renderCard({ cooking_time_minutes: null, servings: 2, ingredient_count: 0, difficulty: 'hard' });
        const meta = link.querySelector('[data-slot="recipe-card-meta"]');
        const [start, end] = Array.from(meta?.children ?? []);
        const clock = start.querySelector('svg.lucide-clock');
        expect(clock?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(clock)).toEqual(expect.arrayContaining(['size-3.5', 'text-icon']));
        expect(start.querySelector('svg.lucide-users')).toBeTruthy();
        expect(within(start as HTMLElement).getByText('2 порции')).toBeTruthy();
        expect(end.querySelector('svg.lucide-flame')).toBeTruthy();
        expect(within(end as HTMLElement).getByText('Сложность: сложно')).toBeTruthy();
        expect(meta?.querySelector('svg.lucide-carrot')).toBeNull();
    });
    it('UI-037 hides the visible «--:--» from assistive technology and reads «Время приготовления не указано»', () => {
        const { link } = renderCard({ cooking_time_minutes: null });
        const placeholder = within(link).getByText('--:--');
        expect(placeholder.getAttribute('aria-hidden')).toBe('true');
        expect(classes(within(link).getByText('Время приготовления не указано'))).toContain('sr-only');
        // Every node that carries «--:--» sits inside an aria-hidden element.
        const visibleToAt = within(link).getAllByText(/--:--/).filter(node => !node.closest('[aria-hidden="true"]'));
        expect(visibleToAt).toEqual([]);
    });
    it.each([[20, '20 мин'], [60, '1 ч'], [90, '1 ч 30 мин'], [120, '2 ч']])('UI-037 shows a %i-minute time as «%s» next to the clock', (minutes, text) => {
        const { link } = renderCard({ cooking_time_minutes: minutes });
        const item = within(link).getByText(text);
        expect(item.querySelector('svg.lucide-clock')).toBeTruthy();
        expect(within(link).queryByText('--:--')).toBeNull();
        expect(within(link).queryByText('Время приготовления не указано')).toBeNull();
    });
    it.each([[1, '1 порция'], [2, '2 порции'], [5, '5 порций'], [11, '11 порций'], [21, '21 порция'], [22, '22 порции']])(
        'UI-038 always shows %i servings as «%s» with the users icon', (servings, text) => {
            const { link } = renderCard({ servings });
            expect(within(link).getByText(text).querySelector('svg.lucide-users')).toBeTruthy();
        });
    it('UI-012 shows «N ингр.» to the eye, reads «N ингредиентов» and hides the count on cards narrower than 320px', () => {
        const { link } = renderCard({ ingredient_count: 12 });
        const visual = within(link).getByText('12 ингр.');
        expect(visual.getAttribute('aria-hidden')).toBe('true');
        expect(classes(within(link).getByText('12 ингредиентов'))).toContain('sr-only');
        expect(classes(visual.closest('[data-slot="recipe-card-ingredients"]'))).toContain('@max-[320px]:hidden');
    });
    it('UI-012 reads a single ingredient as «1 ингредиент»', () => {
        const { link } = renderCard({ ingredient_count: 1 });
        expect(within(link).getByText('1 ингредиент')).toBeTruthy();
    });
    it.each([
        ['easy', 'легко', ['bg-primary', 'bg-accent-pressed', 'bg-accent-pressed']],
        ['medium', 'средне', ['bg-warning', 'bg-warning', 'bg-accent-pressed']],
        ['hard', 'сложно', ['bg-destructive', 'bg-destructive', 'bg-destructive']]
    ] as const)('UI-039 shows %s difficulty as a flame and dots with the text «Сложность: %s»', (difficulty, word, dots) => {
        const { link } = renderCard({ difficulty });
        expect(within(link).getByText(`Сложность: ${word}`).parentElement?.querySelector('svg.lucide-flame')?.getAttribute('aria-hidden')).toBe('true');
        const text = within(link).getByText(`Сложность: ${word}`);
        expect(classes(text)).toContain('sr-only');
        const shown = link.querySelector('[data-slot="recipe-card-difficulty-dots"]');
        expect(shown?.getAttribute('aria-hidden')).toBe('true');
        const dotNodes = Array.from(shown?.children ?? []);
        expect(dotNodes.map(dot => classes(dot).find(name => name.startsWith('bg-')))).toEqual(dots);
        for (const dot of dotNodes) expect(classes(dot)).toEqual(expect.arrayContaining(['size-1.5', 'rounded-full']));
    });
    it('UI-014 shows two chips and «+3» for five categories, describing the link with all five names', () => {
        const five = categories.slice(0, 5);
        const { link } = renderCard({ categories: five });
        expect(screen.getByRole('link', { name: 'Пирог', description: five.map(({ name }) => name).join(' ') })).toBe(link);
        const plus = within(link).getByText('+3');
        expect(plus.getAttribute('aria-hidden')).toBe('true');
        const visibleChips = within(link).getAllByRole('listitem').filter(item => !classes(item).includes('sr-only') && item !== plus);
        expect(visibleChips.map(chip => chip.textContent)).toEqual([five[0].name, five[1].name]);
        for (const chip of visibleChips) expect(classes(chip)).toEqual(expect.arrayContaining(['bg-muted', 'text-muted-foreground', 'text-xs',
            'font-medium', 'px-2', 'py-0.5', 'rounded-(--radius-control)']));
        expect(classes(plus)).toEqual(expect.arrayContaining(['text-xs', 'font-medium', 'text-muted-foreground', 'px-1']));
    });
    it('UI-014 shows no «+N» for two categories', () => {
        const { link } = renderCard({ categories: [categories[0], categories[1]] });
        expect(within(link).queryByText(/^\+\d/)).toBeNull();
        expect(within(link).getAllByRole('listitem')).toHaveLength(2);
    });
});

describe('favourite ♥ (UI-015, UI-016, UI-017, UI-018)', () => {
    it('favourites-page UI-016 UI-025 shows the state the list gives it, with the names of UI-016', () => {
        const { unmount } = renderCard({}, undefined, { on: true, toggle: vi.fn() });
        const on = favourite('Убрать из избранного: Пирог');
        expect(on.getAttribute('aria-pressed')).toBe('true');
        expect(classes(on.querySelector('svg'))).toEqual(expect.arrayContaining(['fill-destructive', 'text-destructive']));
        unmount();
        renderCard({}, undefined, { on: false, toggle: vi.fn() });
        expect(favourite('В избранное: Пирог').getAttribute('aria-pressed')).toBe('false');
    });
    it('favourites-page UI-025 UI-026 asks the list to toggle on click, Enter and Space, without a state of its own or navigation', async () => {
        const toggle = vi.fn();
        renderCard({}, undefined, { on: false, toggle }); const user = userEvent.setup();
        const button = favourite('В избранное: Пирог');
        await user.click(button);
        button.focus(); await user.keyboard('{Enter}');
        await user.keyboard(' ');
        expect(toggle).toHaveBeenCalledTimes(3);
        // The list owns the state (UI-026 flips it there); the card does not change by itself.
        expect(button.getAttribute('aria-pressed')).toBe('false');
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });
    it('UI-015 UI-018 sits 8px from the photo corner as a 32px card-coloured button with a 44px touch area and a keyboard ring', () => {
        renderCard();
        expect(classes(favourite())).toEqual(expect.arrayContaining(['absolute', 'top-2', 'right-2', 'size-8', 'rounded-(--radius-control)',
            'bg-card', 'text-secondary-foreground', 'hover:bg-accent', 'active:bg-accent-pressed',
            '[@media(hover:none)]:after:absolute', '[@media(hover:none)]:after:-inset-1.5',
            'focus-visible:ring-2', 'focus-visible:ring-ring', 'focus-visible:ring-offset-2', 'focus-visible:ring-offset-card']));
        expect(classes(favourite().querySelector('svg.lucide-heart'))).toContain('size-4');
    });
    // favourites-page UI-030: the look is unchanged; the on state now comes from the list.
    it('UI-015 fills and strokes the heart with --destructive when on', () => {
        renderCard({}, undefined, { on: true, toggle: vi.fn() });
        expect(classes(favourite().querySelector('svg.lucide-heart'))).toEqual(expect.arrayContaining(['fill-destructive', 'text-destructive']));
    });
    it('UI-017 hides an off ♥ on hover devices until the card is hovered or holds focus, and always shows an on ♥', () => {
        const { unmount } = renderCard();
        const hidden = ['[@media(hover:hover)]:opacity-0', '[@media(hover:hover)]:group-hover/card:opacity-100',
            '[@media(hover:hover)]:group-focus-within/card:opacity-100'];
        expect(classes(favourite())).toEqual(expect.arrayContaining(hidden));
        unmount();
        renderCard({}, undefined, { on: true, toggle: vi.fn() });
        expect(classes(favourite()).filter(name => /:opacity-(0|100)$/.test(name))).toEqual([]);
    });
});

describe('⋯ action menu (UI-003, UI-008, UI-017, UI-019, UI-022..UI-026)', () => {
    type User = ReturnType<typeof userEvent.setup>;
    const ownCard = (overrides: Partial<RecipeListItem> = {}) => {
        const actions = { onEdit: vi.fn(), onPublished: vi.fn(), onReact: vi.fn(), onDeleted: vi.fn() };
        return { ...renderCard(overrides, actions), actions };
    };
    // An open menu is modal: the rest of the page, ⋯ included, is aria-hidden meanwhile.
    const trigger = () => screen.getByRole('button', { name: 'Действия: Пирог', hidden: true });
    const openMenu = async (user: User) => { await user.click(trigger()); return screen.findByRole('menu'); };
    it('UI-019 renders no ⋯ without own-recipe actions', () => {
        renderCard();
        expect(screen.queryByRole('button', { name: /^Действия/ })).toBeNull();
    });
    it('UI-003 UI-019 renders ⋯ outside the link as a menu button after ♥ in the Tab order', async () => {
        const { link } = ownCard(); const user = userEvent.setup();
        expect(trigger().getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        expect(link.contains(trigger())).toBe(false);
        await user.tab(); await user.tab(); await user.tab();
        expect(document.activeElement).toBe(trigger());
    });
    it('UI-008 keeps 8px between the title and ⋯ at the right end of the title row', () => {
        const { link } = ownCard();
        expect(classes(within(link).getByRole('heading', { level: 2 }))).toContain('pr-9');
    });
    it('UI-008 gives the title the full row without ⋯', () => {
        const { link } = renderCard();
        expect(classes(within(link).getByRole('heading', { level: 2 }))).not.toContain('pr-9');
    });
    it('UI-019 is a 28px icon button with accent hover/open, accent-pressed press, a 44px touch area and an outside keyboard ring', () => {
        ownCard();
        expect(classes(trigger())).toEqual(expect.arrayContaining(['size-7', 'rounded-(--radius-control)', 'text-secondary-foreground',
            'hover:bg-accent', 'aria-expanded:bg-accent', 'active:bg-accent-pressed', '[@media(hover:none)]:after:absolute',
            '[@media(hover:none)]:after:-inset-2', 'focus-visible:outline-2', 'focus-visible:outline-solid', 'focus-visible:outline-offset-2',
            'focus-visible:outline-ring']));
        expect(classes(trigger()).filter(name => /^(bg-(?!clip)|border-border)/.test(name))).toEqual(['bg-transparent']);
        expect(classes(trigger().querySelector('svg.lucide-ellipsis'))).toContain('size-4');
    });
    // recipe-action-menu UI-010 supersedes the 200px width, UI-004 the item list (separator and «Удалить» added).
    it('UI-022 recipe-action-menu UI-004 UI-010 opens a 288px menu below ⋯ listing the Manager items for a published recipe', async () => {
        ownCard(); const user = userEvent.setup();
        const menu = await openMenu(user);
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(classes(menu)).toEqual(expect.arrayContaining(['w-[288px]', 'rounded-(--radius-control)', 'bg-popover', 'p-1',
            'shadow-(--shadow-menu)']));
        expect(classes(menu).some(name => /^border$|^ring-1$/.test(name))).toBe(false);
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить']);
        // Lucide names `SmilePlus` by its newer name first; its last class is the requested icon name.
        expect(items.map(item => [...item.querySelector('svg')?.classList ?? []].filter(name => name.startsWith('lucide-')).at(-1)))
            .toEqual(['lucide-smile-plus', 'lucide-link', 'lucide-pencil', 'lucide-folder', 'lucide-eye-off', 'lucide-trash-2']);
        for (const item of items) expect(item.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(within(menu).getAllByRole('separator')).toHaveLength(1);
    });
    it('recipe-action-menu UI-004 has Опубликовать before the separator and «Удалить» for an unpublished recipe', async () => {
        ownCard({ is_published: false }); const user = userEvent.setup();
        const menu = await openMenu(user);
        const items = within(menu).getAllByRole('menuitem');
        expect(items.at(-2)?.textContent).toBe('Опубликовать');
        expect(items.at(-2)?.querySelector('svg.lucide-eye')).toBeTruthy();
    });
    it('UI-024 gives items 44px below 1024px and 32px from 1024px, 16px icons and an accent highlight without a ring', async () => {
        ownCard(); const user = userEvent.setup();
        const item = within(await openMenu(user)).getByRole('menuitem', { name: 'Изменить' });
        expect(classes(item)).toEqual(expect.arrayContaining(['h-11', 'lg:h-8', 'px-2', 'gap-2', 'rounded-(--radius-control)', 'text-sm',
            'text-popover-foreground', 'whitespace-nowrap', 'focus:bg-accent', 'focus:text-popover-foreground']));
        expect(classes(item).some(name => /ring/.test(name) && !/^focus-visible:ring-0$/.test(name))).toBe(false);
        expect(classes(item.querySelector('svg'))).toEqual(expect.arrayContaining(['size-4', 'text-icon']));
    });
    // recipe-groups-dialog UI-001 supersedes the disabled «Группы…» here: it is enabled for the creator.
    it('UI-025 recipe-groups-dialog UI-001 shows Поделиться disabled at half opacity, activating it keeps the menu open; Группы… is enabled', async () => {
        const { actions } = ownCard(); const user = userEvent.setup();
        const menu = await openMenu(user);
        expect(within(menu).getByRole('menuitem', { name: 'Группы…' }).hasAttribute('aria-disabled')).toBe(false);
        const item = within(menu).getByRole('menuitem', { name: 'Поделиться' });
        expect(item.getAttribute('aria-disabled')).toBe('true');
        expect(classes(item)).toContain('data-disabled:opacity-50');
        await user.click(item);
        expect(screen.getByRole('menu')).toBe(menu);
        expect(actions.onEdit).not.toHaveBeenCalled();
        expect(service.setRecipePublished).not.toHaveBeenCalled();
    });
    it('UI-026 closes on Escape and returns focus to ⋯', async () => {
        ownCard(); const user = userEvent.setup();
        trigger().focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('menu')).toBeTruthy();
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('menu')).toBeNull();
        expect(document.activeElement).toBe(trigger());
    });
    it('UI-027 Изменить closes the menu and asks the page to open the edit form', async () => {
        const { actions } = ownCard(); const user = userEvent.setup();
        await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Изменить' }));
        expect(screen.queryByRole('menu')).toBeNull();
        expect(actions.onEdit).toHaveBeenCalledOnce();
    });
    it('UI-017 hides ♥ on hover devices while the menu is open, also when ♥ is on', async () => {
        renderCard({}, { onEdit: vi.fn(), onPublished: vi.fn(), onReact: vi.fn(), onDeleted: vi.fn() }, { on: true, toggle: vi.fn() });
        const user = userEvent.setup();
        await openMenu(user);
        const heart = screen.getByRole('button', { name: 'Убрать из избранного: Пирог', hidden: true });
        expect(classes(heart)).toContain('[@media(hover:hover)]:opacity-0');
        expect(classes(heart).some(name => /group-(hover|focus-within)\/card:opacity-100/.test(name))).toBe(false);
        await user.keyboard('{Escape}');
        expect(classes(heart)).not.toContain('[@media(hover:hover)]:opacity-0');
    });
});

describe('publish/hide confirmation (UI-028..UI-033)', () => {
    type User = ReturnType<typeof userEvent.setup>;
    const ownCard = (overrides: Partial<RecipeListItem> = {}) => {
        const actions = { onEdit: vi.fn(), onPublished: vi.fn(), onReact: vi.fn(), onDeleted: vi.fn() };
        return { ...renderCard(overrides, actions), actions };
    };
    const trigger = () => screen.getByRole('button', { name: 'Действия: Пирог', hidden: true });
    async function choose(user: User, item: 'Скрыть' | 'Опубликовать') {
        await user.click(trigger());
        await user.click(await screen.findByRole('menuitem', { name: item }));
        return screen.findByRole('alertdialog');
    }
    const button = (dialog: HTMLElement, name: string) => within(dialog).getByRole('button', { name });
    it.each([
        [true, 'Скрыть', 'Скрыть рецепт?', 'Рецепт станет доступен только вам.'],
        [false, 'Опубликовать', 'Опубликовать рецепт?', 'Рецепт будет доступен всем.']
    ] as const)('UI-028 asks before changing a recipe with is_published=%s via «%s»', async (published, action, title, text) => {
        ownCard({ is_published: published }); const user = userEvent.setup();
        const dialog = await choose(user, action);
        expect(screen.getByRole('alertdialog', { name: title, description: text })).toBe(dialog);
        expect(within(dialog).getAllByRole('button').map(element => element.textContent)).toEqual(['Отмена', action]);
        expect(service.setRecipePublished).not.toHaveBeenCalled();
    });
    it('UI-029 lays the dialog out per the design: 440px from 768px, full width minus 32px below, buttons stacked confirm first', async () => {
        ownCard(); const user = userEvent.setup();
        const dialog = await choose(user, 'Скрыть');
        expect(classes(dialog)).toEqual(expect.arrayContaining(['bg-popover', 'text-popover-foreground', 'rounded-[14px]', 'p-6',
            'shadow-(--shadow-menu)', 'w-[calc(100vw-2rem)]', 'md:w-[440px]']));
        expect(classes(document.querySelector('[data-slot="recipe-publication-overlay"]'))).toContain('bg-overlay');
        expect(classes(within(dialog).getByRole('heading', { name: 'Скрыть рецепт?' }))).toEqual(expect.arrayContaining(['text-lg',
            'font-semibold', 'leading-7', 'text-popover-foreground']));
        expect(classes(within(dialog).getByText('Рецепт станет доступен только вам.'))).toEqual(expect.arrayContaining(['mt-2', 'text-sm',
            'text-muted-foreground']));
        const cancel = button(dialog, 'Отмена');
        const confirm = button(dialog, 'Скрыть');
        expect(classes(cancel.parentElement)).toEqual(expect.arrayContaining(['flex', 'flex-col-reverse', 'gap-2', 'md:flex-row', 'md:justify-end']));
        expect(cancel.getAttribute('data-variant')).toBe('outline');
        expect(confirm.getAttribute('data-variant')).toBe('default');
        for (const element of [cancel, confirm]) expect(classes(element)).toEqual(expect.arrayContaining(['h-11', 'w-full', 'md:w-auto']));
    });
    it('UI-030 focuses Отмена first; Escape closes without a request and returns focus to ⋯', async () => {
        const { actions } = ownCard(); const user = userEvent.setup();
        const dialog = await choose(user, 'Скрыть');
        expect(document.activeElement).toBe(button(dialog, 'Отмена'));
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(document.activeElement).toBe(trigger());
        expect(service.setRecipePublished).not.toHaveBeenCalled();
        expect(actions.onPublished).not.toHaveBeenCalled();
    });
    it('UI-030 closes on Отмена to ⋯ and stays open on an outside click', async () => {
        ownCard(); const user = userEvent.setup();
        let dialog = await choose(user, 'Скрыть');
        await user.click(button(dialog, 'Отмена'));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(document.activeElement).toBe(trigger());
        dialog = await choose(user, 'Скрыть');
        const overlay = document.querySelector('[data-slot="recipe-publication-overlay"]');
        if (!overlay) throw new Error('No overlay');
        await user.click(overlay);
        expect(screen.getByRole('alertdialog')).toBe(dialog);
    });
    it('UI-031 disables both buttons while the request runs, ignores Escape and sends one request', async () => {
        const request = deferred<boolean>(); service.setRecipePublished.mockReturnValue(request.promise);
        const { actions } = ownCard(); const user = userEvent.setup();
        const dialog = await choose(user, 'Скрыть');
        await user.click(button(dialog, 'Скрыть'));
        await user.click(button(dialog, 'Скрыть'));
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, false);
        expect((button(dialog, 'Отмена') as HTMLButtonElement).disabled).toBe(true);
        expect((button(dialog, 'Скрыть') as HTMLButtonElement).disabled).toBe(true);
        expect(button(dialog, 'Скрыть').querySelector('svg.lucide-loader-circle')).toBeTruthy();
        await user.keyboard('{Escape}');
        expect(screen.getByRole('alertdialog')).toBe(dialog);
        await act(async () => { request.resolve(false); await request.promise; });
        expect(actions.onPublished).toHaveBeenCalledExactlyOnceWith(false);
    });
    it('UI-032 closes on success, reports the stored status and returns focus to ⋯', async () => {
        service.setRecipePublished.mockResolvedValue(true);
        const { actions } = ownCard({ is_published: false }); const user = userEvent.setup();
        await user.click(button(await choose(user, 'Опубликовать'), 'Опубликовать'));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(service.setRecipePublished).toHaveBeenCalledExactlyOnceWith(recipeId, true);
        expect(actions.onPublished).toHaveBeenCalledExactlyOnceWith(true);
        expect(document.activeElement).toBe(trigger());
    });
    it.each([
        [true, 'Скрыть', 'Не удалось скрыть рецепт. Попробуйте ещё раз.'],
        [false, 'Опубликовать', 'Не удалось опубликовать рецепт. Попробуйте ещё раз.']
    ] as const)('UI-033 keeps the dialog of is_published=%s open with an alert on failure and allows a retry', async (published, action, error) => {
        service.setRecipePublished.mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(!published);
        const { actions } = ownCard({ is_published: published }); const user = userEvent.setup();
        const dialog = await choose(user, action);
        await user.click(button(dialog, action));
        const alert = await within(dialog).findByRole('alert');
        expect(alert.textContent).toBe(error);
        expect(classes(alert)).toEqual(expect.arrayContaining(['text-sm', 'text-destructive']));
        expect((button(dialog, action) as HTMLButtonElement).disabled).toBe(false);
        expect((button(dialog, 'Отмена') as HTMLButtonElement).disabled).toBe(false);
        expect(actions.onPublished).not.toHaveBeenCalled();
        await user.click(button(dialog, action));
        expect(actions.onPublished).toHaveBeenCalledExactlyOnceWith(!published);
        expect(service.setRecipePublished).toHaveBeenCalledTimes(2);
    });
    it('UI-033 clears the error when the dialog closes', async () => {
        service.setRecipePublished.mockRejectedValue(new Error('denied'));
        ownCard(); const user = userEvent.setup();
        let dialog = await choose(user, 'Скрыть');
        await user.click(button(dialog, 'Скрыть'));
        await within(dialog).findByRole('alert');
        await user.click(button(dialog, 'Отмена'));
        dialog = await choose(user, 'Скрыть');
        expect(within(dialog).queryByRole('alert')).toBeNull();
    });
    it('ignores a result that arrives after the card is gone', async () => {
        const request = deferred<boolean>(); service.setRecipePublished.mockReturnValue(request.promise);
        const { actions, unmount } = ownCard(); const user = userEvent.setup();
        await user.click(button(await choose(user, 'Скрыть'), 'Скрыть'));
        unmount();
        await act(async () => { request.resolve(false); await request.promise; });
        expect(actions.onPublished).not.toHaveBeenCalled();
    });
});
