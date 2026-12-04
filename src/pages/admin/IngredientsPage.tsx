import { useEffect, useRef, useState } from 'react';
import { AlertDialog } from 'radix-ui';
import { useAuth } from '@/hooks/useAuth';
import { adminIngredientService } from '@/services/admin-ingredients';
import { ingredientNameSchema, utf8ByteLength } from '@/lib/recipe-rules';
import { useRecipeRead } from '@/components/recipes/recipe-state';
import { ReadError } from '@/components/recipes/recipe-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Ingredient } from '@/types/recipes';

export function IngredientsPage() {
    const { session, profile } = useAuth();
    return <IngredientDirectory key={`${session?.user.id}:${profile?.status}:${profile?.role}`} />;
}

function IngredientDirectory() {
    const data = useRecipeRead(adminIngredientService.listIngredients);
    const [editing, setEditing] = useState<Ingredient | null>(null);
    const [deleting, setDeleting] = useState<Ingredient | null>(null);
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

    async function mutate(action: 'rename' | 'delete') {
        if (pending.current || data.loading) return;
        const target = action === 'rename' ? editing : deleting;
        if (!target) return;
        const valid = ingredientNameSchema.safeParse(name);
        if (action === 'rename' && !valid.success) {
            setError('Введите название ингредиента длиной от 1 до 30 байт.');
            return;
        }
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            if (action === 'rename' && valid.success) await adminIngredientService.renameIngredient(target.id, valid.data);
            else await adminIngredientService.deleteIngredient(target.id);
            if (active.current) {
                setEditing(null);
                setDeleting(null);
                data.retry();
            }
        } catch {
            if (active.current) setError('Не удалось изменить ингредиент. Проверьте название и попробуйте ещё раз.');
        } finally {
            pending.current = false;
            if (active.current) setBusy(false);
        }
    }

    return <div className="space-y-6">
        <h1 className="font-serif text-3xl sm:text-4xl">Ингредиенты</h1>
        {data.loading && <p role="status">Загрузка ингредиентов…</p>}
        {data.error && <ReadError retry={data.retry} />}
        {error && !deleting && <p id="ingredient-action-error" role="alert" className="text-destructive">{error}</p>}
        {!data.loading && !data.error && <>
            {data.value?.length === 0 && <p role="status">Ингредиентов пока нет.</p>}
            <div className="overflow-x-auto"><table aria-label="Ингредиенты" className="w-full text-left text-sm">
                <thead><tr><th scope="col" className="px-3 py-3">Название</th><th scope="col" className="px-3 py-3 text-right">Действия</th></tr></thead>
                <tbody>{data.value?.map(item => <tr key={item.id} className="odd:bg-muted/20 even:bg-muted/50">
                    <td className="px-3 py-3 break-words">{item.name}</td>
                    <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-2">
                        <Button variant="ghost" disabled={busy || data.loading || Boolean(editing)} onClick={() => { setEditing(item); setName(item.name); setError(''); }} aria-label={`Редактировать ${item.name}`}>Редактировать</Button>
                        <Button variant="ghost" disabled={busy || data.loading || Boolean(editing)} onClick={() => { setDeleting(item); setError(''); }} className="text-destructive" aria-label={`Удалить ${item.name}`}>Удалить</Button>
                    </div></td>
                </tr>)}</tbody>
            </table></div>
        </>}
        {editing && <form className="space-y-3 rounded-lg border p-4" onSubmit={event => { event.preventDefault(); void mutate('rename'); }}>
            <label htmlFor="ingredient-name" className="font-medium">Название ингредиента</label>
            <Input id="ingredient-name" value={name} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? 'ingredient-action-error' : undefined} onChange={event => setName(event.target.value)} />
            <p className="text-sm text-muted-foreground">{utf8ByteLength(name)} / 30 байт</p>
            <div className="flex gap-3"><Button type="button" variant="outline" disabled={busy} onClick={() => { setEditing(null); setError(''); }}>Отмена</Button><Button disabled={busy} type="submit">Сохранить</Button></div>
        </form>}
        <AlertDialog.Root open={Boolean(deleting)} onOpenChange={open => { if (!open && !busy) { setDeleting(null); setError(''); } }}>
            <AlertDialog.Portal>
                <AlertDialog.Overlay className="fixed inset-0 z-50 bg-foreground/25" />
                <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 rounded-2xl bg-card p-6 text-card-foreground shadow-xl">
                    <AlertDialog.Title className="text-lg font-semibold">Удалить ингредиент {deleting?.name}?</AlertDialog.Title>
                    <AlertDialog.Description className="text-sm text-muted-foreground">Ингредиент будет удалён из каталога и всех рецептов. Рецепты сохранятся, даже если список ингредиентов станет пустым.</AlertDialog.Description>
                    {error && <p role="alert" className="text-destructive">{error}</p>}
                    <div className="flex justify-end gap-3"><AlertDialog.Cancel asChild><Button variant="outline" disabled={busy}>Отмена</Button></AlertDialog.Cancel><Button variant="destructive" disabled={busy} onClick={() => void mutate('delete')}>Удалить</Button></div>
                </AlertDialog.Content>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    </div>;
}
