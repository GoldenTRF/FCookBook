import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GroupsPage } from '@/pages/groups/GroupsPage';
import { RecipeGroupLimitError, RecipeGroupNameTakenError, recipeService } from '../src/services/recipes';
import type { RecipeGroupSummary } from '@/types/recipes';
import { deferred } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// docs/ui-specs/groups-page.md UI-007..UI-009, UI-026, UI-033..UI-038, UI-064, UI-067 and groups-page-v2.md UI-008,
// UI-018, UI-019, UI-064, UI-069, UI-070 (issue #173): the «Группы» list page. The recipe service is the mocked boundary;
// jsdom has no layout, so the grid is a class contract.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError, RecipeGroupLimitError: fixtures.MockRecipeGroupLimitError,
        RecipeGroupNotFoundError: fixtures.MockRecipeGroupNotFoundError, RecipeGroupNameInvalidError: fixtures.MockRecipeGroupNameInvalidError,
        RecipeGroupColorInvalidError: class extends Error {},
        recipeService: { listGroupSummaries: vi.fn(), createGroup: vi.fn(), setGroupColor: vi.fn(), deleteGroup: vi.fn() }
    };
});
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const dacha: RecipeGroupSummary = { id: 'group-dacha', name: 'Дачное', recipe_count: 3, color: 2 };
const favourite: RecipeGroupSummary = { id: 'group-favourite', name: 'Любимые', recipe_count: 1, color: 7 };
const groups = [favourite, dacha];
const many = (count: number): RecipeGroupSummary[] =>
    Array.from({ length: count }, (_, index) => ({ id: `group-${index}`, name: `Группа ${index + 1}`, recipe_count: 0, color: 7 }));
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const createFailed = 'Не удалось создать группу. Попробуйте ещё раз.';

function StateProbe() {
    return <output data-testid="state">{JSON.stringify(useLocation().state ?? null)}</output>;
}
function open(entry: string | { pathname: string; state: unknown } = '/groups') {
    const user = userEvent.setup();
    renderWithAuth(<Routes>
        <Route path="/groups" element={<><GroupsPage /><StateProbe /></>} />
        <Route path="/groups/:groupId" element={<><h1>Группа</h1><StateProbe /></>} />
    </Routes>, memberAuth(), entry);
    return user;
}
const heading = () => screen.getByRole('heading', { level: 1, name: 'Группы' });
const newGroupButtons = () => screen.queryAllByRole<HTMLButtonElement>('button', { name: 'Новая группа' });
const grid = () => screen.findByRole('list', { name: 'Группы' });
// While a modal dialog is open the page behind it is aria-hidden.
const gridBehindDialog = () => screen.getByRole('list', { name: 'Группы', hidden: true });
const tileNames = (list: HTMLElement) => within(list).getAllByRole('listitem', { hidden: true })
    .map(item => within(item).getByRole('link', { hidden: true }).textContent);
const tileLink = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) });
const actions = (name: string) => screen.getByRole('button', { name: `Действия с группой «${name}»` });
const successToast = () => document.querySelector('[data-slot="success-toast"]')?.textContent ?? null;
const errorToast = () => document.querySelector('[data-slot="error-toast"]')?.textContent ?? null;
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Название группы' });

async function openCreate(user: User) {
    await user.click(newGroupButtons()[0]);
    return screen.findByRole('dialog', { name: 'Новая группа' });
}
async function chooseAction(user: User, group: string, item: string) {
    await user.click(actions(group));
    await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: item }));
}
async function chooseColour(user: User, group: string, colour: string) {
    await user.click(actions(group));
    within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Цвет' }).focus();
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('menuitemradio', { name: colour }));
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listGroupSummaries.mockResolvedValue(groups);
    service.createGroup.mockImplementation(async (name, color) => ({ id: 'group-new', name, recipe_count: 0, color: color ?? 7 }));
    service.setGroupColor.mockResolvedValue(undefined);
    service.deleteGroup.mockResolvedValue(undefined);
});

