import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeEditorPage } from '../src/pages/recipes/RecipeEditorPage';
import { RecipesPage } from '../src/pages/recipes/RecipesPage';
import { recipeService, RecipeSavedReadError } from '../src/services/recipes';
import { categories, ingredientId, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

const standaloneWrite = vi.hoisted(() => vi.fn());
const ingredientLookup = vi.hoisted(() => vi.fn());
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError, recipeService: {
    listRecipes: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), searchIngredients: ingredientLookup,
    createIngredient: standaloneWrite, createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
} }));
const service = vi.mocked(recipeService);
function open(path = '/recipes/new', auth = memberAuth()) {
    return renderWithAuth(<Routes>
        <Route path="/recipes/new" element={<RecipeEditorPage />} />
        <Route path="/recipes/:id/edit" element={<RecipeEditorPage />} />
        <Route path="/recipes/:id" element={<RecipesPage />} />
        <Route path="/recipes" element={<RecipesPage />} />
    </Routes>, auth, path);
}
async function fillRequired() {
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Название блюда' }), 'Пирог');
    await user.click(screen.getByRole('button', { name: 'Добавить категорию' }));
    await user.click(await screen.findByRole('option', { name: 'Десерт' }));
    await addIngredient(user, 'Мука');
    return user;
}
async function typeIngredientName(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.click(await screen.findByRole('button', { name: 'Добавить ингредиент' }));
    await user.type(await screen.findByRole('textbox', { name: 'Название ингредиента' }), name);
}
async function addIngredient(user: ReturnType<typeof userEvent.setup>, name: string) {
    await typeIngredientName(user, name);
    await user.click(await screen.findByRole('button', { name: `Добавить «${name.trim()}»` }));
    return screen.findByRole('button', { name: new RegExp(`Удалить.*${name.trim()}`) });
}
beforeEach(() => {
    vi.resetAllMocks();
    service.listCategories.mockResolvedValue(categories);
    ingredientLookup.mockResolvedValue([{ id: ingredientId, name: 'Мука' }]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.createRecipe.mockResolvedValue(makeRecipe());
    service.updateRecipe.mockResolvedValue(makeRecipe());
    standaloneWrite.mockImplementation((name: string) => Promise.resolve({
        id: name === 'Корица' ? recipeId : '20000000-0000-4000-8000-000000000003', name
    }));
});

describe('recipe editor interactions', () => {
    it('adds a typed name without reading a shared catalog or submitting the recipe', async () => {
        open(); const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Добавить ингредиент' }));
        await user.type(await screen.findByRole('textbox', { name: /ингредиента/i }), '  Мука  ');
        expect(ingredientLookup).not.toHaveBeenCalled();
        expect(screen.queryByRole('listbox', { name: 'Ингредиенты' })).toBeNull();
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('button', { name: /Удалить.*Мука/ })).toBeTruthy();
        expect(screen.queryByRole('textbox', { name: /ингредиента/i })).toBeNull();
        expect(service.createRecipe).not.toHaveBeenCalled();
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('labels ordinary text controls and displays real UTF-8 byte counters', async () => {
        open(); const user = userEvent.setup();
        await user.type(await screen.findByRole('textbox', { name: 'Название блюда' }), 'Я🍰');
        await user.type(screen.getByRole('textbox', { name: 'Краткое описание' }), 'Я');
        expect(screen.getByText(/6\s*\/\s*100\s*байт/)).toBeTruthy();
        expect(screen.getByText(/2\s*\/\s*300\s*байт/)).toBeTruthy();
    });
    it('shows all nine fixed options and supports multiple categories with named removal', async () => {
        open(); const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Добавить категорию' }));
        for (const category of categories) expect(await screen.findByRole('option', { name: category.name })).toBeTruthy();
        await user.click(screen.getByRole('option', { name: 'Десерт' }));
        if (!screen.queryByRole('option', { name: 'Завтрак' })) await user.click(screen.getByRole('button', { name: 'Добавить категорию' }));
        await user.click(await screen.findByRole('option', { name: 'Завтрак' }));
        await user.click(screen.getByRole('button', { name: /Удалить.*Десерт/ }));
        expect(screen.getByRole('button', { name: /Удалить.*Завтрак/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Удалить.*Десерт/ })).toBeNull();
    });
    it('rejects an incomplete draft accessibly without a recipe write', async () => {
        open(); const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Создать' }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(service.createRecipe).not.toHaveBeenCalled();
        expect(screen.getByRole('textbox', { name: 'Название блюда' }).getAttribute('aria-invalid')).toBe('true');
    });
    it('submits selected categories and ingredients and opens canonical saved detail', async () => {
        open(); const user = await fillRequired();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledWith({ title: 'Пирог', description: '', category_ids: ['dessert'], ingredients: [{ name: 'Мука' }], links: [] }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
    });
    it('removes a draft ingredient and blocks saving an empty list', async () => {
        open(); const user = await fillRequired();
        await user.click(screen.getByRole('button', { name: /Удалить.*Мука/ }));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(service.createRecipe).not.toHaveBeenCalled();
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('rejects a typed duplicate of an ingredient already saved in the recipe', async () => {
        open(`/recipes/${recipeId}/edit`); const user = userEvent.setup();
        await typeIngredientName(user, '  мУкА  ');
        expect(screen.getByRole('alert').textContent).toBe('Этот ингредиент уже добавлен.');
        await user.keyboard('{Enter}');
        expect(screen.queryByRole('button', { name: /Добавить.*мУкА/i })).toBeNull();
        expect(screen.getAllByRole('button', { name: /Удалить.*Мука/ })).toHaveLength(1);
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    it('adds a new ingredient locally and cancels creation without a write', async () => {
        open(); const user = userEvent.setup();
        await addIngredient(user, 'Корица');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(service.createRecipe).not.toHaveBeenCalled();
        expect(service.deleteRecipe).not.toHaveBeenCalled();
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('removes a new chip by keyboard, re-adds it and saves only selected names in order', async () => {
        open(); const user = await fillRequired();
        const remove = await addIngredient(user, 'Корица');
        expect(remove.tabIndex).toBe(0);
        remove.focus();
        await user.keyboard('{Enter}');
        expect(screen.queryByRole('button', { name: /Удалить.*Корица/ })).toBeNull();
        await addIngredient(user, 'Мёд');
        await addIngredient(user, '  Корица  ');
        expect(service.createRecipe).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            ingredients: [{ name: 'Мука' }, { name: 'Мёд' }, { name: 'Корица' }]
        })));
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('rejects a normalized duplicate of a name already added to the draft', async () => {
        open(); const user = userEvent.setup();
        await addIngredient(user, 'Корица');
        await typeIngredientName(user, '  кОРИЦА  ');
        expect(screen.getByRole('alert').textContent).toBe('Этот ингредиент уже добавлен.');
        expect(screen.queryByRole('button', { name: /Добавить.*кОРИЦА/i })).toBeNull();
        expect(screen.getAllByRole('button', { name: /Удалить.*Корица/ })).toHaveLength(1);
    });
    it('offers a 30-byte new name and rejects a blank or oversized name', async () => {
        const user = userEvent.setup();
        open();
        await typeIngredientName(user, '   ');
        expect(screen.queryByRole('button', { name: /Добавить «/ })).toBeNull();
        const input = screen.getByRole('textbox', { name: 'Название ингредиента' });
        await user.clear(input);
        await user.type(input, 'Я'.repeat(15));
        expect(await screen.findByRole('button', { name: /Добавить «/ })).toBeTruthy();
        await user.type(input, 'Я');
        expect(await screen.findByText(/не более 30 байт/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Добавить «/ })).toBeNull();
    });
    it('adds, edits and removes ordered optional links', async () => {
        open(); const user = await fillRequired();
        await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await user.type(screen.getByRole('textbox', { name: 'Ссылка' }), 'https://example.test/first');
        await user.type(screen.getByRole('textbox', { name: 'Название ссылки' }), 'Первый');
        await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await user.type(screen.getAllByRole('textbox', { name: 'Ссылка' })[1], 'http://example.test/second');
        await user.clear(screen.getAllByRole('textbox', { name: 'Название ссылки' })[0]);
        await user.type(screen.getAllByRole('textbox', { name: 'Название ссылки' })[0], 'Новый');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ links: [
            { url: 'https://example.test/first', label: 'Новый' }, { url: 'http://example.test/second', label: '' }
        ] })));
    });
    it('removes a link before submission', async () => {
        open(); const user = await fillRequired();
        await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await user.type(screen.getByRole('textbox', { name: 'Ссылка' }), 'javascript:alert(1)');
        await user.click(screen.getByRole('button', { name: /Удалить ссылку/ }));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ links: [] })));
    });
    it('retains an invalid overbyte title and blocks save instead of truncating', async () => {
        open(); const user = await fillRequired(); const title = screen.getByRole('textbox', { name: 'Название блюда' });
        await user.clear(title); await user.type(title, 'Я'.repeat(51));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect((title as HTMLInputElement).value).toBe('Я'.repeat(51));
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('keeps the draft on backend error and retries without duplicate submissions', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open(); const user = await fillRequired();
        await addIngredient(user, 'Корица');
        const save = screen.getByRole('button', { name: 'Создать' });
        await user.dblClick(save);
        expect(service.createRecipe).toHaveBeenCalledTimes(1);
        expect((save as HTMLButtonElement).disabled).toBe(true);
        await act(async () => pending.reject(new Error('private SQL 42501')));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private SQL');
        expect((screen.getByRole('textbox', { name: 'Название блюда' }) as HTMLInputElement).value).toBe('Пирог');
        expect(screen.getByRole('button', { name: /Удалить.*Корица/ })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(service.createRecipe).toHaveBeenCalledTimes(2);
        expect(service.createRecipe).toHaveBeenLastCalledWith(expect.objectContaining({
            ingredients: [{ name: 'Мука' }, { name: 'Корица' }]
        }));
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('opens the saved recipe read-error state without allowing duplicate create retry', async () => {
        service.createRecipe.mockRejectedValue(new RecipeSavedReadError(recipeId, new Error('private reload')));
        service.getRecipe.mockRejectedValueOnce(new Error('private reload')).mockResolvedValue(makeRecipe());
        open(); const user = await fillRequired();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Создать' })).toBeNull();
        await user.click(screen.getByRole('button', { name: /Повторить/ }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(service.createRecipe).toHaveBeenCalledTimes(1);
    });
    it('prefills every persisted field and saves changes to canonical detail', async () => {
        service.updateRecipe.mockResolvedValue(makeRecipe({ title: 'Новый пирог' }));
        service.getRecipe.mockResolvedValueOnce(makeRecipe()).mockResolvedValue(makeRecipe({ title: 'Новый пирог' }));
        open(`/recipes/${recipeId}/edit`); const user = userEvent.setup();
        const title = await screen.findByRole('textbox', { name: 'Название блюда' });
        expect((title as HTMLInputElement).value).toBe('Пирог');
        expect((screen.getByRole('textbox', { name: 'Краткое описание' }) as HTMLInputElement).value).toBe('Семейный рецепт');
        expect(screen.getByRole('button', { name: /Удалить.*Десерт/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Удалить.*Мука/ })).toBeTruthy();
        expect((screen.getByRole('textbox', { name: 'Ссылка' }) as HTMLInputElement).value).toBe('https://example.test/pie');
        expect((screen.getByRole('textbox', { name: 'Название ссылки' }) as HTMLInputElement).value).toBe('Рецепт бабушки');
        await user.clear(title); await user.type(title, 'Новый пирог');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ title: 'Новый пирог', ingredients: [{ id: ingredientId }], category_ids: ['dessert'] })));
        expect(await screen.findByRole('dialog', { name: 'Новый пирог' })).toBeTruthy();
    });
    it('replaces a saved ingredient with a new name', async () => {
        const saved = makeRecipe({ ingredients: [{ id: recipeId, name: 'Мёд', quantity: 1, unit: 'ст.л' }] });
        service.getRecipe.mockResolvedValueOnce(makeRecipe()).mockResolvedValue(saved);
        service.updateRecipe.mockResolvedValue(saved);
        open(`/recipes/${recipeId}/edit`);
        const user = userEvent.setup();
        await addIngredient(user, 'Корица');
        await addIngredient(user, 'Мёд');
        await user.click(screen.getByRole('button', { name: /Удалить.*Корица/ }));
        await user.click(screen.getByRole('button', { name: /Удалить.*Мука/ }));
        expect(service.updateRecipe).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(service.updateRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({
            ingredients: [{ name: 'Мёд' }]
        }));
        expect(screen.getByText('Мёд')).toBeTruthy();
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('cancels editing back to the original detail without writing draft ingredients', async () => {
        open(`/recipes/${recipeId}/edit`); const user = userEvent.setup();
        await addIngredient(user, 'Корица');
        await user.click(screen.getByRole('button', { name: /Удалить.*Мука/ }));
        await user.click(await screen.findByRole('button', { name: 'Отмена' }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(screen.getByText('Мука')).toBeTruthy();
        expect(screen.queryByText('Корица')).toBeNull();
        expect(service.updateRecipe).not.toHaveBeenCalled();
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('explains a stale ingredient on edit and saves the corrected draft without losing other fields', async () => {
        service.updateRecipe.mockRejectedValueOnce({ code: '23503', message: 'private stale reference' });
        open(`/recipes/${recipeId}/edit`);
        const user = userEvent.setup();
        const title = await screen.findByRole('textbox', { name: 'Название блюда' });
        await user.clear(title);
        await user.type(title, 'Исправленный рецепт');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        const error = await screen.findByRole('alert');
        expect(error.textContent).toMatch(/ингредиент/i);
        expect(error.textContent).toMatch(/удал|замен/i);
        expect(document.body.textContent).not.toContain('private stale reference');
        expect((title as HTMLInputElement).value).toBe('Исправленный рецепт');
        await user.click(screen.getByRole('button', { name: /Удалить.*Мука/ }));
        await addIngredient(user, 'Корица');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(await screen.findByRole('dialog', { name: 'Пирог' })).toBeTruthy();
        expect(service.updateRecipe).toHaveBeenCalledTimes(2);
        expect(service.updateRecipe).toHaveBeenLastCalledWith(recipeId, expect.objectContaining({
            title: 'Исправленный рецепт', description: 'Семейный рецепт', category_ids: ['dessert'],
            links: [{ url: 'https://example.test/pie', label: 'Рецепт бабушки' }], ingredients: [{ name: 'Корица' }]
        }));
        expect(standaloneWrite).not.toHaveBeenCalled();
    });
    it('denies another member editing even when an edit URL is entered directly', async () => {
        open(`/recipes/${recipeId}/edit`, memberAuth({ profile: makeProfile({ id: 'other' }) }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Сохранить' })).toBeNull();
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    it('shows a missing edited recipe with a route back to the list', async () => {
        service.getRecipe.mockResolvedValue(null); open(`/recipes/${recipeId}/edit`);
        expect(await screen.findByText(/Рецепт не найден/)).toBeTruthy();
        const user = userEvent.setup(); await user.click(screen.getByRole('link', { name: /Все рецепты|К рецептам/ }));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });
    it('does not retain another account draft after the current account changes', async () => {
        const { rerenderAuth } = open(); const user = await fillRequired();
        rerenderAuth(memberAuth({ profile: makeProfile({ id: 'other' }) }));
        await waitFor(() => expect((screen.getByRole('textbox', { name: 'Название блюда' }) as HTMLInputElement).value).toBe(''));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('opens and closes the ingredient popover with keyboard and restores focus', async () => {
        open(); const user = userEvent.setup();
        const trigger = await screen.findByRole('button', { name: 'Добавить ингредиент' });
        trigger.focus(); await user.keyboard('{Enter}');
        const input = await screen.findByRole('textbox', { name: 'Название ингредиента' });
        await waitFor(() => expect(document.activeElement).toBe(input));
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('textbox', { name: 'Название ингредиента' })).toBeNull();
        expect(document.activeElement).toBe(trigger);
    });
});
