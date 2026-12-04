import { canModifyRecipe } from './recipe-state';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { recipeDraftSchema, utf8ByteLength } from '@/lib/recipe-rules';
import { recipeService, RecipeSavedReadError } from '@/services/recipes';
import type { Category, Ingredient, Recipe, RecipeLink } from '@/types/recipes';
import { CategoryPicker, IngredientPicker } from './RecipePickers';
import { RecipeChips, RecipeLinks } from './recipe-ui';

export function RecipeForm({ recipe }: { recipe?: Recipe }) {
    const navigate = useNavigate();
    const { profile } = useAuth();
    const [title, setTitle] = useState(recipe?.title ?? '');
    const [description, setDescription] = useState(recipe?.description ?? '');
    const [categories, setCategories] = useState<Category[]>(recipe?.categories ?? []);
    const [ingredients, setIngredients] = useState<Ingredient[]>(recipe?.ingredients ?? []);
    const [links, setLinks] = useState<RecipeLink[]>(recipe?.links ?? []);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const allowed = profile?.status === 'approved' && (!recipe || canModifyRecipe(profile, recipe.created_by));
    const disabled = saving || !allowed;
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (savingRef.current || disabled) return;
        const draft = recipeDraftSchema.safeParse({ title, description, category_ids: categories.map(item => item.id), ingredients: ingredients.map(item => item.id.startsWith('draft:') ? { name: item.name } : { id: item.id }), links });
        if (!draft.success) {
            const messages: Record<string, string> = {};
            const fieldMessages: Record<string, string> = {
                title: 'Введите название блюда: не более 100 байт.',
                description: 'Краткое описание должно содержать не более 300 байт.',
                category_ids: 'Выберите хотя бы одну категорию.',
                ingredients: 'Выберите хотя бы один ингредиент.',
                links: 'Проверьте ссылки: абсолютный HTTP(S) URL до 2048 символов, название до 100 байт.'
            };
            for (const issue of draft.error.issues) {
                const field = String(issue.path[0] ?? 'form');
                messages[field] = fieldMessages[field] ?? 'Проверьте заполнение полей рецепта.';
            }
            setErrors(messages); return;
        }
        savingRef.current = true; setSaving(true); setErrors({});
        try {
            const saved = recipe ? await recipeService.updateRecipe(recipe.id, draft.data) : await recipeService.createRecipe(draft.data);
            if (active.current) navigate(`/recipes/${saved.id}`);
        } catch (error) {
            if (active.current) {
                if (error instanceof RecipeSavedReadError) navigate(`/recipes/${error.recipeId}`);
                else setErrors({ form: typeof error === 'object' && error !== null && 'code' in error && error.code === '23503'
                    ? 'Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.'
                    : 'Не удалось сохранить рецепт. Попробуйте ещё раз.' });
            }
        } finally { savingRef.current = false; if (active.current) setSaving(false); }
    }
    function updateLink(index: number, field: keyof RecipeLink, value: string) {
        setLinks(current => current.map((link, position) => position === index ? { ...link, [field]: value } : link));
    }
    return <form onSubmit={event => void submit(event)} noValidate className="space-y-7">
        <h1 className="font-serif text-3xl font-semibold">{recipe ? 'Редактирование рецепта' : 'Добавление рецепта'}</h1>
        {Object.keys(errors).length > 0 && <div role="alert" className="rounded-lg border border-destructive p-3 text-sm text-destructive">{errors.form ?? 'Проверьте заполнение полей рецепта.'}</div>}
        <fieldset disabled={disabled} className="min-w-0 space-y-7">
            <div className="space-y-2"><div className="flex items-center justify-between gap-3"><label htmlFor="recipe-title" className="font-medium">Название блюда</label><span className="text-xs text-muted-foreground">{utf8ByteLength(title)} / 100 байт</span></div>
                <Input id="recipe-title" value={title} onChange={event => setTitle(event.target.value)} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'title-error' : undefined} />{errors.title && <p id="title-error" className="text-sm text-destructive">{errors.title}</p>}
            </div>
            <div className="space-y-2"><div className="flex items-center justify-between gap-3"><label htmlFor="recipe-description" className="font-medium">Краткое описание</label><span className="text-xs text-muted-foreground">{utf8ByteLength(description)} / 300 байт</span></div>
                <textarea id="recipe-description" rows={3} value={description} onChange={event => setDescription(event.target.value)} aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? 'description-error' : undefined} className="w-full rounded-lg border border-input bg-transparent p-3 text-sm" />{errors.description && <p id="description-error" className="text-sm text-destructive">{errors.description}</p>}
            </div>
            <section aria-labelledby="categories-heading" aria-describedby={errors.category_ids ? 'categories-error' : undefined} className="space-y-3"><h2 id="categories-heading" className="font-medium">Категории</h2>
                <RecipeChips categories items={categories} disabled={disabled} onRemove={id => setCategories(current => current.filter(item => item.id !== id))} />
                <CategoryPicker selected={categories} disabled={disabled} onSelect={item => setCategories(current => current.some(value => value.id === item.id) ? current : [...current, item])} />
                {errors.category_ids && <p id="categories-error" className="text-sm text-destructive">{errors.category_ids}</p>}
            </section>
            <section aria-labelledby="ingredients-heading" aria-describedby={errors.ingredients ? 'ingredients-error' : undefined} className="space-y-3"><h2 id="ingredients-heading" className="font-medium">Ингредиенты</h2>
                <RecipeChips items={ingredients} disabled={disabled} onRemove={id => setIngredients(current => current.filter(item => item.id !== id))} />
                <IngredientPicker selected={ingredients} disabled={disabled} onSelect={item => setIngredients(current => current.some(value => value.id === item.id || value.name.trim().toLowerCase() === item.name.trim().toLowerCase()) ? current : [...current, item])} />
                {errors.ingredients && <p id="ingredients-error" className="text-sm text-destructive">{errors.ingredients}</p>}
            </section>
            <section aria-labelledby="links-heading" aria-describedby={errors.links ? 'links-error' : undefined} className="space-y-3"><h2 id="links-heading" className="font-medium">Ссылки</h2>
                {links.map((link, index) => <div key={index} className="space-y-3 rounded-xl border p-4">
                    <div className="space-y-2"><label htmlFor={`link-url-${index}`} className="text-sm">Ссылка</label><Input id={`link-url-${index}`} value={link.url} onChange={event => updateLink(index, 'url', event.target.value)} aria-invalid={Boolean(errors.links)} /></div>
                    <div className="space-y-2"><label htmlFor={`link-label-${index}`} className="text-sm">Название ссылки</label><Input id={`link-label-${index}`} value={link.label} onChange={event => updateLink(index, 'label', event.target.value)} /></div>
                    <Button type="button" variant="destructive" onClick={() => setLinks(current => current.filter((_, position) => index !== position))} aria-label={`Удалить ссылку ${index + 1}`}>Удалить ссылку</Button>
                </div>)}
                <Button type="button" variant="outline" onClick={() => setLinks(current => [...current, { url: '', label: '' }])}>Добавить ссылку</Button>
                {errors.links && <p id="links-error" className="text-sm text-destructive">{errors.links}</p>}
                <RecipeLinks links={links} />
            </section>
        </fieldset>
        <div className="flex justify-between gap-3 border-t pt-5"><Button type="button" variant="destructive" disabled={saving} onClick={() => navigate(recipe ? `/recipes/${recipe.id}` : '/recipes')}>Отмена</Button>
            <Button type="submit" disabled={disabled}>{recipe ? 'Сохранить' : 'Создать'}</Button>
        </div>
        {saving && <p role="status" className="text-sm text-muted-foreground">Сохранение…</p>}
    </form>;
}
