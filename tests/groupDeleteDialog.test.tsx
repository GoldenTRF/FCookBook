import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GroupDeleteDialog } from '@/components/groups/GroupDeleteDialog';
import { deferred } from './authFixtures';

// docs/ui-specs/groups-page.md UI-031, UI-032, UI-067 (issue #173): the reusable delete confirmation. The request and its
// toasts belong to the caller (`onConfirm`); jsdom has no layout, so the stacked phone footer is a class contract.
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];

function Harness({ onConfirm, onClose = () => undefined }: { onConfirm: () => Promise<void>; onClose?: () => void }) {
    const [open, setOpen] = useState(false);
    const opener = useRef<HTMLButtonElement | null>(null);
    return <>
        <button ref={opener} type="button" onClick={() => setOpen(true)}>Открыть</button>
        <GroupDeleteDialog open={open} name="Дачное" onConfirm={onConfirm} returnFocus={() => opener.current}
            onClose={() => { setOpen(false); onClose(); }} />
    </>;
}

async function openDialog(onConfirm: () => Promise<void> = vi.fn(async () => undefined), onClose?: () => void) {
    const user = userEvent.setup();
    render(<Harness onConfirm={onConfirm} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Открыть' }));
    return { user, dialog: await screen.findByRole('alertdialog', { name: 'Удалить группу «Дачное»?' }) };
}

describe('group delete dialog (groups-page)', () => {
    it('UI-031 shows the title, the description and «Отмена» before «Удалить», stacked with «Удалить» on top on phones', async () => {
        const { dialog } = await openDialog();
        expect(within(dialog).getByText('Рецепты останутся, удалится только группа.')).toBeTruthy();
        const buttons = within(dialog).getAllByRole('button');
        expect(buttons.map(button => button.textContent)).toEqual(['Отмена', 'Удалить']);
        expect(classes(buttons[0].parentElement)).toEqual(expect.arrayContaining(['flex-col-reverse', 'md:flex-row', 'md:justify-end']));
        expect(classes(buttons[1])).toEqual(expect.arrayContaining(['w-full', 'md:w-auto']));
        expect(classes(buttons[1])).toEqual(expect.arrayContaining(['bg-destructive', 'text-primary-foreground', 'hover:bg-destructive-hover']));
        expect(buttons[0].getAttribute('data-variant')).toBe('outline');
        expect(classes(dialog)).toEqual(expect.arrayContaining(['bg-popover', 'p-6', 'shadow-(--shadow-menu)']));
        expect(document.querySelector('[data-slot="group-dialog-overlay"]')?.getAttribute('class')).toContain('bg-overlay');
    });
    it.each(['cancel', 'escape', 'overlay'] as const)('UI-031 UI-067 closes by %s without a request and returns focus to the opener', async way => {
        const onConfirm = vi.fn(async () => undefined);
        const onClose = vi.fn();
        const { user, dialog } = await openDialog(onConfirm, onClose);
        if (way === 'cancel') await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
        else if (way === 'escape') await user.keyboard('{Escape}');
        else await user.click(document.querySelector('[data-slot="group-dialog-overlay"]') as Element);
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(onConfirm).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Открыть' })));
    });
    it('UI-032 shows «Удаление…» with a spinner, disables both buttons and ignores Esc while the request runs; then closes', async () => {
        const request = deferred<undefined>();
        const onConfirm = vi.fn(() => request.promise);
        const onClose = vi.fn();
        const { user, dialog } = await openDialog(onConfirm, onClose);
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        const pending = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Удаление…' });
        expect(pending.disabled).toBe(true);
        expect(pending.querySelector('svg.animate-spin')).not.toBeNull();
        expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Отмена' }).disabled).toBe(true);
        await user.keyboard('{Escape}');
        await user.click(document.querySelector('[data-slot="group-dialog-overlay"]') as Element);
        expect(screen.getByRole('alertdialog')).toBe(dialog);
        expect(onConfirm).toHaveBeenCalledTimes(1);
        await act(async () => request.resolve(undefined));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(onClose).toHaveBeenCalledTimes(1);
    });
    it('UI-034 closes after a failed request as well', async () => {
        const onClose = vi.fn();
        const { user, dialog } = await openDialog(vi.fn(async () => { throw new Error('failed'); }), onClose);
        await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
