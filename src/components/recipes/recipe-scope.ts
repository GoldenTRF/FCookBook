// Which recipe list the list, detail and editor routes belong to (issue #48): every return path stays in its scope.
export const recipeScopes = {
    all: { path: '/recipes', title: 'Все рецепты', empty: 'Пока нет рецептов' },
    mine: { path: '/my-recipes', title: 'Мои рецепты', empty: 'У вас пока нет рецептов' }
} as const;

export type RecipeScope = keyof typeof recipeScopes;
