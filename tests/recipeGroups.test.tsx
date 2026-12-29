import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipesPage } from '../src/pages/recipes/RecipesPage';
import { CreateRecipeProvider } from '../src/components/recipes/CreateRecipeProvider';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroup, RecipeGroupSummary } from '../src/types/recipes';
import { categories, makeRecipe, MockRecipeGroupFullError, MockRecipeGroupUnavailableError, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// Spec: docs/ui-specs/recipe-groups.md (frozen), UI-051 ... UI-066; UI-064 is the data contract (service tests).
// The pages render RecipeCard, whose image service would create the real Supabase client (absent in CI).
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn(async () => null) }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError,
    RecipeGroupFullError: (await import('./recipeFixtures')).MockRecipeGroupFullError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

// Default groups of every user in position order (ADR 0014); ids must be UUIDs for the draft schema.
const groups: RecipeGroup[] = [
    { id: '00000000-0000-4000-8000-000000000001', name: 'На неделю' },
    { id: '00000000-0000-4000-8000-000000000002', name: 'Любимые' },
    { id: '00000000-0000-4000-8000-000000000003', name: 'Для гостей' },
    { id: '00000000-0000-4000-8000-000000000004', name: 'Попробовать' }
];
const [week, favourite] = groups;
// Issue #89 GC-03: the form menu reads the group summaries; the counts are the stored numbers of recipes per group.
const summaries: RecipeGroupSummary[] = groups.map((group, index) => ({ ...group, recipe_count: [3, 1, 0, 21][index], color: 7 }));
// recipe-groups-dialog UI-041: a form option is named by the group name and its «N/50» counter.
const label = (name: string) => `${name} ${summaries.find(group => group.name === name)?.recipe_count ?? 0}/50`;
const adminAuth = () => memberAuth({ profile: makeProfile({ id: 'admin-1', role: 'admin' }), isAdmin: true });
const otherMemberAuth = () => memberAuth({ profile: makeProfile({ id: 'other' }) });

// Issue #195: creating moved to the wizard; this form only edits. Form behaviour that a new recipe used to cover is
// tested on the edit dialog of the member's own recipe with all fields empty, which saves by id.
const blankRecipe = () => makeRecipe({ title: '', description: '', categories: [], ingredients: [], links: [], groups: [] });
function blankEditEntry() {
    service.getRecipe.mockResolvedValue(blankRecipe());
    return editPath;
}
function open(path: string, auth = memberAuth()) {
    return renderWithAuth(<CreateRecipeProvider><Routes>
        <Route path="/recipes" element={<RecipesPage />} />
        <Route path="/recipes/:id" element={<RecipesPage />} />
        <Route path="/recipes/:id/edit" element={<RecipesPage editor />} />
        <Route path="/my-recipes" element={<RecipesPage scope="mine" />} />
    </Routes></CreateRecipeProvider>, auth, path);
}
const editPath = `/recipes/${recipeId}/edit`;
const editDialog = () => screen.findByRole('dialog', { name: 'Редактировать блюдо' });
const titleInput = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' });
const descriptionInput = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Описание' });
const groupsTrigger = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Группы, выбрано: \d+$/ });
const queryGroupsTrigger = () => screen.queryByRole('button', { name: /^Группы, выбрано: \d+$/ });
const categoryTrigger = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Тип блюда, выбрано: \d+$/ });
const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(id => document.getElementById(id)?.textContent);
const hasPaletteColor = (element: Element) => [element, ...element.querySelectorAll('*')].some(node =>
    /#[0-9a-f]{3,8}\b|\b(?:bg|text|border|fill)-(?:red|green|blue|gray|zinc|neutral|stone|slate|amber|orange|yellow|lime|emerald)-\d/i
        .test(node.getAttribute('class') ?? ''));

