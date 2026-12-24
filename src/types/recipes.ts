/** Object names of the recipe photo in the private bucket (ADR 0015): both null (no photo) or both set. */
export interface RecipeImagePaths { image_thumb_path: string | null; image_full_path: string | null }
export interface RecipeSummary extends RecipeImagePaths {
    id: string; title: string; description: string; created_by: string | null;
    created_at: string; updated_at: string;
    /**
     * Shown in "Все рецепты" (ADR 0016). A hidden recipe is readable only by its creator and approved administrators.
     */
    is_published: boolean;
}
export interface Category { id: string; name: string }
/** Fields shared by the list items and the recipe detail. */
export interface RecipeBase extends RecipeSummary {
    categories: Category[];
    /** A signed URL of the thumbnail, valid for about an hour; null without a photo or when signing failed. */
    thumb_url: string | null;
}
export type RecipeDifficulty = 'easy' | 'medium' | 'hard';
/**
 * Card facts of a listed recipe (issues #138, #146). Servings and difficulty always have a value: the database defaults
 * them to 1 and medium and backfilled recipes saved before 0.5.0. Only the cooking time can be absent.
 */
export interface RecipeCardFacts {
    /**
     * Cooking time in whole minutes; null means «not specified». The database allows 1-10080 (7 days). The editor stores
     * 120 for «120+», shown as-is.
     */
    cooking_time_minutes: number | null;
    /** Number of servings, a whole number; always present (database default 1, allowed 1-100). */
    servings: number;
    /** Always present (database default medium). */
    difficulty: RecipeDifficulty;
    /** Number of the recipe's ingredients, an integer >= 0; always present. */
    ingredient_count: number;
}
export interface RecipeListItem extends RecipeBase, RecipeCardFacts {}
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
/** A group of the current user with the number of its recipes the user can read (group management dialog). */
export type RecipeGroupSummary = RecipeGroup & { recipe_count: number };
export interface Recipe extends RecipeBase {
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
/** The photo part of a create or update: keep the current photo, replace it with a chosen file, or remove it. */
export type RecipePhotoChange = { kind: 'keep' } | { kind: 'replace'; file: File } | { kind: 'remove' };
/** Options of a new recipe: publish makes it visible in "Все рецепты" in the same save (ADR 0016). */
export interface RecipeCreateOptions { publish?: boolean }
