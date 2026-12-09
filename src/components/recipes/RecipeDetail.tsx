import { useRecipeRead, canModifyRecipe } from './recipe-state';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { AlertDialog, Dialog } from 'radix-ui';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { recipeService } from '@/services/recipes';
import type { Recipe } from '@/types/recipes';
import { IngredientRows, NamePills, ReadError, RecipeLinks } from './recipe-ui';
import { CheckableRecipeMarkdown } from './CheckableRecipeMarkdown';
import { recipeDialogContentClass, recipeDialogOverlayClass, recipeDialogSidePadding } from './recipe-dialog';
import { recipeScopes } from './recipe-scope';
import type { RecipeScope } from './recipe-scope';

const sidePadding = recipeDialogSidePadding;
const sectionHeading = 'text-sm/5 font-medium';

export function RecipeDetail({ id, onDeleted, returnFocus, scope = 'all' }: { id: string; onDeleted: () => void; returnFocus: RefObject<HTMLElement | null>; scope?: RecipeScope }) {
    const navigate = useNavigate();
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    const listPath = recipeScopes[scope].path;
    const close = () => navigate(listPath);
    const title = data.value?.title ?? (data.loading ? 'Загрузка рецепта' : data.error ? 'Ошибка загрузки рецепта' : 'Просмотр рецепта');
    return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
        <Dialog.Overlay className={recipeDialogOverlayClass} />
        <Dialog.Content aria-modal="true" aria-describedby="recipe-detail-description" className={recipeDialogContentClass} onCloseAutoFocus={event => {
            event.preventDefault();
            returnFocus.current?.focus();
        }}>
            <div className={`shrink-0 ${sidePadding} py-4`}>
                <Button variant="ghost" onClick={close} className="-ml-2 gap-2 px-2 text-[13px]/[22px]"><ChevronLeft aria-hidden="true" />Назад</Button>
                <Dialog.Title className="mt-2 break-words font-serif text-[28px]/9 font-bold">{title}</Dialog.Title>
                <Dialog.Description id="recipe-detail-description" className="sr-only">Просмотр рецепта</Dialog.Description>
            </div>
            {data.loading ? <ScrollBody><p role="status">Загрузка рецепта…</p></ScrollBody>
                : data.error ? <ScrollBody><ReadError retry={data.retry} /></ScrollBody>
                : data.value ? <RecipeContent recipe={data.value} listPath={listPath} onDeleted={onDeleted} />
                : <ScrollBody><p>Рецепт не найден</p></ScrollBody>}
        </Dialog.Content>
    </Dialog.Root>;
}
function ScrollBody({ children }: { children: ReactNode }) {
    return <div data-slot="recipe-detail-body" className={`min-h-0 flex-1 overflow-y-auto ${sidePadding} pb-6`}>{children}</div>;
}
function RecipeContent({ recipe, listPath, onDeleted }: { recipe: Recipe; listPath: string; onDeleted: () => void }) {
    const { profile } = useAuth();
    const navigate = useNavigate();
    const allowed = canModifyRecipe(profile, recipe.created_by);
    // Groups are personal: shown only to the recipe's creator, administrators included (recipe-groups UI-051, ADR 0014).
    const own = recipe.created_by !== null && recipe.created_by === profile?.id;
    return <>
        <ScrollBody><div className="flex flex-col gap-5">
            <section aria-label="Описание" className="flex flex-col gap-1"><h3 className={`${sectionHeading} text-muted-foreground`}>Описание</h3>{recipe.description.trim() ? <CheckableRecipeMarkdown key={recipe.description} recipeId={recipe.id} description={recipe.description} /> : <p className="text-sm/[22.75px]">Описание не добавлено</p>}</section>
            {own && <section aria-label="Группы" className="flex flex-col gap-2"><h3 className={sectionHeading}>Группы</h3>{recipe.groups.length > 0
                ? <NamePills items={recipe.groups} /> : <p className="text-xs font-medium text-muted-foreground">Группы не выбраны</p>}</section>}
            <section aria-label="Категории" className="flex flex-col gap-2"><h3 className={sectionHeading}>Категории</h3><NamePills items={recipe.categories} /></section>
            <section aria-label="Ингредиенты" className="flex flex-col gap-2"><h3 className={sectionHeading}>Ингредиенты</h3><IngredientRows ingredients={recipe.ingredients} /></section>
            <section aria-label="Ссылки" className="flex flex-col gap-2"><h3 className={sectionHeading}>Ссылки</h3><RecipeLinks links={recipe.links} />{recipe.links.length === 0 && <p className="text-sm text-muted-foreground">Ссылки не добавлены</p>}</section>
        </div></ScrollBody>
        {allowed && <div className={`flex shrink-0 items-center justify-between gap-3 border-t bg-card ${sidePadding} pt-4 pb-6`}>
            <DeleteRecipe recipe={recipe} onDeleted={onDeleted} />
            <Button variant="outline" onClick={() => navigate(`${listPath}/${recipe.id}/edit`)} className="rounded-[5px] bg-card px-6 text-[13px]/[22px]">Редактировать</Button>
        </div>}
    </>;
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
        <AlertDialog.Trigger asChild><Button variant="destructive-ghost" className="rounded-[5px] px-6 text-[13px]/[22px]">Удалить</Button></AlertDialog.Trigger>
        <AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
            <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-3xl border bg-card p-6 text-card-foreground shadow-xl">
                <AlertDialog.Title className="break-words text-xl font-semibold">Удалить «{recipe.title}»?</AlertDialog.Title>
                <AlertDialog.Description className="text-sm text-muted-foreground">Рецепт будет удалён. Общие ингредиенты останутся доступны.</AlertDialog.Description>
                {error && <p role="alert" className="text-sm text-destructive">Не удалось удалить рецепт. Попробуйте ещё раз.</p>}
                <div className="flex justify-between gap-3"><AlertDialog.Cancel asChild><Button variant="outline" disabled={busy}>Отмена</Button></AlertDialog.Cancel><Button variant="destructive" disabled={busy} onClick={() => void remove()}>Удалить</Button></div>
                {busy && <p role="status">Удаление…</p>}
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