async function chooseCategory(user: User, name: string) {
    await user.click(categoryTrigger());
    await user.click(await screen.findByRole('option', { name }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
}
async function chooseGroups(user: User, ...names: string[]) {
    await user.click(groupsTrigger());
    for (const name of names) await user.click(await screen.findByRole('option', { name: label(name) }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
}
async function fillRequired(user: User) {
    await user.type(titleInput(), 'Паста');
    await chooseCategory(user, 'Суп');
    await user.type(screen.getByRole('textbox', { name: 'Название ингредиента 1' }), 'Томаты');
    await user.type(screen.getByRole('textbox', { name: 'Количество 1' }), '2');
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue(groups);
    service.listGroupSummaries.mockResolvedValue(summaries);
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.updateRecipe.mockResolvedValue(makeRecipe());
});

describe('recipe groups in the form', () => {
    it('UI-051 UI-052 UI-065 shows the groups block in the own recipe between the description and the category block', async () => {
        open(blankEditEntry());
        const dialog = await editDialog();
        const groupsBlock = within(dialog).getByRole('group', { name: 'Положить в группу' });
        const categoryBlock = within(dialog).getByRole('group', { name: 'Выберите тип блюда' });
        expect(within(groupsBlock).getByRole('button', { name: 'Группы, выбрано: 0' })).toBe(groupsTrigger());
        expect(within(categoryBlock).getByRole('button', { name: 'Тип блюда, выбрано: 0' })).toBe(categoryTrigger());
        const order = [descriptionInput(), within(dialog).getByText('Положить в группу'), groupsTrigger(),
            within(dialog).getByText('Выберите тип блюда'), categoryTrigger(), within(dialog).getByText('Ингредиенты')];
        for (let index = 1; index < order.length; index++) expect(precedes(order[index - 1], order[index])).toBe(true);
        expect(groupsBlock.parentElement?.className).toContain('gap-4');
        expect(groupsBlock.className.split(/\s+/)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-2']));
        // The group list is read only when the menu opens.
        expect(service.listGroupSummaries).not.toHaveBeenCalled();
        expect(service.listGroups).not.toHaveBeenCalled();
    });
    it('UI-053 labels the category block with "Выберите тип блюда *" and places the error between heading and trigger', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        const heading = within(dialog).getByText('Выберите тип блюда');
        const label = heading.parentElement as HTMLElement;
        expect(label.textContent).toBe('Выберите тип блюда *');
        expect(within(label).getByText('*').getAttribute('aria-hidden')).toBe('true');
        expect(label.className.split(/\s+/)).toEqual(expect.arrayContaining(['text-sm/5', 'font-medium']));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        const error = await within(dialog).findByText('Выберите хотя бы один тип блюда.');
        expect(precedes(label, error) && precedes(error, categoryTrigger())).toBe(true);
        expect(describedText(categoryTrigger())).toEqual(['Обязательное поле', 'Выберите хотя бы один тип блюда.']);
    });
    it('UI-054 UI-055 heads the groups block without a marker and shows the trigger like the category trigger', async () => {
        open(blankEditEntry());
        const dialog = await editDialog();
        const label = within(dialog).getByText('Положить в группу').parentElement as HTMLElement;
        expect(label.textContent).toBe('Положить в группу');
        expect(label.closest('[role="group"]')?.textContent).not.toContain('*');
        expect(label.className.split(/\s+/)).toEqual(expect.arrayContaining(['text-sm/5', 'font-medium']));
        const trigger = groupsTrigger();
        expect(trigger.textContent).toBe('Группы0');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.hasAttribute('aria-required')).toBe(false);
        expect(trigger.hasAttribute('aria-invalid')).toBe(false);
        expect(describedText(trigger)).toEqual([]);
        expect(trigger.className).toBe(categoryTrigger().className);
    });
    // my-recipes-groups-filter UI-005 UI-006 UI-007: folder icon on the groups trigger.
    it('UI-005 UI-006 UI-007 shows the decorative folder icon before "Группы"', async () => {
        open(blankEditEntry());
        await editDialog();
        const icon = groupsTrigger().querySelector('svg');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(icon?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['lucide-folder', 'size-3.5', 'shrink-0']));
        const label = within(groupsTrigger()).getByText('Группы');
        expect(precedes(icon as Element, label)).toBe(true);
        expect(label.parentElement?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-1']));
        expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 0');
    });
    // Issue #93 AC-7 (owner decision 2026-12-10, supersedes only "category has no icon" of my-recipes-groups-filter
    // UI-006/UI-007): the category trigger shows the decorative icon (utensils since #78 UI-5); name, required and error state unchanged.
    it('AC-7 #78 UI-5 shows the decorative utensils icon before "Тип блюда" with the groups icon layout', async () => {
        open(blankEditEntry());
        await editDialog();
        const trigger = categoryTrigger();
        const icon = trigger.querySelector('svg');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(icon?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['lucide-utensils', 'size-3.5', 'shrink-0']));
        const label = within(trigger).getByText('Тип блюда');
        expect(precedes(icon as Element, label)).toBe(true);
        expect(label.parentElement?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-1']));
        expect(trigger.textContent).toBe('Тип блюда0');
        expect(trigger.getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0');
        expect(trigger.className).toBe(groupsTrigger().className);
        expect(groupsTrigger().querySelector('svg')?.getAttribute('class')).toContain('lucide-folder');
    });
    it('UI-056 lists the groups in order and toggles them while the menu stays open; Escape returns to the trigger', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        expect(listbox.getAttribute('aria-multiselectable')).toBe('true');
        // recipe-groups-dialog UI-041 (replaces GC-02 here): each option is named by the group and its counter.
        expect(within(listbox).getAllByRole('option')).toEqual(groups.map(({ name }) => within(listbox).getByRole('option', { name: label(name) })));
        await user.click(within(listbox).getByRole('option', { name: label('На неделю') }));
        await user.click(within(listbox).getByRole('option', { name: label('Любимые') }));
        expect(listbox.isConnected).toBe(true);
        expect(within(listbox).getByRole('option', { name: label('На неделю') }).getAttribute('aria-selected')).toBe('true');
        expect(within(listbox).getByRole('option', { name: label('Любимые') }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('button', { name: 'Группы, выбрано: 2' }).getAttribute('aria-expanded')).toBe('true');
        await user.click(within(listbox).getByRole('option', { name: label('Любимые') }));
        expect(within(listbox).getByRole('option', { name: label('Любимые') }).getAttribute('aria-selected')).toBe('false');
        expect(groupsTrigger().textContent).toBe('Группы1');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Группы, выбрано: 1' }));
    });
    it('UI-056 opens by keyboard with focus on the first option and moves with arrows', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        groupsTrigger().focus();
        await user.keyboard('{Enter}');
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        await waitFor(() => expect(document.activeElement).toBe(within(listbox).getByRole('option', { name: label('На неделю') })));
        await user.keyboard('{ArrowDown} ');
        expect(within(listbox).getByRole('option', { name: label('Любимые') }).getAttribute('aria-selected')).toBe('true');
    });
    it('UI-057 shows loading, then the read error with a working retry inside the menu', async () => {
        const pending = deferred<RecipeGroupSummary[]>();
        service.listGroupSummaries.mockReturnValueOnce(pending.promise).mockResolvedValue(summaries);
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        expect(await screen.findByText('Загрузка групп…', { selector: '[role="status"]' })).toBeTruthy();
        await act(async () => pending.reject(new Error('private groups')));
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private groups');
        expect(groupsTrigger().textContent).toBe('Группы0');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await screen.findByRole('option', { name: label('Любимые') })).toBeTruthy();
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
    });
    // groups-page UI-062 replaces the GM-10 text, which replaced the UI-057 empty text in the form.
    it('UI-057 UI-059 groups-page UI-062 shows the empty text pointing to «Группы» and still saves with an empty group list', async () => {
        service.listGroupSummaries.mockResolvedValue([]);
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        const empty = await screen.findByText('Групп пока нет. Создайте их в разделе «Группы».');
        expect(empty.className.split(/\s+/)).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground']));
        expect(screen.queryAllByRole('option')).toHaveLength(0);
        await user.keyboard('{Escape}');
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ group_ids: [] })));
    });
    it('UI-058 saves an own empty recipe with the selected groups in list order', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await fillRequired(user);
        await chooseGroups(user, 'Любимые', 'На неделю');
        expect(groupsTrigger().textContent).toBe('Группы2');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledTimes(1));
        expect(new Set(service.updateRecipe.mock.calls[0][1].group_ids)).toEqual(new Set([favourite.id, week.id]));
    });
    it('UI-058 prefills the own recipe groups and saves the changed selection, [] after removing the last one', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ groups: [favourite] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(groupsTrigger().textContent).toBe('Группы1'));
        await user.click(groupsTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        expect(within(listbox).getByRole('option', { name: label('Любимые') }).getAttribute('aria-selected')).toBe('true');
        expect(within(listbox).getByRole('option', { name: label('На неделю') }).getAttribute('aria-selected')).toBe('false');
        await user.click(within(listbox).getByRole('option', { name: label('Любимые') }));
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ group_ids: [] })));
    });
    it('UI-058 saves the unchanged prefilled groups of the own recipe', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ groups: [week, favourite] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(groupsTrigger().textContent).toBe('Группы2'));
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ group_ids: [week.id, favourite.id] })));
        expect(service.listGroups).not.toHaveBeenCalled();
    });
    it('UI-051 UI-052 UI-058 hides groups from an administrator editing another user\'s recipe and sends no group list', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'member-1', groups: [] }));
        open(editPath, adminAuth()); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Пирог'));
        expect(within(dialog).queryByText('Положить в группу')).toBeNull();
        expect(queryGroupsTrigger()).toBeNull();
        const order = [descriptionInput(), within(dialog).getByText('Выберите тип блюда'), categoryTrigger(), within(dialog).getByText('Ингредиенты')];
        for (let index = 1; index < order.length; index++) expect(precedes(order[index - 1], order[index])).toBe(true);
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledTimes(1));
        expect(service.updateRecipe.mock.calls[0][1].group_ids ?? null).toBeNull();
        expect(service.listGroups).not.toHaveBeenCalled();
    });
    it('UI-051 issue #57 closes an administrator\'s unchanged edit of another user\'s recipe without saving', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'member-1', groups: [] }));
        open(editPath, adminAuth()); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Пирог'));
        expect(queryGroupsTrigger()).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(service.updateRecipe).not.toHaveBeenCalled();
        expect(screen.queryAllByRole('status').some(element => element.textContent === 'Успешно сохранено')).toBe(false);
    });
    it('UI-051 shows the groups block to an administrator editing the own recipe', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: 'admin-1' }));
        open(editPath, adminAuth());
        await editDialog();
        expect(await screen.findByRole('button', { name: 'Группы, выбрано: 0' })).toBeTruthy();
    });
    it('UI-059 never validates groups and keeps focus-on-first-error on the title', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await within(dialog).findByText('Выберите хотя бы один тип блюда.');
        const groupsBlock = within(dialog).getByRole('group', { name: 'Положить в группу' });
        expect(groupsBlock.textContent).toBe('Положить в группуГруппы0');
        expect(groupsTrigger().hasAttribute('aria-invalid')).toBe(false);
        expect(document.activeElement).toBe(titleInput());
    });
    it('UI-060 disables the groups trigger while saving and opens nothing', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.updateRecipe.mockReturnValueOnce(pending.promise);
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await screen.findByRole('button', { name: 'Сохранение…' });
        expect(groupsTrigger().matches(':disabled')).toBe(true);
        await user.click(groupsTrigger());
        expect(screen.queryByRole('listbox')).toBeNull();
        await act(async () => pending.resolve(makeRecipe()));
    });
    it('UI-065 tabs from the description to the groups trigger, then to the category trigger', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        descriptionInput().focus();
        // Issue #112: the Markdown guide link under the description is the next stop.
        await user.tab(); expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Поддерживается Markdown' }));
        await user.tab(); expect(document.activeElement).toBe(groupsTrigger());
        await user.tab(); expect(document.activeElement).toBe(categoryTrigger());
    });
    it('UI-066 uses no hex or palette colours in the groups and category blocks', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        await user.click(groupsTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        for (const element of [within(dialog).getByRole('group', { name: 'Положить в группу' }),
            within(dialog).getByRole('group', { name: 'Выберите тип блюда' }), listbox.parentElement as HTMLElement]) {
            expect(hasPaletteColor(element)).toBe(false);
        }
    });
});

