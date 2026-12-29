import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeGroupsDialog } from '@/components/groups/RecipeGroupsDialog';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroup, RecipeGroupSummary } from '../src/types/recipes';
import { deferred } from './authFixtures';
import {
    MockRecipeGroupFullError, MockRecipeGroupLimitError, MockRecipeGroupNameTakenError, MockRecipeGroupUnavailableError, MockRecipeUnavailableError
} from './recipeFixtures';

// Spec: docs/ui-specs/recipe-groups-dialog.md (frozen) UI-003 … UI-033, the dialog's side. The recipe service is the mocked
// boundary. jsdom has no layout or media queries, so sizes, breakpoints, colours and the dark theme are class contracts;
// pixels, scrolling and stacking need a browser check.
vi.mock('../src/services/recipes', async () => {
    const fixtures = await import('./recipeFixtures');
    return {
        RecipeGroupFullError: fixtures.MockRecipeGroupFullError, RecipeGroupUnavailableError: fixtures.MockRecipeGroupUnavailableError,
        RecipeUnavailableError: fixtures.MockRecipeUnavailableError, RecipeGroupNameTakenError: fixtures.MockRecipeGroupNameTakenError,
        RecipeGroupLimitError: fixtures.MockRecipeGroupLimitError,
        recipeService: { listGroupSummaries: vi.fn(), listRecipeGroupIds: vi.fn(), setRecipeGroups: vi.fn(), createGroup: vi.fn() }
    };
});
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

const group = (id: string, name: string, recipe_count: number, color: RecipeGroupSummary['color'] = 2): RecipeGroupSummary => ({ id, name, recipe_count, color });
const dacha = group('g-dacha', 'Дачное', 12, 2);
const holiday = group('g-holiday', 'На праздник', 3, 4);
const kids = group('g-kids', 'Для детей', 0, 6);
const recipe = { id: 'recipe-1', title: 'Борщ с говядиной' };
const many = (count: number) => Array.from({ length: count }, (_, index) => group(`g-${index}`, `Группа ${index + 1}`, 1));
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(id => document.getElementById(id)?.textContent ?? '').join(' ');

function Harness({ onSaved }: { onSaved: (groups: RecipeGroup[]) => void }) {
    const [open, setOpen] = useState(false);
    const opener = useRef<HTMLButtonElement | null>(null);
    return <>
        <button ref={opener} type="button" onClick={() => setOpen(true)}>Действия: Борщ</button>
        <RecipeGroupsDialog recipe={recipe} open={open} onOpenChange={setOpen} onSaved={onSaved} returnFocus={opener} />
    </>;
}

