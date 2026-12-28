import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FolderTile } from '@/components/groups/FolderTile';
import type { RecipeGroupColor, RecipeGroupSummary } from '@/types/recipes';

// docs/ui-specs/groups-page.md UI-010..UI-017, UI-030, UI-058, UI-065, UI-067, UI-068 and groups-page-v2.md UI-018, UI-019
// (issue #173): the folder tile, its ⋯ menu and the colour submenu. jsdom has no layout or hover media, so sizes, breakpoints
// and the hover reveal are class contracts.
type User = ReturnType<typeof userEvent.setup>;
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const colourNames = ['Жёлтый', 'Красный', 'Бирюзовый', 'Оранжевый', 'Фиолетовый', 'Зелёный', 'Розовый', 'Синий'];
const makeGroup = (overrides: Partial<RecipeGroupSummary> = {}): RecipeGroupSummary =>
    ({ id: 'group-1', name: 'Дачное', recipe_count: 3, color: 2, ...overrides });

function renderTile(group = makeGroup()) {
    const handlers = { onRename: vi.fn(), onDelete: vi.fn(), onColor: vi.fn<(color: RecipeGroupColor) => void>() };
    const user = userEvent.setup();
    render(<MemoryRouter><ul aria-label="Группы"><FolderTile group={group} actionsId={`actions-${group.id}`} {...handlers} /></ul></MemoryRouter>);
    return { user, ...handlers };
}
const tileLink = () => screen.getByRole('link');
const actions = (name = 'Дачное') => screen.getByRole('button', { name: `Действия с группой «${name}»` });
async function openMenu(user: User, name?: string) {
    await user.click(actions(name));
    return screen.findByRole('menu');
}
async function openColours(user: User) {
    const menu = await openMenu(user);
    within(menu).getByRole('menuitem', { name: 'Цвет' }).focus();
    await user.keyboard('{ArrowRight}');
    return waitFor(() => {
        const menus = screen.getAllByRole('menu');
        expect(menus).toHaveLength(2);
        return menus[1];
    });
}

afterEach(() => vi.unstubAllGlobals());

describe('folder tile (groups-page)', () => {
    it('UI-010 UI-065 stacks glyph, name and count in a compact tile from 768px and a phone tile below', () => {
        renderTile();
        const link = tileLink();
        expect(classes(link)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'items-center', 'gap-2', 'px-2', 'py-3', 'rounded-[8px]']));
        const [phoneGlyph, compactGlyph] = link.querySelectorAll('svg');
        expect(phoneGlyph.getAttribute('width')).toBe('76');
        expect(phoneGlyph.getAttribute('height')).toBe('58');
        expect(classes(phoneGlyph)).toContain('md:hidden');
        expect(compactGlyph.getAttribute('width')).toBe('56');
        expect(compactGlyph.getAttribute('height')).toBe('44');
        expect(classes(compactGlyph)).toEqual(expect.arrayContaining(['hidden', 'md:block']));
        expect(classes(within(link).getByText('Дачное'))).toEqual(expect.arrayContaining(['text-base', 'font-medium', 'text-foreground', 'md:text-sm', 'text-center']));
        expect(classes(within(link).getByText('3 рецепта'))).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground', 'md:text-xs']));
    });
    it.each([[0, '0 рецептов'], [1, '1 рецепт'], [3, '3 рецепта'], [5, '5 рецептов'], [11, '11 рецептов'], [21, '21 рецепт'], [22, '22 рецепта']])(
        'UI-011 shows %s recipes as «%s»', (count, text) => {
            renderTile(makeGroup({ recipe_count: count }));
            expect(within(tileLink()).getByText(text)).toBeTruthy();
        });
    it('UI-011 clamps the name to two lines and exposes the full name only when it is truncated', () => {
        const name = 'Очень длинное название группы!';
        let height = 40;
        vi.stubGlobal('ResizeObserver', class {
            private readonly callback: () => void;
            constructor(callback: () => void) { this.callback = callback; }
            observe(element: HTMLElement) {
                Object.defineProperty(element, 'scrollHeight', { configurable: true, get: () => height });
                Object.defineProperty(element, 'clientHeight', { configurable: true, get: () => 40 });
                this.callback();
            }
            disconnect() { /* nothing to release */ }
        });
        const { unmount } = render(<MemoryRouter><ul><FolderTile group={makeGroup({ name: 'Короткое' })} actionsId="a" onRename={vi.fn()} onDelete={vi.fn()} onColor={vi.fn()} /></ul></MemoryRouter>);
        expect(screen.getByText('Короткое').hasAttribute('title')).toBe(false);
        unmount();
        height = 60;
        render(<MemoryRouter><ul><FolderTile group={makeGroup({ name })} actionsId="a" onRename={vi.fn()} onDelete={vi.fn()} onColor={vi.fn()} /></ul></MemoryRouter>);
        const label = screen.getByText(name);
        expect(classes(label)).toEqual(expect.arrayContaining(['line-clamp-2', 'wrap-anywhere']));
        expect(label.getAttribute('title')).toBe(name);
    });
    it('UI-012 UI-058 draws the decorative glyph in the group colour with a 55% back layer', () => {
        renderTile(makeGroup({ color: 2 }));
        for (const glyph of tileLink().querySelectorAll('svg')) {
            expect(glyph.getAttribute('aria-hidden')).toBe('true');
            expect(classes(glyph)).toContain('text-group-2');
            expect(glyph.querySelector('[data-layer="back"]')?.getAttribute('opacity')).toBe('0.55');
            expect(glyph.querySelector('[data-layer="front"]')?.getAttribute('fill')).toBe('currentColor');
        }
    });
    it('UI-058 shows the default yellow --group-7 for a group with the default colour', () => {
        renderTile(makeGroup({ color: 7 }));
        expect(classes(tileLink().querySelector('svg'))).toContain('text-group-7');
    });
    it('UI-013 links the whole tile to the group page and keeps the ⋯ button outside the link', () => {
        renderTile();
        const link = tileLink();
        expect(link.getAttribute('href')).toBe('/groups/group-1');
        expect(link.textContent).toContain('Дачное');
        expect(link.textContent).toContain('3 рецепта');
        expect(link.contains(actions())).toBe(false);
        expect(link.parentElement?.contains(actions())).toBe(true);
    });
    it('UI-014 uses the --accent hover with a pointer and a 2px ring 4px outside on keyboard focus only', () => {
        renderTile();
        expect(classes(tileLink())).toEqual(expect.arrayContaining(['[@media(hover:hover)]:group-hover/folder:bg-accent', 'focus-visible:outline-2',
            'focus-visible:outline-solid', 'focus-visible:outline-offset-4', 'focus-visible:outline-ring']));
        expect(classes(tileLink().parentElement)).toContain('group/folder');
    });
    it('UI-015 UI-068 gives the ⋯ button its name, the 40px / 44px target and the hover reveal that keeps it in the tab order', () => {
        renderTile();
        const button = actions();
        expect(button.querySelector('svg.lucide-ellipsis')).not.toBeNull();
        expect(classes(button)).toEqual(expect.arrayContaining(['absolute', 'top-0', 'right-0', 'size-9', 'md:size-10', 'rounded-(--radius-control)',
            "max-md:after:-inset-1", '[@media(hover:hover)]:opacity-0', '[@media(hover:hover)]:group-hover/folder:opacity-100',
            '[@media(hover:hover)]:group-focus-within/folder:opacity-100']));
        expect(button.getAttribute('tabindex')).not.toBe('-1');
        expect(button.id).toBe('actions-group-1');
    });
});

