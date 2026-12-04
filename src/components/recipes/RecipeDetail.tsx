import { useRecipeRead, canModifyRecipe } from './recipe-state';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { AlertDialog, Dialog } from 'radix-ui';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { recipeService } from '@/services/recipes';
import type { Recipe } from '@/types/recipes';
import { ReadError, RecipeChips, RecipeLinks } from './recipe-ui';

export function RecipeDetail({ id, onDeleted, returnFocus }: { id: string; onDeleted: () => void; returnFocus: RefObject<HTMLElement | null> }) {
    const navigate = useNavigate();
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    const close = () => navigate('/recipes');
    const title = data.value?.title ?? (data.loading ? 'Загрузка рецепта' : data.error ? 'Ошибка загрузки рецепта' : 'Просмотр рецепта');
    return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Content aria-modal="true" aria-describedby="recipe-detail-description" className="fixed top-1/2 left-1/2 z-40 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-xl sm:w-[calc(var(--recipe-content-width,100vw)*0.6)] sm:p-8 lg:left-[calc(50%+8.5rem)]" onCloseAutoFocus={event => {
            event.preventDefault();
            returnFocus.current?.focus();
        }}>
            <Button variant="ghost" onClick={close} className="mb-5"><ChevronLeft aria-hidden="true" />Назад</Button>
            <Dialog.Title className="break-words font-serif text-3xl font-semibold">{title}</Dialog.Title>
            <Dialog.Description id="recipe-detail-description" className="sr-only">Просмотр рецепта</Dialog.Description>
            <div className="mt-6">{data.loading ? <p role="status">Загрузка рецепта…</p> : data.error ? <ReadError retry={data.retry} /> : data.value ? <RecipeContent recipe={data.value} onDeleted={onDeleted} /> : <p>Рецепт не найден</p>}</div>
        </Dialog.Content>
    </Dialog.Root>;
}
function RecipeContent({ recipe, onDeleted }: { recipe: Recipe; onDeleted: () => void }) {
    const { profile } = useAuth();
    const navigate = useNavigate();
    const allowed = canModifyRecipe(profile, recipe.created_by);
    return <div className="space-y-6">
        <section aria-label="Краткое описание"><h2 className="mb-2 text-sm font-medium text-muted-foreground">Краткое описание</h2><p className="whitespace-pre-wrap break-words">{recipe.description || 'Описание не добавлено'}</p></section>
        <section aria-label="Категории" className="space-y-2"><h2 className="font-medium">Категории</h2><RecipeChips categories items={recipe.categories} /></section>
        <section aria-label="Ингредиенты" className="space-y-2"><h2 className="font-medium">Ингредиенты</h2><RecipeChips items={recipe.ingredients} /></section>
        <section aria-label="Ссылки" className="space-y-2"><h2 className="font-medium">Ссылки</h2><RecipeLinks links={recipe.links} />{recipe.links.length === 0 && <p className="text-sm text-muted-foreground">Ссылки не добавлены</p>}</section>
        {allowed && <div className="flex flex-wrap justify-start gap-3 border-t pt-5"><DeleteRecipe recipe={recipe} onDeleted={onDeleted} /><Button variant="outline" onClick={() => navigate(`/recipes/${recipe.id}/edit`)}>Редактировать</Button></div>}
    </div>;
}
function DeleteRecipe({ recipe, onDeleted }: { recipe: Recipe; onDeleted: () => void }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const pending = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    async function remove() {
        if (pending.current) return;
        pending.current = true; setBusy(true); setError(false);
        try { await recipeService.deleteRecipe(recipe.id); if (active.current) { setOpen(false); onDeleted(); } }
        catch { if (active.current) setError(true); }
        finally { pending.current = false; if (active.current) setBusy(false); }
    }
    return <AlertDialog.Root open={open} onOpenChange={next => { if (!busy) { setOpen(next); setError(false); } }}>
        <AlertDialog.Trigger asChild><Button variant="destructive">Удалить</Button></AlertDialog.Trigger>
        <AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
            <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-2xl border bg-card p-6 text-card-foreground shadow-xl">
                <AlertDialog.Title className="break-words text-xl font-semibold">Удалить «{recipe.title}»?</AlertDialog.Title>
                <AlertDialog.Description className="text-sm text-muted-foreground">Рецепт будет удалён. Общие ингредиенты останутся доступны.</AlertDialog.Description>
                {error && <p role="alert" className="text-sm text-destructive">Не удалось удалить рецепт. Попробуйте ещё раз.</p>}
                <div className="flex justify-between gap-3"><AlertDialog.Cancel asChild><Button variant="outline" disabled={busy}>Отмена</Button></AlertDialog.Cancel><Button variant="destructive" disabled={busy} onClick={() => void remove()}>Удалить</Button></div>
                {busy && <p role="status">Удаление…</p>}
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
