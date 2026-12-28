import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FavouriteGhostCard } from '../src/components/recipes/FavouriteGhostCard';
import type { UnavailableFavoriteRecipe } from '../src/types/recipes';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// docs/ui-specs/favourites-ghost-card.md UI-003..UI-013, UI-018, UI-019: the «Избранное» card of a hidden or deleted recipe
// («призрак») and its confirmation. jsdom has no layout or media queries, so sizes, positions and colours are class contracts.
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
vi.mock('../src/services/recipes', () => ({ recipeService: {} }));

const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const statusText = 'Рецепт удалён или скрыт автором';
const thumbUrl = 'https://storage.test/signed/snapshots/recipe-pancakes/thumb.webp?token=1';

function makeGhost(overrides: Partial<UnavailableFavoriteRecipe> = {}): UnavailableFavoriteRecipe {
    return { id: 'recipe-pancakes', title: 'Блины на молоке', categories: [{ id: 'breakfast', name: 'Завтраки' }, { id: 'baking', name: 'Выпечка' }],
        creator_name: 'anna', image_thumb_path: 'snapshots/recipe-pancakes/thumb.webp', thumb_url: thumbUrl, favorited_at: '2026-12-20T10:00:00Z',
        cooking_time_minutes: 30, servings: 4, difficulty: 'easy', ingredient_count: 7, is_unavailable: true, ...overrides };
}
function renderGhost(overrides: Partial<UnavailableFavoriteRecipe> = {}) {
    const onRemove = vi.fn();
    const user = userEvent.setup();
    const view = renderWithAuth(<FavouriteGhostCard recipe={makeGhost(overrides)} onRemove={onRemove} />, memberAuth(), '/favourites');
    const card = () => screen.getByRole('article', { name: overrides.title ?? 'Блины на молоке' });
    return { ...view, user, onRemove, card };
}
const heart = () => screen.getByRole('button', { name: 'Убрать из избранного: Блины на молоке', pressed: true });
const removeButton = () => screen.getAllByRole('button', { name: 'Убрать из избранного: Блины на молоке' })
    .find(button => !button.hasAttribute('aria-pressed'));

beforeEach(() => { vi.clearAllMocks(); });