// docs/requirements.md "Group recipe counts in group selectors (issue #89)" GC-03 and recipe-groups-dialog.md UI-041 (replaces
// GC-01, GC-02 for the recipe form; the «Мои рецепты» filter keeps them).
describe('group recipe counts in the form (issue #89, recipe-groups-dialog UI-041)', () => {
    // The counter is the last element of the option, after the selection dot and the name.
    const optionCount = (option: Element) => option.lastElementChild;
    it('UI-041 GC-03 shows «N/50» at the right end of each option as part of its name, without a count description', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        const options = groups.map(({ name }) => within(listbox).getByRole('option', { name: label(name) }));
        expect(within(listbox).getAllByRole('option')).toEqual(options);
        expect(options.map(option => option.getAttribute('aria-label'))).toEqual(['На неделю 3/50', 'Любимые 1/50', 'Для гостей 0/50', 'Попробовать 21/50']);
        for (const [index, option] of options.entries()) {
            expect(option.hasAttribute('aria-describedby')).toBe(false);
            const count = optionCount(option);
            expect(count?.textContent).toBe(`${summaries[index].recipe_count}/50`);
            expect(count?.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['ml-auto', 'shrink-0', 'whitespace-nowrap', 'text-xs', 'text-muted-foreground']));
        }
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
        expect(service.listGroups).not.toHaveBeenCalled();
    });
    it('GC-03 UI-041 re-reads the counters each time the menu opens', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        await screen.findByRole('option', { name: label('Любимые') });
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
        service.listGroupSummaries.mockResolvedValue(summaries.map(group => ({ ...group, recipe_count: group.recipe_count + 1 })));
        await user.click(groupsTrigger());
        expect(await screen.findByRole('option', { name: 'Любимые 2/50' })).toBeTruthy();
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
    });
    it('GC-03 UI-041 keeps the stored counter when an option is selected or cleared in the unsaved form', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Группы' });
        await user.click(within(listbox).getByRole('option', { name: label('Любимые') }));
        const option = within(listbox).getByRole('option', { name: label('Любимые') });
        expect(option.getAttribute('aria-selected')).toBe('true');
        expect(optionCount(option)?.textContent).toBe('1/50');
        expect(option.getAttribute('aria-label')).toBe('Любимые 1/50');
        await user.click(option);
        expect(option.getAttribute('aria-selected')).toBe('false');
        expect(optionCount(option)?.textContent).toBe('1/50');
    });
    it('GC-03 saves plain group ids chosen from the counted options', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await fillRequired(user);
        await chooseGroups(user, 'Любимые', 'На неделю');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledTimes(1));
        expect(service.updateRecipe.mock.calls[0][1].group_ids).toEqual([favourite.id, week.id]);
    });
    it('GC-01 shows no count in the category options', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(categoryTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Типы блюд' });
        for (const option of within(listbox).getAllByRole('option')) expect(option.hasAttribute('aria-describedby')).toBe(false);
        expect(within(listbox).getAllByRole('option').map(option => option.textContent)).toEqual(categories.map(({ name }) => name));
    });
});

