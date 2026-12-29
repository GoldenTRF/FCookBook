import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GroupCreateDialog, type GroupCreateOutcome } from '@/components/groups/GroupCreateDialog';
import type { RecipeGroupColor } from '@/types/recipes';
import { deferred } from './authFixtures';

// docs/ui-specs/groups-page.md UI-020..UI-029 and groups-page-v2.md UI-069, UI-070 (issue #173), the dialog's side. The
// create request belongs to the page (`onCreate`), so this harness plays the page: it is pending while `onCreate` runs
// and closes the dialog on 'created'. jsdom has no layout, so sizes and breakpoints are class contracts.
type Create = (name: string, color: RecipeGroupColor) => Promise<GroupCreateOutcome | null>;
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const colourNames = ['Жёлтый', 'Красный', 'Бирюзовый', 'Оранжевый', 'Фиолетовый', 'Зелёный', 'Розовый', 'Синий'];
const existing = [{ id: 'g1', name: 'Любимые' }, { id: 'g2', name: 'Попробую' }];
const many = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `g${index}`, name: `Группа ${index + 1}` }));

function Harness({ onCreate, onClose, groups }: { onCreate: Create; onClose: () => void; groups: readonly { id: string; name: string }[] }) {
    const [open, setOpen] = useState(false);
    const [pending, setPending] = useState(false);
    const opener = useRef<HTMLButtonElement | null>(null);
    const create: Create = async (name, color) => {
        setPending(true);
        try {
            const outcome = await onCreate(name, color);
            if (outcome === 'created') setOpen(false);
            return outcome;
        } finally { setPending(false); }
    };
    return <>
        <button ref={opener} type="button" onClick={() => setOpen(true)}>Открыть</button>
        <GroupCreateDialog open={open} groups={groups} pending={pending} onCreate={create} returnFocus={() => opener.current}
            onClose={() => { setOpen(false); onClose(); }} />
    </>;
}

async function openDialog({ onCreate = vi.fn<Create>(async () => 'created'), onClose = vi.fn(), groups = existing }: {
    onCreate?: Create; onClose?: () => void; groups?: readonly { id: string; name: string }[];
} = {}) {
    const user = userEvent.setup();
    render(<Harness onCreate={onCreate} onClose={onClose} groups={groups} />);
    await user.click(screen.getByRole('button', { name: 'Открыть' }));
    const dialog = await screen.findByRole('dialog', { name: 'Новая группа' });
    return { user, dialog, inDialog: within(dialog) };
}
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Название группы' });
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
const createButton = () => screen.getByRole<HTMLButtonElement>('button', { name: /^(Создать|Создание…)$/ });
const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ')
    .map(id => document.getElementById(id)?.textContent ?? '').join(' ');
const overlay = () => document.querySelector('[data-slot="group-dialog-overlay"]') as Element;

