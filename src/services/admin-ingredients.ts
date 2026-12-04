import { supabase } from '../lib/supabase';
import { ingredientNameSchema } from '../lib/recipe-rules';
import type { Ingredient } from '../types/recipes';
import { recipeService } from './recipes';

async function renameIngredient(id: string, name: string): Promise<Ingredient> {
    const { data, error } = await supabase.rpc('rename_ingredient', {
        p_ingredient_id: id,
        p_name: ingredientNameSchema.parse(name)
    });
    if (error) throw error;
    if (!data || data.id !== id || typeof data.name !== 'string') {
        throw new Error('Ingredient rename was not confirmed');
    }
    return { id: data.id, name: data.name };
}

async function deleteIngredient(id: string): Promise<void> {
    const { data, error } = await supabase.rpc('delete_ingredient', { p_ingredient_id: id });
    if (error) throw error;
    if (data !== true) throw new Error('Ingredient deletion was not confirmed');
}

export const adminIngredientService = {
    listIngredients: (): Promise<Ingredient[]> => recipeService.searchIngredients(''),
    renameIngredient,
    deleteIngredient
};
