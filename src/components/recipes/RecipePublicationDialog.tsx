import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { AlertDialog } from 'radix-ui';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { recipeService } from '@/services/recipes';

type PublicationAction = 'publish' | 'hide';
// recipe-action-menu-v2 UI-026: hiding another user's recipe leaves it to its author and the administrators.
const hideTextForOthers = 'Рецепт станет доступен только автору и администраторам.';
const copy: Record<PublicationAction, { title: string; text: string; confirm: string; pending: string; error: string }> = {
    publish: { title: 'Опубликовать рецепт?', text: 'Рецепт будет доступен всем.', confirm: 'Опубликовать', pending: 'Публикация…',
        error: 'Не удалось опубликовать рецепт. Попробуйте ещё раз.' },
    hide: { title: 'Скрыть рецепт?', text: 'Рецепт станет доступен только вам.', confirm: 'Скрыть', pending: 'Скрытие…',
        error: 'Не удалось скрыть рецепт. Попробуйте ещё раз.' }
};
const buttonClass = 'h-11 w-full md:w-auto';

interface RecipePublicationDialogProps {
    recipeId: string;
    /** The current status; the dialog offers the opposite. */
    published: boolean;
    /** The viewer created the recipe; otherwise an administrator hides someone else's recipe (v2 UI-026). */
    byCreator: boolean;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Focus target on close: the card's ⋯, since the menu that opened the dialog has unmounted (UI-030, UI-032). */
    returnFocus: RefObject<HTMLElement | null>;
    /** The change was stored while the dialog was mounted; `published` is the stored status (UI-032). */
    onPublished: (published: boolean) => void;
}

/**
 * Publish/hide confirmation of the recipe card (docs/ui-specs/recipe-card-0-5-0.md UI-028..UI-033). One request at a
 * time; while it runs the dialog cannot be dismissed. A result after the dialog's owner unmounted changes nothing.
 */
export function RecipePublicationDialog({ recipeId, published, byCreator, open, onOpenChange, returnFocus, onPublished }: RecipePublicationDialogProps) {
    const action: PublicationAction = published ? 'hide' : 'publish';
    const text = action === 'hide' && !byCreator ? { ...copy.hide, text: hideTextForOthers } : copy[action];
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const running = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

    async function confirm() {
        if (running.current) return;
        running.current = true; setPending(true); setFailed(false);
        try {
            const stored = await recipeService.setRecipePublished(recipeId, !published);
            if (active.current) { onOpenChange(false); onPublished(stored); }
        } catch { if (active.current) setFailed(true); }
        finally { running.current = false; if (active.current) setPending(false); }
    }

    return <AlertDialog.Root open={open} onOpenChange={next => { if (pending) return; onOpenChange(next); setFailed(false); }}>
        <AlertDialog.Portal>
            <AlertDialog.Overlay data-slot="recipe-publication-overlay" className="fixed inset-0 z-50 bg-overlay" />
            <AlertDialog.Content onEscapeKeyDown={event => { if (pending) event.preventDefault(); }}
                onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}
                className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[14px] bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) md:w-[440px]">
                <AlertDialog.Title className="text-lg leading-7 font-semibold text-popover-foreground">{text.title}</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">{text.text}</AlertDialog.Description>
                {failed && <p role="alert" className="mt-4 text-sm text-destructive">{text.error}</p>}
                {/* Отмена first in the DOM and on the left from 768px; below 768px the confirm button is stacked on top (UI-029). */}
                <div className="mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end">
                    <AlertDialog.Cancel asChild><Button variant="outline" disabled={pending} className={buttonClass}>Отмена</Button></AlertDialog.Cancel>
                    <Button disabled={pending} onClick={() => void confirm()} className={buttonClass}>
                        {pending && <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{text.confirm}
                    </Button>
                </div>
                {pending && <p role="status" className="sr-only">{text.pending}</p>}
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
