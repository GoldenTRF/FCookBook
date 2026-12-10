import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { deferred } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// The create dialog opened from the navigation reads categories and groups.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []) } }));

beforeEach(() => localStorage.clear());

function Shell({ admin = false }: { admin?: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        <Route path="/" element={<h1>Главная</h1>} />
        <Route path="/news" element={<h1>Новости</h1>} />
        <Route path="/recipes" element={<h1>Каталог</h1>} />
        <Route path="/recipes/new" element={<h1>Новый рецепт</h1>} />
        <Route path="/recipes/:id" element={<h1>Рецепт</h1>} />
        <Route path="/my-recipes" element={<h1>Мои рецепты</h1>} />
        <Route path="/my-recipes/new" element={<h1>Новый мой рецепт</h1>} />
        <Route path="/my-recipes/:id" element={<h1>Мой рецепт</h1>} />
        <Route path="/my-recipes/:id/edit" element={<h1>Редактирование моего рецепта</h1>} />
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
    it.each([
        ['desktop', 'Основная навигация'],
        ['mobile', 'Мобильная навигация']
    ])('keeps unavailable items disabled in %s navigation', async (layout, name) => {
        const user = userEvent.setup();
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        if (layout === 'mobile') {
            await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        }
        const nav = within(screen.getByRole('navigation', { name }));
        const disabledLinks = nav.getAllByRole('link').filter(link => link.getAttribute('aria-disabled') === 'true');
        expect(disabledLinks.map(link => link.textContent)).toEqual(['Случайный рецепт']);
        for (const link of disabledLinks) {
            expect(link.getAttribute('href')).toBeNull();
            expect(link.getAttribute('aria-current')).toBeNull();
            await user.click(link);
            expect(screen.getByTestId('location').textContent).toBe('/recipes');
        }
        if (layout === 'mobile') {
            expect(screen.getByRole('dialog', { name: 'Навигация' })).toBeTruthy();
        }

        nav.getByRole('link', { name: 'Все рецепты' }).focus();
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(nav.getByRole('link', { name: 'Новости' }));
        await user.tab({ shift: true });
        expect(document.activeElement?.getAttribute('href')).toBe('/');
        expect(document.activeElement?.textContent).toContain('FCookBook');
        nav.getByRole('link', { name: 'Все рецепты' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(nav.getByRole('link', { name: 'Мои рецепты' }));
        await user.tab();
        expect(document.activeElement).toBe(nav.getByRole('button', { name: 'Добавить рецепт' }));
        await user.tab();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Выбрать тему' }));
    });
    // UI-002 (news-v2), UN-09: News is an enabled link to /news and is active only on /news.
    it.each([
        ['desktop', 'Основная навигация'],
        ['mobile', 'Мобильная навигация']
    ])('UN-09 UI-002 offers News as an enabled link that is active on /news in %s navigation', async (layout, name) => {
        const user = userEvent.setup();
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
        ['desktop', 'Основная навигация'],
        ['mobile', 'Мобильная навигация']
    ])('AC-1 offers My Recipes as a keyboard-reachable link in %s navigation', async (layout, name) => {
        const user = userEvent.setup();
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        if (layout === 'mobile') await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const nav = within(screen.getByRole('navigation', { name }));
        const myRecipes = nav.getByRole('link', { name: 'Мои рецепты' });
        expect(myRecipes.querySelector('svg.lucide-book-open')).not.toBeNull();
        expect(myRecipes.getAttribute('href')).toBe('/my-recipes');
        expect(myRecipes.hasAttribute('aria-disabled')).toBe(false);
        expect(nav.getAllByRole('link').map(link => link.textContent).slice(0, 3)).toEqual(['Новости', 'Все рецепты', 'Мои рецепты']);

        nav.getByRole('link', { name: 'Все рецепты' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(myRecipes);
        await user.keyboard('{Enter}');
        expect(screen.getByRole('heading', { name: 'Мои рецепты' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe('/my-recipes');
    });
    it('AC-1 navigates to My Recipes and closes the mobile drawer on click', async () => {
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
        expect(navigation.getByRole('button', { name: 'Добавить рецепт' }).hasAttribute('aria-current')).toBe(false);
        expect(navigation.getAllByRole('link', { current: 'page' })).toHaveLength(1);
    });
    it.each([
        ['desktop', 'Основная навигация'],
        ['mobile', 'Мобильная навигация']
    ])('opens the recipe editor from %s navigation for approved admins', async (layout, name) => {
        const user = userEvent.setup();
        renderWithAuth(<Shell />, memberAuth({ isAdmin: true }), '/recipes');
        if (layout === 'mobile') {
            await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        }

        const nav = within(screen.getByRole('navigation', { name }));
        const createRecipe = nav.getByRole('button', { name: 'Добавить рецепт' });
        expect(createRecipe.getAttribute('aria-haspopup')).toBe('dialog');
        expect(createRecipe.getAttribute('aria-disabled')).toBeNull();
        nav.getByRole('link', { name: 'Мои рецепты' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(createRecipe);
        await user.keyboard('{Enter}');

        // Owner decisions 2026-12-10 AC-1: the create dialog opens over the current page; the URL stays.
        expect(await screen.findByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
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

    it('places icon-only desktop logout beside the theme button in the account row', () => {
        renderWithAuth(<Shell />, memberAuth());
        const theme = screen.getByRole('button', { name: 'Выбрать тему' });
        const logout = screen.getByRole('button', { name: 'Выйти' });

        expect(theme.nextElementSibling).toBe(logout);
        expect(within(theme.parentElement!.parentElement!).getByText('member_1')).toBeTruthy();
        expect(logout.textContent).toBe('');
        expect(logout.querySelector('svg.lucide-log-out')?.getAttribute('aria-hidden')).toBe('true');
        expect(logout.getAttribute('data-variant')).toBe('ghost');
        expect(logout.getAttribute('data-size')).toBe('icon');
        expect(logout.className).toBe(theme.className);
    });

    it('places labelled mobile actions directly after the navigation links and supports keyboard theme selection', async () => {
        const user = userEvent.setup();
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        const hamburger = screen.getByRole('button', { name: 'Открыть меню' });
        expect(within(hamburger.closest('header')!).getAllByRole('button')).toEqual([hamburger]);
        await user.click(hamburger);

        const drawer = within(screen.getByRole('dialog', { name: 'Навигация' }));
        const nav = drawer.getByRole('navigation', { name: 'Мобильная навигация' });
        const theme = drawer.getByRole('button', { name: 'Выбрать тему' });
        const logout = drawer.getByRole('button', { name: 'Выйти' });
        expect(nav.nextElementSibling?.contains(theme)).toBe(true);
        expect(within(nav.nextElementSibling as HTMLElement).getAllByRole('button')).toEqual([theme, logout]);
        expect(theme.textContent).toBe('Выбрать тему');
        expect(logout.textContent).toBe('Выйти');
        expect(logout.getAttribute('data-variant')).toBe('outline');
        expect(logout.querySelector('svg.lucide-log-out')).toBeTruthy();
        expect(theme.classList.contains('w-full')).toBe(true);
        expect(logout.classList.contains('w-full')).toBe(true);
        expect(drawer.getByText('member_1')).toBeTruthy();

        drawer.getByRole('button', { name: 'Добавить рецепт' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(theme);
        await user.keyboard('{Enter}');
        const light = screen.getByRole('menuitemradio', { name: 'Светлая' });
        const dark = screen.getByRole('menuitemradio', { name: 'Тёмная' });
        await waitFor(() => expect(document.activeElement).toBe(light));
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(dark);
        await user.keyboard('{Enter}');
        expect(localStorage.getItem('fcookbook-theme')).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        await waitFor(() => expect(document.activeElement).toBe(theme));
        await user.tab();
        expect(document.activeElement).toBe(logout);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(hamburger);
    });

    it.each(['desktop', 'mobile'])('disables %s logout while pending and safely reports a failure', async layout => {
        const user = userEvent.setup();
        const request = deferred<void>();
        const auth = memberAuth({ signOut: vi.fn().mockReturnValueOnce(request.promise).mockResolvedValue(undefined) });
        renderWithAuth(<Shell />, auth);
        const mobile = layout === 'mobile';
        if (mobile) await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const layoutScope = mobile ? within(screen.getByRole('dialog', { name: 'Навигация' })) : screen;
        const theme = layoutScope.getByRole('button', { name: 'Выбрать тему' });
        await user.click(layoutScope.getByRole('button', { name: 'Выйти' }));
        const pending = layoutScope.getByRole<HTMLButtonElement>('button', { name: 'Выходим…' });
        expect(pending.disabled).toBe(true);
        expect(pending.textContent).toBe(mobile ? 'Выходим…' : '');
        expect(auth.signOut).toHaveBeenCalledTimes(1);
        request.reject(new Error('raw-secret-detail'));
        const alert = await layoutScope.findByRole('alert');
        expect(alert.textContent).toBe('Не удалось выполнить действие. Попробуйте позже.');
        if (!mobile) {
            const row = theme.parentElement!.parentElement!;
            expect(alert.parentElement).toBe(row.parentElement);
            expect(row.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        }
        expect(document.body.textContent).not.toContain('raw-secret-detail');
        await user.click(layoutScope.getByRole('button', { name: 'Выйти' }));
        expect(auth.signOut).toHaveBeenCalledTimes(2);
        expect(layoutScope.queryByRole('alert')).toBeNull();
    });
    it('opens a labelled mobile drawer, moves focus and closes after route selection', async () => {
        renderWithAuth(<Shell />, memberAuth());
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await userEvent.click(trigger);
        const dialog = screen.getByRole('dialog', { name: 'Навигация' });
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
        expect(within(dialog).getByRole('button', { name: 'Закрыть' })).toBeTruthy();
        await userEvent.click(within(dialog).getByRole('link', { name: 'Все рецепты' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(document.activeElement).toBe(trigger);
    });
    it('closes the drawer with Escape and restores focus', async () => {
        renderWithAuth(<Shell />, memberAuth());
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await userEvent.click(trigger);
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(trigger);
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