// docs/requirements.md "Recipe group management" GM-11: a selected group deleted meanwhile (for example in another tab).
describe('a deleted selected group on save (GM-11)', () => {
    const message = 'Одна из выбранных групп удалена. Выберите группы заново.';
    it('GM-11 shows the message and keeps the form open with the typed values', async () => {
        service.updateRecipe.mockRejectedValue(new MockRecipeGroupUnavailableError('x'));
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        await fillRequired(user);
        await chooseGroups(user, 'Любимые');
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
        expect(screen.getByRole('dialog', { name: 'Редактировать блюдо' })).toBe(dialog);
        expect(titleInput().value).toBe('Паста');
    });
    it('GM-11 keeps only the selected groups that still exist, so the next save carries valid group ids', async () => {
        service.updateRecipe.mockRejectedValueOnce(new MockRecipeGroupUnavailableError('x'));
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        await fillRequired(user);
        await chooseGroups(user, 'На неделю', 'Любимые');
        // «Любимые» was deleted in another tab and «На неделю» renamed.
        service.listGroups.mockResolvedValue([{ ...week, name: 'Будни' }, ...groups.slice(2)]);
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
        await waitFor(() => expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1'));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledTimes(2));
        expect(service.updateRecipe.mock.calls[1][1].group_ids).toEqual([week.id]);
    });
    it('GM-11 clears the group selection when the group list cannot be read', async () => {
        service.updateRecipe.mockRejectedValueOnce(new MockRecipeGroupUnavailableError('x'));
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        await fillRequired(user);
        await chooseGroups(user, 'На неделю', 'Любимые');
        service.listGroups.mockRejectedValue(new Error('offline'));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
        await waitFor(() => expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 0'));
        expect(screen.getByRole('dialog', { name: 'Редактировать блюдо' })).toBe(dialog);
    });
    it('GM-11 shows the message and keeps the edit form open', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ groups: [favourite] }));
        service.updateRecipe.mockRejectedValue(new MockRecipeGroupUnavailableError('x'));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
        expect(screen.getByRole('dialog', { name: 'Редактировать блюдо' })).toBe(dialog);
    });
});