describe('ghost card (UI-003..UI-010, UI-018, UI-019)', () => {
    it('UI-003 shows the snapshot title, facts and dish types, without ⋯, reactions or the «Скрыт» badge', () => {
        const { card } = renderGhost();
        const ghost = within(card());
        expect(ghost.getByRole('heading', { level: 2, name: 'Блины на молоке' })).toBeTruthy();
        for (const text of ['30 мин', '4 порции', '7 ингр.', 'Завтраки', 'Выпечка']) expect(ghost.getByText(text)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Действия: Блины на молоке' })).toBeNull();
        expect(ghost.queryByText('Скрыт')).toBeNull();
        expect(card().querySelector('[data-slot="recipe-card-reactions"]')).toBeNull();
        expect(classes(card())).toEqual(expect.arrayContaining(['bg-card', 'rounded-[8px]', 'overflow-hidden', '@container']));
        expect(classes(ghost.getByRole('heading', { level: 2 }))).toEqual(expect.arrayContaining(['truncate', 'text-lg', 'leading-6', 'font-semibold', 'text-card-foreground']));
    });
    it('UI-004 is not a link, is not focusable itself and has no hover look; clicking the title stays on /favourites', async () => {
        const { card, user } = renderGhost();
        expect(within(card()).queryAllByRole('link')).toEqual([]);
        expect(card().hasAttribute('tabindex')).toBe(false);
        expect(classes(card()).some(name => name.startsWith('hover:'))).toBe(false);
        await user.click(within(card()).getByRole('heading', { level: 2 }));
        expect(screen.getByTestId('location').textContent).toBe('/favourites');
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it('UI-005 UI-018 centres the status label on the photo: a token-coloured pill with a hidden eye-off icon', () => {
        const { card } = renderGhost();
        const label = within(card()).getByText(statusText);
        const pill = label.closest('[data-slot="recipe-status-label"]');
        expect(pill).toBeTruthy();
        expect(classes(pill)).toEqual(expect.arrayContaining(['bg-foreground', 'text-card', 'rounded-full', 'px-3', 'py-1', 'gap-2',
            'text-sm', 'leading-5', 'font-semibold', 'text-center', 'max-w-full']));
        const icon = pill?.querySelector('svg');
        expect(classes(icon)).toEqual(expect.arrayContaining(['lucide-eye-off', 'size-4']));
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(pill?.parentElement)).toEqual(expect.arrayContaining(['absolute', 'inset-0', 'grid', 'place-items-center', 'px-4']));
    });
    it('UI-006 dims the decorative snapshot photo to 40 % on the card colour', () => {
        const { card } = renderGhost();
        const image = card().querySelector('img');
        expect(image?.getAttribute('src')).toBe(thumbUrl);
        expect(image?.getAttribute('alt')).toBe('');
        expect(classes(image)).toEqual(expect.arrayContaining(['opacity-40', 'object-cover']));
        expect(classes(image?.parentElement)).toEqual(expect.arrayContaining(['aspect-[4/3]', 'bg-card']));
        expect(classes(heart()).some(name => name.startsWith('opacity-'))).toBe(false);
    });
    it('UI-006 shows the photo placeholder with the label when there is no photo copy, or when the photo fails to load', () => {
        const { card, unmount } = renderGhost({ thumb_url: null, image_thumb_path: null });
        expect(card().querySelector('img')).toBeNull();
        expect(card().querySelector('[data-slot="recipe-card-placeholder"]')).toBeTruthy();
        expect(within(card()).getByText(statusText)).toBeTruthy();
        unmount();
        const failing = renderGhost();
        const image = failing.card().querySelector('img');
        if (!image) throw new Error('The ghost has no photo');
        fireEvent.error(image);
        expect(failing.card().querySelector('img')).toBeNull();
        expect(failing.card().querySelector('[data-slot="recipe-card-placeholder"]')).toBeTruthy();
    });
    it('UI-007 UI-019 has the full-width Outline button «Убрать из избранного», 44 px below 768 px and 40 px from 768 px', () => {
        renderGhost();
        const button = removeButton();
        expect(button?.textContent).toBe('Убрать из избранного');
        expect(classes(button)).toEqual(expect.arrayContaining(['w-full', 'h-11', 'md:h-10', 'border-input', 'bg-card', 'text-foreground',
            'rounded-(--radius-control)']));
        expect(classes(button?.parentElement)).toEqual(expect.arrayContaining(['px-4', 'pb-4']));
    });
    it('UI-008 shows the ♥ on; activating it opens the confirmation without removing and keeps it pressed', async () => {
        const { user, onRemove } = renderGhost();
        expect(heart().getAttribute('aria-pressed')).toBe('true');
        await user.click(heart());
        expect(screen.getByRole('alertdialog', { name: 'Убрать из избранного?' })).toBeTruthy();
        expect(onRemove).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Убрать из избранного: Блины на молоке', pressed: true, hidden: true }).getAttribute('aria-pressed')).toBe('true');
    });
    it('UI-010 is an article described by the status label, with Tab order ♥ then the button', async () => {
        const { card, user } = renderGhost();
        expect(card().tagName).toBe('ARTICLE');
        const describedBy = card().getAttribute('aria-describedby') ?? '';
        expect(document.getElementById(describedBy)?.textContent).toBe(statusText);
        await user.tab();
        expect(document.activeElement).toBe(heart());
        await user.tab();
        expect(document.activeElement).toBe(removeButton());
    });
});

describe('remove confirmation (UI-011..UI-014, UI-019)', () => {
    const dialog = () => screen.getByRole('alertdialog', { name: 'Убрать из избранного?' });
    const keep = () => within(dialog()).getByRole('button', { name: 'Оставить' });
    const confirm = () => within(dialog()).getByRole('button', { name: 'Удалить' });
    it('UI-011 shows the exact texts, «Оставить» before «Удалить» in a row from 768 px and «Удалить» on top below', async () => {
        const { user } = renderGhost();
        await user.click(removeButton() as HTMLElement);
        expect(within(dialog()).getByText('Карточку можно убрать из избранного или оставить. Если автор снова опубликует рецепт, она снова откроется.'))
            .toBeTruthy();
        const buttons = within(dialog()).getAllByRole('button');
        expect(buttons.map(button => button.textContent)).toEqual(['Оставить', 'Удалить']);
        expect(classes(keep().parentElement)).toEqual(expect.arrayContaining(['flex', 'flex-col-reverse', 'gap-2', 'md:flex-row', 'md:justify-end']));
        expect(classes(dialog())).toEqual(expect.arrayContaining(['w-[calc(100vw-2rem)]', 'md:w-[440px]', 'bg-popover', 'shadow-(--shadow-menu)']));
        expect(classes(keep())).toEqual(expect.arrayContaining(['w-full', 'md:w-auto', 'h-11']));
        expect(classes(confirm())).toEqual(expect.arrayContaining(['w-full', 'md:w-auto', 'h-11', 'bg-destructive', 'text-primary-foreground']));
        expect(document.querySelector('[data-slot="remove-favourite-overlay"]')?.getAttribute('class')).toContain('bg-overlay');
    });
    it('UI-012 is labelled and described, focuses «Оставить» on open and keeps Tab inside', async () => {
        const { user } = renderGhost();
        await user.click(heart());
        const describedBy = dialog().getAttribute('aria-describedby') ?? '';
        expect(document.getElementById(describedBy)?.textContent).toMatch(/^Карточку можно убрать/);
        expect(document.activeElement).toBe(keep());
        await user.tab();
        expect(document.activeElement).toBe(confirm());
        await user.tab();
        expect(document.activeElement).toBe(keep());
    });
    it('UI-013 «Оставить» closes without removal and returns focus to the ♥ that opened it', async () => {
        const { user, onRemove } = renderGhost();
        await user.click(heart());
        await user.click(keep());
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(onRemove).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(heart());
    });
    it('UI-013 Escape closes and returns focus to the button that opened it; a scrim click does not close', async () => {
        const { user, onRemove } = renderGhost();
        await user.click(removeButton() as HTMLElement);
        const overlay = document.querySelector('[data-slot="remove-favourite-overlay"]');
        if (!overlay) throw new Error('No scrim');
        await user.pointer({ keys: '[MouseLeft]', target: overlay });
        expect(dialog()).toBeTruthy();
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(onRemove).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(removeButton());
    });
    it('UI-014 «Удалить» closes the dialog at once without a busy state and removes once', async () => {
        const { user, onRemove } = renderGhost();
        await user.click(heart());
        await user.click(confirm());
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(onRemove).toHaveBeenCalledOnce();
    });
});