describe('«Группы» header and grid (groups-page)', () => {
    it('UI-007 UI-039 UI-008 shows the h1, «N из 100 групп» and an enabled «Новая группа» with a plus', async () => {
        open();
        await grid();
        expect(classes(heading())).toEqual(expect.arrayContaining(['font-serif', 'font-semibold', 'text-foreground', 'text-2xl', 'md:text-[30px]',
            'md:tracking-[-0.75px]', 'outline-none']));
        expect(heading().getAttribute('tabindex')).toBe('-1');
        expect(screen.getByText('2 из 100 групп')).toBeTruthy();
        const [button] = newGroupButtons();
        expect(button.disabled).toBe(false);
        expect(button.querySelector('svg.lucide-plus')).not.toBeNull();
        expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    });
    it('UI-009 lists one tile per group in the stored order in the two-column / wrapping grid', async () => {
        open();
        const list = await grid();
        expect(tileNames(list)).toEqual(['Любимые1 рецепт', 'Дачное3 рецепта']);
        expect(classes(list)).toEqual(expect.arrayContaining(['grid', 'grid-cols-2', 'gap-3', 'md:flex', 'md:flex-wrap', 'md:gap-6']));
        expect(tileLink('Дачное').getAttribute('href')).toBe('/groups/group-dacha');
    });
    it('UI-035 UI-008 shows skeletons and a disabled «Новая группа» while the list loads', () => {
        service.listGroupSummaries.mockReturnValue(new Promise(() => undefined));
        open();
        expect(heading()).toBeTruthy();
        expect(newGroupButtons()[0].disabled).toBe(true);
        expect(screen.queryAllByRole('link')).toEqual([]);
        expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(2);
        for (const block of document.querySelectorAll('[data-slot="skeleton"]')) expect(classes(block)).toContain('bg-muted');
        expect(screen.queryByText(/из 100 групп/)).toBeNull();
    });
    it('UI-036 shows the empty block with the only «Новая группа», which opens the dialog', async () => {
        service.listGroupSummaries.mockResolvedValue([]);
        const user = open();
        expect(await screen.findByRole('heading', { name: 'Групп пока нет' })).toBeTruthy();
        expect(screen.getByText('0 из 100 групп')).toBeTruthy();
        expect(screen.getByText('Создайте группу, чтобы собирать рецепты по поводам: к празднику, на дачу, для детей.')).toBeTruthy();
        expect(newGroupButtons()).toHaveLength(1);
        expect(newGroupButtons()[0].querySelector('svg.lucide-plus')).not.toBeNull();
        expect(document.querySelector('svg.lucide-folder')?.getAttribute('aria-hidden')).toBe('true');
        expect(await openCreate(user)).toBeTruthy();
    });
    it('UI-037 UI-008 shows the load error with «Повторить», which reads the list once more', async () => {
        service.listGroupSummaries.mockRejectedValueOnce(new Error('offline'));
        const user = open();
        expect(await screen.findByText('Не удалось загрузить группы')).toBeTruthy();
        expect(screen.getByText('Проверьте подключение к интернету и попробуйте ещё раз.')).toBeTruthy();
        expect(newGroupButtons()[0].disabled).toBe(true);
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(tileNames(await grid())).toHaveLength(2);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
    });
    it('UI-038 UI-039 UI-040 shows «100 из 100 групп» with an enabled «Новая группа» that opens the limit state', async () => {
        service.listGroupSummaries.mockResolvedValue(many(100));
        const user = open();
        await grid();
        expect(screen.getByText('100 из 100 групп')).toBeTruthy();
        expect(newGroupButtons()[0].disabled).toBe(false);
        const dialog = await openCreate(user);
        expect(within(dialog).getByText('Достигнут лимит: 100 групп')).toBeTruthy();
    });
    it('UI-039 UI-040 at 99 groups the create dialog has no limit state', async () => {
        service.listGroupSummaries.mockResolvedValue(many(99));
        const user = open();
        await grid();
        expect(screen.getByText('99 из 100 групп')).toBeTruthy();
        const dialog = await openCreate(user);
        expect(within(dialog).queryByText('Достигнут лимит: 100 групп')).toBeNull();
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Создать' }).disabled).toBe(false);
    });
});

