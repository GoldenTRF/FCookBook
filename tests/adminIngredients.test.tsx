import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/app/router';
import { makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));

const adminRoute = '/admin/ingredients';
const administrator = () => memberAuth({ isAdmin: true, profile: makeProfile({ role: 'admin' }) });

beforeEach(() => vi.resetAllMocks());

describe('retired ingredient catalog', () => {
    it('keeps desktop administration actions available without the global catalog', () => {
        renderWithAuth(<AppRoutes />, administrator(), '/admin');
        const nav = within(screen.getByRole('navigation', { name: 'Основная навигация' }));
        expect(nav.queryByRole('link', { name: 'Ингредиенты' })).toBeNull();
        expect(nav.getByRole('link', { name: 'Пользователи' }).getAttribute('href')).toBe('/admin/users');
        expect(nav.getByRole('link', { name: 'Вернуться к рецептам' }).getAttribute('href')).toBe('/recipes');
        expect(sdk.from).not.toHaveBeenCalled();
    });

    it('keeps the mobile administration navigation available without the global catalog', async () => {
        renderWithAuth(<AppRoutes />, administrator(), '/admin');
        await userEvent.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const menu = within(screen.getByRole('navigation', { name: 'Мобильная навигация' }));
        expect(menu.queryByRole('link', { name: 'Ингредиенты' })).toBeNull();
        expect(menu.getByRole('link', { name: 'Пользователи' }).getAttribute('href')).toBe('/admin/users');
        expect(menu.getByRole('link', { name: 'Вернуться к рецептам' }).getAttribute('href')).toBe('/recipes');
        expect(sdk.from).not.toHaveBeenCalled();
    });

    it.each([['approved administrator', administrator()], ['approved member', memberAuth()]] as const)(
        'shows a not-found page without catalog requests for an %s at the old URL', (_label, auth) => {
            renderWithAuth(<AppRoutes />, auth, `${adminRoute}?source=bookmark#catalog`);
            expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeTruthy();
            expect(screen.getByRole('link', { name: 'К новостям' }).getAttribute('href')).toBe('/');
            expect(sdk.from).not.toHaveBeenCalled();
            expect(sdk.rpc).not.toHaveBeenCalled();
        }
    );
});
