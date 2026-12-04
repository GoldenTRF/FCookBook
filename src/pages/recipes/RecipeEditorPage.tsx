import { useRecipeRead, canModifyRecipe } from '@/components/recipes/recipe-state';
import { Link, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { recipeService } from '@/services/recipes';
import { RecipeForm } from '@/components/recipes/RecipeForm';
import { ReadError } from '@/components/recipes/recipe-ui';

export function RecipeEditorPage() {
    const { id } = useParams();
    const { profile, session } = useAuth();
    const identity = `${session?.user.id ?? ''}:${profile?.id ?? ''}:${profile?.status ?? ''}:${profile?.role ?? ''}`;
    return id ? <ExistingRecipeEditor key={`${identity}:${id}`} id={id} /> : <RecipeForm key={identity} />;
}
function ExistingRecipeEditor({ id }: { id: string }) {
    const { profile } = useAuth();
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    if (data.loading) return <p role="status">Загрузка рецепта…</p>;
    if (data.error) return <ReadError retry={data.retry} />;
    if (!data.value) return <div className="space-y-4"><p>Рецепт не найден</p><Link to="/recipes" className="text-primary underline">Все рецепты</Link></div>;
    if (!canModifyRecipe(profile, data.value.created_by)) return <p role="alert" className="text-destructive">Недостаточно прав для редактирования рецепта.</p>;
    return <RecipeForm recipe={data.value} />;
}