describe('recipe groups in the detail', () => {
    async function openDetail(recipe = makeRecipe(), auth = memberAuth()) {
        service.getRecipe.mockResolvedValue(recipe);
        open(`/recipes/${recipeId}`, auth);
        return screen.findByRole('article', { name: recipe.title });
    }
    // recipe-page-0-5-0 UI-044 (owner decision 3, 2026-12-24) replaces the «Группы» section of UI-061..UI-063 on the recipe
    // page: the creator's groups follow «Тип блюда» inside «Приготовление» as chips under «Группы · видны только вам»; a
    // recipe without groups shows nothing; other viewers, administrators included, never see it (UI-051 stays).
    const groupsList = (dialog: HTMLElement) => within(dialog).queryByRole('list', { name: 'Группы · видны только вам' });
    it('UI-062 recipe-page-0-5-0 UI-044 shows the own recipe groups as chips after the dish types', async () => {
        const dialog = await openDetail(makeRecipe({ groups: [week, favourite] }));
        const list = groupsList(dialog) as HTMLElement;
        const items = within(list).getAllByRole('listitem');
        expect(items.map(item => item.textContent)).toEqual(['На неделю', 'Любимые']);
        const categories = within(dialog).getByRole('list', { name: 'Тип блюда' });
        expect(categories.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(within(dialog).getByRole('region', { name: 'Приготовление' }).contains(list)).toBe(true);
        for (const item of items) expect(item.className).toBe(within(categories).getAllByRole('listitem')[0].className);
        expect(service.listGroups).not.toHaveBeenCalled();
    });
    it('recipe-page-0-5-0 UI-044 shows no groups line for the own recipe without groups', async () => {
        const dialog = await openDetail(makeRecipe({ groups: [] }));
        expect(groupsList(dialog)).toBeNull();
        expect(within(dialog).queryByText('Группы не выбраны')).toBeNull();
    });
    it.each([
        ['another member', otherMemberAuth],
        ['an administrator', adminAuth]
    ])('UI-051 recipe-page-0-5-0 UI-044 hides the groups from %s viewing someone else\'s recipe', async (_label, auth) => {
        const dialog = await openDetail(makeRecipe({ created_by: 'member-1', groups: [week] }), auth());
        expect(groupsList(dialog)).toBeNull();
        expect(within(dialog).queryByText('Группы · видны только вам')).toBeNull();
    });
});

// docs/ui-specs/recipe-groups-dialog.md UI-042, UI-043 (issue #165): full groups in the recipe form.
describe('full groups in the recipe form (recipe-groups-dialog UI-042, UI-043)', () => {
    const full: RecipeGroupSummary = { id: '00000000-0000-4000-8000-000000000005', name: 'Полное', recipe_count: 50, color: 7 };
    const withFull = [...summaries, full];
    beforeEach(() => { service.listGroupSummaries.mockResolvedValue(withFull); });
    it('UI-042 on a recipe in no group a full group is a disabled option that does not select; arrows still reach it', async () => {
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        const option = await screen.findByRole('option', { name: 'Полное 50/50' });
        expect(option.getAttribute('aria-disabled')).toBe('true');
        expect(option.getAttribute('class')?.split(/\s+/)).toEqual(expect.arrayContaining(['opacity-50']));
        expect(option.getAttribute('class')?.split(/\s+/)).not.toContain('hover:bg-background');
        await user.click(option);
        expect(option.getAttribute('aria-selected')).toBe('false');
        expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 0');
        within(screen.getByRole('listbox', { name: 'Группы' })).getByRole('option', { name: 'Попробовать 21/50' }).focus();
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(option);
        await user.keyboard(' ');
        await user.keyboard('{Enter}');
        expect(option.getAttribute('aria-selected')).toBe('false');
    });
    it('UI-042 editing a recipe already in a full group keeps it selected and enabled; it can be unselected and selected again', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ groups: [{ id: full.id, name: full.name }] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(groupsTrigger().textContent).toBe('Группы1'));
        await user.click(groupsTrigger());
        const option = await screen.findByRole('option', { name: 'Полное 50/50' });
        expect(option.hasAttribute('aria-disabled')).toBe(false);
        expect(option.getAttribute('aria-selected')).toBe('true');
        await user.click(option);
        expect(option.getAttribute('aria-selected')).toBe('false');
        await user.click(option);
        expect(option.getAttribute('aria-selected')).toBe('true');
    });
    it('UI-042 a group selected in the unsaved form that became full stays enabled to deselect, then is disabled', async () => {
        service.listGroupSummaries.mockResolvedValue([...summaries, { ...full, recipe_count: 49 }]);
        open(blankEditEntry()); const user = userEvent.setup();
        await editDialog();
        await user.click(groupsTrigger());
        await user.click(await screen.findByRole('option', { name: 'Полное 49/50' }));
        await user.keyboard('{Escape}');
        expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1');
        // Another tab fills the group; the counters are re-read when the menu reopens.
        service.listGroupSummaries.mockResolvedValue(withFull);
        await user.click(groupsTrigger());
        const option = await screen.findByRole('option', { name: 'Полное 50/50' });
        expect(option.getAttribute('aria-selected')).toBe('true');
        expect(option.hasAttribute('aria-disabled')).toBe(false);
        await user.click(option);
        expect(option.getAttribute('aria-selected')).toBe('false');
        expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 0');
        expect(option.getAttribute('aria-disabled')).toBe('true');
        await user.click(option);
        expect(option.getAttribute('aria-selected')).toBe('false');
    });
    it('UI-043 a save refused by a group that became full keeps the form open with the message and drops that group', async () => {
        service.listGroupSummaries.mockResolvedValue(summaries);
        service.updateRecipe.mockRejectedValueOnce(new MockRecipeGroupFullError());
        open(blankEditEntry()); const user = userEvent.setup();
        const dialog = await editDialog();
        await fillRequired(user);
        await chooseGroups(user, 'Любимые', 'На неделю');
        service.listGroupSummaries.mockResolvedValue(summaries.map(group => group.id === favourite.id ? { ...group, recipe_count: 50 } : group));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Одна из выбранных групп уже заполнена. Выберите группы заново.');
        expect(screen.getByRole('dialog', { name: 'Редактировать блюдо' })).toBe(dialog);
        expect(titleInput().value).toBe('Паста');
        await waitFor(() => expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1'));
        await user.click(groupsTrigger());
        const fullOption = await screen.findByRole('option', { name: 'Любимые 50/50' });
        expect(fullOption.getAttribute('aria-disabled')).toBe('true');
        expect(fullOption.getAttribute('aria-selected')).toBe('false');
        expect(screen.getByRole('option', { name: 'На неделю 3/50' }).getAttribute('aria-selected')).toBe('true');
    });
    it('UI-043 an edit keeps a full group the stored recipe already holds', async () => {
        service.listGroupSummaries.mockResolvedValue(summaries);
        service.getRecipe.mockResolvedValue(makeRecipe({ groups: [favourite] }));
        service.updateRecipe.mockRejectedValueOnce(new MockRecipeGroupFullError());
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(groupsTrigger().textContent).toBe('Группы1'));
        await chooseGroups(user, 'На неделю');
        service.listGroupSummaries.mockResolvedValue(summaries.map(group => ({ ...group, recipe_count: 50 })));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Одна из выбранных групп уже заполнена. Выберите группы заново.');
        await waitFor(() => expect(groupsTrigger().getAttribute('aria-label')).toBe('Группы, выбрано: 1'));
        await user.click(groupsTrigger());
        expect((await screen.findByRole('option', { name: 'Любимые 50/50' })).getAttribute('aria-selected')).toBe('true');
    });
});
