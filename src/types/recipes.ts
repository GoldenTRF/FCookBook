export interface RecipeSummary {
    id: string; title: string; description: string; created_by: string | null;
    created_at: string; updated_at: string;
}
export interface Category { id: string; name: string }
export interface RecipeListItem extends RecipeSummary { categories: Category[] }
/** A recipe of the "My recipes" listing with the IDs of the caller's groups that contain it (unique, unordered). */
export interface MyRecipeListItem extends RecipeListItem { group_ids: string[] }
export interface Ingredient { id: string; name: string }
export interface RecipeIngredient extends Ingredient { quantity: number; unit: string }
export interface RecipeLink { url: string; label: string }
export interface RecipeIngredientAmount { quantity: number; unit: string }
/** Existing recipe ingredient by `id` (its stored name is kept) or a new ingredient by `name`; both carry an amount. */
export type RecipeIngredientSelection = ({ id: string } | { name: string }) & RecipeIngredientAmount;
/** A personal recipe group of the current user (ADR 0014). */
export interface RecipeGroup { id: string; name: string }
export interface Recipe extends RecipeListItem {
    ingredients: RecipeIngredient[]; links: RecipeLink[];
    /** The current user's groups that contain the recipe, by group position; empty for everyone else. */
    groups: RecipeGroup[];
}
export interface RecipeDraft {
    title: string; description: string;
    category_ids: string[]; ingredients: RecipeIngredientSelection[]; links: RecipeLink[];
    /**
     * The caller's group IDs that should contain the recipe; replaces the caller's memberships of this recipe.
     * Absent or null leaves memberships unchanged. Only the recipe creator may send a list (database error 42501
     * otherwise, including for administrators); an unknown, foreign or repeated ID fails with 22023.
     */
    group_ids?: string[] | null;
}
