import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/app/router';
import type { Ingredient } from '../src/types/recipes';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { ingredientId, recipeId } from './recipeFixtures';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));

const adminRoute = '/admin/ingredients';
const flour = { id: ingredientId, name: 'Мука' };
const cinnamon = { id: recipeId, name: 'Корица' };
const renamedFlour = { ...flour, name: 'Мука ржаная' };
const privateFailure = { code: '42501', message: 'private database detail' };
const emptyMessage = /нет.*ингредиент|ингредиент.*(?:пока нет|не найден)|список.*пуст/i;
const table = () => screen.findByRole('table');
const row = (name: RegExp) => screen.findByRole('row', { name });
const administrator = (id = 'admin-1') => memberAuth({
    isAdmin: true, profile: makeProfile({ id, role: 'admin' }), session: makeSession(id)
});

type CatalogPage = { data: Ingredient[] | null; count: number | null; error: unknown };
function page(data: Ingredient[], count = data.length): CatalogPage {
    return { data, count, error: null };
}
function catalogQuery() {
    const range = vi.fn<() => Promise<CatalogPage>>().mockResolvedValue(page([flour]));
    const query = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        ilike: vi.fn().mockReturnThis(),
        range
    };
    sdk.from.mockReturnValue(query);
    return query;
}

async function startRename(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(await row(/Мука/)).getByRole('button', { name: /редактир|переимен/i }));
    return screen.findByRole('textbox', { name: /название|имя/i }) as Promise<HTMLInputElement>;
}

async function startDelete(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(await row(/Мука/)).getByRole('button', { name: /удалить/i }));
    return waitFor(() => screen.queryByRole('alertdialog', { name: /удал/i }) ??
        screen.getByRole('dialog', { name: /удал/i }));
}

beforeEach(() => vi.resetAllMocks());

