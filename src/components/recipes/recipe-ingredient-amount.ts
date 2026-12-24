import type { RecipeIngredient } from '@/types/recipes';
import { formatIngredientAmount } from './formatIngredientAmount';

/** The amount column of an ingredient row: `emphasis` for a quantity, muted for «по вкусу» or a unit alone (UI-029). */
export interface IngredientAmountText { text: string; emphasis: boolean }

/**
 * The amount of an ingredient for the chosen servings (recipe-page-0-5-0 UI-026, UI-029). A scaled quantity is rounded to
 * at most two decimals (owner, 2026-12-24), and a positive amount never rounds down to zero: it shows at least 0,01; at the
 * recipe's own servings the stored quantity is shown as it is.
 */
export function recipeIngredientAmount(ingredient: RecipeIngredient, chosen: number, servings: number): IngredientAmountText | null {
    const { quantity, unit, is_to_taste: toTaste } = ingredient;
    if (toTaste) return { text: 'по вкусу', emphasis: false };
    if (quantity === null) return unit ? { text: unit, emphasis: false } : null;
    const shown = chosen === servings ? quantity : scaled(quantity * chosen / servings);
    return { text: formatIngredientAmount(shown, unit ?? ''), emphasis: true };
}

function scaled(amount: number) {
    const rounded = Math.round(amount * 100) / 100;
    return amount > 0 && rounded === 0 ? 0.01 : rounded;
}