function arrange(groups: RecipeGroupSummary[] = [dacha, holiday, kids], held: string[] = []) {
    service.listGroupSummaries.mockResolvedValue(groups);
    service.listRecipeGroupIds.mockResolvedValue(held);
}
async function openDialog({ loaded = true }: { loaded?: boolean } = {}) {
    const user = userEvent.setup();
    const onSaved = vi.fn<(groups: RecipeGroup[]) => void>();
    render(<Harness onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Действия: Борщ' }));
    const dialog = await screen.findByRole('dialog', { name: 'Группы рецепта' });
    if (loaded) await within(dialog).findByRole('button', { name: 'Новая группа' });
    return { user, dialog, inDialog: within(dialog), onSaved };
}
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const boxes = () => within(screen.getByRole('group', { name: 'Группы', hidden: true })).getAllByRole<HTMLInputElement>('checkbox', { hidden: true });
const saveButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Сохранить', hidden: true });
const cancelButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Отмена', hidden: true });
const closeButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Закрыть', hidden: true });
const newGroupButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Новая группа', hidden: true });
const rowOf = (checkbox: Element) => checkbox.closest('label') as HTMLElement;
const notice = () => screen.getByRole('alert').textContent;

async function createGroupNamed(user: User, name: string) {
    await user.click(newGroupButton());
    await screen.findByRole('dialog', { name: 'Новая группа' });
    await user.type(screen.getByRole('textbox', { name: 'Название группы' }), `${name}{Enter}`);
}

beforeEach(() => {
    vi.resetAllMocks();
    arrange();
    service.setRecipeGroups.mockResolvedValue(undefined);
});

describe('dialog surface (UI-004 … UI-007, UI-031 … UI-033)', () => {
    it('UI-004 UI-032 is a modal dialog centred from 768px: 480 wide, --popover, radius 14, padding 24, gap 16, --shadow-menu, ≤ viewport − 32', async () => {
        const { dialog } = await openDialog();
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(classes(dialog)).toEqual(expect.arrayContaining(['md:w-[480px]', 'md:bg-popover', 'md:rounded-lg', 'md:p-6', 'md:gap-4',
            'md:shadow-(--shadow-menu)', 'md:max-h-[calc(100svh-2rem)]', 'md:top-1/2', 'md:left-1/2', 'md:-translate-x-1/2', 'md:-translate-y-1/2']));
        expect(classes(document.querySelector('[data-slot="recipe-groups-overlay"]'))).toContain('bg-overlay');
        // Only the body scrolls: header, description and footer stay outside it.
        const body = dialog.querySelector('[data-slot="recipe-groups-body"]');
        expect(classes(body)).toEqual(expect.arrayContaining(['md:min-h-0', 'md:overflow-y-auto']));
        expect(body?.contains(screen.getByRole('group', { name: 'Группы' }))).toBe(true);
        expect(body?.contains(newGroupButton())).toBe(true);
        expect(body?.contains(saveButton())).toBe(false);
        expect(body?.contains(screen.getByRole('heading', { name: 'Группы рецепта' }))).toBe(false);
    });
    it('UI-005 has the h2 title, the 40px ghost «Закрыть» with an x, and «Отмена» then «Сохранить» at the right', async () => {
        const { inDialog } = await openDialog();
        const title = inDialog.getByRole('heading', { level: 2, name: 'Группы рецепта' });
        expect(classes(title)).toEqual(expect.arrayContaining(['md:font-serif', 'md:text-xl', 'md:leading-[26px]', 'font-semibold', 'md:text-popover-foreground', 'flex-1']));
        expect(classes(closeButton())).toEqual(expect.arrayContaining(['md:size-10', 'rounded-(--radius-control)', 'text-sidebar-foreground']));
        expect(classes(closeButton().querySelector('svg'))).toEqual(expect.arrayContaining(['lucide-x', 'size-5']));
        const footer = saveButton().parentElement as HTMLElement;
        expect([...footer.children]).toEqual([cancelButton(), saveButton()]);
        expect(classes(footer)).toEqual(expect.arrayContaining(['md:flex-row', 'md:justify-end', 'gap-2']));
        expect(classes(cancelButton())).toEqual(expect.arrayContaining(['border-input', 'bg-card', 'text-foreground', 'md:h-10', 'px-4', 'rounded-(--radius-control)', 'text-sm', 'font-medium']));
        expect(classes(saveButton())).toEqual(expect.arrayContaining(['md:h-10', 'px-4', 'rounded-(--radius-control)', 'text-sm', 'font-medium']));
    });
    it('UI-006 UI-033 covers the viewport below 768px: 56px header with «Закрыть» first, scrolling body, fixed footer with «Сохранить» above «Отмена», 44px targets', async () => {
        const { dialog, inDialog } = await openDialog();
        expect(classes(dialog)).toEqual(expect.arrayContaining(['fixed', 'inset-0', 'bg-background', 'md:inset-auto']));
        const header = closeButton().parentElement as HTMLElement;
        expect(header.firstElementChild).toBe(closeButton());
        expect(classes(header)).toEqual(expect.arrayContaining(['h-14', 'pr-4', 'pl-1', 'gap-1', 'md:flex-row-reverse']));
        expect(classes(closeButton())).toContain('size-11');
        expect(classes(inDialog.getByRole('heading', { name: 'Группы рецепта' }))).toEqual(expect.arrayContaining(['text-[17px]', 'leading-6', 'truncate', 'text-foreground']));
        const scroller = dialog.querySelector('[data-slot="recipe-groups-scroll"]');
        expect(classes(scroller)).toEqual(expect.arrayContaining(['overflow-y-auto', 'px-4', 'pt-2', 'pb-6', 'gap-4', 'md:contents']));
        const footer = saveButton().parentElement as HTMLElement;
        expect(classes(footer)).toEqual(expect.arrayContaining(['flex-col-reverse', 'shadow-(--shadow-bar-up)', 'px-4', 'py-3', 'md:shadow-none', 'md:p-0']));
        for (const button of [saveButton(), cancelButton()]) expect(classes(button)).toEqual(expect.arrayContaining(['h-11', 'w-full', 'md:w-auto']));
        expect(classes(newGroupButton())).toContain('h-11');
        for (const checkbox of boxes()) expect(classes(rowOf(checkbox))).toContain('min-h-11');
    });
    it('UI-007 describes the dialog with the recipe title and the privacy sentence', async () => {
        const { dialog } = await openDialog();
        expect(describedText(dialog)).toBe('Отметьте группы для «Борщ с говядиной». Группы видны только вам.');
        expect(document.body.textContent).not.toMatch(/общ/i);
    });
    it('UI-031 uses semantic tokens only, no hard-coded or palette colours', async () => {
        const { dialog } = await openDialog();
        const palette = /#[0-9a-f]{3,8}\b|\b(?:bg|text|border|fill)-(?:red|green|blue|gray|zinc|neutral|stone|slate|amber|orange|yellow|lime|emerald|white|black)\b/i;
        expect([dialog, ...dialog.querySelectorAll('*')].some(node => palette.test(node.getAttribute('class') ?? ''))).toBe(false);
    });
    it('UI-032 traps focus: Tab from «Сохранить» goes to «Закрыть»', async () => {
        const { user } = await openDialog();
        saveButton().focus();
        await user.tab();
        expect(document.activeElement).toBe(closeButton());
    });
});

describe('group list (UI-008 … UI-012)', () => {
    it('UI-008 UI-011 lists the groups in stored order in one «Группы» group without headings; names carry the counter', async () => {
        arrange([dacha, holiday]);
        await openDialog();
        expect(boxes()).toEqual([box('Дачное 12/50'), box('На праздник 3/50')]);
        expect(screen.queryByText('Мои группы')).toBeNull();
        expect(screen.queryByText('Общие группы')).toBeNull();
    });
    it('UI-011 checks exactly the groups that already hold the recipe; reads groups and memberships in parallel', async () => {
        arrange([dacha, holiday, kids], [dacha.id]);
        await openDialog();
        expect(boxes().map(item => item.checked)).toEqual([true, false, false]);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
        expect(service.listRecipeGroupIds).toHaveBeenCalledExactlyOnceWith(recipe.id);
    });
    it('UI-020 starts both reads before either settles', async () => {
        const summaries = deferred<RecipeGroupSummary[]>();
        service.listGroupSummaries.mockReturnValue(summaries.promise);
        service.listRecipeGroupIds.mockReturnValue(new Promise(() => {}));
        await openDialog({ loaded: false });
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(1);
        expect(service.listRecipeGroupIds).toHaveBeenCalledTimes(1);
    });
    it('UI-009 the whole row is the label: a click on the counter toggles; swatch hidden; 12px gaps; name wraps; counter never wraps', async () => {
        const { user } = await openDialog();
        const checkbox = box('Дачное 12/50');
        const row = rowOf(checkbox);
        expect(classes(row)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-3', 'min-h-11', 'w-full']));
        await user.click(within(row).getByText('12/50'));
        expect(checkbox.checked).toBe(true);
        const swatch = row.querySelector('[data-slot="group-color-dot"]');
        expect(swatch?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(swatch)).toEqual(expect.arrayContaining(['size-4', 'bg-group-2']));
        expect(classes(within(row).getByText('Дачное'))).toEqual(expect.arrayContaining(['flex-1', 'min-w-0', 'wrap-anywhere', 'text-sm', 'text-foreground']));
        expect(classes(within(row).getByText('12/50'))).toEqual(expect.arrayContaining(['shrink-0', 'whitespace-nowrap', 'text-xs', 'text-muted-foreground']));
    });
    it('UI-012 keeps the read counter while toggling and shows counts above 50 as read', async () => {
        arrange([dacha, group('g-old', 'Старое', 52)], ['g-old']);
        const { user } = await openDialog();
        await user.click(box('Дачное 12/50'));
        expect(box('Дачное 12/50').checked).toBe(true);
        await user.click(box('Старое 52/50'));
        expect(box('Старое 52/50').checked).toBe(false);
    });
});

describe('limits (UI-013 … UI-016)', () => {
    it('UI-013 disables a full group without the recipe: unchecked, dimmed row, no extra text, a click changes nothing', async () => {
        const full = group('g-full', 'Полное', 50);
        arrange([full, dacha]);
        const { user } = await openDialog();
        const checkbox = box('Полное 50/50');
        expect(checkbox.disabled).toBe(true);
        expect(checkbox.checked).toBe(false);
        expect(classes(rowOf(checkbox))).toContain('opacity-50');
        expect(rowOf(checkbox).textContent).toBe('Полное50/50');
        await user.click(rowOf(checkbox));
        expect(checkbox.checked).toBe(false);
        expect(classes(rowOf(box('Дачное 12/50')))).not.toContain('opacity-50');
    });
    it('UI-014 keeps a full group with the recipe enabled and checked; it can be unchecked and checked again', async () => {
        const full = group('g-full', 'Полное', 50);
        arrange([full], [full.id]);
        const { user } = await openDialog();
        const checkbox = box('Полное 50/50');
        expect(checkbox.disabled).toBe(false);
        expect(checkbox.checked).toBe(true);
        await user.click(checkbox);
        expect(checkbox.checked).toBe(false);
        expect(checkbox.disabled).toBe(false);
        await user.click(checkbox);
        expect(checkbox.checked).toBe(true);
    });
    it('UI-015 shows «Новая группа» (outline, plus, opens a dialog) with the own-group counter «N/100»', async () => {
        arrange(many(7));
        const { inDialog } = await openDialog();
        const button = newGroupButton();
        expect(button.getAttribute('aria-haspopup')).toBe('dialog');
        expect(classes(button.querySelector('svg'))).toEqual(expect.arrayContaining(['lucide-plus', 'size-4']));
        expect(classes(button)).toEqual(expect.arrayContaining(['border-input', 'bg-card', 'text-foreground', 'md:h-10', 'gap-2', 'px-4']));
        const counter = inDialog.getByText('7/100');
        expect(counter.parentElement).toBe(button.parentElement);
        expect(classes(counter.parentElement)).toEqual(expect.arrayContaining(['flex', 'items-center', 'justify-between']));
        expect(classes(counter)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
    });
    it('UI-016 at 100 groups disables «Новая группа», shows «100/100» and the hint as its description', async () => {
        arrange(many(100));
        const { user, inDialog } = await openDialog();
        expect(newGroupButton().disabled).toBe(true);
        expect(inDialog.getByText('100/100')).toBeTruthy();
        expect(describedText(newGroupButton())).toBe('Можно создать не больше 100 групп');
        expect(classes(inDialog.getByText('Можно создать не больше 100 групп'))).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        await user.click(newGroupButton());
        expect(screen.queryByRole('dialog', { name: 'Новая группа' })).toBeNull();
    });
    it('UI-016 at 99 groups «Новая группа» is enabled and no hint exists', async () => {
        arrange(many(99));
        const { inDialog } = await openDialog();
        expect(newGroupButton().disabled).toBe(false);
        expect(inDialog.getByText('99/100')).toBeTruthy();
        expect(inDialog.queryByText('Можно создать не больше 100 групп')).toBeNull();
    });
});

describe('nested «Новая группа» (UI-017 … UI-019)', () => {
    it('UI-017 opens the create dialog over the open «Группы рецепта» dialog', async () => {
        const { user } = await openDialog();
        await user.click(newGroupButton());
        expect(await screen.findByRole('dialog', { name: 'Новая группа' })).toBeTruthy();
        // The outer dialog is aria-hidden under the nested one, where Testing Library computes no name: match its title.
        const outer = screen.getAllByRole('dialog', { hidden: true })
            .find(dialog => document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent === 'Группы рецепта');
        expect(outer?.getAttribute('data-state')).toBe('open');
    });
    it('UI-017 checks duplicate names against the groups the dialog read', async () => {
        const { user } = await openDialog();
        await createGroupNamed(user, 'дачное');
        expect(await screen.findByText('Группа с таким названием уже есть')).toBeTruthy();
        expect(service.createGroup).not.toHaveBeenCalled();
    });
    it('UI-018 appends the created group checked and focused with «0/50», counts it, no toast; «Отмена» then sends nothing', async () => {
        arrange(many(7));
        service.createGroup.mockResolvedValue(group('g-soups', 'Супы', 0, 5));
        const { user, inDialog, onSaved } = await openDialog();
        await createGroupNamed(user, 'Супы');
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Новая группа' })).toBeNull());
        expect(service.createGroup).toHaveBeenCalledExactlyOnceWith('Супы', 7);
        const created = box('Супы 0/50');
        expect(boxes().at(-1)).toBe(created);
        expect(created.checked).toBe(true);
        await waitFor(() => expect(document.activeElement).toBe(created));
        expect(inDialog.getByText('8/100')).toBeTruthy();
        // toasts.md: the toast region is always rendered; «no toast» means it stays empty.
        expect(screen.queryByRole('status')?.textContent ?? '').toBe('');
        await user.click(cancelButton());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.setRecipeGroups).not.toHaveBeenCalled();
        expect(onSaved).not.toHaveBeenCalled();
    });
    it('UI-018 UI-016 the 100th created group disables «Новая группа» and shows the hint', async () => {
        arrange(many(99));
        service.createGroup.mockResolvedValue(group('g-last', 'Последняя', 0, 7));
        const { user, inDialog } = await openDialog();
        await createGroupNamed(user, 'Последняя');
        await waitFor(() => expect(newGroupButton().disabled).toBe(true));
        expect(inDialog.getByText('100/100')).toBeTruthy();
        expect(inDialog.getByText('Можно создать не больше 100 групп')).toBeTruthy();
    });
    it('UI-019 Escape in the nested dialog closes only it and returns focus to «Новая группа»', async () => {
        const { user } = await openDialog();
        await user.click(newGroupButton());
        await screen.findByRole('dialog', { name: 'Новая группа' });
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Новая группа' })).toBeNull());
        expect(screen.getByRole('dialog', { name: 'Группы рецепта' })).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(newGroupButton()));
    });
    it('UI-019 a create failure keeps the nested dialog open with the error toast', async () => {
        service.createGroup.mockRejectedValue(new Error('network'));
        const { user } = await openDialog();
        await createGroupNamed(user, 'Супы');
        await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Не удалось создать группу. Попробуйте ещё раз.'));
        expect(screen.getByRole('dialog', { name: 'Новая группа' })).toBeTruthy();
        expect(boxes()).toHaveLength(3);
    });
    it('UI-019 a name taken on the server and a limit refusal show the nested dialog field states', async () => {
        service.createGroup.mockRejectedValueOnce(new MockRecipeGroupNameTakenError()).mockRejectedValueOnce(new MockRecipeGroupLimitError());
        const { user } = await openDialog();
        await createGroupNamed(user, 'Супы');
        expect(await screen.findByText('Группа с таким названием уже есть')).toBeTruthy();
        await user.type(screen.getByRole('textbox', { name: 'Название группы' }), '2{Enter}');
        expect(await screen.findByText('Достигнут лимит: 100 групп')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe('states (UI-020 … UI-023)', () => {
    it('UI-020 UI-023 shows «Загрузка групп…» while reading, no list, «Сохранить» disabled, focus on «Закрыть»; «Отмена» closes', async () => {
        service.listGroupSummaries.mockReturnValue(new Promise(() => {}));
        const { user, inDialog } = await openDialog({ loaded: false });
        expect(inDialog.getByText('Загрузка групп…').getAttribute('role')).toBe('status');
        expect(inDialog.queryAllByRole('checkbox')).toHaveLength(0);
        expect(inDialog.queryByRole('button', { name: 'Новая группа' })).toBeNull();
        expect(saveButton().disabled).toBe(true);
        await waitFor(() => expect(document.activeElement).toBe(closeButton()));
        await user.click(cancelButton());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
    it('UI-021 UI-023 shows the read error with «Повторить», which reads again once and then shows the list', async () => {
        service.listGroupSummaries.mockRejectedValueOnce(new Error('private')).mockResolvedValue([dacha]);
        const { user, inDialog } = await openDialog({ loaded: false });
        expect((await inDialog.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private');
        expect(saveButton().disabled).toBe(true);
        expect(document.activeElement).toBe(closeButton());
        await user.click(inDialog.getByRole('button', { name: 'Повторить' }));
        expect(await inDialog.findByRole('checkbox', { name: 'Дачное 12/50' })).toBeTruthy();
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
        expect(service.listRecipeGroupIds).toHaveBeenCalledTimes(2);
        expect(saveButton().disabled).toBe(false);
    });
    it('UI-022 UI-023 with no groups shows the empty text and «0/100»; focus on «Новая группа»', async () => {
        arrange([]);
        const { inDialog } = await openDialog();
        const empty = inDialog.getByText('Групп пока нет. Создайте первую.');
        expect(classes(empty)).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground']));
        expect(inDialog.queryAllByRole('checkbox')).toHaveLength(0);
        expect(inDialog.getByText('0/100')).toBeTruthy();
        await waitFor(() => expect(document.activeElement).toBe(newGroupButton()));
    });
    it('UI-023 focuses the first enabled checkbox after loading', async () => {
        arrange([group('g-full', 'Полное', 50), dacha]);
        await openDialog();
        await waitFor(() => expect(document.activeElement).toBe(box('Дачное 12/50')));
    });
    it('UI-023 focuses «Отмена» when no checkbox is enabled and «Новая группа» is disabled', async () => {
        arrange(Array.from({ length: 100 }, (_, index) => group(`g-${index}`, `Группа ${index + 1}`, 50)));
        await openDialog();
        await waitFor(() => expect(document.activeElement).toBe(cancelButton()));
    });
});

describe('saving and closing (UI-003, UI-024 … UI-030)', () => {
    it('UI-024 sends the checked set once, closes without a toast and reports the saved groups in list order', async () => {
        arrange([dacha, holiday, kids], [kids.id]);
        const { user, onSaved } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(box('Для детей 0/50'));
        await user.click(box('На праздник 3/50'));
        await user.click(saveButton());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.setRecipeGroups).toHaveBeenCalledTimes(1);
        expect(service.setRecipeGroups.mock.calls[0][0]).toBe(recipe.id);
        expect(new Set(service.setRecipeGroups.mock.calls[0][1])).toEqual(new Set([dacha.id, holiday.id]));
        expect(onSaved).toHaveBeenCalledExactlyOnceWith([{ id: dacha.id, name: dacha.name }, { id: holiday.id, name: holiday.name }]);
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('UI-024 an unchanged selection closes without a request', async () => {
        arrange([dacha, holiday], [dacha.id]);
        const { user, onSaved } = await openDialog();
        await user.click(box('На праздник 3/50'));
        await user.click(box('На праздник 3/50'));
        await user.click(saveButton());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.setRecipeGroups).not.toHaveBeenCalled();
        expect(onSaved).not.toHaveBeenCalled();
    });
    it('UI-025 while saving everything is disabled and Escape keeps the dialog open', async () => {
        const save = deferred<void>();
        service.setRecipeGroups.mockReturnValue(save.promise);
        const { user, onSaved } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(saveButton());
        for (const button of [saveButton(), cancelButton(), closeButton(), newGroupButton()]) expect(button.disabled).toBe(true);
        for (const checkbox of boxes()) expect(checkbox.disabled).toBe(true);
        await user.keyboard('{Escape}');
        expect(screen.getByRole('dialog', { name: 'Группы рецепта' })).toBeTruthy();
        await act(async () => save.resolve());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onSaved).toHaveBeenCalledTimes(1);
    });
    it('UI-026 UI-003 Escape discards the checks and returns focus to the opener; reopening reads again', async () => {
        const { user } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Действия: Борщ' }));
        await user.click(screen.getByRole('button', { name: 'Действия: Борщ' }));
        expect((await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Дачное 12/50' })).checked).toBe(false);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
        expect(service.setRecipeGroups).not.toHaveBeenCalled();
    });
    it.each(['Отмена', 'Закрыть'])('UI-026 «%s» closes without saving', async name => {
        const { user, onSaved } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(screen.getByRole('button', { name }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.setRecipeGroups).not.toHaveBeenCalled();
        expect(onSaved).not.toHaveBeenCalled();
    });
    it('UI-027 a generic failure keeps the dialog open with the checks and the error notice; the next save clears it', async () => {
        service.setRecipeGroups.mockRejectedValueOnce(new Error('network')).mockReturnValueOnce(new Promise(() => {}));
        const { user, dialog } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(saveButton());
        await waitFor(() => expect(notice()).toBe('Не удалось сохранить. Попробуйте ещё раз.'));
        const alert = screen.getByRole('alert');
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-destructive-soft', 'rounded-[12px]', 'p-4', 'gap-3']));
        expect(classes(alert.querySelector('svg'))).toEqual(expect.arrayContaining(['lucide-circle-alert', 'size-5', 'text-destructive']));
        // Between the body and the footer from 768px; at the end of the scrolling part below.
        expect(alert.parentElement).toBe(dialog.querySelector('[data-slot="recipe-groups-scroll"]'));
        expect(alert.previousElementSibling).toBe(dialog.querySelector('[data-slot="recipe-groups-body"]'));
        expect(screen.getByRole('dialog', { name: 'Группы рецепта' })).toBeTruthy();
        expect(box('Дачное 12/50').checked).toBe(true);
        await user.click(saveButton());
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('UI-027 a recipe that became unavailable shows the generic notice', async () => {
        service.setRecipeGroups.mockRejectedValue(new MockRecipeUnavailableError());
        const { user } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(saveButton());
        await waitFor(() => expect(notice()).toBe('Не удалось сохранить. Попробуйте ещё раз.'));
    });
    it('UI-028 a group that became full: notice, one re-read, that group unchecked and disabled, other checks kept', async () => {
        arrange([dacha, holiday, kids], [kids.id]);
        service.setRecipeGroups.mockRejectedValue(new MockRecipeGroupFullError());
        const { user } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(box('На праздник 3/50'));
        await user.click(box('Для детей 0/50'));
        service.listGroupSummaries.mockResolvedValue([{ ...dacha, recipe_count: 50 }, holiday, kids]);
        await user.click(saveButton());
        expect(await screen.findByText('Одна из выбранных групп уже заполнена. Проверьте отметки и сохраните снова.')).toBeTruthy();
        const full = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Дачное 50/50' });
        expect(full.disabled).toBe(true);
        expect(full.checked).toBe(false);
        expect(box('На праздник 3/50').checked).toBe(true);
        expect(box('Для детей 0/50').checked).toBe(false);
        expect(service.listGroupSummaries).toHaveBeenCalledTimes(2);
        expect(notice()).toBe('Одна из выбранных групп уже заполнена. Проверьте отметки и сохраните снова.');
    });
    it('UI-029 a deleted group: notice, re-read, the group and its count gone, other checks kept', async () => {
        arrange([dacha, holiday, kids]);
        service.setRecipeGroups.mockRejectedValue(new MockRecipeGroupUnavailableError());
        const { user, inDialog } = await openDialog();
        await user.click(box('Дачное 12/50'));
        await user.click(box('На праздник 3/50'));
        expect(inDialog.getByText('3/100')).toBeTruthy();
        service.listGroupSummaries.mockResolvedValue([dacha, kids]);
        await user.click(saveButton());
        expect(await screen.findByText('Одна из выбранных групп удалена. Проверьте отметки и сохраните снова.')).toBeTruthy();
        await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'На праздник 3/50' })).toBeNull());
        expect(box('Дачное 12/50').checked).toBe(true);
        expect(inDialog.getByText('2/100')).toBeTruthy();
    });
    it('UI-030 a failed re-read shows the read error and keeps «Сохранить» disabled until a read succeeds', async () => {
        service.setRecipeGroups.mockRejectedValue(new MockRecipeGroupFullError());
        const { user, inDialog } = await openDialog();
        await user.click(box('Дачное 12/50'));
        service.listGroupSummaries.mockRejectedValueOnce(new Error('offline'));
        await user.click(saveButton());
        expect(await inDialog.findByRole('button', { name: 'Повторить' })).toBeTruthy();
        expect(saveButton().disabled).toBe(true);
        service.listGroupSummaries.mockResolvedValue([dacha, holiday, kids]);
        await user.click(inDialog.getByRole('button', { name: 'Повторить' }));
        expect((await inDialog.findByRole<HTMLInputElement>('checkbox', { name: 'Дачное 12/50' })).checked).toBe(true);
        expect(saveButton().disabled).toBe(false);
    });
});