describe('«Группы» create flow (groups-page)', () => {
    it('UI-026 UI-064 adds the created group with its colour, counts it and shows the success toast without a re-read', async () => {
        const user = open();
        await grid();
        await openCreate(user);
        await user.click(screen.getByRole('radio', { name: 'Синий' }));
        await user.type(field(), 'Супы{Enter}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.createGroup).toHaveBeenCalledExactlyOnceWith('Супы', 8);
        expect(tileNames(await grid())).toEqual(['Любимые1 рецепт', 'Дачное3 рецепта', 'Супы0 рецептов']);
        expect(classes(tileLink('Супы').querySelector('svg'))).toContain('text-group-8');
        expect(screen.getByText('3 из 100 групп')).toBeTruthy();
        expect(successToast()).toBe('Группа «Супы» создана');
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(document.activeElement).toBe(newGroupButtons()[0]));
    });
    it('UI-024 UI-029 shows a duplicate or limit error from the server in the dialog without a toast', async () => {
        service.createGroup.mockRejectedValueOnce(new RecipeGroupNameTakenError('taken')).mockRejectedValueOnce(new RecipeGroupLimitError('limit'));
        const user = open();
        await grid();
        const dialog = await openCreate(user);
        await user.type(field(), 'Супы{Enter}');
        expect(await within(dialog).findByText('Группа с таким названием уже есть')).toBeTruthy();
        await user.type(field(), '2{Enter}');
        expect(await within(dialog).findByText('Достигнут лимит: 100 групп')).toBeTruthy();
        expect(errorToast()).toBeNull();
        expect(tileNames(gridBehindDialog())).toHaveLength(2);
    });
    it('UI-069 keeps the dialog open and shows the error toast after another failure; nothing is added', async () => {
        service.createGroup.mockRejectedValueOnce(new Error('network'));
        const user = open();
        await grid();
        const dialog = await openCreate(user);
        await user.type(field(), 'Супы{Enter}');
        await waitFor(() => expect(errorToast()).toBe(createFailed));
        expect(screen.getByRole('dialog')).toBe(dialog);
        expect(field().value).toBe('Супы');
        expect(screen.getByText('2 из 100 групп')).toBeTruthy();
        expect(tileNames(gridBehindDialog())).toHaveLength(2);
    });
    it('UI-070 applies a success that arrives after «Отмена» closed the pending dialog', async () => {
        const request = deferred<RecipeGroupSummary>();
        service.createGroup.mockReturnValue(request.promise);
        const user = open();
        await grid();
        await openCreate(user);
        await user.type(field(), 'Супы{Enter}');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await act(async () => request.resolve({ id: 'group-new', name: 'Супы', recipe_count: 0, color: 7 }));
        expect(tileNames(await grid())).toContain('Супы0 рецептов');
        expect(screen.getByText('3 из 100 групп')).toBeTruthy();
        expect(successToast()).toBe('Группа «Супы» создана');
        expect(service.createGroup).toHaveBeenCalledTimes(1);
    });
    it.each([['another failure', new Error('network')], ['a duplicate name', new RecipeGroupNameTakenError('taken')]])(
        'UI-070 shows the error toast for %s after «Отмена» closed the pending dialog', async (_case, error) => {
            const request = deferred<RecipeGroupSummary>();
            service.createGroup.mockReturnValue(request.promise);
            const user = open();
            await grid();
            await openCreate(user);
            await user.type(field(), 'Супы{Enter}');
            await user.click(screen.getByRole('button', { name: 'Отмена' }));
            await act(async () => request.reject(error));
            await waitFor(() => expect(errorToast()).toBe(createFailed));
            expect(tileNames(await grid())).toHaveLength(2);
            expect(service.createGroup).toHaveBeenCalledTimes(1);
        });
});

