import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { NewsIndicatorContext } from '@/contexts/NewsIndicatorContext';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// The create dialog opened from the navigation reads categories and groups.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

beforeEach(() => localStorage.clear());

function Shell({ admin = false }: { admin?: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        <Route path="/" element={<h1>Главная</h1>} />
        <Route path="/news" element={<h1>Новости</h1>} />
        <Route path="/guide" element={<h1>Инструкция</h1>} />
        <Route path="/recipes" element={<h1>Каталог</h1>} />
        <Route path="/recipes/new" element={<h1>Новый рецепт</h1>} />
        <Route path="/recipes/:id" element={<h1>Рецепт</h1>} />
        <Route path="/my-recipes" element={<h1>Мои рецепты</h1>} />
        <Route path="/my-recipes/new" element={<h1>Новый мой рецепт</h1>} />
        <Route path="/my-recipes/:id" element={<h1>Мой рецепт</h1>} />
        <Route path="/my-recipes/:id/edit" element={<h1>Редактирование моего рецепта</h1>} />
        <Route path="/groups" element={<h1>Группы</h1>} />
        <Route path="/groups/:groupId" element={<h1>Группа</h1>} />
        <Route path="/favourites" element={<h1>Избранное</h1>} />
        <Route path="/favourites/:id" element={<h1>Рецепт из избранного</h1>} />
        <Route path="/favourites/:id/edit" element={<h1>Редактирование рецепта из избранного</h1>} />
        <Route path="/admin" element={<h1>Обзор администрации</h1>} />
        <Route path="/admin/users" element={<h1>Управление пользователями</h1>} />
    </Route></Routes>;
}

describe('application navigation', () => {
    it('shows the username and hides administration for members', () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        expect(screen.getByText('member_1')).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Администрирование' })).toBeNull();
        expect(screen.getByRole('link', { name: 'Все рецепты' }).getAttribute('aria-current')).toBe('page');
    });
    // mobile-top-bar-sheet UI-041: the tablet sheet keeps «Случайный рецепт» disabled; its keyboard order is UI-047.
    it('keeps unavailable items disabled in the tablet sheet', async () => {
        const user = userEvent.setup();
        setViewport(834);
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const nav = within(screen.getByRole('navigation', { name: 'Мобильная навигация' }));
        const disabledLinks = nav.getAllByRole('link').filter(link => link.getAttribute('aria-disabled') === 'true');
        expect(disabledLinks.map(link => link.getAttribute('aria-label'))).toEqual(['Случайный рецепт, скоро']);
        for (const link of disabledLinks) {
            expect(link.getAttribute('href')).toBeNull();
            expect(link.getAttribute('aria-current')).toBeNull();
            await user.click(link);
            expect(screen.getByTestId('location').textContent).toBe('/recipes');
        }
        expect(screen.getByRole('dialog', { name: 'Навигация' })).toBeTruthy();
    });
    // UI-002 (news-v2), UN-09: News is an enabled link to /news and is active only on /news.
    it.each([
        ['desktop', 'Основная навигация'],
        ['mobile', 'Мобильная навигация']
    ])('UN-09 UI-002 offers News as an enabled link that is active on /news in %s navigation', async (layout, name) => {
        const user = userEvent.setup();
        if (layout === 'mobile') setViewport(834);
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        if (layout === 'mobile') await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        let news = within(screen.getByRole('navigation', { name })).getByRole('link', { name: 'Новости' });
        expect(news.querySelector('svg.lucide-newspaper')).not.toBeNull();
        expect(news.getAttribute('href')).toBe('/news');
        expect(news.hasAttribute('aria-disabled')).toBe(false);
        expect(news.getAttribute('aria-current')).toBeNull();
        expect(news.className).not.toMatch(/(^|\s)bg-sidebar-active-item(\s|$)/);
        await user.click(news);
        expect(screen.getByTestId('location').textContent).toBe('/news');
        expect(screen.getByRole('heading', { name: 'Новости' })).toBeTruthy();
        if (layout === 'mobile') await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        news = within(screen.getByRole('navigation', { name })).getByRole('link', { name: 'Новости' });
        expect(news.getAttribute('aria-current')).toBe('page');
        expect(news.className).toMatch(/(^|\s)bg-sidebar-active-item(\s|$)/);
        expect(within(screen.getByRole('navigation', { name })).getByRole('link', { name: 'Все рецепты' }).getAttribute('aria-current')).toBeNull();
    });
    // UN-09 (owner revision): /recipes is the only All recipes URL; the root redirects and is not special-cased.
    it.each(['/recipes', '/recipes/pie'])('UN-09 marks only All recipes current on %s', path => {
        renderWithAuth(<Shell />, memberAuth(), path);
        const navigation = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        expect(navigation.getAllByRole('link', { current: 'page' }).map(link => link.textContent)).toEqual(['Все рецепты']);
    });
    it('UN-09 marks no navigation item current on the root itself', () => {
        renderWithAuth(<Shell />, memberAuth(), '/');
        const navigation = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        expect(navigation.queryAllByRole('link', { current: 'page' })).toEqual([]);
    });
    it('shows a compass for All Recipes', () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        const catalog = screen.getByRole('link', { name: 'Все рецепты' });
        expect(catalog.querySelector('svg.lucide-compass')).not.toBeNull();
    });
    // Issue #48 AC-1: My Recipes is an enabled link to /my-recipes in both navigations.
    it.each([
        ['mobile', 'Мобильная навигация']
    ])('AC-1 offers My Recipes as a keyboard-reachable link in %s navigation', async (layout, name) => {
        const user = userEvent.setup();
        setViewport(834);
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        if (layout === 'mobile') await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const nav = within(screen.getByRole('navigation', { name }));
        const myRecipes = nav.getByRole('link', { name: 'Мои рецепты' });
        expect(myRecipes.querySelector('svg.lucide-book-open')).not.toBeNull();
        expect(myRecipes.getAttribute('href')).toBe('/my-recipes');
        expect(myRecipes.hasAttribute('aria-disabled')).toBe(false);
        // favourites-page UI-005: the tablet sheet starts with «Избранное», then «Мои рецепты».
        expect(nav.getAllByRole('link').map(link => link.textContent).slice(0, 2)).toEqual(['Избранное', 'Мои рецепты']);

        nav.getByRole('link', { name: 'Избранное' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(myRecipes);
        await user.keyboard('{Enter}');
        expect(screen.getByRole('heading', { name: 'Мои рецепты' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe('/my-recipes');
    });
    it('AC-1 navigates to My Recipes and closes the mobile drawer on click', async () => {
        setViewport(834);
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await userEvent.click(trigger);
        const dialog = screen.getByRole('dialog', { name: 'Навигация' });
        await userEvent.click(within(dialog).getByRole('link', { name: 'Мои рецепты' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/my-recipes');
        expect(document.activeElement).toBe(trigger);
    });
    // Issue #48 AC-2: My Recipes is current on every /my-recipes path; All Recipes never is there.
    it.each([
        ['/my-recipes', false], ['/my-recipes/new', false], ['/my-recipes/pie', false],
        ['/my-recipes/pie/edit', false], ['/my-recipes', true], ['/my-recipes/new', true]
    ])('AC-2 marks only My Recipes current on %s (admin: %s)', (path, isAdmin) => {
        renderWithAuth(<Shell />, memberAuth({ isAdmin }), path);
        const navigation = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        expect(navigation.getAllByRole('link', { current: 'page' }).map(link => link.textContent)).toEqual(['Мои рецепты']);
        expect(navigation.getByRole('link', { name: 'Все рецепты' }).hasAttribute('aria-current')).toBe(false);
    });
    it.each(['/recipes', '/recipes/pie', '/recipes/new'])('AC-2 does not mark My Recipes current on %s', path => {
        renderWithAuth(<Shell />, memberAuth({ isAdmin: true }), path);
        const navigation = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        expect(navigation.getByRole('link', { name: 'Мои рецепты' }).hasAttribute('aria-current')).toBe(false);
    });
    // Owner decisions 2026-12-10 AC-1: «Добавить рецепт» opens a dialog over the page, so it is never the current page.
    it.each(['/news', '/recipes', '/my-recipes'])('never marks Добавить рецепт current on %s', path => {
        renderWithAuth(<Shell />, memberAuth(), path);
        const navigation = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        expect(within(screen.getByRole('complementary')).getByRole('button', { name: 'Добавить рецепт' }).hasAttribute('aria-current')).toBe(false);
        expect(navigation.getAllByRole('link', { current: 'page' })).toHaveLength(1);
    });
    // mobile-top-bar-sheet UI-038, UI-040, UI-047: «Добавить рецепт» heads the tablet sheet, after ✕.
    it('opens the recipe editor from the tablet sheet for approved admins', async () => {
        const user = userEvent.setup();
        setViewport(834);
        renderWithAuth(<Shell />, memberAuth({ isAdmin: true }), '/recipes');
        await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const sheet = within(screen.getByRole('dialog', { name: 'Навигация' }));
        const createRecipe = sheet.getByRole('button', { name: 'Добавить рецепт' });
        expect(createRecipe.hasAttribute('aria-haspopup')).toBe(false);
        expect(createRecipe.getAttribute('aria-disabled')).toBeNull();
        sheet.getByRole('button', { name: 'Закрыть меню' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(createRecipe);
        await user.keyboard('{Enter}');

        // Owner decisions 2026-12-10 AC-1: the create view (the wizard since #195, UI-001) opens over the current page; the URL stays.
        expect(await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Каталог', hidden: true })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Навигация' })).toBeNull());
    });
    it('keeps the catalog active on recipe detail routes', () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes/pie');
        expect(screen.getByRole('link', { name: 'Все рецепты' }).getAttribute('aria-current')).toBe('page');
    });
    it('offers administration only to an approved admin', () => {
        renderWithAuth(<Shell />, memberAuth({ isAdmin: true }));
        expect(screen.getByRole('link', { name: 'Администрирование' }).getAttribute('href')).toBe('/admin');
    });
    it('uses a single administration sidebar with a return link', () => {
        renderWithAuth(<Shell admin />, memberAuth({ isAdmin: true }), '/admin/users');
        expect(screen.getByRole('link', { name: 'Пользователи' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Вернуться к рецептам' }).getAttribute('href')).toBe('/recipes');
        expect(screen.getAllByRole('navigation')).toHaveLength(1);
    });

    it('opens a labelled mobile drawer, moves focus and closes after route selection', async () => {
        setViewport(834);
        renderWithAuth(<Shell />, memberAuth());
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await userEvent.click(trigger);
        const dialog = screen.getByRole('dialog', { name: 'Навигация' });
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
        expect(within(dialog).getByRole('button', { name: 'Закрыть меню' })).toBeTruthy();
        await userEvent.click(within(dialog).getByRole('link', { name: 'Все рецепты' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(document.activeElement).toBe(trigger);
    });
    it('closes the drawer with Escape and restores focus', async () => {
        setViewport(390);
        renderWithAuth(<Shell />, memberAuth());
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await userEvent.click(trigger);
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(trigger);
    });
});

// docs/ui-specs/sidebar-desktop.md. jsdom has no layout, so geometry and colours are asserted as class contracts.
describe('desktop sidebar (sidebar-desktop)', () => {
    const panel = () => within(screen.getByRole('complementary'));
    const desktopNav = () => panel().getByRole('navigation', { name: 'Основная навигация' });
    const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
    const precedes = (first: Node, second: Node) => (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    const linkNames = (scope: HTMLElement) => within(scope).getAllByRole('link').map(link => link.getAttribute('aria-label') ?? link.textContent);
    function renderShell(path: string, { isAdmin = false, admin = false, unread = false } = {}) {
        return renderWithAuth(<NewsIndicatorContext.Provider value={unread}><Shell admin={admin} /></NewsIndicatorContext.Provider>,
            memberAuth({ isAdmin }), path);
    }

    it('UI-001 UI-002 uses a borderless 264px sidebar column without a separator', () => {
        renderShell('/recipes');
        const aside = screen.getByRole('complementary');
        expect(classes(aside)).toEqual(expect.arrayContaining(['sticky', 'top-0', 'h-svh', 'hidden', 'lg:block']));
        expect(classes(aside).some(name => /^border/.test(name))).toBe(false);
        expect(classes(aside.parentElement)).toContain('lg:grid-cols-[16.5rem_minmax(0,1fr)]');
        expect(classes(aside.firstElementChild)).toEqual(expect.arrayContaining(['flex', 'h-full', 'flex-col', 'bg-sidebar']));
        expect(aside.querySelector('[data-slot="separator"], [role="separator"]')).toBeNull();
    });
    it('UI-003 UI-005 UI-008 UI-011 UI-012 UI-013 UI-014 UI-015 orders brand, action, navigation and account for a member', () => {
        renderShell('/recipes');
        const logo = panel().getByRole('link', { name: 'FCookBook' });
        expect(logo.getAttribute('href')).toBe('/');
        const add = panel().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        const nav = desktopNav();
        const account = panel().getByRole('button', { name: 'Меню аккаунта, member_1' });
        expect(nav.contains(add)).toBe(false);
        expect(nav.contains(account)).toBe(false);
        expect(precedes(logo, add) && precedes(add, nav) && precedes(nav, account)).toBe(true);
        expect(panel().queryByText('МОЯ КНИГА РЕЦЕПТОВ')).toBeNull();
        const label = within(nav).getByText('Рецепты');
        expect(classes(label)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        expect(classes(label).some(name => /^(uppercase|tracking-)/.test(name))).toBe(false);
        const primary = within(nav).getByRole('group', { name: 'Рецепты' });
        // favourites-page UI-002 supersedes the order of UI-014 (and groups-page UI-002).
        expect(linkNames(primary)).toEqual(['Избранное', 'Мои рецепты', 'Группы', 'Все рецепты', 'Случайный рецепт, скоро']);
        expect(within(primary).getByRole('link', { name: 'Избранное' }).getAttribute('href')).toBe('/favourites');
        expect(within(primary).getByRole('link', { name: 'Все рецепты' }).getAttribute('href')).toBe('/recipes');
        expect(within(primary).getByRole('link', { name: 'Мои рецепты' }).getAttribute('href')).toBe('/my-recipes');
        const news = within(nav).getByRole('link', { name: 'Новости' });
        expect(primary.contains(news)).toBe(false);
        expect(precedes(primary, news)).toBe(true);
        expect(news.getAttribute('href')).toBe('/news');
        expect(linkNames(nav)).toEqual(['Избранное', 'Мои рецепты', 'Группы', 'Все рецепты', 'Случайный рецепт, скоро', 'Новости', 'Инструкция']);
    });
    it('UI-015 adds Администрирование after Инструкция for an approved administrator', () => {
        renderShell('/recipes', { isAdmin: true });
        const nav = desktopNav();
        expect(linkNames(nav)).toEqual(['Избранное', 'Мои рецепты', 'Группы', 'Все рецепты', 'Случайный рецепт, скоро', 'Новости', 'Инструкция', 'Администрирование']);
        expect(within(nav).getByRole('link', { name: 'Администрирование' }).getAttribute('href')).toBe('/admin');
        expect(within(nav).getByRole('group', { name: 'Рецепты' }).contains(within(nav).getByRole('link', { name: 'Администрирование' }))).toBe(false);
    });
    it('UI-026 UI-027 UI-028 shows the admin-area navigation without the action, News or the dot', () => {
        renderShell('/admin', { isAdmin: true, admin: true, unread: true });
        const nav = desktopNav();
        const primary = within(nav).getByRole('group', { name: 'Администрирование' });
        expect(linkNames(primary)).toEqual(['Обзор', 'Пользователи']);
        expect(within(primary).getByRole('link', { name: 'Пользователи' }).getAttribute('href')).toBe('/admin/users');
        expect(linkNames(nav)).toEqual(['Обзор', 'Пользователи', 'Вернуться к рецептам']);
        const back = within(nav).getByRole('link', { name: 'Вернуться к рецептам' });
        expect(back.getAttribute('href')).toBe('/recipes');
        expect(back.querySelector('svg.lucide-arrow-left')).not.toBeNull();
        expect(panel().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect(panel().queryByRole('link', { name: /Новости/ })).toBeNull();
        expect(screen.getByRole('complementary').querySelector('[data-slot="news-indicator"]')).toBeNull();
        expect(panel().getByRole('link', { name: 'FCookBook' })).toBeTruthy();
        expect(panel().getByRole('button', { name: 'Меню аккаунта, member_1' })).toBeTruthy();
    });
    it('UI-026 UI-052 uses 16px decorative Lucide icons in the member navigation', () => {
        renderShell('/news', { isAdmin: true });
        const nav = within(desktopNav());
        // favourites-page UI-002 adds «Избранное» `heart` to the UI-026 icon list.
        for (const [name, icon] of [['Избранное', 'heart'], ['Все рецепты', 'compass'], ['Мои рецепты', 'book-open'], ['Группы', 'folder'], ['Случайный рецепт, скоро', 'shuffle'],
            ['Новости', 'newspaper'], ['Инструкция', 'circle-question-mark'], ['Администрирование', 'shield-check']]) {
            const svg = nav.getByRole('link', { name }).querySelector(`svg.lucide-${icon}`);
            expect(svg?.getAttribute('aria-hidden'), name).toBe('true');
            expect(classes(svg), name).toContain('size-4');
        }
    });
    it.each([
        ['/recipes', false, 'Все рецепты'], ['/recipes/abc', false, 'Все рецепты'], ['/my-recipes/abc', false, 'Мои рецепты'],
        ['/news', false, 'Новости'], ['/guide', false, 'Инструкция'], ['/admin', true, 'Обзор'], ['/admin/users', true, 'Пользователи'], ['/', false, null]
    ])('UI-019 UI-021 marks the active item on %s', (path, admin, expected) => {
        renderShell(path, { isAdmin: true, admin });
        const links = within(desktopNav()).getAllByRole('link');
        const current = links.filter(link => link.getAttribute('aria-current') === 'page');
        expect(current.map(link => link.textContent)).toEqual(expected ? [expected] : []);
        for (const link of links) {
            const active = current.includes(link);
            expect(link.querySelector('[data-slot="nav-indicator"]') !== null, link.textContent ?? '').toBe(active);
            expect(classes(link.querySelector('svg')), link.textContent ?? '').toContain(active ? 'text-primary' : 'text-icon');
            if (active) expect(classes(link)).toEqual(expect.arrayContaining(['bg-sidebar-active-item', 'text-foreground', 'font-medium']));
        }
        if (current[0]) {
            const indicator = current[0].querySelector('[data-slot="nav-indicator"]');
            expect(indicator?.getAttribute('aria-hidden')).toBe('true');
            expect(classes(indicator)).toEqual(expect.arrayContaining(['absolute', 'left-0', 'h-4', 'w-0.5', 'bg-primary']));
        }
    });
    it('UI-016 UI-017 UI-018 UI-020 gives nav items the 36px shape, truncation, state colours and an inner focus ring', () => {
        renderShell('/news');
        const item = within(desktopNav()).getByRole('link', { name: 'Все рецепты' });
        expect(classes(item)).toEqual(expect.arrayContaining(['h-9', 'rounded-(--radius-control)', 'px-3', 'gap-2.5', 'text-sm',
            'text-sidebar-foreground', 'hover:bg-sidebar-hover', 'active:bg-accent-pressed', 'focus-visible:ring-2', 'focus-visible:ring-inset',
            'focus-visible:ring-ring']));
        expect(classes(within(item).getByText('Все рецепты'))).toContain('truncate');
    });
    it('UI-022 UI-023 keeps Случайный рецепт disabled with a full-opacity «Скоро» tag', async () => {
        const user = userEvent.setup();
        renderShell('/recipes');
        const random = within(desktopNav()).getByRole('link', { name: 'Случайный рецепт, скоро' });
        expect(random.getAttribute('aria-disabled')).toBe('true');
        expect(random.getAttribute('href')).toBeNull();
        expect(random.hasAttribute('tabindex')).toBe(false);
        expect(classes(random).some(name => name.startsWith('hover:') || name.startsWith('active:'))).toBe(false);
        const tag = within(random).getByText('Скоро');
        expect(random.lastElementChild).toBe(tag);
        expect(classes(tag)).toEqual(expect.arrayContaining(['ml-auto', 'h-6', 'rounded-[4px]', 'bg-secondary', 'px-1.5', 'py-1', 'text-xs', 'text-muted-foreground']));
        expect(classes(tag)).not.toContain('opacity-50');
        expect(classes(within(random).getByText('Случайный рецепт').parentElement)).toContain('opacity-50');
        await user.click(random);
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });
    it.each([true, false])('UI-024 UI-025 shows the 8px unread dot and names News accordingly (unread: %s)', unread => {
        renderShell('/recipes', { unread });
        const nav = within(desktopNav());
        const news = nav.getByRole('link', { name: unread ? 'Новости, есть новости' : 'Новости' });
        const dot = news.querySelector('[data-slot="news-indicator"]');
        if (!unread) { expect(dot).toBeNull(); return; }
        expect(news.lastElementChild).toBe(dot);
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toEqual(expect.arrayContaining(['size-2', 'rounded-full', 'bg-destructive', 'ml-auto']));
        expect(classes(dot)).not.toContain('size-2.5');
        expect(classes(dot)).not.toContain('mr-1');
    });
    it('UI-007 sets no letter spacing on the logo title and +0.3px on the subtitle', () => {
        renderShell('/recipes');
        const logo = panel().getByRole('link', { name: 'FCookBook' });
        const title = within(logo).getByText('FCookBook');
        expect(classes(title)).toEqual(expect.arrayContaining(['text-lg', 'font-semibold']));
        expect(classes(title).some(name => name.startsWith('tracking-'))).toBe(false);
        expect(classes(within(logo).getByText('Семейные рецепты'))).toContain('tracking-wide');
    });
    it('UI-009 UI-010 UI-011 styles «Добавить рецепт» locally and returns focus after the wizard closes', async () => {
        const user = userEvent.setup();
        renderShell('/recipes');
        const add = panel().getByRole('button', { name: 'Добавить рецепт' });
        expect(classes(add)).toEqual(expect.arrayContaining(['h-9', 'w-full', 'px-4', 'gap-2', 'rounded-(--radius-control)', 'bg-primary',
            'text-primary-foreground', 'hover:bg-primary-hover', 'active:bg-primary-hover', 'focus-visible:outline-2',
            'focus-visible:outline-solid', 'focus-visible:outline-offset-2', 'focus-visible:outline-ring']));
        expect(classes(add.querySelector('svg.lucide-plus'))).toContain('size-5');
        await user.click(add);
        await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' });
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        // #195: on desktop «← Мои рецепты» replaces Escape of the old dialog (UI-009, UI-064); the sidebar stays mounted.
        await user.click(screen.getByRole('button', { name: 'Мои рецепты' }));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/my-recipes');
        await waitFor(() => expect(document.activeElement).toBe(add));
    });
    it.each([false, true])('UI-053 tabs logo, action, enabled items and the account button in order (admin: %s)', async isAdmin => {
        const user = userEvent.setup();
        renderShell('/recipes', { isAdmin });
        const nav = within(desktopNav());
        const expected = [
            panel().getByRole('link', { name: 'FCookBook' }), panel().getByRole('button', { name: 'Добавить рецепт' }),
            // favourites-page UI-002 order.
            nav.getByRole('link', { name: 'Избранное' }), nav.getByRole('link', { name: 'Мои рецепты' }), nav.getByRole('link', { name: 'Группы' }),
            nav.getByRole('link', { name: 'Все рецепты' }), nav.getByRole('link', { name: 'Новости' }),
            nav.getByRole('link', { name: 'Инструкция' }),
            ...(isAdmin ? [nav.getByRole('link', { name: 'Администрирование' })] : []),
            panel().getByRole('button', { name: 'Меню аккаунта, member_1' })
        ];
        expected[0].focus();
        for (const element of expected.slice(1)) {
            await user.tab();
            expect(document.activeElement).toBe(element);
        }
    });
    // groups-page UI-002: «Группы» → /groups sits in the primary group after «Мои рецепты».
    it('groups-page UI-002 links «Группы» to /groups with the nav item look', () => {
        renderShell('/recipes');
        const groups = within(desktopNav()).getByRole('link', { name: 'Группы' });
        expect(groups.getAttribute('href')).toBe('/groups');
        expect(classes(groups)).toEqual(expect.arrayContaining(['h-9', 'text-sidebar-foreground', 'hover:bg-sidebar-hover']));
    });
    // groups-page UI-003: «Группы» is current on /groups and every /groups/…; «Мои рецепты» is not current there.
    it.each([['/groups', 'Группы'], ['/groups/abc', 'Группы'], ['/my-recipes', 'Мои рецепты']])('groups-page UI-003 marks the current item on %s', (path, expected) => {
        renderShell(path);
        const current = within(desktopNav()).getAllByRole('link', { current: 'page' }).map(link => link.textContent);
        expect(current).toEqual([expected]);
    });
    // favourites-page UI-003: «Избранное» is current on /favourites and every /favourites/…, and only there.
    it.each([['/favourites', 'Избранное'], ['/favourites/abc', 'Избранное'], ['/favourites/abc/edit', 'Избранное'], ['/recipes', 'Все рецепты']])(
        'favourites-page UI-003 marks the current sidebar item on %s', (path, expected) => {
            renderShell(path);
            const current = within(desktopNav()).getAllByRole('link', { current: 'page' }).map(link => link.textContent);
            expect(current).toEqual([expected]);
        });
    // UI-054 is superseded by mobile-top-bar-sheet.md: below `lg` the desktop panel and account menu are not rendered.
    it('UI-054 renders no desktop panel or account menu below 1024 px', () => {
        setViewport(834);
        renderShell('/recipes');
        expect(screen.queryByRole('complementary')).toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Основная навигация' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Меню аккаунта/ })).toBeNull();
    });
});

describe('shared theme selector', () => {
    it('offers Russian theme choices and persists keyboard selection', async () => {
        renderWithAuth(<ThemeSwitcher />);
        const trigger = screen.getByRole('button', { name: 'Выбрать тему' });
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        expect(screen.getByRole('menuitemradio', { name: 'Светлая' })).toBeTruthy();
        expect(screen.getByRole('menuitemradio', { name: 'Тёмная' })).toBeTruthy();
        expect(screen.getByRole('menuitemradio', { name: 'Системная' })).toBeTruthy();
        await userEvent.click(screen.getByRole('menuitemradio', { name: 'Тёмная' }));
        expect(localStorage.getItem('fcookbook-theme')).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
    it('is available on the authentication layout without a sidebar', () => {
        renderWithAuth(<AuthLayout><h1>Вход</h1></AuthLayout>);
        expect(screen.getByRole('button', { name: 'Выбрать тему' })).toBeTruthy();
        expect(screen.getByRole('link', { name: /FCookBook/ })).toBeTruthy();
        expect(screen.queryByRole('navigation')).toBeNull();
    });
});
