const pluralRules = new Intl.PluralRules('ru');
const recipeWords: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'рецепт', few: 'рецепта' };

/** "1 рецепт", "3 рецепта", "5 рецептов", "21 рецепт" (GM-02). */
export function formatRecipeCount(count: number): string {
    return `${count} ${recipeWords[pluralRules.select(count)] ?? 'рецептов'}`;
}
