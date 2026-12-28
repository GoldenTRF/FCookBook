import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeCard } from '../src/components/recipes/RecipeCard';
import { getThumbUrl } from '../src/services/recipe-images';
import type { RecipeListItem, RecipeReactionSummary } from '../src/types/recipes';
import { categories, makeRecipe } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// docs/ui-specs/recipe-reactions.md, the card summary row (UI-001..UI-003, UI-005, UI-006, UI-008..UI-012, UI-031,
// UI-035). jsdom has no layout or computed theme: sizes, colours and wrapping are class contracts; pixels need a browser check.
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
vi.mock('../src/services/recipes', () => ({ recipeService: { setRecipePublished: vi.fn(), setRecipeReaction: vi.fn() } }));

const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const summary = (counts: Partial<RecipeReactionSummary['counts']>, own: RecipeReactionSummary['own'] = null): RecipeReactionSummary =>
    ({ counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0, ...counts }, own });
function renderCard(overrides: Partial<RecipeListItem> = {}, pending?: boolean) {
    const recipe = makeRecipe(overrides);
    const reactions = pending === undefined ? undefined : { summary: recipe.reactions, pending };
    renderWithAuth(<RecipeCard recipe={recipe} onClick={() => undefined} reactions={reactions} favourite={{ on: false, toggle: vi.fn() }} />, memberAuth(), '/recipes');
    return screen.getByRole('link', { name: recipe.title });
}
const group = () => screen.getByRole('group', { name: 'Реакции' });
/** The chip element that carries the given accessible text. */
const chip = (text: string) => {
    const element = within(group()).getByText(text).parentElement;
    if (!element) throw new Error(`No chip for ${text}`);
    return element;
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getThumbUrl).mockResolvedValue(null);
});

