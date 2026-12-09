import { useRecipeRead, canModifyRecipe } from './recipe-state';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { recipeService } from '@/services/recipes';
import { ReadError } from './recipe-ui';
import { RecipeForm } from './RecipeForm';
import { CancelButton, EditorActions, EditorBody } from './recipe-editor-layout';
import { recipeDialogContentClass, recipeDialogOverlayClass, recipeDialogSidePadding } from './recipe-dialog';
import { recipeScopes } from './recipe-scope';
import type { RecipeScope } from './recipe-scope';

interface FormCallbacks { onPersisted: () => void; onSaved: (recipeId: string) => void; onCancel: () => void; onSavingChange: (saving: boolean) => void }

/**
 * Create (no id) or edit form over the recipe list (docs/ui-specs/create-dish-v2.md): a dialog positioned like the
 * recipe detail from `sm`, a full page below. Cancel and Escape close without saving; the scrim does not close it.
 */
export function RecipeEditor({ id, onPersisted, onSaved, scope = 'all' }: { id?: string; onPersisted: () => void; onSaved: (recipeId: string) => void; scope?: RecipeScope }) {
    const navigate = useNavigate();
    const [saving, setSaving] = useState(false);
    // Radix returns focus to a Dialog.Trigger; this dialog is opened by navigation, so remember the opener instead.
    const opener = useRef<HTMLElement | null>(null);
    const list = recipeScopes[scope];
    const close = () => navigate(id ? `${list.path}/${id}` : list.path);
    const callbacks: FormCallbacks = { onPersisted, onSaved, onCancel: close, onSavingChange: setSaving };
    return <Dialog.Root open onOpenChange={open => { if (!open && !saving) close(); }}>
        <Dialog.Overlay className={recipeDialogOverlayClass} />
        <Dialog.Content aria-modal="true" className={recipeDialogContentClass}
            onOpenAutoFocus={() => { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
            onCloseAutoFocus={event => { event.preventDefault(); if (opener.current?.isConnected) opener.current.focus(); }}
            onInteractOutside={event => event.preventDefault()}
            onEscapeKeyDown={event => { if (saving) event.preventDefault(); }}>
            <div className={`flex min-h-28 shrink-0 flex-col justify-center gap-1 ${recipeDialogSidePadding} py-4`}>
                <Dialog.Title className="break-words font-serif text-[28px]/9 font-bold">{id ? 'Редактировать блюдо' : 'Создать блюдо'}</Dialog.Title>
                {id ? <Dialog.Description className="sr-only">Редактирование рецепта</Dialog.Description>
                    : <Dialog.Description className="text-sm/5 text-muted-foreground">
                        <span className="sm:hidden">Добавьте рецепт в вашу книгу.</span>
                        <span className="hidden sm:inline">Сохраните любимый рецепт в семейной книге.</span>
                    </Dialog.Description>}
            </div>
            {id ? <ExistingRecipe id={id} list={list} {...callbacks} /> : <RecipeForm {...callbacks} />}
        </Dialog.Content>
    </Dialog.Root>;
}
function ExistingRecipe({ id, list, ...callbacks }: { id: string; list: { path: string; title: string } } & FormCallbacks) {
    const { profile } = useAuth();
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    const state = (content: ReactNode) => <>
        <EditorBody>{content}</EditorBody>
        <EditorActions><CancelButton onClick={callbacks.onCancel} /></EditorActions>
    </>;
    if (data.loading) return state(<p role="status">Загрузка рецепта…</p>);
    if (data.error) return state(<ReadError retry={data.retry} />);
    if (!data.value) return state(<div className="space-y-4"><p>Рецепт не найден</p><Link to={list.path} className="text-primary underline">{list.title}</Link></div>);
    if (!canModifyRecipe(profile, data.value.created_by)) return state(<p role="alert" className="text-destructive">Недостаточно прав для редактирования рецепта.</p>);
    return <RecipeForm recipe={data.value} {...callbacks} />;
}