describe('«Новая группа» dialog surface and fields (groups-page)', () => {
    it('UI-020 is a modal dialog named by its h2 title, without a close button, focused in the name field', async () => {
        const { dialog, inDialog } = await openDialog();
        expect(inDialog.getByRole('heading', { level: 2, name: 'Новая группа' })).toBeTruthy();
        expect(inDialog.queryByRole('button', { name: 'Закрыть' })).toBeNull();
        expect(document.activeElement).toBe(field());
        expect(classes(dialog)).toEqual(expect.arrayContaining(['bg-popover', 'rounded-lg', 'p-6', 'gap-4', 'shadow-(--shadow-menu)', 'md:w-[348px]']));
        expect(classes(overlay())).toContain('bg-overlay');
    });
    it('UI-021 has a placeholder, a counter and a helper, and caps the name at 30 characters', async () => {
        const { user, inDialog } = await openDialog();
        expect(field().placeholder).toBe('Например, Супы на неделю');
        expect(inDialog.getByText('0/30')).toBeTruthy();
        expect(describedText(field())).toContain('От 1 до 30 символов, не повторяет другие группы');
        await user.type(field(), 'а'.repeat(35));
        expect(field().value).toHaveLength(30);
        expect(inDialog.getByText('30/30')).toBeTruthy();
    });
    it('UI-022 offers the eight colours as a «Цвет» radiogroup with «Жёлтый» checked; arrows move the selection', async () => {
        const { user, inDialog } = await openDialog();
        const group = inDialog.getByRole('radiogroup', { name: 'Цвет' });
        expect(within(group).getAllByRole('radio').map(item => item.getAttribute('aria-label'))).toEqual(colourNames);
        expect(radio('Жёлтый').checked).toBe(true);
        // user-event walks a radio group with `CSS.escape`, which jsdom lacks.
        vi.stubGlobal('CSS', { escape: (value: string) => value.replace(/[^\w-]/g, character => `\\${character}`) });
        radio('Жёлтый').focus();
        await user.keyboard('{ArrowRight}');
        vi.unstubAllGlobals();
        expect(radio('Красный').checked).toBe(true);
        expect(radio('Жёлтый').checked).toBe(false);
        // The checked swatch shows a check mark, not colour alone.
        expect(radio('Красный').parentElement?.querySelector('svg.lucide-check')).not.toBeNull();
        expect(radio('Жёлтый').parentElement?.querySelector('svg.lucide-check')).toBeNull();
    });
    it('UI-023 puts «Отмена» before «Создать», stacked with «Создать» on top on phones; Enter in the field creates', async () => {
        const onCreate = vi.fn<Create>(async () => 'created');
        const { user, inDialog } = await openDialog({ onCreate });
        const buttons = inDialog.getAllByRole('button');
        expect(buttons.map(button => button.textContent)).toEqual(['Отмена', 'Создать']);
        expect(classes(buttons[0].parentElement)).toEqual(expect.arrayContaining(['flex-col-reverse', 'md:flex-row', 'md:justify-end']));
        await user.click(radio('Синий'));
        await user.type(field(), '  Супы на неделю  {Enter}');
        expect(onCreate).toHaveBeenCalledExactlyOnceWith('Супы на неделю', 8);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});

describe('«Новая группа» validation, pending and closing (groups-page)', () => {
    it('UI-024 rejects an empty name in the field slot without a request', async () => {
        const onCreate = vi.fn<Create>(async () => 'created');
        const { user } = await openDialog({ onCreate });
        await user.type(field(), '   ');
        await user.click(createButton());
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(describedText(field())).toContain('Введите название');
        expect(describedText(field())).not.toContain('От 1 до 30 символов');
        expect(classes(screen.getByText('Введите название'))).toContain('text-destructive');
        expect(onCreate).not.toHaveBeenCalled();
    });
    it('UI-024 rejects a name another group has, ignoring case, without a request', async () => {
        const onCreate = vi.fn<Create>(async () => 'created');
        const { user } = await openDialog({ onCreate });
        await user.type(field(), 'любимые{Enter}');
        expect(describedText(field())).toContain('Группа с таким названием уже есть');
        expect(onCreate).not.toHaveBeenCalled();
    });
    it('UI-024 shows the duplicate error returned by the server in the same slot', async () => {
        const { user, dialog } = await openDialog({ onCreate: vi.fn<Create>(async () => 'taken') });
        await user.type(field(), 'Супы{Enter}');
        await waitFor(() => expect(describedText(field())).toContain('Группа с таким названием уже есть'));
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByRole('dialog')).toBe(dialog);
    });
    it('UI-025 shows «Создание…», disables the form but not «Отмена», and ignores Esc and the overlay while pending', async () => {
        const request = deferred<GroupCreateOutcome>();
        const { user, dialog } = await openDialog({ onCreate: vi.fn<Create>(() => request.promise) });
        await user.type(field(), 'Супы{Enter}');
        expect(createButton().textContent).toBe('Создание…');
        expect(createButton().disabled).toBe(true);
        expect(createButton().querySelector('svg.animate-spin')).not.toBeNull();
        expect(field().disabled).toBe(true);
        expect(colourNames.map(name => radio(name).disabled)).not.toContain(false);
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Отмена' }).disabled).toBe(false);
        await user.keyboard('{Escape}');
        await user.click(overlay());
        expect(screen.getByRole('dialog')).toBe(dialog);
        await act(async () => request.resolve('created'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
    it.each(['cancel', 'escape', 'overlay'] as const)('UI-027 closes by %s without a request and returns focus to the opener', async way => {
        const onCreate = vi.fn<Create>(async () => 'created');
        const onClose = vi.fn();
        const { user } = await openDialog({ onCreate, onClose });
        await user.type(field(), 'Супы');
        if (way === 'cancel') await user.click(screen.getByRole('button', { name: 'Отмена' }));
        else if (way === 'escape') await user.keyboard('{Escape}');
        else await user.click(overlay());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onCreate).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Открыть' })));
    });
    it('UI-028 starts each opening empty, without an error, at 0/30 and with «Жёлтый»', async () => {
        const { user } = await openDialog();
        await user.type(field(), '   {Enter}');
        await user.click(radio('Розовый'));
        await user.type(field(), 'Супы');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await user.click(screen.getByRole('button', { name: 'Открыть' }));
        const dialog = await screen.findByRole('dialog', { name: 'Новая группа' });
        expect(field().value).toBe('');
        expect(field().hasAttribute('aria-invalid')).toBe(false);
        expect(within(dialog).getByText('0/30')).toBeTruthy();
        expect(radio('Жёлтый').checked).toBe(true);
    });
    it('UI-029 UI-040 opens at 100 groups with the limit text and «Создать» disabled; nothing can be sent', async () => {
        const onCreate = vi.fn<Create>(async () => 'created');
        const { user, inDialog } = await openDialog({ onCreate, groups: many(100) });
        expect(inDialog.getByText('Достигнут лимит: 100 групп')).toBeTruthy();
        expect(createButton().disabled).toBe(true);
        await user.type(field(), 'Супы{Enter}');
        expect(onCreate).not.toHaveBeenCalled();
    });
    it('UI-040 at 99 groups shows the helper text and an enabled «Создать»', async () => {
        const { inDialog } = await openDialog({ groups: many(99) });
        expect(inDialog.queryByText('Достигнут лимит: 100 групп')).toBeNull();
        expect(inDialog.getByText('От 1 до 30 символов, не повторяет другие группы')).toBeTruthy();
        expect(createButton().disabled).toBe(false);
    });
    it('UI-029 UI-040 shows the limit state after a limit error from the server', async () => {
        const onCreate = vi.fn<Create>(async () => 'limit');
        const { user, inDialog } = await openDialog({ onCreate });
        await user.type(field(), 'Супы{Enter}');
        expect(await inDialog.findByText('Достигнут лимит: 100 групп')).toBeTruthy();
        expect(createButton().disabled).toBe(true);
        await user.type(field(), '{Enter}');
        expect(onCreate).toHaveBeenCalledTimes(1);
    });
    it('UI-069 keeps the dialog open with the typed name and colour, enabled and without a field error, after a failure', async () => {
        const onClose = vi.fn();
        const { user, dialog } = await openDialog({ onCreate: vi.fn<Create>(async () => 'failed'), onClose });
        await user.click(radio('Зелёный'));
        await user.type(field(), 'Супы{Enter}');
        await waitFor(() => expect(createButton().textContent).toBe('Создать'));
        expect(screen.getByRole('dialog')).toBe(dialog);
        expect(field().value).toBe('Супы');
        expect(field().disabled).toBe(false);
        expect(field().hasAttribute('aria-invalid')).toBe(false);
        expect(radio('Зелёный').checked).toBe(true);
        expect(createButton().disabled).toBe(false);
        expect(onClose).not.toHaveBeenCalled();
    });
    it('UI-070 closes at once on «Отмена» while the request is pending', async () => {
        const request = deferred<GroupCreateOutcome>();
        const onCreate = vi.fn<Create>(() => request.promise);
        const onClose = vi.fn();
        const { user } = await openDialog({ onCreate, onClose });
        await user.type(field(), 'Супы{Enter}');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(onClose).toHaveBeenCalledTimes(1);
        await act(async () => request.resolve('created'));
        expect(onCreate).toHaveBeenCalledTimes(1);
    });
});
