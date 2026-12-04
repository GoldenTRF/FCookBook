import { useRecipeRead } from '@/components/recipes/recipe-state';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { recipeService } from '@/services/recipes';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { ReadError } from '@/components/recipes/recipe-ui';

export function RecipesPage() {
    const { profile, session } = useAuth();
    return <RecipeList key={`${session?.user.id ?? ''}:${profile?.id ?? ''}:${profile?.status ?? ''}:${profile?.role ?? ''}`} />;
}
function RecipeList() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [revision, setRevision] = useState(0);
    const data = useRecipeRead(recipeService.listRecipes, revision);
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
    return <section ref={container} className="space-y-6">
        <h1 className="font-serif text-3xl font-semibold">Все рецепты</h1>
        {data.loading ? <p role="status">Загрузка рецептов…</p> : data.error ? <ReadError retry={data.retry} /> : data.value?.length === 0 ? <p className="text-muted-foreground">Пока нет рецептов</p> : <div className="grid gap-4 sm:grid-cols-2">{data.value?.map(recipe => <Link key={recipe.id} to={`/recipes/${recipe.id}`} onClick={event => { returnFocus.current = event.currentTarget; }} className="group block space-y-2 rounded-xl border bg-card p-5 text-card-foreground focus-visible:ring-2 focus-visible:ring-ring">
            <h2 className="break-words font-serif text-xl font-semibold text-primary transition-colors group-hover:text-[color-mix(in_oklch,var(--primary),white_18%)] group-focus-visible:text-[color-mix(in_oklch,var(--primary),white_18%)]">{recipe.title}</h2>
            <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{recipe.description}</p>
        </Link>)}</div>}
        {id && <RecipeDetail key={id} id={id} returnFocus={returnFocus} onDeleted={() => { setRevision(value => value + 1); navigate('/recipes'); }} />}
    </section>;
}
