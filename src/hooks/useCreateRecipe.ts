import { useContext } from 'react';
import { CreateRecipeContext } from '../contexts/CreateRecipeContext';

export function useCreateRecipe() {
    const context = useContext(CreateRecipeContext);
    if (!context) throw new Error('useCreateRecipe must be used within a CreateRecipeProvider');
    return context;
}
