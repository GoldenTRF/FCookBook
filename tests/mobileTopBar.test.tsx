import { useEffect, useState } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { NewsIndicatorContext } from '@/contexts/NewsIndicatorContext';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/mobile-top-bar-sheet.md UI-001..UI-020, UI-047..UI-050 (top bar). jsdom has no layout, so geometry and
// colours are asserted as class contracts; the scroll position is simulated through `scrollY` and the h1's box.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

const late = { resolve: () => {} };
function LateTitle() {
    const [name, setName] = useState<string | null>(null);
    useEffect(() => { late.resolve = () => setName('Пирог с яблоками'); }, []);
    return name ? <h1>{name}</h1> : <p>Загрузка…</p>;
}

const vanishing = { hide: () => {} };
function VanishingTitle() {
    const [shown, setShown] = useState(true);
    useEffect(() => { vanishing.hide = () => setShown(false); }, []);
    return shown ? <h1 tabIndex={-1}>Исчезающий заголовок</h1> : <p>Без заголовка</p>;
}

function Shell({ admin = false }: { admin?: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        <Route path="/recipes" element={<><h1 tabIndex={-1}>Все рецепты</h1><Link to="/news">К новостям</Link></>} />
        <Route path="/news" element={<h1>Новости</h1>} />
        <Route path="/late" element={<LateTitle />} />
        <Route path="/vanishing" element={<VanishingTitle />} />
        <Route path="/plain" element={<p>Без заголовка</p>} />
        <Route path="/admin" element={<h1>Обзор администрации</h1>} />
        <Route path="/admin/users" element={<h1>Управление пользователями</h1>} />
    </Route></Routes>;
}

function renderShell(path: string, { width, admin = false, isAdmin = false, unread = false }: {
    width: number; admin?: boolean; isAdmin?: boolean; unread?: boolean;
}) {
    setViewport(width);
    return renderWithAuth(<NewsIndicatorContext.Provider value={unread}><Shell admin={admin} /></NewsIndicatorContext.Provider>,
        memberAuth({ isAdmin }), path);
}

const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const bar = () => screen.getByRole('banner');
const inBar = () => within(bar());
const menuButton = () => inBar().getByRole('button', { name: /^Открыть меню/ });
const visible = (button: HTMLElement) => button.querySelector('[data-slot="bar-button-face"]');

// Moves the page so that the first h1's bottom edge is at `bottom` px from the viewport top.
function scrollTo(bottom: number, scrollY = 200) {
    const heading = document.querySelector<HTMLElement>('#main-content h1');
    if (heading) vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue({ bottom, top: bottom - 40, height: 40 } as DOMRect);
    Object.defineProperty(window, 'scrollY', { value: scrollY, configurable: true });
    act(() => { fireEvent.scroll(window); });
}

beforeEach(() => localStorage.clear());
afterEach(() => { Object.defineProperty(window, 'scrollY', { value: 0, configurable: true }); });

describe('phone and tablet top bar (mobile-top-bar-sheet)', () => {
    it.each([['/recipes', false], ['/news', false], ['/admin', true]] as const)('UI-001 shows the bar at 390 and 834 px on %s', (path, admin) => {
        for (const width of [390, 834]) {
            const { unmount } = renderShell(path, { width, admin, isAdmin: admin });
            expect(menuButton()).toBeTruthy();
            unmount();
        }
    });
    it('UI-001 UI-050 renders no top bar and no sheet trigger at 1024 px and wider', () => {
        renderShell('/recipes', { width: 1024 });
        expect(screen.queryByRole('banner')).toBeNull();
        expect(screen.queryByRole('button', { name: /^Открыть меню/ })).toBeNull();
        expect(screen.getByRole('navigation', { name: 'Основная навигация' })).toBeTruthy();
    });
    it.each([[390, 'pl-4'], [834, 'pl-2']] as const)('UI-002 UI-003 makes the %s px bar sticky, 56 high, borderless, on --sidebar', (width, left) => {
        renderShell('/recipes', { width });
        expect(classes(bar())).toEqual(expect.arrayContaining(['sticky', 'top-0', 'z-30', 'flex', 'h-14', 'items-center', 'gap-2',
            'bg-sidebar', 'py-1.5', 'pr-2', left]));
        expect(classes(bar()).some(name => /^border/.test(name))).toBe(false);
    });
    it('UI-004 puts the logo first and ☰ last on a phone, with no «+»', () => {
        renderShell('/recipes', { width: 390 });
        const controls = [...bar().querySelectorAll('a, button')];
        expect(controls).toEqual([inBar().getByRole('link', { name: 'FCookBook' }), menuButton()]);
        expect(inBar().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
    });
    it('UI-005 UI-047 orders ☰, logo and «+» on a tablet and tabs them in that order', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 834 });
        const expected = [menuButton(), inBar().getByRole('link', { name: 'FCookBook' }), inBar().getByRole('button', { name: 'Добавить рецепт' })];
        expect([...bar().querySelectorAll('a, button')]).toEqual(expected);
        expected[0].focus();
        await user.tab();
        expect(document.activeElement).toBe(expected[1]);
        await user.tab();
        expect(document.activeElement).toBe(expected[2]);
    });
    it('UI-047 tabs the logo and then ☰ on a phone, after the skip link', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 390 });
        await user.tab();
        expect(document.activeElement?.textContent).toBe('К содержимому');
        await user.tab();
        expect(document.activeElement).toBe(inBar().getByRole('link', { name: 'FCookBook' }));
        await user.tab();
        expect(document.activeElement).toBe(menuButton());
    });
    it.each(['/admin', '/admin/users'])('UI-006 hides «+» on the tablet bar on %s and keeps ☰ and the logo', path => {
        renderShell(path, { width: 834, admin: true, isAdmin: true });
        expect(inBar().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect([...bar().querySelectorAll('a, button')]).toEqual([menuButton(), inBar().getByRole('link', { name: 'FCookBook' })]);
    });
    it('UI-007 UI-049 shows the compact logo: a 32px mark with a 20px pot and «FCookBook» at 17/24, no subtitle', () => {
        renderShell('/recipes', { width: 390 });
        const logo = inBar().getByRole('link', { name: 'FCookBook' });
        expect(logo.getAttribute('href')).toBe('/');
        expect(classes(logo)).toContain('gap-2');
        const mark = logo.firstElementChild;
        expect(mark?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(mark)).toEqual(expect.arrayContaining(['size-8', 'rounded-[13px]', 'bg-primary', 'text-primary-foreground']));
        expect(classes(mark?.querySelector('svg.lucide-cooking-pot'))).toContain('size-5');
        expect(classes(within(logo).getByText('FCookBook'))).toEqual(expect.arrayContaining(['text-[17px]/6', 'font-semibold', 'text-foreground']));
        expect(within(logo).queryByText('Семейные рецепты')).toBeNull();
    });
    it('UI-008 shows the logo and no shadow at the top of the page', () => {
        renderShell('/recipes', { width: 390 });
        expect(inBar().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
        expect(classes(bar())).not.toContain('shadow-(--shadow-bar)');
        expect(classes(bar()).some(name => name.startsWith('shadow'))).toBe(false);
    });
    it.each([390, 834])('UI-009 UI-010 UI-011 swaps the logo for the h1 text with the bar shadow once the h1 passes 56 px (%s px)', width => {
        renderShell('/recipes', { width });
        const menu = menuButton();
        scrollTo(57);
        expect(inBar().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
        scrollTo(56);
        expect(inBar().queryByRole('link', { name: 'FCookBook' })).toBeNull();
        const title = inBar().getByText('Все рецепты');
        // top-bar-title-scroll UI-001 supersedes the «plain text» clause of UI-011: the title is the label of a button.
        expect(title.tagName).toBe('BUTTON');
        expect(classes(title)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1', 'truncate', 'text-[17px]/6', 'font-semibold', 'text-foreground']));
        expect(classes(bar())).toContain('shadow-(--shadow-bar)');
        expect(classes(bar()).some(name => /^border/.test(name))).toBe(false);
        expect(menuButton()).toBe(menu);
        scrollTo(120, 0);
        expect(inBar().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
        expect(classes(bar())).not.toContain('shadow-(--shadow-bar)');
    });
    it('UI-009 keeps the top-of-page state on a page without an h1', () => {
        renderShell('/plain', { width: 390 });
        scrollTo(0, 500);
        expect(inBar().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
    });
    it('UI-012 follows the h1 text when it arrives after loading', async () => {
        renderShell('/late', { width: 390 });
        scrollTo(10);
        expect(inBar().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
        act(() => late.resolve());
        expect(await screen.findByRole('heading', { name: 'Пирог с яблоками' })).toBeTruthy();
        scrollTo(10);
        await waitFor(() => expect(inBar().getByText('Пирог с яблоками')).toBeTruthy());
    });
    it('UI-012 re-reads the h1 once per animation frame however many content mutations arrive in it', async () => {
        const frames: FrameRequestCallback[] = [];
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
        vi.stubGlobal('cancelAnimationFrame', () => {});
        renderShell('/recipes', { width: 390 });
        scrollTo(10);
        expect(inBar().getByText('Все рецепты')).toBeTruthy();
        const heading = screen.getByRole('heading', { name: 'Все рецепты' });
        const box = vi.mocked(heading.getBoundingClientRect);
        box.mockClear();
        // Three separate mutation batches before the next frame, as an async load would produce.
        for (const text of ['Пирог', 'Пирог с яблоками', 'Пирог с яблоками и корицей']) {
            await act(async () => { heading.textContent = text; });
        }
        expect(box).not.toHaveBeenCalled();
        expect(inBar().getByText('Все рецепты')).toBeTruthy();
        act(() => { for (const frame of frames.splice(0)) frame(performance.now()); });
        expect(inBar().getByText('Пирог с яблоками и корицей')).toBeTruthy();
    });
    it('UI-012 cancels a pending h1 re-read when the bar unmounts', async () => {
        const cancelled: number[] = [];
        vi.stubGlobal('requestAnimationFrame', () => 7);
        vi.stubGlobal('cancelAnimationFrame', (id: number) => cancelled.push(id));
        const { unmount } = renderShell('/recipes', { width: 390 });
        const heading = screen.getByRole('heading', { name: 'Все рецепты' });
        await act(async () => { heading.textContent = 'Пирог'; });
        unmount();
        expect(cancelled).toEqual([7]);
    });
    it('UI-012 shows the new page h1 after a route change while scrolled', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 390 });
        await user.click(screen.getByRole('link', { name: 'К новостям' }));
        expect(screen.getByRole('heading', { name: 'Новости' })).toBeTruthy();
        scrollTo(10);
        await waitFor(() => expect(inBar().getByText('Новости')).toBeTruthy());
    });
    it.each([390, 834])('UI-013 UI-014 UI-049 gives ☰ a 44px hit area, a 36px ghost face, a 20px icon and an outer ring (%s px)', width => {
        renderShell('/recipes', { width });
        const menu = menuButton();
        expect(classes(menu)).toEqual(expect.arrayContaining(['group/bar-button', 'size-11', 'rounded-[7px]', 'outline-none',
            'focus-visible:ring-2', 'focus-visible:ring-inset', 'focus-visible:ring-ring']));
        const face = visible(menu);
        expect(classes(face)).toEqual(expect.arrayContaining(['relative', 'size-9', 'rounded-(--radius-control)', 'text-sidebar-foreground',
            'group-hover/bar-button:bg-sidebar-hover', 'group-active/bar-button:bg-accent-pressed']));
        expect(classes(face?.querySelector('svg.lucide-menu'))).toContain('size-5');
        expect(face?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-015 UI-018 makes «+» a primary 36px face that opens the create wizard and takes focus back on ×', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 834 });
        const add = inBar().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        expect(classes(add)).toEqual(expect.arrayContaining(['size-11', 'rounded-[7px]', 'focus-visible:ring-2', 'focus-visible:ring-inset', 'focus-visible:ring-ring']));
        expect(classes(visible(add))).toEqual(expect.arrayContaining(['size-9', 'rounded-(--radius-control)', 'bg-primary', 'text-primary-foreground',
            'group-hover/bar-button:bg-primary-hover', 'group-active/bar-button:bg-primary-hover']));
        expect(classes(add.querySelector('svg.lucide-plus'))).toContain('size-5');
        await user.click(add);
        // #195: the create-recipe wizard (UI-001); × replaces Escape of the old dialog (UI-064).
        await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' });
        await user.click(screen.getByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(add));
    });
    it.each([false, true])('UI-016 names ☰ by the unread state and opens the «Навигация» dialog (unread: %s)', async unread => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 390, unread });
        const menu = inBar().getByRole('button', { name: unread ? 'Открыть меню, есть новости' : 'Открыть меню' });
        await user.click(menu);
        expect(screen.getByRole('dialog', { name: 'Навигация' })).toBeTruthy();
    });
    it('UI-017 draws the 10px unread dot at (23, 4) in the face with a ring in the face colour', () => {
        renderShell('/recipes', { width: 390, unread: true });
        const face = visible(menuButton());
        const dots = face?.querySelectorAll('[data-slot="news-indicator"]') ?? [];
        expect(dots).toHaveLength(1);
        const dot = dots[0];
        expect(dot.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toEqual(expect.arrayContaining(['absolute', 'top-[4px]', 'left-[23px]', 'size-2.5', 'rounded-full', 'bg-destructive',
            'ring-2', 'ring-sidebar', 'group-hover/bar-button:ring-sidebar-hover', 'group-active/bar-button:ring-accent-pressed']));
        expect(face?.querySelectorAll('.absolute')).toHaveLength(1);
    });
    it('UI-017 shows no dot in the admin area', () => {
        renderShell('/admin', { width: 390, admin: true, isAdmin: true, unread: true });
        expect(inBar().getByRole('button', { name: 'Открыть меню' })).toBeTruthy();
        expect(bar().querySelector('[data-slot="news-indicator"]')).toBeNull();
    });
    it('UI-048 uses no raw colour literals in the bar', () => {
        renderShell('/recipes', { width: 834, unread: true });
        expect(bar().outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    });
});

// docs/ui-specs/top-bar-title-scroll.md UI-001..UI-011 (delta on mobile-top-bar-sheet). window.scrollTo is a spy: jsdom
// does not scroll, so the request is asserted and the resulting position is simulated with the `scrollTo` helper above.
describe('top bar title scrolls back to its heading (top-bar-title-scroll)', () => {
    const titleButton = () => inBar().getByRole('button', { name: 'Наверх: «Все рецепты»' });
    let windowScroll: ReturnType<typeof vi.spyOn>;
    beforeEach(() => { windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
    afterEach(() => windowScroll.mockRestore());

    function preferReducedMotion() {
        const base = window.matchMedia;
        vi.stubGlobal('matchMedia', (query: string) => query === '(prefers-reduced-motion: reduce)'
            ? { ...base(query), matches: true, media: query }
            : base(query));
    }

    it.each([390, 834])('UI-001 UI-002 UI-003 UI-004 makes the scrolled title a full-width 44px button named «Наверх: «…»» (%s px)', width => {
        renderShell('/recipes', { width });
        scrollTo(10);
        const button = titleButton();
        expect(button.tagName).toBe('BUTTON');
        expect(button.getAttribute('type')).toBe('button');
        expect(button.textContent).toBe('Все рецепты');
        expect(inBar().getAllByRole('button').filter(element => element.textContent === 'Все рецепты')).toEqual([button]);
        expect(classes(button)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1', 'h-11', 'truncate', 'text-left', 'text-[17px]/6',
            'font-semibold', 'text-foreground', 'rounded-[5px]', 'outline-none', 'focus-visible:ring-2', 'focus-visible:ring-ring']));
        // UI-002: no hover or pressed look; UI-003: the ring is outside the box (not inset), so the outer radius is 7.
        expect(classes(button).some(name => /^(hover|active|group-hover|group-active):/.test(name))).toBe(false);
        expect(classes(button)).not.toContain('focus-visible:ring-inset');
        expect(classes(button).some(name => /^(bg-|border|shadow)/.test(name))).toBe(false);
        expect(inBar().queryByRole('heading')).toBeNull();
        expect(inBar().queryByRole('link')).toBeNull();
    });
    it.each(['click', '{Enter}', ' '])('UI-005 UI-006 UI-007 UI-008 scrolls smoothly to the top and focuses the h1 on %s', async action => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 390 });
        scrollTo(10);
        const heading = screen.getByRole('heading', { level: 1, name: 'Все рецепты' });
        const focus = vi.spyOn(heading, 'focus');
        if (action === 'click') await user.click(titleButton());
        else { titleButton().focus(); await user.keyboard(action); }
        expect(windowScroll).toHaveBeenCalledTimes(1);
        expect(windowScroll).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(document.activeElement).toBe(heading);
        scrollTo(120, 0);
        expect(inBar().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
        expect(inBar().queryByRole('button', { name: /^Наверх/ })).toBeNull();
        expect(classes(bar()).some(name => name.startsWith('shadow'))).toBe(false);
        expect(document.activeElement).toBe(heading);
    });
    it('UI-007 scrolls instantly when the user prefers reduced motion', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 834 });
        preferReducedMotion();
        scrollTo(10);
        await user.click(titleButton());
        expect(windowScroll).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Все рецепты' }));
    });
    it('UI-005 still scrolls to the top when the heading has gone by the time the title is activated', async () => {
        vi.stubGlobal('requestAnimationFrame', () => 1);
        vi.stubGlobal('cancelAnimationFrame', () => {});
        const user = userEvent.setup();
        renderShell('/vanishing', { width: 390 });
        scrollTo(10);
        const button = inBar().getByRole('button', { name: 'Наверх: «Исчезающий заголовок»' });
        act(() => vanishing.hide());
        expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
        await user.click(button);
        expect(windowScroll).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    });
    it('UI-009 tabs the title button and then ☰ on a phone in the scrolled state', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 390 });
        scrollTo(10);
        await user.tab();
        await user.tab();
        expect(document.activeElement).toBe(titleButton());
        await user.tab();
        expect(document.activeElement).toBe(menuButton());
    });
    it('UI-009 tabs ☰, the title button and «+» on a tablet in the scrolled state', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 834 });
        scrollTo(10);
        menuButton().focus();
        await user.tab();
        expect(document.activeElement).toBe(titleButton());
        await user.tab();
        expect(document.activeElement).toBe(inBar().getByRole('button', { name: 'Добавить рецепт' }));
    });
    it('UI-010 keeps the logo a link to / without scrolling while the h1 is still below the bar', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 390 });
        scrollTo(57, 20);
        const logo = inBar().getByRole('link', { name: 'FCookBook' });
        expect(logo.getAttribute('href')).toBe('/');
        expect(inBar().queryByRole('button', { name: /^Наверх/ })).toBeNull();
        await user.click(logo);
        expect(screen.getByTestId('location').textContent).toBe('/');
        expect(windowScroll).not.toHaveBeenCalled();
    });
    it.each([390, 834])('UI-011 keeps ☰ working in the scrolled state (%s px)', async width => {
        const user = userEvent.setup();
        renderShell('/recipes', { width });
        scrollTo(10);
        titleButton().focus();
        await user.click(menuButton());
        expect(screen.getByRole('dialog', { name: 'Навигация' })).toBeTruthy();
        expect(windowScroll).not.toHaveBeenCalled();
    });
    it('UI-011 keeps «+» working in the scrolled tablet state', async () => {
        const user = userEvent.setup();
        renderShell('/recipes', { width: 834 });
        scrollTo(10);
        await user.click(inBar().getByRole('button', { name: 'Добавить рецепт' }));
        expect(await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeTruthy();
        expect(windowScroll).not.toHaveBeenCalled();
    });
});
