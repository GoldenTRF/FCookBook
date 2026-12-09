import { useRecipeRead } from '@/components/recipes/recipe-state';
import { startTransition, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { recipeService } from '@/services/recipes';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { RecipeEditor } from '@/components/recipes/RecipeEditor';
import { ReadError } from '@/components/recipes/recipe-ui';
import { SuccessToast } from '@/components/recipes/SuccessToast';
import type { SuccessNotice } from '@/components/recipes/SuccessToast';

// `editor` opens the create (/recipes/new) or edit (/recipes/:id/edit) form over the list.
export function RecipesPage({ editor = false }: { editor?: boolean }) {
    const { profile, session } = useAuth();
    return <RecipeList editor={editor} key={`${session?.user.id ?? ''}:${profile?.id ?? ''}:${profile?.status ?? ''}:${profile?.role ?? ''}`} />;
}
function RecipeList({ editor }: { editor: boolean }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const [revision, setRevision] = useState(0);
    const data = useRecipeRead(recipeService.listRecipes, revision);
    // Lives here because all recipe routes render this list, so it survives the return to /recipes (issue #53 T-12).
    const [notice, setNotice] = useState<SuccessNotice | null>(null);
    // React Router navigates in a transition; the notice joins it so its text reaches the live region in the same
    // commit that removes the modal dialog, not earlier while assistive technology still treats the page as hidden.
    const succeed = (message: string) => startTransition(() => {
        setNotice(current => ({ id: (current?.id ?? 0) + 1, message }));
        navigate('/recipes');
    });
    const returnFocus = useRef<HTMLElement | null>(null);
    const container = useRef<HTMLElement | null>(null);
    useEffect(() => {
        const element = container.current;
        if (!element) return;
        const measure = () => {
            const width = element.getBoundingClientRect().width;
            if (width > 0) element.style.setProperty('--recipe-content-width', `${width}px`);
        };
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(element);
        window.addEventListener('resize', measure);
        return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
    }, []);
    return <><section ref={container} className="space-y-6">
        <h1 className="font-serif text-3xl font-semibold">Все рецепты</h1>
        {data.loading ? <p role="status">Загрузка рецептов…</p> : data.error ? <ReadError retry={data.retry} /> : data.value?.length === 0 ? <p className="text-muted-foreground">Пока нет рецептов</p> : <div className="@container">
            <div className="grid gap-4 @min-[42rem]:grid-cols-2 @min-[64rem]:grid-cols-3 @min-[64rem]:gap-6">
                {data.value?.map(recipe => <RecipeCard key={recipe.id} recipe={recipe}
                    onClick={event => { returnFocus.current = event.currentTarget; }} />)}
            </div>
        </div>}
        {editor ? <RecipeEditor key={id ?? 'new'} id={id} onPersisted={() => setRevision(value => value + 1)} onSaved={() => succeed(id ? 'Успешно сохранено' : 'Успешно создано')} />
            : id && <RecipeDetail key={id} id={id} returnFocus={returnFocus} onDeleted={() => { setRevision(value => value + 1); succeed('Успешно удалено'); }} />}
    </section>
    <SuccessToast notice={notice} onDismiss={dismissed => setNotice(current => current?.id === dismissed ? null : current)} /></>;
}
