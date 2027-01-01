import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { resizeViewport, setViewport } from './viewport';

// docs/ui-specs/mobile-bottom-bar.md UI-001..UI-020. jsdom has no layout, so geometry and colours are asserted as class
// contracts.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

function Shell({ admin = false }: { admin?: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        {['/recipes', '/my-recipes', '/news', '/guide', '/account', '/recipes/:id', '/recipes/:id/edit', '/my-recipes/:id', '/my-recipes/:id/edit', '/random',
            '/admin', '/admin/users', '/groups', '/groups/:groupId', '/groups/:groupId/:id', '/groups/:groupId/:id/edit',
            '/favourites', '/favourites/:id', '/favourites/:id/edit'].map(path => <Route key={path} path={path} element={<h1>Страница</h1>} />)}
    </Route></Routes>;
}

const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const bottomBar = () => screen.getByRole('navigation', { name: 'Нижняя навигация' });
const queryBottomBar = () => screen.queryByRole('navigation', { name: 'Нижняя навигация' });
const inBottomBar = () => within(bottomBar());
const adminPath = (path: string) => path.startsWith('/admin');

function renderShell(path: string, width = 390) {
    setViewport(width);
    const admin = adminPath(path);
    return renderWithAuth(<Shell admin={admin} />, memberAuth({ isAdmin: admin }), path);
}

beforeEach(() => localStorage.clear());

describe('phone bottom bar (mobile-bottom-bar)', () => {
    it.each([320, 375, 390])('UI-001 shows the bar at %s px', width => {
        renderShell('/recipes', width);
        expect(bottomBar()).toBeTruthy();
    });
    it.each([768, 834, 1024])('UI-001 renders no bar at %s px', width => {
        renderShell('/recipes', width);
        expect(queryBottomBar()).toBeNull();
    });
    it('UI-001 removes and restores the bar when resized across 768 px', () => {
        renderShell('/recipes', 390);
        resizeViewport(834);
        expect(queryBottomBar()).toBeNull();
        resizeViewport(390);
        expect(bottomBar()).toBeTruthy();
    });
    it.each(['/recipes', '/my-recipes', '/news', '/guide', '/account'])('UI-002 shows the bar on %s', path => {
        renderShell(path);
        expect(bottomBar()).toBeTruthy();
    });
    it.each(['/recipes/abc', '/recipes/abc/edit', '/my-recipes/abc', '/my-recipes/abc/edit', '/random', '/admin', '/admin/users'])(
        'UI-002 hides the bar on %s', path => {
            renderShell(path);
            expect(queryBottomBar()).toBeNull();
        });
    // groups-page UI-006 (issue #173) with #237: the bar shows on /groups and on a group page with «Группы» current; a recipe
    // opened inside a group has no bar.
    it.each(['/groups', '/groups/abc'])('groups-page UI-006 #237 shows the bar on %s with «Группы» current and reserves its clearance', path => {
        renderShell(path);
        expect(inBottomBar().queryAllByRole('link', { current: 'page' }).map(link => link.getAttribute('aria-label'))).toEqual(['Группы']);
        expect(classes(screen.getByRole('main'))).toContain('pb-[calc(82px+env(safe-area-inset-bottom))]');
    });
    it.each(['/groups/abc/def', '/groups/abc/def/edit'])('groups-page UI-006 hides the bar on %s', path => {
        renderShell(path);
        expect(queryBottomBar()).toBeNull();
    });
    // favourites-page UI-006 with #237: the bar shows on /favourites with «Избранное» current, not on a recipe opened from it.
    it('favourites-page UI-006 #237 shows the bar on /favourites with «Избранное» current and reserves its clearance', () => {
        renderShell('/favourites');
        expect(inBottomBar().queryAllByRole('link', { current: 'page' }).map(link => link.getAttribute('aria-label'))).toEqual(['Избранное']);
        expect(classes(screen.getByRole('main'))).toContain('pb-[calc(82px+env(safe-area-inset-bottom))]');
    });
    it.each(['/favourites/abc', '/favourites/abc/edit'])('favourites-page UI-006 hides the bar on %s', path => {
        renderShell(path);
        expect(queryBottomBar()).toBeNull();
    });
    it('UI-003 UI-004 UI-005 fixes a borderless --popover bar to the bottom with the upward shadow and a safe-area strip', () => {
        renderShell('/recipes');
        const bar = bottomBar();
        expect(classes(bar)).toEqual(expect.arrayContaining(['fixed', 'inset-x-0', 'bottom-0', 'z-30', 'bg-popover', 'shadow-(--shadow-bar-up)',
            'pb-[env(safe-area-inset-bottom)]']));
        expect(classes(bar).some(name => /^border/.test(name))).toBe(false);
        expect(classes(bar.firstElementChild)).toEqual(expect.arrayContaining(['flex', 'h-14', 'items-center', 'gap-3', 'p-1']));
    });
    // #237 supersedes the order of UI-006: «Избранное», «Мои рецепты», the centre button, «Группы», «Все рецепты».
    it('UI-016 #237 orders «Избранное», «Мои рецепты», the centre button, «Группы» and «Все рецепты» with equal-width tabs, and tabs them in order', async () => {
        const user = userEvent.setup();
        renderShell('/recipes');
        const controls = [...bottomBar().querySelectorAll('a, button')];
        const link = (name: string) => inBottomBar().getByRole('link', { name });
        const add = inBottomBar().getByRole('button', { name: 'Добавить рецепт' });
        const expected = [link('Избранное'), link('Мои рецепты'), add, link('Группы'), link('Все рецепты')];
        expect(controls).toEqual(expected);
        for (const tab of expected.filter(control => control !== add)) expect(classes(tab)).toEqual(expect.arrayContaining(['min-w-0', 'flex-1']));
        expected[0].focus();
        for (const next of expected.slice(1)) {
            await user.tab();
            expect(document.activeElement).toBe(next);
        }
    });
    it.each([['Избранное', '/favourites', 'heart'], ['Мои рецепты', '/my-recipes', 'book-open'], ['Группы', '/groups', 'folder'], ['Все рецепты', '/recipes', 'compass']])(
        'UI-007 UI-008 UI-012 UI-020 makes «%s» an icon-only 48px link to %s with an inner focus ring', (name, href, icon) => {
            renderShell('/news');
            const tab = inBottomBar().getByRole('link', { name });
            expect(tab.getAttribute('href')).toBe(href);
            expect(tab.getAttribute('aria-label')).toBe(name);
            expect(tab.textContent).toBe('');
            expect(classes(tab)).toEqual(expect.arrayContaining(['flex', 'h-12', 'items-center', 'justify-center', 'rounded-[8px]', 'outline-none',
                'focus-visible:ring-2', 'focus-visible:ring-inset', 'focus-visible:ring-ring']));
            const svgs = tab.querySelectorAll('svg');
            expect(svgs).toHaveLength(1);
            expect(svgs[0].getAttribute('aria-hidden')).toBe('true');
            expect(classes(svgs[0])).toEqual(expect.arrayContaining([`lucide-${icon}`, 'size-7']));
        });
    it('UI-009 leaves inactive tabs without a fill or hover state, icon in --sidebar-foreground', () => {
        renderShell('/news');
        const tab = inBottomBar().getByRole('link', { name: 'Все рецепты' });
        expect(classes(tab)).toContain('text-sidebar-foreground');
        expect(classes(tab).some(name => name.startsWith('bg-') || name.startsWith('hover:') || name.startsWith('active:'))).toBe(false);
    });
    it.each([['/recipes', 'Все рецепты'], ['/my-recipes', 'Мои рецепты'], ['/news', null], ['/account', null], ['/groups', 'Группы'],
        ['/groups/abc', 'Группы'], ['/favourites', 'Избранное']])(
        'UI-010 UI-011 #237 marks the active tab on %s', (path, expected) => {
            renderShell(path);
            const current = inBottomBar().queryAllByRole('link', { current: 'page' });
            expect(current.map(link => link.getAttribute('aria-label'))).toEqual(expected ? [expected] : []);
            if (current[0]) expect(classes(current[0])).toEqual(expect.arrayContaining(['bg-sidebar-active-item', 'text-primary']));
        });
    it('UI-013 UI-014 UI-020 raises a 52px primary square in a transparent 60px tap area with an outer focus ring', () => {
        renderShell('/recipes');
        const add = inBottomBar().getByRole('button', { name: 'Добавить рецепт' });
        expect(classes(add)).toEqual(expect.arrayContaining(['group/bottom-add', 'size-15', 'shrink-0', 'self-start', '-mt-[18px]', 'rounded-[9px]',
            'outline-none', 'focus-visible:ring-2', 'focus-visible:ring-inset', 'focus-visible:ring-ring']));
        expect(classes(add).some(name => name.startsWith('bg-'))).toBe(false);
        const square = add.firstElementChild;
        expect(classes(square)).toEqual(expect.arrayContaining(['size-13', 'rounded-(--radius-control)', 'bg-primary', 'text-primary-foreground',
            'group-hover/bottom-add:bg-primary-hover', 'group-active/bottom-add:bg-primary-hover']));
        expect(classes(square?.querySelector('svg.lucide-plus'))).toContain('size-6');
    });
    // #195: the button opens the create-recipe wizard (create-recipe-wizard UI-001); × replaces Escape of the old dialog (UI-064).
    it('UI-015 opens the create wizard from the centre button and returns focus to it on ×', async () => {
        const user = userEvent.setup();
        renderShell('/recipes');
        const add = inBottomBar().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.tagName).toBe('BUTTON');
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        await user.click(add);
        await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' });
        await user.click(screen.getByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(add));
    });
    it('UI-017 reserves the bar clearance at the bottom of pages with the bar only', () => {
        const clearance = ['pb-[calc(82px+env(safe-area-inset-bottom))]'];
        const { unmount } = renderShell('/news');
        expect(classes(screen.getByRole('main'))).toEqual(expect.arrayContaining(clearance));
        unmount();
        renderShell('/recipes/abc');
        const main = classes(screen.getByRole('main'));
        expect(main.some(name => name.includes('safe-area'))).toBe(false);
        expect(main).toEqual(expect.arrayContaining(['p-4', 'md:p-6']));
    });
    it('UI-018 uses no raw colour literals', () => {
        renderShell('/recipes');
        expect(bottomBar().outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    });
});
