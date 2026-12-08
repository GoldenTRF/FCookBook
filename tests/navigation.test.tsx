import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { memberAuth, renderWithAuth } from './renderWithAuth';

beforeEach(() => localStorage.clear());

function Shell({ admin = false }: { admin?: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        <Route path="/" element={<h1>Новости</h1>} />
        <Route path="/recipes" element={<h1>Каталог</h1>} />
        <Route path="/recipes/new" element={<h1>Новый рецепт</h1>} />
        <Route path="/recipes/:id" element={<h1>Рецепт</h1>} />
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
    ])('keeps unreleased sections disabled in %s navigation', async (layout, name) => {
        const user = userEvent.setup();
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        if (layout === 'mobile') {
            await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        }
        const nav = within(screen.getByRole('navigation', { name }));
        const disabledLinks = nav.getAllByRole('link').filter(link => link.getAttribute('aria-disabled') === 'true');
        expect(disabledLinks.map(link => link.textContent)).toEqual(['Новости', 'Мои рецепты', 'Случайный рецепт']);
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
        expect(document.activeElement?.getAttribute('href')).toBe('/');
        expect(document.activeElement?.textContent).toContain('FCookBook');
        nav.getByRole('link', { name: 'Добавить рецепт' }).focus();
        await user.tab();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Выбрать тему' }));
    });
    it('shows a compass for All Recipes', () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        const catalog = screen.getByRole('link', { name: 'Все рецепты' });
        expect(catalog.querySelector('svg.lucide-compass')).not.toBeNull();
    });
    it('shows My Recipes with a book icon and skips it in keyboard navigation', async () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        const navigation = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        const catalog = navigation.getByRole('link', { name: 'Все рецепты' });
        const myRecipes = navigation.getByRole('link', { name: 'Мои рецепты' });

        expect(myRecipes.querySelector('svg.lucide-book-open')).not.toBeNull();
        expect(myRecipes.getAttribute('aria-disabled')).toBe('true');
        expect(myRecipes.hasAttribute('href')).toBe(false);
        expect(myRecipes.hasAttribute('aria-current')).toBe(false);

        catalog.focus();
        await userEvent.tab();
        expect(document.activeElement).toBe(navigation.getByRole('link', { name: 'Добавить рецепт' }));
    });
    it('keeps the mobile drawer open and the route unchanged when My Recipes is clicked', async () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes');
        await userEvent.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const dialog = screen.getByRole('dialog', { name: 'Навигация' });
        const myRecipes = within(dialog).getByRole('link', { name: 'Мои рецепты' });
        expect(myRecipes.getAttribute('aria-disabled')).toBe('true');

        await userEvent.click(myRecipes);
        expect(screen.getByRole('dialog', { name: 'Навигация' })).toBe(dialog);
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });
    it('marks only recipe creation active on /recipes/new', () => {
        renderWithAuth(<Shell />, memberAuth(), '/recipes/new');
        expect(screen.getByRole('link', { name: 'Добавить рецепт' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Все рецепты' }).getAttribute('aria-current')).toBeNull();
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
    it('delegates sign-out and safely reports a failure', async () => {
        const auth = memberAuth({ signOut: vi.fn().mockRejectedValue(new Error('raw-secret-detail')) });
        renderWithAuth(<Shell />, auth);
        await userEvent.click(screen.getByRole('button', { name: 'Выйти' }));
        expect(auth.signOut).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('alert').textContent).toBe('Не удалось выполнить действие. Попробуйте позже.');
        expect(document.body.textContent).not.toContain('raw-secret-detail');
    });
    it('opens a labelled mobile drawer, moves focus and closes after route selection', async () => {
        renderWithAuth(<Shell />, memberAuth());
        const trigger = screen.getByRole('button', { name: 'Открыть меню' });
        await userEvent.click(trigger);
        const dialog = screen.getByRole('dialog', { name: 'Навигация' });
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
        expect(within(dialog).getByRole('button', { name: 'Закрыть' })).toBeTruthy();
        await userEvent.click(within(dialog).getByRole('link', { name: 'Добавить рецепт' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/recipes/new');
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
