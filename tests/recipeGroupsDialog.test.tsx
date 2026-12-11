import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeGroupsDialog } from '../src/components/recipes/RecipeGroupsDialog';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroup, RecipeGroupSummary } from '../src/types/recipes';
import { deferred } from './authFixtures';
import {
    MockRecipeGroupLimitError, MockRecipeGroupNameInvalidError, MockRecipeGroupNameTakenError, MockRecipeGroupNotFoundError
} from './recipeFixtures';

// Group management dialog, docs/requirements.md "Recipe group management" GM-01..GM-08, GM-09 (close callback) and GM-12.
// The page side of GM-01 and GM-09 is covered in myRecipesPage.test.tsx, GM-10 and GM-11 in recipeGroups.test.tsx.
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError, RecipeGroupLimitError: fixtures.MockRecipeGroupLimitError,
        RecipeGroupNotFoundError: fixtures.MockRecipeGroupNotFoundError, RecipeGroupNameInvalidError: fixtures.MockRecipeGroupNameInvalidError,
        recipeService: { listGroupSummaries: vi.fn(), createGroup: vi.fn(), renameGroup: vi.fn(), deleteGroup: vi.fn() }
    };
});
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const week: RecipeGroupSummary = { id: 'group-week', name: 'На неделю', recipe_count: 3 };
const favourite: RecipeGroupSummary = { id: 'group-favourite', name: 'Любимые', recipe_count: 1 };
const guests: RecipeGroupSummary = { id: 'group-guests', name: 'Для гостей', recipe_count: 0 };
const groups = [week, favourite, guests];
const onChanged = vi.fn();

function openPage() {
    render(<RecipeGroupsDialog onChanged={onChanged} />);
    return userEvent.setup();
}
const opener = () => screen.getByRole('button', { name: 'Настроить группы' });
async function openDialog(user: User) {
    await user.click(opener());
    return screen.findByRole('dialog', { name: 'Мои группы' });
}
async function openLoaded(user: User) {
    const dialog = await openDialog(user);
    await within(dialog).findByRole('list', { name: 'Группы' });
    return dialog;
}
const rows = () => within(screen.getByRole('list', { name: 'Группы' })).queryAllByRole('listitem');
const rowNames = () => rows().map(row => row.querySelector('[data-group-name]')?.textContent);
const newField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Название новой группы' });
const addButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Добавить' });
const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(id => document.getElementById(id)?.textContent);
const many = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `group-${index}`, name: `Группа ${index + 1}`, recipe_count: 0 }));
async function create(user: User, name: string) {
    await user.clear(newField());
    if (name) await user.type(newField(), name);
    await user.click(addButton());
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listGroupSummaries.mockResolvedValue(groups);
    service.createGroup.mockImplementation(async name => ({ id: 'group-new', name: name.trim() }));
    service.renameGroup.mockResolvedValue(undefined);
    service.deleteGroup.mockResolvedValue(undefined);
});

