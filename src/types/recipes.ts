export interface RecipeSummary {
    id: string; title: string; description: string; created_by: string | null;
    created_at: string; updated_at: string;
}
export interface Category { id: string; name: string }
export interface RecipeListItem extends RecipeSummary { categories: Category[] }
export interface Ingredient { id: string; name: string }
export interface RecipeIngredient extends Ingredient { quantity: number; unit: string }
export interface RecipeLink { url: string; label: string }
export type RecipeIngredientSelection = { id: string } | { name: string };
export interface Recipe extends RecipeListItem {
    ingredients: RecipeIngredient[]; links: RecipeLink[];
}
export interface RecipeDraft {
    title: string; description: string;
    category_ids: string[]; ingredients: RecipeIngredientSelection[]; links: RecipeLink[];
}
