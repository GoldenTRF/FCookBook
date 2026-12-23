import { useState } from 'react';
import { AlertDialog } from 'radix-ui';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function DeleteUserButton({ username, disabled, onDelete }: { username: string; disabled: boolean; onDelete: () => Promise<void> }) {
    const [open, setOpen] = useState(false);
    const [error, setError] = useState(false);
    return <AlertDialog.Root open={open} onOpenChange={setOpen}>
        <AlertDialog.Trigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Delete ${username}`} disabled={disabled}
                className="border-destructive bg-transparent text-destructive hover:border-destructive hover:bg-destructive hover:text-primary-foreground dark:hover:bg-destructive dark:hover:text-primary-foreground">
                <Trash2 aria-hidden="true" />
            </Button>
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-50 bg-foreground/25" />
            <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 rounded-2xl bg-card p-6 text-card-foreground shadow-xl">
                <AlertDialog.Title className="text-lg font-semibold">Удалить пользователя {username}?</AlertDialog.Title>
                <AlertDialog.Description className="text-sm leading-relaxed text-muted-foreground">Аккаунт и профиль будут удалены без возможности восстановления. Пользователю потребуется зарегистрироваться заново.</AlertDialog.Description>
                {error && <p role="alert" className="text-sm text-destructive">Не удалось удалить пользователя. Попробуйте ещё раз.</p>}
                <div className="flex justify-end gap-3">
                    <AlertDialog.Cancel asChild><Button variant="outline" disabled={disabled}>Отмена</Button></AlertDialog.Cancel>
                    <Button disabled={disabled} className="bg-destructive text-primary-foreground hover:bg-destructive-hover" onClick={async () => {
                        setError(false);
                        try { await onDelete(); setOpen(false); }
                        catch { setError(true); }
                    }}>Delete</Button>
                </div>
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