describe('«Группы» colour, rename and delete (groups-page)', () => {
    it('UI-018 shows the new colour after a successful change, without a toast', async () => {
        const user = open();
        await grid();
        await chooseColour(user, 'Дачное', 'Розовый');
        await waitFor(() => expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-6'));
        expect(service.setGroupColor).toHaveBeenCalledExactlyOnceWith('group-dacha', 6);
        expect(successToast()).toBeNull();
        expect(errorToast()).toBeNull();
    });
    it('UI-018 UI-064 keeps the colour and shows the error toast when the change fails', async () => {
        service.setGroupColor.mockRejectedValueOnce(new Error('network'));
        const user = open();
        await grid();
        await chooseColour(user, 'Дачное', 'Розовый');
        await waitFor(() => expect(errorToast()).toBe('Не удалось изменить цвет. Попробуйте ещё раз.'));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-2');
    });
    it('toasts.md UI-010 shows the create toast and a later colour failure in one stack, the newest on top', async () => {
        service.setGroupColor.mockRejectedValueOnce(new Error('network'));
        const user = open();
        await grid();
        await openCreate(user);
        await user.type(field(), 'Супы{Enter}');
        await waitFor(() => expect(successToast()).toBe('Группа «Супы» создана'));
        await chooseColour(user, 'Дачное', 'Розовый');
        await waitFor(() => expect(errorToast()).toBe('Не удалось изменить цвет. Попробуйте ещё раз.'));
        const stack = Array.from(document.querySelectorAll('[data-slot$="-toast"]'));
        expect(stack.map(toast => toast.textContent)).toEqual(['Не удалось изменить цвет. Попробуйте ещё раз.', 'Группа «Супы» создана']);
        expect(stack[0].parentElement).toBe(stack[1].parentElement);
    });
    it('UI-018 sends a request for a colour chosen again while an earlier change runs; the latest choice wins', async () => {
        const red = deferred<undefined>();
        const yellow = deferred<undefined>();
        service.setGroupColor.mockReturnValueOnce(red.promise).mockReturnValueOnce(yellow.promise);
        const user = open();
        await grid();
        await chooseColour(user, 'Дачное', 'Красный');
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-1');
        await chooseColour(user, 'Дачное', 'Жёлтый');
        expect(service.setGroupColor).toHaveBeenNthCalledWith(2, 'group-dacha', 7);
        await act(async () => red.resolve(undefined));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-7');
        await act(async () => yellow.resolve(undefined));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-7');
        expect(service.setGroupColor).toHaveBeenCalledTimes(2);
        expect(errorToast()).toBeNull();
    });
    it('UI-018 applies only the latest change when two responses arrive out of order', async () => {
        const red = deferred<undefined>();
        const blue = deferred<undefined>();
        service.setGroupColor.mockReturnValueOnce(red.promise).mockReturnValueOnce(blue.promise);
        const user = open();
        await grid();
        await chooseColour(user, 'Дачное', 'Красный');
        await chooseColour(user, 'Дачное', 'Синий');
        await act(async () => blue.resolve(undefined));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-8');
        await act(async () => red.resolve(undefined));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-8');
        await user.click(actions('Дачное'));
        within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Цвет' }).focus();
        await user.keyboard('{ArrowRight}');
        expect((await screen.findByRole('menuitemradio', { name: 'Синий' })).getAttribute('aria-checked')).toBe('true');
    });
    it('UI-018 UI-064 restores the last confirmed colour with the error toast when the latest change fails', async () => {
        const red = deferred<undefined>();
        const blue = deferred<undefined>();
        service.setGroupColor.mockReturnValueOnce(red.promise).mockReturnValueOnce(blue.promise);
        const user = open();
        await grid();
        await chooseColour(user, 'Дачное', 'Красный');
        await chooseColour(user, 'Дачное', 'Синий');
        await act(async () => red.resolve(undefined));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-8');
        await act(async () => blue.reject(new Error('network')));
        expect(classes(tileLink('Дачное').querySelector('svg'))).toContain('text-group-1');
        expect(errorToast()).toBe('Не удалось изменить цвет. Попробуйте ещё раз.');
    });
    it('UI-019 «Переименовать» opens the group page with the rename request', async () => {
        const user = open();
        await grid();
        await chooseAction(user, 'Дачное', 'Переименовать');
        expect(screen.getByTestId('location').textContent).toBe('/groups/group-dacha');
        expect(JSON.parse(screen.getByTestId('state').textContent ?? 'null')).toEqual({ renameGroup: true });
    });
    it('UI-031 UI-033 UI-064 removes the deleted group, counts it and shows the success toast', async () => {
        const user = open();
        await grid();
        await chooseAction(user, 'Дачное', 'Удалить');
        const dialog = await screen.findByRole('alertdialog', { name: 'Удалить группу «Дачное»?' });
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(service.deleteGroup).toHaveBeenCalledExactlyOnceWith('group-dacha');
        expect(tileNames(await grid())).toEqual(['Любимые1 рецепт']);
        expect(screen.getByText('1 из 100 групп')).toBeTruthy();
        expect(successToast()).toBe('Группа «Дачное» удалена');
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(document.activeElement).toBe(heading()));
    });
    it('UI-034 UI-064 keeps the group and shows the error toast when the delete fails', async () => {
        service.deleteGroup.mockRejectedValueOnce(new Error('network'));
        const user = open();
        await grid();
        await chooseAction(user, 'Дачное', 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(errorToast()).toBe('Не удалось удалить группу. Попробуйте ещё раз.'));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(tileNames(await grid())).toHaveLength(2);
        await waitFor(() => expect(document.activeElement).toBe(actions('Дачное')));
    });
    it('UI-067 returns focus to the tile ⋯ after the delete dialog is cancelled', async () => {
        const user = open();
        await grid();
        await chooseAction(user, 'Дачное', 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(document.activeElement).toBe(actions('Дачное')));
        expect(service.deleteGroup).not.toHaveBeenCalled();
    });
});

describe('«Группы» notice from navigation (groups-page UI-033)', () => {
    it('shows the success toast passed in the navigation state once and clears the state', async () => {
        open({ pathname: '/groups', state: { groupNotice: 'Группа «Дачное» удалена' } });
        await grid();
        expect(successToast()).toBe('Группа «Дачное» удалена');
        await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('null'));
        expect(successToast()).toBe('Группа «Дачное» удалена');
    });
});

describe('«Группы» theming (groups-page UI-066)', () => {
    it('uses no raw colour literals on the page, its menu or its dialogs', async () => {
        const user = open();
        await grid();
        await user.click(actions('Дачное'));
        await screen.findByRole('menu');
        await user.keyboard('{Escape}');
        await openCreate(user);
        expect(document.body.innerHTML).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i);
    });
});