describe('ingredient administration', () => {
    it('opens the admin table with complete pages through desktop administration navigation', async () => {
        const query = catalogQuery();
        query.range.mockResolvedValueOnce(page([flour], 2)).mockResolvedValueOnce(page([cinnamon], 2));
        renderWithAuth(<AppRoutes />, administrator(), '/admin');
        const user = userEvent.setup();
        const nav = screen.getByRole('navigation');
        await user.click(within(nav).getByRole('link', { name: 'Ингредиенты' }));
        expect(screen.getByTestId('location').textContent).toBe(adminRoute);
        expect(await table()).toBeTruthy();
        expect(await row(/Мука/)).toBeTruthy();
        expect(await row(/Корица/)).toBeTruthy();
        expect(sdk.from).toHaveBeenCalledWith('ingredients');
        expect(within(nav).getByRole('link', { name: 'Ингредиенты' }).getAttribute('aria-current')).toBe('page');
    });

    it('opens ingredient administration from the mobile drawer', async () => {
        catalogQuery();
        renderWithAuth(<AppRoutes />, administrator(), '/admin');
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
        const drawer = await screen.findByRole('dialog', { name: 'Навигация' });
        await user.click(within(drawer).getByRole('link', { name: 'Ингредиенты' }));
        expect(await table()).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(adminRoute);
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Навигация' })).toBeNull());
    });

    it('restores a protected deep link after an approved administrator logs in', async () => {
        catalogQuery();
        const path = `${adminRoute}?source=login#catalog`;
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, makeAuth(), path);
        expect(screen.getByTestId('location').textContent).toBe('/login');
        expect(sdk.from).not.toHaveBeenCalled();
        rerenderAuth(administrator());
        expect(await table()).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(path);
    });

    it.each([
        ['member', memberAuth(), '/'],
        ['blocked admin', memberAuth({ isApproved: false, profile: makeProfile({ role: 'admin', status: 'blocked' }) }), '/account/status']
    ] as const)('denies direct access for a %s before any catalog request', (_label, auth, redirect) => {
        catalogQuery();
        renderWithAuth(<AppRoutes />, auth, adminRoute);
        expect(screen.getByTestId('location').textContent).toBe(redirect);
        expect(screen.queryByRole('table')).toBeNull();
        expect(sdk.from).not.toHaveBeenCalled();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });

    it('shows loading, a safe read error, and an empty state after retry', async () => {
        const pending = deferred<CatalogPage>();
        const query = catalogQuery();
        query.range.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(page([]));
        renderWithAuth(<AppRoutes />, administrator(), adminRoute);
        expect((await screen.findByRole('status')).textContent).toMatch(/загруз/i);
        await act(async () => pending.resolve({ data: null, count: null, error: privateFailure }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain(privateFailure.message);
        await userEvent.click(screen.getByRole('button', { name: /повторить/i }));
        expect(await screen.findByText(emptyMessage)).toBeTruthy();
        expect(query.range).toHaveBeenCalledTimes(2);
        expect(sdk.rpc).not.toHaveBeenCalled();
    });

    it('validates rename input, retains a rejected edit, and reloads confirmed canonical values', async () => {
        const query = catalogQuery();
        query.range.mockResolvedValueOnce(page([flour])).mockResolvedValueOnce(page([renamedFlour]));
        sdk.rpc.mockResolvedValueOnce({ data: null, error: { ...privateFailure, code: '23505' } })
            .mockResolvedValueOnce({ data: renamedFlour, error: null });
        renderWithAuth(<AppRoutes />, administrator(), adminRoute);
        const user = userEvent.setup();
        const name = await startRename(user);
        const save = screen.getByRole('button', { name: /сохранить/i });
        expect(name.value).toBe('Мука');
        await user.clear(name);
        await user.type(name, 'Я'.repeat(16));
        await user.click(save);
        expect(sdk.rpc).not.toHaveBeenCalled();
        await user.clear(name);
        await user.type(name, '  Мука ржаная  ');
        await user.click(save);
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(name.value.trim()).toBe('Мука ржаная');
        expect(document.body.textContent).not.toContain(privateFailure.message);
        expect(query.range).toHaveBeenCalledTimes(1);
        await user.click(save);
        expect(await row(/Мука ржаная/)).toBeTruthy();
        expect(query.range).toHaveBeenCalledTimes(2);
        expect(sdk.rpc.mock.calls).toEqual(Array.from({ length: 2 }, () => [
            'rename_ingredient', { p_ingredient_id: flour.id, p_name: 'Мука ржаная' }
        ]));
    });

    it('names the ingredient and recipe impact in delete confirmation and allows cancellation', async () => {
        catalogQuery();
        renderWithAuth(<AppRoutes />, administrator(), adminRoute);
        const user = userEvent.setup();
        const dialog = await startDelete(user);
        expect(dialog.textContent).toMatch(/Мука/i);
        expect(dialog.textContent).toMatch(/рецепт|блюд/i);
        await user.click(within(dialog).getByRole('button', { name: /отмена|отменить/i }));
        await waitFor(() => expect(dialog.isConnected).toBe(false));
        expect(await row(/Мука/)).toBeTruthy();
        expect(sdk.rpc).not.toHaveBeenCalled();
    });

    it('keeps a failed deletion retryable and sends only one mutation while pending', async () => {
        const query = catalogQuery();
        query.range.mockResolvedValueOnce(page([flour])).mockResolvedValueOnce(page([]));
        const pending = deferred<{ data: null; error: typeof privateFailure }>();
        sdk.rpc.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: true, error: null });
        renderWithAuth(<AppRoutes />, administrator(), adminRoute);
        const user = userEvent.setup();
        const dialog = await startDelete(user);
        await user.dblClick(within(dialog).getByRole('button', { name: /удалить/i }));
        expect(sdk.rpc).toHaveBeenCalledExactlyOnceWith('delete_ingredient', { p_ingredient_id: flour.id });
        expect(query.range).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve({ data: null, error: privateFailure }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain(privateFailure.message);
        const confirm = dialog.isConnected ? dialog : await startDelete(user);
        await user.click(within(confirm).getByRole('button', { name: /удалить/i }));
        expect(await screen.findByText(emptyMessage)).toBeTruthy();
        expect(sdk.rpc).toHaveBeenCalledTimes(2);
        expect(query.range).toHaveBeenCalledTimes(2);
    });

    it('retries only the table read when a confirmed deletion is followed by refresh failure', async () => {
        const query = catalogQuery();
        query.range.mockResolvedValueOnce(page([flour]))
            .mockResolvedValueOnce({ data: null, count: null, error: privateFailure })
            .mockResolvedValueOnce(page([cinnamon]));
        sdk.rpc.mockResolvedValueOnce({ data: true, error: null });
        renderWithAuth(<AppRoutes />, administrator(), adminRoute);
        const user = userEvent.setup();
        const dialog = await startDelete(user);
        await user.click(within(dialog).getByRole('button', { name: /удалить/i }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: /повторить/i }));
        expect(await row(/Корица/)).toBeTruthy();
        expect(screen.queryByRole('row', { name: /Мука/ })).toBeNull();
        expect(sdk.rpc).toHaveBeenCalledExactlyOnceWith('delete_ingredient', { p_ingredient_id: flour.id });
    });

    it('does not display an obsolete catalog response after the admin identity changes', async () => {
        const obsolete = deferred<CatalogPage>();
        const query = catalogQuery();
        query.range.mockReturnValueOnce(obsolete.promise).mockResolvedValueOnce(page([cinnamon]));
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, administrator(), adminRoute);
        await waitFor(() => expect(query.range).toHaveBeenCalledTimes(1));
        rerenderAuth(administrator('admin-2'));
        expect(await row(/Корица/)).toBeTruthy();
        await act(async () => obsolete.resolve(page([flour])));
        expect(screen.queryByRole('row', { name: /Мука/ })).toBeNull();
        expect(screen.getByRole('row', { name: /Корица/ })).toBeTruthy();
    });
});

