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
/** Reaction codes (issue #179, ADR 0022), in display order: 👍 👎 ❤️ 💀 ⭐. */
export const RECIPE_REACTIONS = ['like', 'dislike', 'love', 'skull', 'star'] as const;
export type RecipeReaction = typeof RECIPE_REACTIONS[number];
/**
 * Reactions of one recipe (ADR 0022). `counts` always has all five keys, with 0 for a reaction nobody gave; `own` is the
 * current user's reaction or null. The summary never identifies who reacted.
 */
export interface RecipeReactionSummary { counts: Record<RecipeReaction, number>; own: RecipeReaction | null }
/** Fields shared by the list items and the recipe detail. */
export interface RecipeBase extends RecipeSummary {
    categories: Category[];
    /** A signed URL of the thumbnail, valid for about an hour; null without a photo or when signing failed. */
    thumb_url: string | null;
    reactions: RecipeReactionSummary;
    /** Whether the recipe is in the current user's «Избранное» (issue #158); private to the user, no counts exist. */
    is_favorite: boolean;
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
/** A recipe of the current user's «Избранное» (issue #158); `is_favorite` is always true. */
export interface FavoriteRecipeListItem extends RecipeListItem {
    /** When the current user added the recipe to «Избранное» (ISO timestamp); the list is ordered by it, newest first. */
    favorited_at: string;
}
/**
 * The card fields of a ghost (ADR 0024; groups: ADR 0014 amendment 2026-12-28): a recipe the current user referenced (liked
 * or kept in a group) that was hidden or deleted and that the user can no longer read. The fields are the snapshot taken
 * when it became unavailable and keep the names of `RecipeListItem`, so the card renders from either entry. It has no
 * link, ⋯ menu, reactions or publication state.
 */
export interface UnavailableRecipe extends RecipeCardFacts {
    /** The id of the (hidden or deleted) recipe; unique within the list, never also present as a readable entry. */
    id: string;
    title: string;
    /** Dish types as they were, in display order. */
    categories: Category[];
    /** The creator's username as it was; null when unknown or the creator was deleted. */
    creator_name: string | null;
    /** Object name of the snapshot thumbnail copy (`snapshots/<recipe_id>/thumb.<ext>`); null without a copy. */
    image_thumb_path: string | null;
    /** A signed URL of the snapshot thumbnail, valid for about an hour; null without a copy or when signing failed. */
    thumb_url: string | null;
    is_unavailable: true;
}
/** A ghost of «Избранное» (issue #202, ADR 0024). */
export interface UnavailableFavoriteRecipe extends UnavailableRecipe {
    /** When the current user added the recipe to «Избранное» (ISO timestamp); its place in the list. */
    favorited_at: string;
}
/** A readable entry of «Избранное»: the listed recipe, marked as available. */
export interface AvailableFavoriteRecipe extends FavoriteRecipeListItem { is_unavailable: false }
/**
 * An entry of the merged «Избранное» list (ADR 0024): narrow by `is_unavailable`. The list is ordered by `favorited_at`,
 * newest first, ties by id; a recipe appears at most once.
 */
export type FavoriteListEntry = AvailableFavoriteRecipe | UnavailableFavoriteRecipe;
export interface Ingredient { id: string; name: string }
/**
 * An ingredient of a stored recipe as read (issue #147). The amount is optional: «по вкусу» has neither quantity nor
 * unit; the database also allows a unit without a quantity, or neither without «по вкусу».
 */
export interface RecipeIngredient extends Ingredient {
    quantity: number | null; unit: string | null;
    /** The ingredient group (`Recipe.ingredient_groups`), or null when the ingredient is not grouped. */
    group_id: string | null;
    /** Free-text note shown under the name; '' when absent. */
    note: string;
    is_optional: boolean;
    /** «по вкусу»; when true, quantity and unit are both null. */
    is_to_taste: boolean;
}
/** A recipe step; an empty title means the step has no title. */
export interface RecipeStep { id: string; title: string; body: string }
/** An ingredient group of a recipe; the name may be ''. */
export interface RecipeIngredientGroup { id: string; name: string }
/** Facts of a recipe detail: the card facts without the ingredient count. */
export type RecipeFacts = Omit<RecipeCardFacts, 'ingredient_count'>;
export interface RecipeLink { url: string; label: string }
export interface RecipeIngredientAmount { quantity: number; unit: string }
/** Existing recipe ingredient by `id` (its stored name is kept) or a new ingredient by `name`; both carry an amount. */
export type RecipeIngredientSelection = ({ id: string } | { name: string }) & RecipeIngredientAmount;
/** A personal recipe group of the current user (ADR 0014). */
export interface RecipeGroup { id: string; name: string }
/** Stored group colours (issue #173); the number N is the UI token `--group-N`. */
export const RECIPE_GROUP_COLORS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type RecipeGroupColor = typeof RECIPE_GROUP_COLORS[number];
/**
 * A group of the current user with the number of its recipes the user can read and its stored colour (group management
 * dialog, «Группы» page, group page).
 */
export type RecipeGroupSummary = RecipeGroup & { recipe_count: number; color: RecipeGroupColor };
/**
 * A ghost on a group page (issue #155, ADR 0014 amendment 2026-12-28): a recipe in the current user's group that the user
 * can no longer read (hidden or deleted). Not counted in `RecipeGroupSummary.recipe_count` or the group limit.
 */
export interface UnavailableGroupRecipe extends UnavailableRecipe {
    /** The recipe's creation time (ISO timestamp), its place in the group list; null when unknown (listed last). */
    created_at: string | null;
    /** When the recipe was added to the group (ISO timestamp). */
    added_at: string;
}
/** A readable entry of a group page: the listed recipe of any creator, marked as available. */
export interface AvailableGroupRecipe extends RecipeListItem { is_unavailable: false }
/**
 * An entry of a group page (issue #155): narrow by `is_unavailable`. Ordered by the recipe's creation time, newest first,
 * unknown times last, ties by id; a recipe appears at most once.
 */
export type GroupRecipeEntry = AvailableGroupRecipe | UnavailableGroupRecipe;
export interface Recipe extends RecipeBase, RecipeFacts {
    /** The creator's username; null when the creator was deleted (`created_by` is null). */
    author_username: string | null;
    /** Steps in their stored order. */
    steps: RecipeStep[];
    /** Ingredient groups in their stored order. */
    ingredient_groups: RecipeIngredientGroup[];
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
/**
 * An ingredient of a `FullRecipeDraft` (issue #187). The amount is optional: «по вкусу» (`is_to_taste`) has neither
 * quantity nor unit; otherwise a quantity > 0 and a nonempty unit may each be present or absent (unit null is «—»).
 */
export interface RecipeDraftIngredient {
    name: string; quantity: number | null; unit: string | null;
    /** Free-text note, '' when absent. */
    note: string;
    is_optional: boolean; is_to_taste: boolean;
    /** Position of the ingredient's group in `FullRecipeDraft.ingredient_groups`, or null when ungrouped. */
    group: number | null;
}
/** A step of a `FullRecipeDraft`; the title may be '', but not both title and body. */
export interface RecipeDraftStep { title: string; body: string }
/** An ingredient group of a `FullRecipeDraft`; the name is required. */
export interface RecipeDraftIngredientGroup { name: string }
/**
 * Everything the create-recipe wizard saves (issue #187), through `createFullRecipe` / `updateFullRecipe`. An update
 * replaces facts, dish types, ingredient groups, ingredients, steps and links; `group_ids` works as in `RecipeDraft`.
 * The old form keeps `RecipeDraft` until #197.
 */
export interface FullRecipeDraft extends Omit<RecipeDraft, 'ingredients'>, RecipeFacts {
    /** Ordered; ingredients refer to a group by its position here. */
    ingredient_groups: RecipeDraftIngredientGroup[];
    /** Ordered, at least one; names are unique within a group, ungrouped ingredients forming one group. */
    ingredients: RecipeDraftIngredient[];
    /** Ordered; may be empty. */
    steps: RecipeDraftStep[];
}
/** The photo part of a create or update: keep the current photo, replace it with a chosen file, or remove it. */
export type RecipePhotoChange = { kind: 'keep' } | { kind: 'replace'; file: File } | { kind: 'remove' };
/** Options of a new recipe: publish makes it visible in "Все рецепты" in the same save (ADR 0016). */
export interface RecipeCreateOptions { publish?: boolean }
