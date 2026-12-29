import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GroupGhostCard } from '../src/components/groups/GroupGhostCard';
import { makeGroupGhost } from './recipeFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// docs/ui-specs/group-ghost-card.md UI-006 … UI-010 (inherits favourites-ghost-card.md): the group page card of a hidden or
// deleted recipe and its confirmation. jsdom has no layout or media queries, so sizes and positions are class contracts.
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
vi.mock('../src/services/recipes', () => ({ recipeService: {} }));

const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const statusText = 'Рецепт удалён или скрыт автором';

function renderGhost() {
    const onRemove = vi.fn();
    const user = userEvent.setup();
    renderWithAuth(<GroupGhostCard recipe={makeGroupGhost()} groupName="Любимые" onRemove={onRemove} />, memberAuth(), '/groups/group-1');
    const card = () => screen.getByRole('article', { name: 'Блины на молоке' });
    return { user, onRemove, card };
}
const removeButton = () => screen.getByRole('button', { name: 'Убрать из группы: Блины на молоке' });
const dialog = () => screen.getByRole('alertdialog', { name: 'Убрать из группы?' });
const keep = () => within(dialog()).getByRole('button', { name: 'Оставить' });
const confirm = () => within(dialog()).getByRole('button', { name: 'Убрать' });

beforeEach(() => { vi.clearAllMocks(); });

describe('group ghost card (UI-006 … UI-008)', () => {
    it('UI-006 shows the snapshot with the status label and no ♥', () => {
        const { card } = renderGhost();
        const ghost = within(card());
        expect(ghost.getByRole('heading', { level: 2, name: 'Блины на молоке' })).toBeTruthy();
        for (const text of ['30 мин', '4 порции', '7 ингр.', 'Выпечка', statusText]) expect(ghost.getByText(text)).toBeTruthy();
        expect(card().querySelector('[aria-pressed]')).toBeNull();
        expect(ghost.queryAllByRole('link')).toEqual([]);
    });
    it('UI-007 has the full-width Outline button «Убрать из группы» as its only control', () => {
        const { card } = renderGhost();
        expect(removeButton().textContent).toBe('Убрать из группы');
        expect(classes(removeButton())).toEqual(expect.arrayContaining(['w-full', 'h-11', 'md:h-10', 'border-input', 'bg-card']));
        expect(within(card()).getAllByRole('button')).toEqual([removeButton()]);
    });
    it('UI-008 is an article described by the status label, whose only Tab stop is the button', async () => {
        const { card, user } = renderGhost();
        expect(card().tagName).toBe('ARTICLE');
        expect(document.getElementById(card().getAttribute('aria-describedby') ?? '')?.textContent).toBe(statusText);
        await user.tab();
        expect(document.activeElement).toBe(removeButton());
        await user.tab();
        expect(card().contains(document.activeElement)).toBe(false);
    });
});

describe('group ghost confirmation (UI-009, UI-010, UI-011)', () => {
    it('UI-009 shows the group copy, «Оставить» before «Убрать», «Убрать» on top below 768 px', async () => {
        const { user } = renderGhost();
        await user.click(removeButton());
        expect(within(dialog()).getByText('Карточку «Блины на молоке» можно убрать из группы «Любимые» или оставить. Если автор снова опубликует рецепт, она снова откроется.'))
            .toBeTruthy();
        expect(within(dialog()).getAllByRole('button').map(button => button.textContent)).toEqual(['Оставить', 'Убрать']);
        expect(classes(keep().parentElement)).toEqual(expect.arrayContaining(['flex-col-reverse', 'md:flex-row', 'md:justify-end']));
        expect(classes(dialog())).toEqual(expect.arrayContaining(['w-[calc(100vw-2rem)]', 'md:w-[440px]']));
        expect(classes(confirm())).toEqual(expect.arrayContaining(['w-full', 'md:w-auto', 'h-11', 'bg-destructive']));
    });
    it('UI-010 focuses «Оставить»; «Оставить» closes without removal and returns focus to the button', async () => {
        const { user, onRemove } = renderGhost();
        await user.click(removeButton());
        expect(document.activeElement).toBe(keep());
        await user.click(keep());
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(onRemove).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(removeButton());
    });
    it('UI-010 Escape closes without removal; a scrim click does not close', async () => {
        const { user, onRemove } = renderGhost();
        await user.click(removeButton());
        const overlay = document.querySelector('[data-slot="remove-ghost-overlay"]');
        if (!overlay) throw new Error('No scrim');
        await user.pointer({ keys: '[MouseLeft]', target: overlay });
        expect(dialog()).toBeTruthy();
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(onRemove).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(removeButton());
    });
    it('UI-011 «Убрать» closes the dialog at once and removes once', async () => {
        const { user, onRemove } = renderGhost();
        await user.click(removeButton());
        await user.click(confirm());
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(onRemove).toHaveBeenCalledOnce();
    });
});