describe('opening and reading (GM-01..GM-03)', () => {
    it('GM-01 opens the dialog «Мои группы» from «Настроить группы» and reads the summaries once per open', async () => {
        const user = openPage();
        expect(opener().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
        await openLoaded(user);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await openLoaded(user);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
    });
    it('GM-02 lists the groups by position with counts and named rename and delete buttons', async () => {
        const user = openPage();
        await openLoaded(user);
        expect(rowNames()).toEqual(['На неделю', 'Любимые', 'Для гостей']);
        const [first] = rows();
        expect(within(first).getByText('3 рецепта')).toBeTruthy();
        expect(within(first).getByRole('button', { name: 'Переименовать группу «На неделю»' })).toBeTruthy();
        expect(within(first).getByRole('button', { name: 'Удалить группу «На неделю»' })).toBeTruthy();
        expect(within(rows()[1]).getByText('1 рецепт')).toBeTruthy();
        expect(within(rows()[2]).getByText('0 рецептов')).toBeTruthy();
    });
    it('GM-02 uses Russian plural forms for the recipe count', async () => {
        const counts = [1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111];
        service.listGroupSummaries.mockResolvedValue(counts.map((count, index) => ({ id: `g${index}`, name: `Г${index}`, recipe_count: count })));
        const user = openPage();
        await openLoaded(user);
        expect(rows().map(row => row.querySelector('[data-recipe-count]')?.textContent)).toEqual([
            '1 рецепт', '2 рецепта', '4 рецепта', '5 рецептов', '11 рецептов', '12 рецептов', '14 рецептов', '21 рецепт', '22 рецепта',
            '25 рецептов', '101 рецепт', '111 рецептов'
        ]);
    });
    it('GM-03 shows «Загрузка групп…» while reading', async () => {
        const pending = deferred<RecipeGroupSummary[]>();
        service.listGroupSummaries.mockReturnValue(pending.promise);
        const user = openPage();
        const dialog = await openDialog(user);
        expect(within(dialog).getByText('Загрузка групп…', { selector: '[role="status"]' })).toBeTruthy();
        await act(async () => pending.resolve(groups));
        expect(within(dialog).queryByText('Загрузка групп…')).toBeNull();
        expect(rowNames()).toHaveLength(3);
    });
    it('GM-03 shows «Не удалось загрузить группы» with «Повторить», which reads again', async () => {
        service.listGroupSummaries.mockRejectedValueOnce(new Error('private detail'));
        const user = openPage();
        const dialog = await openDialog(user);
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Не удалось загрузить группы');
        expect(dialog.textContent).not.toContain('private detail');
        expect(within(dialog).queryByRole('textbox')).toBeNull();
        await user.click(within(dialog).getByRole('button', { name: 'Повторить' }));
        await within(dialog).findByRole('list', { name: 'Группы' });
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
    });
    it('GM-03 GM-04 shows «У вас пока нет групп» and still offers the new group field with «0 из 20»', async () => {
        service.listGroupSummaries.mockResolvedValue([]);
        const user = openPage();
        const dialog = await openDialog(user);
        expect(await within(dialog).findByText('У вас пока нет групп')).toBeTruthy();
        expect(newField().disabled).toBe(false);
        expect(within(dialog).getByText('0 из 20')).toBeTruthy();
    });
});

describe('creating a group (GM-04, GM-05)', () => {
    it('GM-04 shows the field, «Добавить» and the counter «N из 20» described by the field', async () => {
        const user = openPage();
        await openLoaded(user);
        expect(screen.getByText('3 из 20')).toBeTruthy();
        expect(describedText(newField())).toContain('3 из 20');
        expect(addButton().disabled).toBe(false);
        expect(screen.queryByText('Можно создать не больше 20 групп')).toBeNull();
    });
    it('GM-04 disables the field and the button at 20 groups and shows the limit hint', async () => {
        service.listGroupSummaries.mockResolvedValue(many(20));
        const user = openPage();
        await openLoaded(user);
        expect(screen.getByText('20 из 20')).toBeTruthy();
        expect(newField().disabled).toBe(true);
        expect(addButton().disabled).toBe(true);
        expect(describedText(newField())).toContain('Можно создать не больше 20 групп');
    });
    it('GM-04 reaches the limit by creating the 20th group', async () => {
        service.listGroupSummaries.mockResolvedValue(many(19));
        const user = openPage();
        await openLoaded(user);
        await create(user, 'Двадцатая');
        expect(await screen.findByText('20 из 20')).toBeTruthy();
        expect(newField().disabled).toBe(true);
        expect(screen.getByText('Можно создать не больше 20 групп')).toBeTruthy();
    });
    // ADR 0017 decision 2: a dialog container that takes focus never draws a ring.
    it('ADR 0017 GM-04 moves focus to the dialog without a ring when the 20th group disables the field', async () => {
        service.listGroupSummaries.mockResolvedValue(many(19));
        const user = openPage();
        const dialog = await openLoaded(user);
        await create(user, 'Двадцатая');
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        expect(dialog.className.split(/\s+/)).toContain('outline-none');
    });
    it('GM-05 creates a group with the typed name, appends it with 0 recipes and keeps focus in the cleared field', async () => {
        const user = openPage();
        await openLoaded(user);
        await create(user, '  Супы  ');
        expect(service.createGroup).toHaveBeenCalledWith('  Супы  ');
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Любимые', 'Для гостей', 'Супы']));
        expect(within(rows()[3]).getByText('0 рецептов')).toBeTruthy();
        expect(screen.getByText('4 из 20')).toBeTruthy();
        expect(newField().value).toBe('');
        expect(document.activeElement).toBe(newField());
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
    });
    it('GM-05 creates from Enter in the field', async () => {
        const user = openPage();
        await openLoaded(user);
        await user.type(newField(), 'Супы{Enter}');
        expect(service.createGroup).toHaveBeenCalledWith('Супы');
    });
    it.each([
        ['empty', '', 'Введите название'],
        ['only spaces', '   ', 'Введите название'],
        ['31 characters', 'а'.repeat(31), 'Не больше 30 символов'],
        ['another group name ignoring case and spaces', ' любимые ', 'Такая группа уже есть']
    ])('GM-05 rejects %s before sending and links the error to the field', async (_case, name, message) => {
        const user = openPage();
        await openLoaded(user);
        await create(user, name);
        expect(screen.getByText(message)).toBeTruthy();
        expect(newField().getAttribute('aria-invalid')).toBe('true');
        expect(describedText(newField())).toContain(message);
        expect(service.createGroup).not.toHaveBeenCalled();
        expect(newField().value).toBe(name);
    });
    it('GM-05 accepts exactly 30 characters after trimming', async () => {
        const user = openPage();
        await openLoaded(user);
        await create(user, ` ${'б'.repeat(30)} `);
        expect(service.createGroup).toHaveBeenCalledTimes(1);
        expect(newField().getAttribute('aria-invalid')).toBeNull();
    });
    it('GM-05 clears the field error when the name changes', async () => {
        const user = openPage();
        await openLoaded(user);
        await create(user, '');
        await user.type(newField(), 'С');
        expect(screen.queryByText('Введите название')).toBeNull();
        expect(newField().getAttribute('aria-invalid')).toBeNull();
    });
    it.each([
        ['name taken', () => new MockRecipeGroupNameTakenError('x'), 'Супы', 'Такая группа уже есть'],
        ['limit', () => new MockRecipeGroupLimitError('x'), 'Супы', 'Можно создать не больше 20 групп'],
        ['invalid long name', () => new MockRecipeGroupNameInvalidError('x'), 'Супы', 'Не больше 30 символов'],
        ['other', () => new Error('network detail'), 'Супы', 'Не удалось сохранить. Попробуйте ещё раз.']
    ])('GM-05 maps the %s error from the database to the field message', async (_case, error, name, message) => {
        service.createGroup.mockRejectedValue(error());
        const user = openPage();
        await openLoaded(user);
        await create(user, name);
        expect(await screen.findByText(message)).toBeTruthy();
        expect(describedText(newField())).toContain(message);
        expect(newField().getAttribute('aria-invalid')).toBe('true');
        expect(newField().value).toBe(name);
        expect(rowNames()).toHaveLength(3);
        expect(document.body.textContent).not.toContain('network detail');
    });
});

describe('renaming a group (GM-06)', () => {
    const renameButton = (name: string) => screen.getByRole('button', { name: `Переименовать группу «${name}»` });
    const renameField = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Название группы «/ });
    async function startRename(user: User, name: string) {
        await user.click(renameButton(name));
        return renameField();
    }
    it('GM-06 turns the name into a filled, focused field and saves with Enter', async () => {
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        expect(field.value).toBe('Любимые');
        expect(document.activeElement).toBe(field);
        await user.clear(field);
        await user.type(field, 'Самые любимые{Enter}');
        expect(service.renameGroup).toHaveBeenCalledWith(favourite.id, 'Самые любимые');
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Самые любимые', 'Для гостей']));
        expect(document.activeElement).toBe(renameButton('Самые любимые'));
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
    });
    it('GM-06 saves with «Сохранить» and shows the trimmed name', async () => {
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        await user.clear(field);
        await user.type(field, '  Избранное ');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(service.renameGroup).toHaveBeenCalledWith(favourite.id, '  Избранное ');
        await waitFor(() => expect(rowNames()[1]).toBe('Избранное'));
    });
    it('GM-06 Esc cancels the rename, keeps the dialog open and returns focus to the rename button', async () => {
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        await user.type(field, ' 2');
        await user.keyboard('{Escape}');
        expect(screen.getByRole('dialog', { name: 'Мои группы' })).toBeTruthy();
        expect(screen.queryByRole('textbox', { name: /^Название группы «/ })).toBeNull();
        expect(rowNames()[1]).toBe('Любимые');
        expect(document.activeElement).toBe(renameButton('Любимые'));
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('GM-06 «Отмена» cancels the rename and returns focus to the rename button', async () => {
        const user = openPage();
        await openLoaded(user);
        await startRename(user, 'На неделю');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        expect(screen.queryByRole('textbox', { name: /^Название группы «/ })).toBeNull();
        expect(document.activeElement).toBe(renameButton('На неделю'));
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('GM-06 closes the field without a request when the name is unchanged', async () => {
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        await user.type(field, '{Enter}');
        expect(screen.queryByRole('textbox', { name: /^Название группы «/ })).toBeNull();
        expect(document.activeElement).toBe(renameButton('Любимые'));
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it('GM-05 GM-06 allows changing only the case of the own name', async () => {
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        await user.clear(field);
        await user.type(field, 'ЛЮБИМЫЕ{Enter}');
        expect(service.renameGroup).toHaveBeenCalledWith(favourite.id, 'ЛЮБИМЫЕ');
    });
    it.each([
        ['another group name', 'на НЕДЕЛЮ', 'Такая группа уже есть'],
        ['empty', '   ', 'Введите название'],
        ['31 characters', 'в'.repeat(31), 'Не больше 30 символов']
    ])('GM-05 GM-06 rejects %s before sending and links the error to the rename field', async (_case, name, message) => {
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        await user.clear(field);
        await user.type(field, `${name}{Enter}`);
        expect(screen.getByText(message)).toBeTruthy();
        expect(renameField().getAttribute('aria-invalid')).toBe('true');
        expect(describedText(renameField())).toContain(message);
        expect(service.renameGroup).not.toHaveBeenCalled();
    });
    it.each([
        ['name taken', () => new MockRecipeGroupNameTakenError('x'), 'Такая группа уже есть'],
        ['other', () => new Error('x'), 'Не удалось сохранить. Попробуйте ещё раз.']
    ])('GM-05 GM-06 maps the %s error from the database to the rename field and keeps it open', async (_case, error, message) => {
        service.renameGroup.mockRejectedValue(error());
        const user = openPage();
        await openLoaded(user);
        const field = await startRename(user, 'Любимые');
        await user.type(field, ' 2{Enter}');
        expect(await screen.findByText(message)).toBeTruthy();
        expect(describedText(renameField())).toContain(message);
        expect(renameField().value).toBe('Любимые 2');
        expect(rowNames()).toEqual(['На неделю', undefined, 'Для гостей']);
    });
});

describe('deleting a group (GM-07)', () => {
    const deleteButton = (name: string) => screen.getByRole('button', { name: `Удалить группу «${name}»` });
    it('GM-07 asks in the row with the recipe count; «Отмена» keeps the group and returns focus', async () => {
        const user = openPage();
        await openLoaded(user);
        await user.click(deleteButton('На неделю'));
        const row = rows()[0];
        expect(within(row).getByText('Удалить группу «На неделю»? Рецепты останутся.')).toBeTruthy();
        expect(within(row).getByText('В группе 3 рецепта.')).toBeTruthy();
        expect(document.activeElement).toBe(within(row).getByRole('button', { name: 'Отмена' }));
        await user.click(within(row).getByRole('button', { name: 'Отмена' }));
        expect(screen.queryByText('Удалить группу «На неделю»? Рецепты останутся.')).toBeNull();
        expect(document.activeElement).toBe(deleteButton('На неделю'));
        expect(service.deleteGroup).not.toHaveBeenCalled();
    });
    it('GM-07 Esc cancels the question without closing the dialog', async () => {
        const user = openPage();
        await openLoaded(user);
        await user.click(deleteButton('Любимые'));
        await user.keyboard('{Escape}');
        expect(screen.getByRole('dialog', { name: 'Мои группы' })).toBeTruthy();
        expect(screen.queryByText('Удалить группу «Любимые»? Рецепты останутся.')).toBeNull();
        expect(document.activeElement).toBe(deleteButton('Любимые'));
    });
    it('GM-07 deletes after «Удалить» and moves focus to the next row', async () => {
        const user = openPage();
        await openLoaded(user);
        await user.click(deleteButton('Любимые'));
        await user.click(within(rows()[1]).getByRole('button', { name: 'Удалить' }));
        expect(service.deleteGroup).toHaveBeenCalledWith(favourite.id);
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Для гостей']));
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Переименовать группу «Для гостей»' }));
        expect(screen.getByText('2 из 20')).toBeTruthy();
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
    });
    it('GM-07 moves focus to the previous row after deleting the last row', async () => {
        const user = openPage();
        await openLoaded(user);
        await user.click(deleteButton('Для гостей'));
        await user.click(within(rows()[2]).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Любимые']));
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Переименовать группу «Любимые»' }));
    });
    it('GM-07 moves focus to the new group field after deleting the only group', async () => {
        service.listGroupSummaries.mockResolvedValue([guests]);
        const user = openPage();
        await openLoaded(user);
        await user.click(deleteButton('Для гостей'));
        await user.click(screen.getByRole('button', { name: 'Удалить' }));
        expect(await screen.findByText('У вас пока нет групп')).toBeTruthy();
        expect(document.activeElement).toBe(newField());
    });
    it('GM-07 shows the save error in the row and keeps the question open when the delete fails', async () => {
        service.deleteGroup.mockRejectedValue(new Error('x'));
        const user = openPage();
        await openLoaded(user);
        await user.click(deleteButton('Любимые'));
        await user.click(within(rows()[1]).getByRole('button', { name: 'Удалить' }));
        expect((await within(rows()[1]).findByRole('alert')).textContent).toBe('Не удалось сохранить. Попробуйте ещё раз.');
        expect(within(rows()[1]).getByRole('button', { name: 'Удалить' })).toBeTruthy();
        expect(rowNames()).toHaveLength(3);
    });
});

describe('one change at a time (GM-08)', () => {
    it('GM-08 disables every control and blocks Esc, the overlay and the close button while a change is pending', async () => {
        const pending = deferred<RecipeGroup>();
        service.createGroup.mockReturnValue(pending.promise);
        const user = openPage();
        const dialog = await openLoaded(user);
        await create(user, 'Супы');
        const controls = within(dialog).getAllByRole('button').concat(within(dialog).getAllByRole('textbox'));
        expect(controls.map(control => (control as HTMLButtonElement | HTMLInputElement).disabled)).not.toContain(false);
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Закрыть' }).disabled).toBe(true);
        await user.keyboard('{Escape}');
        const overlay = document.querySelector('[data-slot="recipe-groups-overlay"]');
        expect(overlay).not.toBeNull();
        await user.click(overlay as Element);
        expect(screen.getByRole('dialog', { name: 'Мои группы' })).toBeTruthy();
        await act(async () => pending.resolve({ id: 'group-new', name: 'Супы' }));
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Закрыть' }).disabled).toBe(false);
        expect(newField().disabled).toBe(false);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
    it('GM-08 sends one create for a double submit', async () => {
        const pending = deferred<RecipeGroup>();
        service.createGroup.mockReturnValue(pending.promise);
        const user = openPage();
        await openLoaded(user);
        await user.type(newField(), 'Супы{Enter}');
        await user.keyboard('{Enter}');
        expect(service.createGroup).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve({ id: 'group-new', name: 'Супы' }));
    });
    it('GM-08 shows «Группа уже удалена» and reads the list again when a renamed group is missing', async () => {
        service.renameGroup.mockRejectedValue(new MockRecipeGroupNotFoundError('x'));
        service.listGroupSummaries.mockResolvedValueOnce(groups).mockResolvedValueOnce([week, guests]);
        const user = openPage();
        const dialog = await openLoaded(user);
        await user.click(screen.getByRole('button', { name: 'Переименовать группу «Любимые»' }));
        await user.type(screen.getByRole('textbox', { name: /^Название группы «/ }), ' 2{Enter}');
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Группа уже удалена');
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Для гостей']));
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
        expect(within(dialog).getByText('Группа уже удалена')).toBeTruthy();
    });
    it('GM-08 shows «Группа уже удалена» and reads the list again when a deleted group is missing', async () => {
        service.deleteGroup.mockRejectedValue(new MockRecipeGroupNotFoundError('x'));
        service.listGroupSummaries.mockResolvedValueOnce(groups).mockResolvedValueOnce([week, guests]);
        const user = openPage();
        const dialog = await openLoaded(user);
        await user.click(screen.getByRole('button', { name: 'Удалить группу «Любимые»' }));
        await user.click(within(rows()[1]).getByRole('button', { name: 'Удалить' }));
        expect(await within(dialog).findByText('Группа уже удалена')).toBeTruthy();
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Для гостей']));
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
    });
});

describe('closing (GM-09, GM-12)', () => {
    it('GM-09 reports a change once when the dialog closes after successful changes and returns focus to the button', async () => {
        const user = openPage();
        await openLoaded(user);
        await create(user, 'Супы');
        await waitFor(() => expect(rowNames()).toHaveLength(4));
        await user.click(screen.getByRole('button', { name: 'Удалить группу «Супы»' }));
        await user.click(within(rows()[3]).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(rowNames()).toHaveLength(3));
        expect(onChanged).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(opener());
    });
    it('GM-09 reports nothing when the dialog closes without a successful change', async () => {
        service.createGroup.mockRejectedValue(new Error('x'));
        const user = openPage();
        await openLoaded(user);
        await create(user, 'Супы');
        await screen.findByText('Не удалось сохранить. Попробуйте ещё раз.');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onChanged).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(opener());
    });
    it('GM-09 does not report an earlier session again after reopening without changes', async () => {
        const user = openPage();
        await openLoaded(user);
        await create(user, 'Супы');
        await waitFor(() => expect(rowNames()).toHaveLength(4));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await openLoaded(user);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onChanged).toHaveBeenCalledTimes(1);
    });
    it.each(['rename', 'delete'] as const)('GM-09 reports a change once on close after a %s found the group already deleted', async action => {
        service.renameGroup.mockRejectedValue(new MockRecipeGroupNotFoundError('x'));
        service.deleteGroup.mockRejectedValue(new MockRecipeGroupNotFoundError('x'));
        service.listGroupSummaries.mockResolvedValueOnce(groups).mockResolvedValueOnce([week, guests]);
        const user = openPage();
        const dialog = await openLoaded(user);
        if (action === 'rename') {
            await user.click(screen.getByRole('button', { name: 'Переименовать группу «Любимые»' }));
            await user.type(screen.getByRole('textbox', { name: /^Название группы «/ }), ' 2{Enter}');
        } else {
            await user.click(screen.getByRole('button', { name: 'Удалить группу «Любимые»' }));
            await user.click(within(rows()[1]).getByRole('button', { name: 'Удалить' }));
        }
        expect(await within(dialog).findByText('Группа уже удалена')).toBeTruthy();
        await waitFor(() => expect(rowNames()).toEqual(['На неделю', 'Для гостей']));
        await user.click(screen.getByRole('button', { name: 'Закрыть' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onChanged).toHaveBeenCalledTimes(1);
    });
    it('GM-12 lets long names wrap and keeps the dialog within a narrow screen', async () => {
        service.listGroupSummaries.mockResolvedValue([{ id: 'long', name: 'Оченьдлинноеназваниегруппыбез', recipe_count: 2 }]);
        const user = openPage();
        const dialog = await openLoaded(user);
        expect(dialog.className.split(/\s+/)).toEqual(expect.arrayContaining(['w-[calc(100vw-2rem)]', 'max-w-md', 'overflow-y-auto']));
        const name = rows()[0].querySelector('[data-group-name]') as Element;
        expect(name.className.split(/\s+/)).toEqual(expect.arrayContaining(['min-w-0', 'wrap-anywhere']));
    });
});
