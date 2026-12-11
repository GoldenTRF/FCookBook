import { useEffect } from 'react';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { AlertDialog } from 'radix-ui';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { toastCardClass, toastEnterClass, toastRegionClass } from './toast-surface';

const message = 'Вышла новая версия, обновите сайт';

/**
 * Persistent notice that a newer release is deployed (ADR 0009, issue #19). A Radix alert dialog that is always open
 * and cannot be dismissed blocks the rest of the interface (overlay, focus trap, hidden background) until the reload.
 * Browser Back/Forward would still change the route behind it (and could open a recipe dialog above it), so history
 * navigation reloads the page instead.
 */
export function UpdatePrompt() {
    useEffect(() => {
        const reload = () => window.location.reload();
        window.addEventListener('popstate', reload);
        return () => window.removeEventListener('popstate', reload);
    }, []);
    return <AlertDialog.Root open>
        <AlertDialog.Portal>
            <AlertDialog.Overlay data-slot="update-prompt-overlay" className="fixed inset-0 z-50 bg-foreground/25" />
            {/* The prompt opens without a user action, so its container takes focus without a ring; the first Tab reaches
                «Обновить» (ADR 0017). Radix would otherwise focus an AlertDialog.Cancel, which this prompt does not have. */}
            <AlertDialog.Content aria-describedby={undefined} className={cn(toastRegionClass, 'outline-none')}
                onOpenAutoFocus={event => { event.preventDefault(); if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus(); }}>
                <div data-slot="update-prompt" className={cn(toastCardClass, toastEnterClass, 'py-1 pr-1')}>
                    <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-warning" />
                    <AlertDialog.Title className="min-w-0 flex-1">{message}</AlertDialog.Title>
                    <Button variant="ghost" size="icon" aria-label="Обновить" onClick={() => window.location.reload()}>
                        <RotateCw aria-hidden="true" className="size-5 text-primary" />
                    </Button>
                </div>
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