describe('folder menu and colour submenu (groups-page)', () => {
    it('UI-016 UI-030 offers «Переименовать», «Цвет» with the current colour dot, and a destructive «Удалить»', async () => {
        const { user } = renderTile(makeGroup({ name: 'Любимые', color: 5 }));
        const menu = await openMenu(user, 'Любимые');
        const items = within(menu).getAllByRole('menuitem');
        expect(items.map(item => item.textContent)).toEqual(['Переименовать', 'Цвет', 'Удалить']);
        expect(items[0].querySelector('svg.lucide-pencil')).not.toBeNull();
        expect(classes(items[1].querySelector('[data-slot="group-color-dot"]'))).toContain('bg-group-5');
        expect(items[1].querySelector('svg.lucide-chevron-right')).not.toBeNull();
        expect(items[2].querySelector('svg.lucide-trash-2')).not.toBeNull();
        expect(classes(items[2])).toContain('text-destructive');
        for (const item of items) expect(classes(item)).toEqual(expect.arrayContaining(['h-11', 'lg:h-8', 'focus:bg-accent']));
        expect(classes(menu)).toEqual(expect.arrayContaining(['w-max', 'bg-popover', 'p-1', 'shadow-(--shadow-menu)', 'rounded-(--radius-control)']));
    });
    it('UI-017 opens eight colour radios in order with the current colour checked', async () => {
        const { user } = renderTile(makeGroup({ color: 4 }));
        const submenu = await openColours(user);
        const radios = within(submenu).getAllByRole('menuitemradio');
        expect(radios.map(item => item.textContent)).toEqual(colourNames);
        expect(radios.filter(item => item.getAttribute('aria-checked') === 'true').map(item => item.textContent)).toEqual(['Фиолетовый']);
        expect(radios[4].querySelector('svg.lucide-check')).not.toBeNull();
        expect(classes(radios[0].querySelector('[data-slot="group-color-dot"]'))).toContain('bg-group-7');
        for (const item of radios) expect(classes(item)).toEqual(expect.arrayContaining(['h-11', 'lg:h-8']));
        await user.keyboard('{ArrowLeft}');
        await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(1));
        expect(document.activeElement?.textContent).toBe('Цвет');
    });
    it('UI-018 sends the chosen other colour once and closes the menu', async () => {
        const { user, onColor } = renderTile(makeGroup({ color: 2 }));
        const submenu = await openColours(user);
        await user.click(within(submenu).getByRole('menuitemradio', { name: 'Синий' }));
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(onColor).toHaveBeenCalledExactlyOnceWith(8);
    });
    it('UI-018 closes the menu without a change when the current colour is chosen', async () => {
        const { user, onColor } = renderTile(makeGroup({ color: 2 }));
        const submenu = await openColours(user);
        await user.click(within(submenu).getByRole('menuitemradio', { name: 'Бирюзовый' }));
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(onColor).not.toHaveBeenCalled();
    });
    it.each([['Переименовать', 'onRename'], ['Удалить', 'onDelete']] as const)('UI-019 «%s» calls %s', async (item, handler) => {
        const rendered = renderTile();
        const menu = await openMenu(rendered.user);
        await rendered.user.click(within(menu).getByRole('menuitem', { name: item }));
        expect(rendered[handler]).toHaveBeenCalledTimes(1);
    });
    it('UI-067 opens the menu by keyboard and returns focus to ⋯ on Esc', async () => {
        const { user } = renderTile();
        actions().focus();
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('menu')).toBeTruthy();
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(document.activeElement).toBe(actions());
    });
});