describe('card reactions row', () => {
    it('UI-001 UI-002 UI-011 shows one chip per reaction above 0 in the fixed order with «<Имя>: <число>» texts', () => {
        renderCard({ reactions: summary({ like: 12, dislike: 2, love: 3, skull: 4, star: 1 }) });
        expect([...group().children].map(element => element.textContent)).toEqual([
            '👍12Нравится: 12', '👎2Не нравится: 2', '❤️3Люблю: 3', '💀4Жуть: 4', '⭐1Звезда: 1'
        ]);
    });
    it('UI-002 UI-011 renders exactly the chips with counts and marks the own one as «ваша реакция»', () => {
        renderCard({ reactions: summary({ like: 12, love: 3, star: 1 }, 'love') });
        expect(group().children).toHaveLength(3);
        for (const text of ['Нравится: 12', 'Люблю: 3, ваша реакция', 'Звезда: 1']) expect(within(group()).getByText(text)).toBeTruthy();
        expect(within(group()).queryByText(/Не нравится|Жуть/)).toBeNull();
    });
    it('UI-002 UI-012 renders no «Реакции» group when every count is 0', () => {
        const link = renderCard();
        expect(screen.queryByRole('group', { name: 'Реакции' })).toBeNull();
        expect(link.querySelector('[data-slot="recipe-card-reactions"]')).toBeNull();
    });
    it('UI-003 shows the short count to the eye and the exact number in the accessible text', () => {
        renderCard({ reactions: summary({ like: 1250 }) });
        const like = chip('Нравится: 1250');
        expect(within(like).getByText('1.2K').getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-005 hides every emoji glyph from assistive technology', () => {
        renderCard({ reactions: summary({ like: 1, love: 2 }, 'like') });
        for (const emoji of ['👍', '❤️']) expect(within(group()).getByText(emoji).getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-011 keeps the chips display only: no buttons, no Tab stop, no click behaviour', async () => {
        const link = renderCard({ reactions: summary({ like: 12, love: 3 }, 'love') });
        const user = userEvent.setup();
        expect(within(group()).queryAllByRole('button')).toEqual([]);
        for (const element of group().querySelectorAll('*')) expect(element.hasAttribute('tabindex')).toBe(false);
        await user.tab();
        expect(document.activeElement).toBe(link);
        await user.tab();
        expect(group().contains(document.activeElement)).toBe(false);
    });
    it('UI-011 UI-034 wraps left-aligned chips 6px apart across the body width', () => {
        renderCard({ reactions: summary({ like: 1, love: 2 }) });
        expect(classes(group())).toEqual(expect.arrayContaining(['flex', 'flex-wrap', 'gap-1.5']));
        expect(classes(group())).not.toContain('overflow-x-auto');
    });
    it('UI-012 renders the reactions row last in the body, after the category row', () => {
        const link = renderCard({ categories: [categories[2]], reactions: summary({ like: 1 }) });
        const body = link.querySelector('[data-slot="recipe-card-body"]');
        expect(body?.lastElementChild).toBe(group());
        expect(body?.children).toHaveLength(4);
    });
    it('UI-012 renders the reactions row right after the meta row without dish types', () => {
        const link = renderCard({ categories: [], reactions: summary({ like: 1 }) });
        const meta = link.querySelector('[data-slot="recipe-card-meta"]');
        expect(meta?.nextElementSibling).toBe(group());
    });
});

describe('card chip look', () => {
    it('UI-006 makes a Compact chip: 28px high, 4/8 padding, 4px gap, 5px radius, --muted, 14px emoji, 12px/500 muted count', () => {
        renderCard({ reactions: summary({ like: 12 }) });
        const like = chip('Нравится: 12');
        expect(classes(like)).toEqual(expect.arrayContaining(['h-7', 'py-1', 'px-2', 'gap-1', 'rounded-(--radius-control)', 'bg-muted', 'shrink-0']));
        expect(classes(within(like).getByText('👍'))).toEqual(expect.arrayContaining(['text-sm/5']));
        expect(classes(within(like).getByText('12'))).toEqual(expect.arrayContaining(['text-xs', 'font-medium', 'text-muted-foreground']));
    });
    it('UI-008 marks the own chip with --sidebar-active-item, a 600 --foreground count and a hidden 12px check', () => {
        renderCard({ reactions: summary({ like: 12, love: 3 }, 'love') });
        const own = chip('Люблю: 3, ваша реакция');
        expect(classes(own)).toContain('bg-sidebar-active-item');
        expect(classes(own)).not.toContain('bg-muted');
        expect(classes(within(own).getByText('3'))).toEqual(expect.arrayContaining(['font-semibold', 'text-foreground']));
        const check = own.querySelector('svg.lucide-check');
        expect(check?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(check)).toEqual(expect.arrayContaining(['size-3', 'text-foreground']));
        const other = chip('Нравится: 12');
        expect(other.querySelector('svg')).toBeNull();
        expect(classes(within(other).getByText('12'))).not.toContain('font-semibold');
    });
    it('UI-009 gives card chips no hover, pressed or focus state', () => {
        renderCard({ reactions: summary({ like: 12, love: 3 }, 'love') });
        for (const element of [chip('Нравится: 12'), chip('Люблю: 3, ваша реакция')]) {
            expect(classes(element).filter(name => /^(hover|active|focus-visible):/.test(name))).toEqual([]);
        }
    });
    it('UI-010 UI-031 shows the spinner instead of the check and aria-busy on the own chip while saving', () => {
        renderCard({ reactions: summary({ like: 12, love: 3 }, 'love') }, true);
        const own = chip('Люблю: 3, ваша реакция');
        expect(own.getAttribute('aria-busy')).toBe('true');
        expect(own.querySelector('svg.lucide-check')).toBeNull();
        const spinner = own.querySelector('svg.lucide-loader-circle');
        expect(spinner?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(spinner)).toEqual(expect.arrayContaining(['size-3', 'text-muted-foreground', 'animate-spin', 'motion-reduce:animate-none']));
        expect(classes(own)).toContain('bg-sidebar-active-item');
        expect(classes(own).filter(name => name.startsWith('opacity-'))).toEqual([]);
        expect(group().hasAttribute('aria-busy')).toBe(false);
    });
    it('UI-031 marks the group busy while a removal saves (no own chip)', () => {
        renderCard({ reactions: summary({ like: 12 }) }, true);
        expect(group().getAttribute('aria-busy')).toBe('true');
        expect(group().querySelector('svg.lucide-loader-circle')).toBeNull();
    });
    it('UI-032 has no busy mark when not saving', () => {
        renderCard({ reactions: summary({ like: 12, love: 3 }, 'love') }, false);
        expect(document.querySelector('[aria-busy="true"]')).toBeNull();
        expect(chip('Люблю: 3, ваша реакция').querySelector('svg.lucide-check')).toBeTruthy();
    });
    it('UI-035 uses semantic tokens only, no hex colours', () => {
        renderCard({ reactions: summary({ like: 12, love: 3 }, 'love') }, true);
        expect(group().outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    });
});