interface AdminIngredientModule {
    adminIngredientService: {
        listIngredients(): Promise<Ingredient[]>;
        renameIngredient(id: string, name: string): Promise<Ingredient>;
        deleteIngredient(id: string): Promise<void>;
    };
}

async function adminService() {
    const modules = import.meta.glob<AdminIngredientModule>('../src/services/admin-ingredients.ts');
    const load = modules['../src/services/admin-ingredients.ts'];
    expect(load, 'the admin ingredient service provides the catalog and mutation boundary').toBeTypeOf('function');
    return (await load()).adminIngredientService;
}

describe('ingredient administration service', () => {
    it('returns complete pages under the server row cap', async () => {
        const service = await adminService();
        const query = catalogQuery();
        query.range.mockResolvedValueOnce(page([flour], 2)).mockResolvedValueOnce(page([cinnamon], 2));
        await expect(service.listIngredients()).resolves.toEqual([flour, cinnamon]);
        expect(sdk.from).toHaveBeenCalledWith('ingredients');
        expect(query.range.mock.calls).toEqual([[0, 99], [1, 100]]);
    });

    it('rejects incomplete catalog reads', async () => {
        const service = await adminService();
        const query = catalogQuery();
        query.range.mockResolvedValueOnce(page([flour], 2)).mockResolvedValueOnce(page([], 2));
        await expect(service.listIngredients()).rejects.toThrow();
    });

    it('returns the canonical ingredient from the rename RPC', async () => {
        const service = await adminService();
        sdk.rpc.mockResolvedValueOnce({ data: renamedFlour, error: null });
        await expect(service.renameIngredient(flour.id, '  Мука ржаная  ')).resolves.toEqual(renamedFlour);
        expect(sdk.rpc).toHaveBeenCalledExactlyOnceWith('rename_ingredient', {
            p_ingredient_id: flour.id, p_name: 'Мука ржаная'
        });
    });

    it('rejects a rename without a confirmed ingredient', async () => {
        const service = await adminService();
        sdk.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(service.renameIngredient(flour.id, 'Мука ржаная')).rejects.toThrow();
    });

    it.each(['rename', 'delete'] as const)('propagates server denial for %s', async action => {
        const service = await adminService();
        sdk.rpc.mockResolvedValueOnce({ data: null, error: privateFailure });
        const result = action === 'rename'
            ? service.renameIngredient(flour.id, 'Мука ржаная') : service.deleteIngredient(flour.id);
        await expect(result).rejects.toBe(privateFailure);
    });

    it.each([false, null])('rejects an unconfirmed delete response %s', async data => {
        const service = await adminService();
        sdk.rpc.mockResolvedValueOnce({ data, error: null });
        await expect(service.deleteIngredient(flour.id)).rejects.toThrow();
        expect(sdk.rpc).toHaveBeenCalledExactlyOnceWith('delete_ingredient', { p_ingredient_id: flour.id });
    });
});
